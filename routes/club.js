const Router = require('@koa/router')
const { Club, ClubMember, User, Post, Reply, Message, Event } = require('../models')
const { verifyJwt } = require('../utils/jwt')
const { notifyUser } = require('../realtime/ws')

const router = new Router({ prefix: '/clubs' })

function auth(ctx) {
  const auth = ctx.headers.authorization || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  
  if (!token) {
    ctx.throw(401, 'no token')
  }
  
  try {
    return verifyJwt(token)
  } catch (e) {
    ctx.throw(401, 'invalid token')
  }
}

// 创建社团（仅管理员）
router.post('/', async (ctx) => {
  const user = auth(ctx)
  const { name, description, cover } = ctx.request.body || {}
  
  if (!name) {
    ctx.throw(400, 'name required')
  }
  
  const existed = await Club.findOne({ where: { name } })
  if (existed) {
    ctx.throw(409, 'club already exists')
  }
  
  const me = await User.findByPk(user.uid)
  if (!me) {
    ctx.throw(401, 'user not found')
  }
  
  if (me.role !== 'admin') {
    ctx.throw(403, 'only admin can create club')
  }
  
  const club = await Club.create({ 
    name, 
    description, 
    cover, 
    owner_id: user.uid, 
    status: 'approved' 
  })
  
  await ClubMember.create({ 
    club_id: club.id, 
    user_id: user.uid, 
    role: 'owner', 
    status: 'approved' 
  })
  
  ctx.body = { success: true, club }
})

// 获取社团列表
router.get('/', async (ctx) => {
  const list = await Club.findAll({ 
    where: { status: 'approved' }, 
    order: [['id', 'DESC']] 
  })
  
  ctx.body = { success: true, list }
})

// 申请创建社团
router.post('/apply', async (ctx) => {
  const user = auth(ctx)
  const { name, description, cover, reason } = ctx.request.body || {}
  
  if (!name) {
    ctx.throw(400, '社团名称不能为空')
  }
  
  const existed = await Club.findOne({ where: { name } })
  if (existed) {
    ctx.throw(409, '社团名称已存在')
  }
  
  const club = await Club.create({
    name,
    description,
    cover,
    owner_id: user.uid,
    status: 'pending',
    apply_reason: reason
  })
  
  await ClubMember.create({
    club_id: club.id,
    user_id: user.uid,
    role: 'owner',
    status: 'pending'
  })
  
  // 发送系统消息给所有管理员
  try {
    const admins = await User.findAll({ where: { role: 'admin' } })
    const applicant = await User.findByPk(user.uid, { 
      attributes: ['id', 'username', 'nickname'] 
    })
    
    for (const admin of admins) {
      await Message.create({
        user_id: admin.id,
        type: 'system',
        title: '新社团申请待审核',
        message: `${applicant.nickname || applicant.username} 申请创建社团 "${name}"，请及时审核。\n\n申请理由：${reason || '无'}`,
        data: JSON.stringify({
          type: 'club_application',
          clubId: club.id,
          applicantId: user.uid,
          applicantName: applicant.nickname || applicant.username,
          clubName: name,
          reason: reason
        })
      })
    }
  } catch (error) {
    console.error('发送管理员通知失败:', error)
  }
  
  ctx.body = { success: true, club }
})

// 检查用户社团成员身份
router.get('/:id/membership', async (ctx) => {
  const user = auth(ctx)
  const clubId = Number(ctx.params.id)
  
  const membership = await ClubMember.findOne({
    where: { user_id: user.uid, club_id: clubId }
  })
  
  ctx.body = { 
    success: true, 
    isMember: !!membership,
    role: membership ? membership.role : null,
    status: membership ? membership.status : null
  }
})

// 获取社团帖子列表
router.get('/:id/posts', async (ctx) => {
  const user = auth(ctx)
  const clubId = Number(ctx.params.id)
  
  const posts = await Post.findAll({
    where: { 
      club_id: clubId, 
      status: 'active'
    },
    include: [
      { 
        model: User, 
        as: 'author', 
        attributes: ['id', 'username', 'nickname'] 
      }
    ],
    order: [
      ['is_pinned', 'DESC'],
      ['created_at', 'DESC']
    ]
  })
  
  ctx.body = { success: true, posts }
})

