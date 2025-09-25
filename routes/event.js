const Router = require('@koa/router');
const { Event, EventSignup, ClubMember } = require('../models');
const { verifyJwt } = require('../utils/jwt');
const { notifyUser } = require('../realtime/ws');

const router = new Router({ prefix: '/events' });
// 路由前缀：/api/events

function auth(ctx) {
  const auth = ctx.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) ctx.throw(401, 'no token');
  try {
    return verifyJwt(token);
  } catch (e) {
    ctx.throw(401, 'invalid token');
  }
}

// 接口：POST /api/events（需鉴权，owner/manager）
// 功能：为指定社团创建活动
router.post('/', async (ctx) => {
  const user = auth(ctx);
  const { club_id, title, content, start_time, end_time, location, cover } = ctx.request.body || {};
  if (!club_id || !title || !start_time || !end_time) ctx.throw(400, 'missing fields');
  const rel = await ClubMember.findOne({ where: { club_id, user_id: user.uid } });
  if (!rel || (rel.role !== 'owner' && rel.role !== 'manager')) ctx.throw(403, 'no permission');
  const event = await Event.create({ club_id, title, content, start_time, end_time, location, cover, status: 'published' });
  ctx.body = { success: true, event };
});

// 接口：GET /api/events/by-club/:clubId
// 功能：按社团ID获取活动列表
router.get('/by-club/:clubId', async (ctx) => {
  const clubId = Number(ctx.params.clubId);
  const list = await Event.findAll({ where: { club_id: clubId }, order: [['start_time', 'DESC']] });
  ctx.body = { success: true, list };
});

// 接口：POST /api/events/:id/signup（需鉴权）
// 功能：报名指定活动
router.post('/:id/signup', async (ctx) => {
  try {
    const user = auth(ctx);
    const eventId = Number(ctx.params.id);
    
    // 检查活动是否存在
    const event = await Event.findByPk(eventId);
    if (!event) {
      ctx.status = 404;
      ctx.body = { success: false, message: '活动不存在' };
      return;
    }
    
    // 检查是否已经报名
    const existed = await EventSignup.findOne({ 
      where: { event_id: eventId, user_id: user.uid } 
    });
    if (existed) {
      ctx.status = 409;
      ctx.body = { success: false, message: '您已报名此活动' };
      return;
    }
    
    // 创建报名记录
    const rec = await EventSignup.create({ 
      event_id: eventId, 
      user_id: user.uid, 
      status: 'pending' 
    });
    
    ctx.body = { success: true, message: '报名成功', record: rec };
  } catch (error) {
    console.error('报名失败:', error);
    ctx.status = 500;
    ctx.body = { success: false, message: '报名失败' };
  }
});

// 接口：DELETE /api/events/:id/signup（需鉴权）
// 功能：取消报名指定活动
router.delete('/:id/signup', async (ctx) => {
  try {
    const user = auth(ctx);
    const eventId = Number(ctx.params.id);
    
    // 检查活动是否存在
    const event = await Event.findByPk(eventId);
    if (!event) {
      ctx.status = 404;
      ctx.body = { success: false, message: '活动不存在' };
      return;
    }
    
    // 查找用户的报名记录
    const signup = await EventSignup.findOne({ 
      where: { event_id: eventId, user_id: user.uid } 
    });
    
    if (!signup) {
      ctx.status = 404;
      ctx.body = { success: false, message: '您未报名此活动' };
      return;
    }
    
    // 删除报名记录
    await EventSignup.destroy({
      where: { event_id: eventId, user_id: user.uid }
    });
    
    ctx.body = { success: true, message: '取消报名成功' };
  } catch (error) {
    console.error('取消报名失败:', error);
    ctx.status = 500;
    ctx.body = { success: false, message: '取消报名失败' };
  }
});

// 接口：POST /api/events/:id/approve（需鉴权，owner/manager）
// 功能：审批活动报名，approve=true通过，否则拒绝
router.post('/:id/approve', async (ctx) => {
  const user = auth(ctx);
  const eventId = Number(ctx.params.id);
  const { signupId, approve } = ctx.request.body || {};
  const signup = await EventSignup.findByPk(signupId);
  if (!signup || signup.event_id !== eventId) ctx.throw(404, 'record not found');
  // permission check via club member role
  const event = await Event.findByPk(eventId);
  if (!event) ctx.throw(404, 'event not found');
  const rel2 = await ClubMember.findOne({ where: { club_id: event.club_id, user_id: user.uid } });
  if (!rel2 || (rel2.role !== 'owner' && rel2.role !== 'manager')) ctx.throw(403, 'no permission');
  signup.status = approve ? 'approved' : 'rejected';
  await signup.save();
  notifyUser(signup.user_id, 'event_signup_result', approve ? '活动报名已通过' : '活动报名被拒绝', { eventId });
  ctx.body = { success: true };
});

// 获取所有活动列表
router.get('/', async (ctx) => {
  try {
    const { status, club_id } = ctx.query
    const token = ctx.headers.authorization?.replace('Bearer ', '')
    const user = token ? verifyJwt(token) : null
    
    // 构建查询条件
    const where = {}
    
    // 状态筛选
    if (status && status !== 'undefined' && status !== '') {
      const now = new Date()
      switch (status) {
        case 'upcoming':
          where.start_time = { [require('sequelize').Op.gt]: now }
          break
        case 'ongoing':
          where.start_time = { [require('sequelize').Op.lte]: now }
          where.end_time = { [require('sequelize').Op.gte]: now }
          break
        case 'ended':
          where.end_time = { [require('sequelize').Op.lt]: now }
          break
      }
    }
    
    // 社团筛选
    if (club_id) {
      where.club_id = club_id
    }
    
    // 查询活动列表
    const events = await Event.findAll({
      where,
      attributes: ['id', 'club_id', 'title', 'content', 'start_time', 'end_time', 'location'],
      order: [['start_time', 'ASC']]
    })
    
    // 获取每个活动的报名信息和社团信息
    const { Club } = require('../models')
    const eventsWithSignupInfo = await Promise.all(
      events.map(async (event) => {
        // 获取社团信息
        const club = await Club.findByPk(event.club_id, {
          attributes: ['id', 'name', 'cover']
        })
        
        // 获取报名人数
        const signupCount = await EventSignup.count({
          where: { event_id: event.id }
        })
        
        // 检查当前用户是否已报名
        let isSignedUp = false
        if (user) {
          const userSignup = await EventSignup.findOne({
            where: { 
              event_id: event.id, 
              user_id: user.uid 
            }
          })
          isSignedUp = !!userSignup
        }
        
        return {
          id: event.id,
          title: event.title,
          description: event.content, // 使用content字段作为description
          start_time: event.start_time,
          end_time: event.end_time,
          location: event.location,
          max_participants: null, // 数据库中没有这个字段，设为null
          club: club,
          signup_count: signupCount,
          is_signed_up: isSignedUp
        }
      })
    )
    
    ctx.body = {
      success: true,
      events: eventsWithSignupInfo
    }
  } catch (error) {
    console.error('获取活动列表失败:', error)
    console.error('错误详情:', error.message)
    console.error('错误堆栈:', error.stack)
    ctx.status = 500
    ctx.body = { success: false, message: '获取活动列表失败', error: error.message }
  }
})

module.exports = router;
