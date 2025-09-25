const Router = require('@koa/router')
const { verifyJwt } = require('../utils/jwt')
const { User, ClubMember, Club, EventSignup, Event, Message, Post, Reply, Invitation } = require('../models')

const router = new Router({ prefix: '/user' })
// 路由前缀：/api/user

// 中间件：鉴权
function auth(ctx) {
	const auth = ctx.headers.authorization || ''
	const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
	if (!token) ctx.throw(401, 'no token')
	try { return verifyJwt(token) } catch { ctx.throw(401, 'invalid token') }
}

// 接口：GET /api/user/overview（需鉴权）
// 功能：返回用户基本信息、加入社团（已通过）、活动报名记录、未读消息数
router.get('/overview', async (ctx) => {
	const payload = auth(ctx)
	const uid = payload.uid
  const user = await User.findByPk(uid, { attributes: ['id','username','nickname','role','avatar','signature','gender','birthdate'] })
	// 使用复合索引优化查询：user_id + status
	const memberships = await ClubMember.findAll({
		where: { user_id: uid, status: 'approved' },
		include: [{ model: Club, attributes: ['id','name','description','cover'], as: 'club' }],
		order: [['id','DESC']]
	})
	const signups = await EventSignup.findAll({
		where: { user_id: uid },
		include: [{ model: Event, attributes: ['id','title','start_time','end_time','club_id'] }],
		order: [['id','DESC']]
	})
	// 统计所有类型的未读消息数量
	const [systemUnread, topicUnread, invitationUnread] = await Promise.all([
		// 系统消息未读数量
		Message.count({ where: { user_id: uid, type: 'system', is_read: false } }),
		// 主题消息未读数量
		Message.count({ where: { user_id: uid, type: 'topic_reply', is_read: false } }),
		// 邀请消息未读数量（通过Invitation表统计）
		Invitation.count({ where: { invitee_id: uid, status: 'pending' } })
	])
	
	const unreadCount = systemUnread + topicUnread + invitationUnread
	ctx.body = { success: true, user, memberships, signups, unreadCount }
})

// 接口：PUT /api/user/profile（需鉴权）
// 功能：更新用户资料（nickname, signature, gender, birthdate, avatar）
router.put('/profile', async (ctx) => {
  const payload = auth(ctx)
  const uid = payload.uid
  const { nickname, signature, gender, birthdate, avatar } = ctx.request.body || {}
  const user = await User.findByPk(uid)
  if (!user) ctx.throw(404, 'user not found')
  if (nickname !== undefined) user.nickname = nickname
  if (signature !== undefined) user.signature = signature
  if (gender !== undefined) {
    const allowed = new Set(['male','female','other','unknown'])
    user.gender = allowed.has(gender) ? gender : 'unknown'
  }
  if (birthdate !== undefined) {
    // 接收 YYYY-MM-DD 或 空值，非法值写入 null，避免 Invalid date
    if (typeof birthdate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(birthdate)) {
      user.birthdate = birthdate
    } else if (!birthdate) {
      user.birthdate = null
    } else {
      user.birthdate = null
    }
  }
  if (avatar !== undefined) user.avatar = avatar
  await user.save()
  ctx.body = { success: true }
})

// 接口：GET /api/user/:id（需鉴权）
// 功能：获取他人用户信息、社团信息、帖子统计
router.get('/:id', async (ctx) => {
  const payload = auth(ctx)
  const targetUserId = parseInt(ctx.params.id)
  
  if (isNaN(targetUserId)) {
    ctx.throw(400, 'Invalid user ID')
  }
  
  // 获取用户基本信息
  const user = await User.findByPk(targetUserId, {
    attributes: ['id', 'username', 'nickname', 'role', 'signature', 'gender', 'birthdate', 'created_at']
  })
  
  if (!user) {
    ctx.throw(404, 'User not found')
  }
  
  // 获取用户加入的社团
  const userClubs = await ClubMember.findAll({
    where: { user_id: targetUserId, status: 'approved' },
    include: [{
      model: Club,
      attributes: ['id', 'name', 'description', 'cover'],
      as: 'club'
    }],
    order: [['joined_at', 'DESC']]
  })
  
  // 获取用户发布的帖子
  const userPosts = await Post.findAll({
    where: { author_id: targetUserId, status: 'active' },
    include: [{
      model: Club,
      as: 'club',
      attributes: ['id', 'name']
    }],
    attributes: ['id', 'title', 'content', 'club_id', 'author_id', 'created_at', 'updated_at', 'reply_count', 'view_count'],
    order: [['created_at', 'DESC']],
    limit: 10
  })
  
  // 统计信息
  const clubCount = await ClubMember.count({
    where: { user_id: targetUserId, status: 'approved' }
  })
  
  const postCount = await Post.count({
    where: { author_id: targetUserId, status: 'active' }
  })
  
  const replyCount = await Reply.count({
    where: { author_id: targetUserId, status: 'active' }
  })
  
  // 为每个社团添加用户角色信息
  const clubsWithRole = userClubs
    .filter(membership => membership.club) // 过滤掉没有关联club的membership
    .map(membership => ({
      ...membership.club.toJSON(),
      role: membership.role
    }))
  
  ctx.body = {
    success: true,
    user,
    clubs: clubsWithRole,
    posts: userPosts,
    stats: {
      clubCount,
      postCount,
      replyCount
    }
  }
})

// 接口：GET /api/user/:id/clubs（需鉴权）
// 功能：获取用户加入的社团列表
router.get('/:id/clubs', async (ctx) => {
  const payload = auth(ctx)
  const targetUserId = parseInt(ctx.params.id)
  
  if (isNaN(targetUserId)) {
    ctx.throw(400, 'Invalid user ID')
  }
  
  const userClubs = await ClubMember.findAll({
    where: { user_id: targetUserId, status: 'approved' },
    include: [{
      model: Club,
      attributes: ['id', 'name', 'description', 'cover'],
      as: 'club'
    }],
    order: [['joined_at', 'DESC']]
  })
  
  const clubsWithRole = userClubs
    .filter(membership => membership.club) // 过滤掉没有关联club的membership
    .map(membership => ({
      ...membership.club.toJSON(),
      role: membership.role
    }))
  
  ctx.body = {
    success: true,
    clubs: clubsWithRole
  }
})

// 接口：GET /api/user/:id/posts（需鉴权）
// 功能：获取用户发布的帖子列表
router.get('/:id/posts', async (ctx) => {
  const payload = auth(ctx)
  const targetUserId = parseInt(ctx.params.id)
  
  if (isNaN(targetUserId)) {
    ctx.throw(400, 'Invalid user ID')
  }
  
  const userPosts = await Post.findAll({
    where: { author_id: targetUserId, status: 'active' },
    include: [{
      model: Club,
      as: 'club',
      attributes: ['id', 'name']
    }],
    attributes: ['id', 'title', 'content', 'club_id', 'author_id', 'created_at', 'updated_at', 'reply_count', 'view_count'],
    order: [['created_at', 'DESC']],
    limit: 20
  })
  
  ctx.body = {
    success: true,
    posts: userPosts
  }
})

module.exports = router