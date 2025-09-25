const Router = require('@koa/router');
const { User, Club, ClubMember, Event, EventSignup, Message, Post } = require('../models');
const { verifyJwt } = require('../utils/jwt');

const router = new Router({ prefix: '/api/optimized' });

function auth(ctx) {
  const token = ctx.headers.authorization?.replace('Bearer ', '');
  if (!token) ctx.throw(401, 'no token');
  try {
    return verifyJwt(token);
  } catch (e) {
    ctx.throw(401, 'invalid token');
  }
}

// 优化的用户概览接口 - 使用复合索引和批量查询
router.get('/user/overview', async (ctx) => {
  try {
    const user = auth(ctx);
    const uid = user.uid;
    
    // 并行查询所有数据，利用复合索引
    const [
      userInfo,
      memberships,
      signups,
      systemUnread,
      topicUnread,
      invitationUnread
    ] = await Promise.all([
      // 用户基本信息
      User.findByPk(uid, { 
        attributes: ['id','username','nickname','role','avatar','signature','gender','birthdate'] 
      }),
      
      // 用户社团成员关系 - 使用 idx_club_member_user_status 索引
      ClubMember.findAll({
        where: { user_id: uid, status: 'approved' },
        include: [{ 
          model: Club, 
          attributes: ['id','name','description','cover'], 
          as: 'club' 
        }],
        order: [['id','DESC']]
      }),
      
      // 用户活动报名记录
      EventSignup.findAll({
        where: { user_id: uid },
        include: [{ 
          model: Event, 
          attributes: ['id','title','start_time','end_time','club_id'] 
        }],
        order: [['id','DESC']]
      }),
      
      // 系统消息未读数量 - 使用 idx_message_user_read 索引
      Message.count({
        where: { user_id: uid, type: 'system', is_read: false }
      }),
      
      // 主题消息未读数量
      Message.count({
        where: { user_id: uid, type: 'topic_reply', is_read: false }
      }),
      
      // 邀请消息未读数量
      Message.count({
        where: { user_id: uid, type: 'invitation', is_read: false }
      })
    ]);
    
    ctx.body = {
      success: true,
      user: userInfo,
      memberships,
      signups,
      unreadCounts: {
        system: systemUnread,
        topic: topicUnread,
        invitation: invitationUnread,
        total: systemUnread + topicUnread + invitationUnread
      }
    };
  } catch (error) {
    console.error('获取用户概览失败:', error);
    ctx.status = 500;
    ctx.body = { success: false, message: '获取用户概览失败' };
  }
});

// 优化的社团统计接口
router.get('/club/:id/stats', async (ctx) => {
  try {
    const clubId = ctx.params.id;
    
    // 并行查询社团统计数据
    const [
      memberCount,
      postCount,
      eventCount,
      recentPosts,
      upcomingEvents
    ] = await Promise.all([
      // 社团成员数 - 使用 idx_club_member_club_status 索引
      ClubMember.count({
        where: { club_id: clubId, status: 'approved' }
      }),
      
      // 活跃帖子数 - 使用 idx_post_club_status 索引
      Post.count({
        where: { club_id: clubId, status: 'active' }
      }),
      
      // 活动数量
      Event.count({
        where: { club_id: clubId }
      }),
      
      // 最近帖子 - 使用复合索引
      Post.findAll({
        where: { club_id: clubId, status: 'active' },
        include: [{
          model: User,
          attributes: ['id', 'username', 'nickname', 'avatar'],
          as: 'author'
        }],
        order: [['created_at', 'DESC']],
        limit: 5
      }),
      
      // 即将开始的活动 - 使用 idx_event_club_time 索引
      Event.findAll({
        where: { 
          club_id: clubId,
          start_time: { [require('sequelize').Op.gt]: new Date() }
        },
        order: [['start_time', 'ASC']],
        limit: 5
      })
    ]);
    
    ctx.body = {
      success: true,
      stats: {
        memberCount,
        postCount,
        eventCount
      },
      recentPosts,
      upcomingEvents
    };
  } catch (error) {
    console.error('获取社团统计失败:', error);
    ctx.status = 500;
    ctx.body = { success: false, message: '获取社团统计失败' };
  }
});

// 优化的活动列表接口 - 支持复合筛选
router.get('/events', async (ctx) => {
  try {
    const { status, club_id, user_id } = ctx.query;
    const user = ctx.headers.authorization ? auth(ctx) : null;
    
    // 构建查询条件
    const where = {};
    
    if (club_id) {
      where.club_id = club_id;
    }
    
    // 状态筛选
    if (status) {
      const now = new Date();
      switch (status) {
        case 'upcoming':
          where.start_time = { [require('sequelize').Op.gt]: now };
          break;
        case 'ongoing':
          where.start_time = { [require('sequelize').Op.lte]: now };
          where.end_time = { [require('sequelize').Op.gte]: now };
          break;
        case 'ended':
          where.end_time = { [require('sequelize').Op.lt]: now };
          break;
      }
    }
    
    // 查询活动列表 - 使用 idx_event_club_time 索引
    const events = await Event.findAll({
      where,
      include: [
        {
          model: Club,
          attributes: ['id', 'name', 'avatar']
        }
      ],
      order: [['start_time', 'ASC']]
    });
    
    // 如果提供了用户ID，批量查询报名状态
    let eventsWithSignupInfo = events;
    if (user && user_id) {
      const eventIds = events.map(event => event.id);
      const userSignups = await EventSignup.findAll({
        where: { 
          event_id: { [require('sequelize').Op.in]: eventIds },
          user_id: user_id 
        }
      });
      
      const signupMap = new Map();
      userSignups.forEach(signup => {
        signupMap.set(signup.event_id, true);
      });
      
      eventsWithSignupInfo = events.map(event => ({
        ...event.toJSON(),
        is_signed_up: signupMap.has(event.id)
      }));
    }
    
    ctx.body = {
      success: true,
      events: eventsWithSignupInfo
    };
  } catch (error) {
    console.error('获取活动列表失败:', error);
    ctx.status = 500;
    ctx.body = { success: false, message: '获取活动列表失败' };
  }
});

// 优化的消息列表接口
router.get('/messages', async (ctx) => {
  try {
    const user = auth(ctx);
    const { type, page = 1, limit = 20 } = ctx.query;
    
    const where = { user_id: user.uid };
    if (type) {
      where.type = type;
    }
    
    // 使用复合索引优化查询
    const { count, rows: messages } = await Message.findAndCountAll({
      where,
      order: [['created_at', 'DESC']],
      limit: parseInt(limit),
      offset: (parseInt(page) - 1) * parseInt(limit)
    });
    
    ctx.body = {
      success: true,
      messages,
      pagination: {
        total: count,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(count / parseInt(limit))
      }
    };
  } catch (error) {
    console.error('获取消息列表失败:', error);
    ctx.status = 500;
    ctx.body = { success: false, message: '获取消息列表失败' };
  }
});

module.exports = router;