// 发布新主题帖
router.post('/:id/posts', async (ctx) => {
  const user = auth(ctx)
  const clubId = Number(ctx.params.id)
  const { title, content } = ctx.request.body || {}
  
  if (!title || !content) {
    ctx.throw(400, 'title and content are required')
  }
  
  const membership = await ClubMember.findOne({
    where: { user_id: user.uid, club_id: clubId }
  })
  
  if (!membership) {
    ctx.throw(403, 'Only club members can create posts')
  }
  
  // 社团创建者（owner）可以发布主题帖，其他成员需要已审批状态
  if (membership.role !== 'owner' && membership.status !== 'approved') {
    ctx.throw(403, 'Only approved club members can create posts')
  }
  
  const post = await Post.create({
    title,
    content,
    club_id: clubId,
    author_id: user.uid
  })
  
  ctx.body = { success: true, post }
})

// 获取主题帖详情
router.get('/:id/posts/:postId', async (ctx) => {
  const user = auth(ctx)
  const clubId = Number(ctx.params.id)
  const postId = Number(ctx.params.postId)
  
  const post = await Post.findOne({
    where: { 
      id: postId, 
      club_id: clubId, 
      status: 'active'
    },
    attributes: [
      'id', 'title', 'content', 'club_id', 'author_id', 'status', 
      'is_pinned', 'is_banned', 'reply_count', 'view_count', 
      'created_at', 'updated_at'
    ],
    include: [
      { 
        model: User, 
        as: 'author', 
        attributes: ['id', 'username', 'nickname'] 
      }
    ]
  })
  
  if (!post) {
    ctx.throw(404, 'Post not found')
  }
  
  // 增加浏览数
  post.view_count = (post.view_count || 0) + 1
  await post.save()
  
  const club = await Club.findByPk(clubId, {
    include: [{ 
      model: User, 
      as: 'owner', 
      attributes: ['id', 'username', 'nickname'] 
    }]
  })
  
  ctx.body = { success: true, post, club }
})

// 递归获取回复树
async function getReplyTree(replyId, clubId) {
  const reply = await Reply.findByPk(replyId, {
    include: [
      { 
        model: User, 
        as: 'author', 
        attributes: ['id', 'username', 'nickname', 'role'] 
      }
    ]
  })
  
  if (!reply) return null
  
  const clubMember = await ClubMember.findOne({
    where: { 
      club_id: clubId, 
      user_id: reply.author_id
    }
  })
  
  const children = await Reply.findAll({
    where: { parent_id: replyId, status: 'active' },
    include: [
      { 
        model: User, 
        as: 'author', 
        attributes: ['id', 'username', 'nickname', 'role'] 
      }
    ],
    order: [['created_at', 'ASC']]
  })
  
  const childrenWithTree = await Promise.all(
    children.map(child => getReplyTree(child.id, clubId))
  )
  
  // 确定用户在社团中的角色
  let clubRole = '游客'
  if (clubMember) {
    // 社团创建者（owner）总是显示为团长，其他成员根据状态显示
    if (clubMember.role === 'owner') {
      clubRole = 'owner'
    } else if (clubMember.status === 'approved') {
      clubRole = clubMember.role
    } else {
      clubRole = '游客'
    }
  }

  return {
    ...reply.toJSON(),
    clubRole: clubRole,
    children: childrenWithTree.filter(child => child !== null)
  }
}

// 获取主题帖回复列表
router.get('/:id/posts/:postId/replies', async (ctx) => {
  const user = auth(ctx)
  const clubId = Number(ctx.params.id)
  const postId = Number(ctx.params.postId)
  
  const topLevelReplies = await Reply.findAll({
    where: { post_id: postId, parent_id: null, status: 'active' },
    include: [
      { 
        model: User, 
        as: 'author', 
        attributes: ['id', 'username', 'nickname', 'role'] 
      }
    ],
    order: [['created_at', 'ASC']]
  })
  
  const replies = await Promise.all(
    topLevelReplies.map(reply => getReplyTree(reply.id, clubId))
  )
  
  ctx.body = { success: true, replies }
})

