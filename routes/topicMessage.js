const Router = require('@koa/router')
const { verifyJwt } = require('../utils/jwt')
const { Message, User, Post, Club } = require('../models')

const router = new Router({ prefix: '/topic-message' })

function auth(ctx) {
  const auth = ctx.headers.authorization || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (!token) ctx.throw(401, 'no token')
  try { return verifyJwt(token) } catch { ctx.throw(401, 'invalid token') }
}

// 接口：GET /api/topic-message/list（需鉴权）
// 功能：获取主题消息列表
router.get('/list', async (ctx) => {
  const payload = auth(ctx)
  const { page = 1, limit = 20 } = ctx.query
  
  const messages = await Message.findAndCountAll({
    where: { 
      user_id: payload.uid, 
      type: 'topic_reply' 
    },
    order: [['created_at', 'DESC']],
    limit: parseInt(limit),
    offset: (parseInt(page) - 1) * parseInt(limit)
  })
  
  ctx.body = {
    success: true,
    messages: messages.rows,
    total: messages.count,
    page: parseInt(page),
    limit: parseInt(limit)
  }
})

// 接口：POST /api/topic-message/:id/read（需鉴权）
// 功能：标记消息为已读
router.post('/:id/read', async (ctx) => {
  const payload = auth(ctx)
  const { id } = ctx.params
  
  const message = await Message.findOne({
    where: { id, user_id: payload.uid }
  })
  
  if (!message) {
    ctx.throw(404, 'Message not found')
  }
  
  await message.update({ is_read: true })
  
  ctx.body = { success: true, message: '消息已标记为已读' }
})

// 接口：POST /api/topic-message/read-all（需鉴权）
// 功能：标记所有主题消息为已读
router.post('/read-all', async (ctx) => {
  const payload = auth(ctx)
  
  await Message.update(
    { is_read: true },
    { 
      where: { 
        user_id: payload.uid, 
        type: 'topic_reply',
        is_read: false 
      } 
    }
  )
  
  ctx.body = { success: true, message: '所有主题消息已标记为已读' }
})

// 接口：GET /api/topic-message/unread-count（需鉴权）
// 功能：获取未读主题消息数量
router.get('/unread-count', async (ctx) => {
  const payload = auth(ctx)
  
  const count = await Message.count({
    where: { 
      user_id: payload.uid, 
      type: 'topic_reply',
      is_read: false 
    }
  })
  
  ctx.body = { success: true, count }
})

module.exports = router
