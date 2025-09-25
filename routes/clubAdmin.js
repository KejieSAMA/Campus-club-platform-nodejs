const Router = require('@koa/router')
const { verifyJwt } = require('../utils/jwt')
const { User, Club, ClubMember, Post, Reply, Event, EventSignup } = require('../models')

const router = new Router({ prefix: '/club-admin' })

function auth(ctx) {
  const auth = ctx.headers.authorization || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  
  if (!token) {
    ctx.throw(401, 'no token')
  }
  
  try {
    return verifyJwt(token)
  } catch {
    ctx.throw(401, 'invalid token')
  }
}

async function checkClubOwner(ctx, clubId) {
  const payload = auth(ctx)
  const userId = payload.uid
  
  const membership = await ClubMember.findOne({
    where: { user_id: userId, club_id: clubId, role: 'owner' }
  })
  
  if (!membership) {
    ctx.throw(403, 'Only club owners can access this feature')
  }
  
  return payload
}

// 获取社团信息
router.get('/:clubId/info', async (ctx) => {
  const payload = await checkClubOwner(ctx, ctx.params.clubId)
  const clubId = parseInt(ctx.params.clubId)
  
  const club = await Club.findByPk(clubId, {
    include: [{
      model: User,
      as: 'owner',
      attributes: ['id', 'username', 'nickname']
    }]
  })
  
  if (!club) {
    ctx.throw(404, 'Club not found')
  }
  
  ctx.body = { success: true, club }
})

// 更新社团信息
router.put('/:clubId/info', async (ctx) => {
  const payload = await checkClubOwner(ctx, ctx.params.clubId)
  const clubId = parseInt(ctx.params.clubId)
  const { name, description, cover } = ctx.request.body
  
  const club = await Club.findByPk(clubId)
  if (!club) {
    ctx.throw(404, 'Club not found')
  }
  
  await club.update({
    name: name || club.name,
    description: description || club.description,
    cover: cover || club.cover
  })
  
  ctx.body = { success: true, message: '社团信息更新成功' }
})

// 获取社团成员列表
router.get('/:clubId/members', async (ctx) => {
  const payload = await checkClubOwner(ctx, ctx.params.clubId)
  const clubId = parseInt(ctx.params.clubId)
  const { page = 1, limit = 20 } = ctx.query
  
  const members = await ClubMember.findAndCountAll({
    where: { club_id: clubId },
    include: [{
      model: User,
      as: 'user',
      attributes: ['id', 'username', 'nickname', 'avatar', 'role']
    }],
    order: [['joined_at', 'DESC']],
    limit: parseInt(limit),
    offset: (parseInt(page) - 1) * parseInt(limit)
  })
  
  ctx.body = {
    success: true,
    members: members.rows,
    total: members.count,
    page: parseInt(page),
    limit: parseInt(limit)
  }
})

// 修改成员角色
router.put('/:clubId/members/:userId/role', async (ctx) => {
  const payload = await checkClubOwner(ctx, ctx.params.clubId)
  const clubId = parseInt(ctx.params.clubId)
  const userId = parseInt(ctx.params.userId)
  const { role } = ctx.request.body
  
  if (!['member', 'admin'].includes(role)) {
    ctx.throw(400, 'Invalid role')
  }
  
  const membership = await ClubMember.findOne({
    where: { club_id: clubId, user_id: userId }
  })
  
  if (!membership) {
    ctx.throw(404, 'Member not found')
  }
  
  if (membership.role === 'owner') {
    ctx.throw(400, 'Cannot modify owner role')
  }
  
  await membership.update({ role })
  
  ctx.body = { success: true, message: '成员角色更新成功' }
})

// 移除成员
router.delete('/:clubId/members/:userId', async (ctx) => {
  const payload = await checkClubOwner(ctx, ctx.params.clubId)
  const clubId = parseInt(ctx.params.clubId)
  const userId = parseInt(ctx.params.userId)
  
  const membership = await ClubMember.findOne({
    where: { club_id: clubId, user_id: userId }
  })
  
  if (!membership) {
    ctx.throw(404, 'Member not found')
  }
  
  if (membership.role === 'owner') {
    ctx.throw(400, 'Cannot remove owner')
  }
  
  await membership.destroy()
  
  ctx.body = { success: true, message: '成员移除成功' }
})

// 获取社团帖子列表
router.get('/:clubId/posts', async (ctx) => {
  const payload = await checkClubOwner(ctx, ctx.params.clubId)
  const clubId = parseInt(ctx.params.clubId)
  const { page = 1, limit = 20 } = ctx.query
  
  const posts = await Post.findAndCountAll({
    where: { club_id: clubId },
    include: [{
      model: User,
      as: 'author',
      attributes: ['id', 'username', 'nickname']
    }],
    order: [['created_at', 'DESC']],
    limit: parseInt(limit),
    offset: (parseInt(page) - 1) * parseInt(limit)
  })
  
  ctx.body = {
    success: true,
    posts: posts.rows,
    total: posts.count,
    page: parseInt(page),
    limit: parseInt(limit)
  }
})

