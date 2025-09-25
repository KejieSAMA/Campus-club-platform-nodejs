const Router = require('@koa/router');
const { Op, fn, col, literal } = require('sequelize');
const { verifyJwt } = require('../utils/jwt');
const { User, Club, Event, EventSignup, ClubMember, Message, sequelize } = require('../models');

const router = new Router({ prefix: '/admin' });
// 路由前缀：/api/admin（管理员专用）

function authAdmin(ctx) {
  const auth = ctx.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) ctx.throw(401, 'no token');
  let payload;
  try { payload = verifyJwt(token); } catch { ctx.throw(401, 'invalid token'); }
  if (!payload || payload.role !== 'admin') ctx.throw(403, 'admin only');
  return payload;
}

// 仪表盘指标与趋势
router.get('/metrics', async (ctx) => {
  authAdmin(ctx);
  const now = new Date();
  const dayMs = 24 * 60 * 60 * 1000;
  const since7 = new Date(now.getTime() - 7 * dayMs);

  const [userCount, clubCount, eventCount, signupCount] = await Promise.all([
    User.count(),
    Club.count({ where: { status: 'approved' } }),
    Event.count(),
    EventSignup.count()
  ]);

  // 简化：过去7天的新增用户、社团、活动数量（按日期分组）
  async function dailyCount(model, where = {}) {
    const rows = await model.findAll({
      where: { ...where, created_at: { [Op.gte]: since7 } },
      attributes: [
        [fn('DATE', col('created_at')), 'd'],
        [fn('COUNT', literal('*')), 'c']
      ],
      group: [literal('DATE(created_at)')],
      order: [[literal('DATE(created_at)'), 'ASC']]
    });
    return rows.map(r => ({ d: r.get('d'), c: Number(r.get('c')) }));
  }

  const [usersDaily, clubsDaily, eventsDaily] = await Promise.all([
    dailyCount(User),
    dailyCount(Club, {}),
    dailyCount(Event)
  ]);

  // 关键指标（示例）：日活=当天访问用户数（简化为当天有消息/报名/成员动作的用户数）；活动参与率=报名数/活动数
  const today = new Date();
  const dayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const [activeUsers] = await Promise.all([
    sequelize.query(
      `SELECT COUNT(DISTINCT uid) as n FROM (
        SELECT user_id AS uid, created_at FROM event_signups WHERE created_at >= :s
        UNION ALL
        SELECT user_id AS uid, created_at FROM club_members WHERE created_at >= :s
        UNION ALL
        SELECT user_id AS uid, created_at FROM messages WHERE created_at >= :s
      ) t`,
      { type: sequelize.QueryTypes.SELECT, replacements: { s: dayStart } }
    )
  ]);
  const dau = Number(activeUsers?.n || 0);
  const participation = eventCount ? Number((signupCount / eventCount).toFixed(2)) : 0;

  // 新增申请数（社团pending + 报名pending）
  const [clubApply, signupApply] = await Promise.all([
    Club.count({ where: { status: 'pending' } }),
    EventSignup.count({ where: { status: 'pending' } })
  ]);

  ctx.body = {
    success: true,
    kpis: {
      userCount,
      clubCount,
      eventCount,
      signupCount,
      dau,
      newApplies: clubApply + signupApply,
      participation
    },
    trends: { usersDaily, clubsDaily, eventsDaily }
  };
});

// 用户列表与检索
router.get('/users', async (ctx) => {
  authAdmin(ctx);
  const { q = '', page = 1, pageSize = 20 } = ctx.query;
  const where = q
    ? {
      [Op.or]: [
        { username: { [Op.like]: `%${q}%` } },
        { nickname: { [Op.like]: `%${q}%` } }
      ]
    }
    : {};
  const offset = (Number(page) - 1) * Number(pageSize);
  const { rows, count } = await User.findAndCountAll({ where, offset, limit: Number(pageSize), order: [['id', 'DESC']], attributes: ['id', 'username', 'nickname', 'role', 'gender', 'birthdate', 'status', 'bannedAt', 'banReason', 'created_at'] });
  ctx.body = { success: true, list: rows, total: count };
});

// 修改用户角色
router.post('/users/role', async (ctx) => {
  authAdmin(ctx);
  const { userId, role } = ctx.request.body || {};
  if (!['student', 'teacher'].includes(role)) ctx.throw(400, 'invalid role');
  const u = await User.findByPk(Number(userId));
  if (!u) ctx.throw(404, 'user not found');
  u.role = role;
  await u.save();
  ctx.body = { success: true };
});

// 封禁/解封用户
router.post('/users/ban', async (ctx) => {
  authAdmin(ctx);
  const { userId, action, reason } = ctx.request.body || {};
  if (!['ban', 'unban'].includes(action)) ctx.throw(400, 'invalid action');
  const u = await User.findByPk(Number(userId));
  if (!u) ctx.throw(404, 'user not found');

  if (action === 'ban') {
    u.status = 'banned';
    u.bannedAt = new Date();
    u.banReason = reason || '违反平台规定';
  } else {
    u.status = 'active';
    u.bannedAt = null;
    u.banReason = null;
  }

  await u.save();
  ctx.body = { success: true };
});