// 发表回复
router.post('/:id/posts/:postId/replies', async (ctx) => {
  const user = auth(ctx)
  const clubId = Number(ctx.params.id)
  const postId = Number(ctx.params.postId)
  const { content, parentId } = ctx.request.body || {}
  
  if (!content || !content.trim()) {
    ctx.throw(400, 'content is required')
  }
  
  const post = await Post.findOne({
    where: { id: postId, club_id: clubId, status: 'active' }
  })
  
  if (!post) {
    ctx.throw(404, 'Post not found')
  }
  
  if (parentId) {
    const parentReply = await Reply.findOne({
      where: { id: parentId, post_id: postId, status: 'active' }
    })
    if (!parentReply) {
      ctx.throw(404, 'Parent reply not found')
    }
  }
  
  const reply = await Reply.create({
    content: content.trim(),
    post_id: postId,
    author_id: user.uid,
    parent_id: parentId || null
  })
  
  // 更新主题帖的回复数
  post.reply_count = (post.reply_count || 0) + 1
  await post.save()
  
  // 创建消息通知
  try {
    const replier = await User.findByPk(user.uid, {
      attributes: ['id', 'username', 'nickname']
    })
    
    if (parentId) {
      // 楼中楼回复 - 通知被回复的用户
      const parentReply = await Reply.findByPk(parentId, {
        include: [{ 
          model: User, 
          as: 'author', 
          attributes: ['id', 'username', 'nickname'] 
        }]
      })
      
      if (parentReply && parentReply.author_id !== user.uid) {
        await Message.create({
          user_id: parentReply.author_id,
          type: 'topic_reply',
          title: '您的回复被回复了',
          message: `${replier.nickname || replier.username} 回复了您在主题帖 "${post.title}" 中的回复`,
          data: JSON.stringify({
            postId: postId,
            clubId: clubId,
            replyId: reply.id,
            parentReplyId: parentId
          })
        })
      }
    } else {
      // 主题帖回复 - 通知发帖者
      if (post.author_id !== user.uid) {
        await Message.create({
          user_id: post.author_id,
          type: 'topic_reply',
          title: '您的主题帖有新回复',
          message: `${replier.nickname || replier.username} 回复了您的主题帖 "${post.title}"`,
          data: JSON.stringify({
            postId: postId,
            clubId: clubId,
            replyId: reply.id
          })
        })
      }
    }
  } catch (error) {
    console.error('创建消息通知失败:', error)
  }
  
  ctx.body = { success: true, reply }
})

// 获取社团详情
router.get('/:id', async (ctx) => {
  const club = await Club.findByPk(Number(ctx.params.id), {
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

// 申请加入社团
router.post('/:id/apply', async (ctx) => {
  const user = auth(ctx)
  const clubId = Number(ctx.params.id)
  
  const club = await Club.findByPk(clubId)
  if (!club) {
    ctx.throw(404, 'club not found')
  }
  
  const existed = await ClubMember.findOne({ 
    where: { club_id: clubId, user_id: user.uid } 
  })
  if (existed) {
    ctx.throw(409, 'already applied or member')
  }
  
  const rec = await ClubMember.create({ 
    club_id: clubId, 
    user_id: user.uid, 
    status: 'pending' 
  })
  
  ctx.body = { success: true, record: rec }
})

// 审批加入社团请求
router.post('/:id/approve', async (ctx) => {
  const user = auth(ctx)
  const clubId = Number(ctx.params.id)
  
  const rel = await ClubMember.findOne({ 
    where: { club_id: clubId, user_id: user.uid } 
  })
  
  if (!rel || (rel.role !== 'owner' && rel.role !== 'manager')) {
    ctx.throw(403, 'no permission')
  }
  
  const { memberId, approve } = ctx.request.body || {}
  const rec = await ClubMember.findByPk(memberId)
  
  if (!rec || rec.club_id !== clubId) {
    ctx.throw(404, 'record not found')
  }
  
  rec.status = approve ? 'approved' : 'rejected'
  await rec.save()
  
  notifyUser(rec.user_id, 'club_apply_result', 
    approve ? '加入社团已通过' : '加入社团被拒绝', 
    { clubId }
  )
  
  ctx.body = { success: true }
})

// 获取待审核社团申请列表（管理员）
router.get('/admin/pending', async (ctx) => {
  const user = auth(ctx)
  const me = await User.findByPk(user.uid)
  
  if (!me || me.role !== 'admin') {
    ctx.throw(403, 'admin only')
  }
  
  const list = await Club.findAll({ 
    where: { status: 'pending' }, 
    order: [['id', 'DESC']] 
  })
  
  ctx.body = { success: true, list }
})

// 审批社团申请（管理员）
router.post('/admin/review', async (ctx) => {
  const user = auth(ctx)
  const me = await User.findByPk(user.uid)
  
  if (!me || me.role !== 'admin') {
    ctx.throw(403, 'admin only')
  }
  
  const { clubId, approve } = ctx.request.body || {}
  const club = await Club.findByPk(Number(clubId))
  
  if (!club) {
    ctx.throw(404, 'club not found')
  }
  
  club.status = approve ? 'approved' : 'rejected'
  await club.save()
  
  ctx.body = { success: true }
})

// 获取社团活动列表
router.get('/:id/activities', async (ctx) => {
  try {
    const clubId = ctx.params.id
    
    const activities = await Event.findAll({
      where: { club_id: clubId },
      order: [['start_time', 'ASC']]
    })
    
    ctx.body = {
      success: true,
      activities: activities
    }
  } catch (error) {
    console.error('获取社团活动失败:', error)
    ctx.status = 500
    ctx.body = { success: false, message: '获取社团活动失败' }
  }
})

module.exports = router