// 修改帖子状态
router.put('/:clubId/posts/:postId/status', async (ctx) => {
  const payload = await checkClubOwner(ctx, ctx.params.clubId)
  const clubId = parseInt(ctx.params.clubId)
  const postId = parseInt(ctx.params.postId)
  const { action } = ctx.request.body
  
  const validActions = ['delete', 'ban', 'unban', 'pin', 'unpin', 'restore']
  if (!validActions.includes(action)) {
    ctx.throw(400, 'Invalid action')
  }
  
  const post = await Post.findOne({
    where: { id: postId, club_id: clubId }
  })
  
  if (!post) {
    ctx.throw(404, 'Post not found')
  }
  
  let updateData = {}
  let message = ''
  
  switch (action) {
    case 'delete':
      updateData = { status: 'deleted' }
      message = '帖子删除成功'
      break
    case 'ban':
      updateData = { is_banned: true }
      message = '帖子封禁成功'
      break
    case 'unban':
      updateData = { is_banned: false }
      message = '帖子解封成功'
      break
    case 'pin':
      updateData = { is_pinned: true }
      message = '帖子置顶成功'
      break
    case 'unpin':
      updateData = { is_pinned: false }
      message = '帖子取消置顶成功'
      break
    case 'restore':
      updateData = { status: 'active', is_banned: false, is_pinned: false }
      message = '帖子恢复成功'
      break
  }
  
  await post.update(updateData)
  
  ctx.body = { success: true, message }
})

// 获取社团统计数据
router.get('/:clubId/stats', async (ctx) => {
  const payload = await checkClubOwner(ctx, ctx.params.clubId)
  const clubId = parseInt(ctx.params.clubId)
  
  const [memberCount, postCount, replyCount] = await Promise.all([
    ClubMember.count({
      where: { club_id: clubId, status: 'approved' }
    }),
    Post.count({
      where: { club_id: clubId, status: 'active' }
    }),
    Reply.count({
      where: { status: 'active' },
      include: [{
        model: Post,
        where: { club_id: clubId }
      }]
    })
  ])
  
  ctx.body = {
    success: true,
    stats: {
      memberCount,
      postCount,
      replyCount
    }
  }
})

// 获取社团活动列表
router.get('/:clubId/activities', async (ctx) => {
  try {
    const clubId = ctx.params.clubId
    await checkClubOwner(ctx, clubId)
    
    const activities = await Event.findAll({
      where: { club_id: clubId },
      order: [['start_time', 'ASC']]
    })
    
    const activitiesWithSignupCount = await Promise.all(
      activities.map(async (activity) => {
        const signupCount = await EventSignup.count({
          where: { event_id: activity.id }
        })
        
        return {
          ...activity.toJSON(),
          signup_count: signupCount
        }
      })
    )
    
    ctx.body = {
      success: true,
      activities: activitiesWithSignupCount
    }
  } catch (error) {
    console.error('获取社团活动失败:', error)
    ctx.status = 500
    ctx.body = { success: false, message: '获取社团活动失败' }
  }
})

// 创建社团活动
router.post('/:clubId/activities', async (ctx) => {
  try {
    const clubId = ctx.params.clubId
    await checkClubOwner(ctx, clubId)
    
    const { title, content, start_time, end_time, location } = ctx.request.body
    
    if (!title || !start_time || !end_time) {
      ctx.status = 400
      ctx.body = { success: false, message: '活动标题、开始时间和结束时间为必填项' }
      return
    }
    
    const startTime = new Date(start_time)
    const endTime = new Date(end_time)
    
    if (startTime >= endTime) {
      ctx.status = 400
      ctx.body = { success: false, message: '结束时间必须晚于开始时间' }
      return
    }
    
    const activity = await Event.create({
      club_id: clubId,
      title,
      content: content || '',
      start_time: startTime,
      end_time: endTime,
      location: location || ''
    })
    
    ctx.body = {
      success: true,
      activity: activity
    }
  } catch (error) {
    console.error('创建活动失败:', error)
    ctx.status = 500
    ctx.body = { success: false, message: '创建活动失败' }
  }
})

// 更新社团活动
router.put('/:clubId/activities/:activityId', async (ctx) => {
  try {
    const { clubId, activityId } = ctx.params
    await checkClubOwner(ctx, clubId)
    
    const { title, content, start_time, end_time, location } = ctx.request.body
    
    if (!title || !start_time || !end_time) {
      ctx.status = 400
      ctx.body = { success: false, message: '活动标题、开始时间和结束时间为必填项' }
      return
    }
    
    const activity = await Event.findOne({
      where: { id: activityId, club_id: clubId }
    })
    
    if (!activity) {
      ctx.status = 404
      ctx.body = { success: false, message: '活动不存在' }
      return
    }
    
    const startTime = new Date(start_time)
    const endTime = new Date(end_time)
    
    if (startTime >= endTime) {
      ctx.status = 400
      ctx.body = { success: false, message: '结束时间必须晚于开始时间' }
      return
    }
    
    await Event.update({
      title,
      content: content || '',
      start_time: startTime,
      end_time: endTime,
      location: location || ''
    }, {
      where: { id: activityId }
    })
    
    ctx.body = { success: true, message: '活动更新成功' }
  } catch (error) {
    console.error('更新活动失败:', error)
    ctx.status = 500
    ctx.body = { success: false, message: '更新活动失败' }
  }
})

// 删除社团活动
router.delete('/:clubId/activities/:activityId', async (ctx) => {
  try {
    const { clubId, activityId } = ctx.params
    await checkClubOwner(ctx, clubId)
    
    const activity = await Event.findOne({
      where: { id: activityId, club_id: clubId }
    })
    
    if (!activity) {
      ctx.status = 404
      ctx.body = { success: false, message: '活动不存在' }
      return
    }
    
    await Event.destroy({
      where: { id: activityId }
    })
    
    ctx.body = { success: true }
  } catch (error) {
    console.error('删除活动失败:', error)
    ctx.status = 500
    ctx.body = { success: false, message: '删除活动失败' }
  }
})

module.exports = router