// 社团封禁/解封
router.post('/clubs/ban', async (ctx) => {
  authAdmin(ctx);
  const { clubId, action, reason } = ctx.request.body || {};
  if (!['ban', 'unban'].includes(action)) ctx.throw(400, 'invalid action');
  const club = await Club.findByPk(Number(clubId));
  if (!club) ctx.throw(404, 'club not found');

  if (action === 'ban') {
    club.status = 'banned';
    club.bannedAt = new Date();
    club.banReason = reason || '违反平台规定';
  } else {
    club.status = 'approved';
    club.bannedAt = null;
    club.banReason = null;
  }

  await club.save();
  ctx.body = { success: true };
});

// 社团信息编辑
router.put('/clubs/:id', async (ctx) => {
  authAdmin(ctx);
  const club = await Club.findByPk(Number(ctx.params.id));
  if (!club) ctx.throw(404, 'club not found');
  const { name, description, cover } = ctx.request.body || {};
  if (name !== undefined) club.name = name;
  if (description !== undefined) club.description = description;
  if (cover !== undefined) club.cover = cover;
  await club.save();
  ctx.body = { success: true };
});

// 获取社团详情（管理员）
router.get('/clubs/:id', async (ctx) => {
  authAdmin(ctx);
  const club = await Club.findByPk(Number(ctx.params.id), {
    include: [{ model: User, as: 'owner', attributes: ['id', 'username', 'nickname'] }]
  });
  if (!club) ctx.throw(404, 'club not found');
  ctx.body = { success: true, club };
});

// 重置用户密码（管理员）
router.post('/users/reset-password', async (ctx) => {
  authAdmin(ctx);
  const { userId } = ctx.request.body || {};
  if (!userId) ctx.throw(400, 'userId is required');

  const user = await User.findByPk(Number(userId));
  if (!user) ctx.throw(404, 'user not found');

  const { hashPassword } = require('../utils/password');
  const hashedPassword = await hashPassword('sc@123456');
  user.password = hashedPassword;
  await user.save();

  ctx.body = { success: true, message: 'Password reset successfully' };
});

// 获取待审核的社团申请列表
router.get('/club-applications', async (ctx) => {
  authAdmin(ctx);
  const applications = await Club.findAll({
    where: { status: 'pending' },
    include: [{ model: User, as: 'owner', attributes: ['id', 'username', 'nickname'] }],
    order: [['created_at', 'DESC']]
  });
  ctx.body = { success: true, applications };
});

// 审批社团申请
router.post('/club-applications/:id/approve', async (ctx) => {
  authAdmin(ctx);
  const clubId = Number(ctx.params.id);
  const { action, reason } = ctx.request.body || {}; // action: 'approve' or 'reject'
  
  if (!['approve', 'reject'].includes(action)) {
    ctx.throw(400, 'Invalid action');
  }
  
  const club = await Club.findByPk(clubId, {
    include: [{ model: User, as: 'owner', attributes: ['id', 'username', 'nickname'] }]
  });
  
  if (!club) {
    ctx.throw(404, 'Club application not found');
  }
  
  if (club.status !== 'pending') {
    ctx.throw(400, 'Application already processed');
  }
  
  // 更新社团状态
  club.status = action === 'approve' ? 'approved' : 'rejected';
  await club.save();
  
  // 更新社团成员状态
  const membership = await ClubMember.findOne({
    where: { club_id: clubId, user_id: club.owner_id }
  });
  
  if (membership) {
    membership.status = action === 'approve' ? 'approved' : 'rejected';
    if (action === 'approve') {
      membership.role = 'owner'; // 审批通过后设置为团长
    }
    await membership.save();
  }
  
  // 发送系统消息给申请者
  try {
    const adminUser = authAdmin(ctx); // 重新获取管理员信息
    const admin = await User.findByPk(adminUser.uid, { attributes: ['id', 'username', 'nickname'] });
    const applicant = club.owner;
    
    await Message.create({
      user_id: applicant.id,
      type: 'system',
      title: action === 'approve' ? '社团申请已通过' : '社团申请被拒绝',
      message: action === 'approve' 
        ? `恭喜！您申请的社团 "${club.name}" 已通过审核，现在可以开始运营您的社团了！`
        : `很抱歉，您申请的社团 "${club.name}" 未通过审核。${reason ? `\n\n拒绝原因：${reason}` : ''}`,
      data: JSON.stringify({
        type: 'club_application_result',
        clubId: clubId,
        clubName: club.name,
        action: action,
        reason: reason,
        adminName: admin.nickname || admin.username
      })
    });
  } catch (error) {
    console.error('发送审批结果通知失败:', error);
    // 不影响审批流程，只记录错误
  }
  
  ctx.body = { success: true, message: `社团申请已${action === 'approve' ? '通过' : '拒绝'}` };
});

module.exports = router;


