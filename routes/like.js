const Router = require('@koa/router')
const { verifyJwt } = require('../utils/jwt')
const { Like, Post, User } = require('../models')

const router = new Router({ prefix: '/like' })
// 路由前缀：/api/like

// 中间件：鉴权
function auth(ctx) {
	const auth = ctx.headers.authorization || ''
	const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
	if (!token) ctx.throw(401, 'no token')
	try { return verifyJwt(token) } catch { ctx.throw(401, 'invalid token') }
}

// 接口：POST /api/like/:postId（需鉴权）
// 功能：点赞/取消点赞帖子
router.post('/:postId', async (ctx) => {
  const payload = auth(ctx)
  const userId = payload.uid
  const postId = parseInt(ctx.params.postId)
  
  if (isNaN(postId)) {
    ctx.throw(400, 'Invalid post ID')
  }
  
  // 检查帖子是否存在
  const post = await Post.findByPk(postId)
  if (!post) {
    ctx.throw(404, 'Post not found')
  }
  
  // 检查是否已经点赞
  const existingLike = await Like.findOne({
    where: { user_id: userId, post_id: postId }
  })
  
  if (existingLike) {
    // 取消点赞
    await existingLike.destroy()
    
    // 更新帖子的点赞数
    const likeCount = await Like.count({ where: { post_id: postId } })
    await post.update({ like_count: likeCount })
    
    ctx.body = { success: true, action: 'unliked', message: '已取消点赞', likeCount }
  } else {
    // 添加点赞
    await Like.create({
      user_id: userId,
      post_id: postId
    })
    
    // 更新帖子的点赞数
    const likeCount = await Like.count({ where: { post_id: postId } })
    await post.update({ like_count: likeCount })
    
    ctx.body = { success: true, action: 'liked', message: '已点赞', likeCount }
  }
})

// 接口：GET /api/like/:postId（需鉴权）
// 功能：检查帖子是否已点赞
router.get('/:postId', async (ctx) => {
  const payload = auth(ctx)
  const userId = payload.uid
  const postId = parseInt(ctx.params.postId)
  
  if (isNaN(postId)) {
    ctx.throw(400, 'Invalid post ID')
  }
  
  const like = await Like.findOne({
    where: { user_id: userId, post_id: postId }
  })
  
  // 获取帖子的总点赞数
  const likeCount = await Like.count({ where: { post_id: postId } })
  
  ctx.body = { 
    success: true, 
    isLiked: !!like,
    likeCount
  }
})

module.exports = router
