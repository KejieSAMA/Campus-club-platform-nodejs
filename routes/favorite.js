const Router = require('@koa/router')
const { verifyJwt } = require('../utils/jwt')
const { Favorite, Post, Club, User } = require('../models')

const router = new Router({ prefix: '/favorite' })
// 路由前缀：/api/favorite

// 中间件：鉴权
function auth(ctx) {
	const auth = ctx.headers.authorization || ''
	const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
	if (!token) ctx.throw(401, 'no token')
	try { return verifyJwt(token) } catch { ctx.throw(401, 'invalid token') }
}

// 接口：POST /api/favorite/:postId（需鉴权）
// 功能：收藏/取消收藏帖子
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
  
  // 检查是否已经收藏
  const existingFavorite = await Favorite.findOne({
    where: { user_id: userId, post_id: postId }
  })
  
  if (existingFavorite) {
    // 取消收藏
    await existingFavorite.destroy()
    ctx.body = { success: true, action: 'unfavorited', message: '已取消收藏' }
  } else {
    // 添加收藏
    await Favorite.create({
      user_id: userId,
      post_id: postId
    })
    ctx.body = { success: true, action: 'favorited', message: '已收藏' }
  }
})

// 接口：GET /api/favorite/:postId（需鉴权）
// 功能：检查帖子是否已收藏
router.get('/:postId', async (ctx) => {
  const payload = auth(ctx)
  const userId = payload.uid
  const postId = parseInt(ctx.params.postId)
  
  if (isNaN(postId)) {
    ctx.throw(400, 'Invalid post ID')
  }
  
  const favorite = await Favorite.findOne({
    where: { user_id: userId, post_id: postId }
  })
  
  ctx.body = { 
    success: true, 
    isFavorited: !!favorite 
  }
})

// 接口：GET /api/favorite（需鉴权）
// 功能：获取用户收藏的帖子列表
router.get('/', async (ctx) => {
  const payload = auth(ctx)
  const userId = payload.uid
  const { page = 1, limit = 20 } = ctx.query
  
  // 先尝试简单的查询
  const favorites = await Favorite.findAll({
    where: { user_id: userId },
    include: [{
      model: Post,
      as: 'post',
      include: [
        {
          model: Club,
          as: 'club',
          attributes: ['id', 'name']
        },
        {
          model: User,
          as: 'author',
          attributes: ['id', 'username', 'nickname']
        }
      ]
    }],
    order: [['created_at', 'DESC']],
    limit: parseInt(limit),
    offset: (parseInt(page) - 1) * parseInt(limit)
  })
  
  // 如果club信息缺失，尝试手动补充
  for (let favorite of favorites) {
    if (favorite.post && !favorite.post.club) {
      // 手动查询club信息
      const club = await Club.findByPk(favorite.post.club_id)
      if (club) {
        favorite.post.club = club
      }
    }
  }
  
  // 获取总数
  const total = await Favorite.count({
    where: { user_id: userId }
  })
  
  ctx.body = {
    success: true,
    favorites: favorites,
    total: total,
    page: parseInt(page),
    limit: parseInt(limit)
  }
})

module.exports = router
