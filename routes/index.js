const Router = require('@koa/router')
const authRoutes = require('./auth')
const clubRoutes = require('./club')
const eventRoutes = require('./event')
const messageRoutes = require('./message')
const userRoutes = require('./user')
const adminRoutes = require('./admin')
const favoriteRoutes = require('./favorite')
const likeRoutes = require('./like')
const clubAdminRoutes = require('./clubAdmin')
const invitationRoutes = require('./invitation')
const topicMessageRoutes = require('./topicMessage')
const optimizedRoutes = require('./optimized')

const router = new Router()

// 健康检查
router.get('/health', async (ctx) => {
  ctx.body = { success: true, message: 'OK' }
})

// 子路由挂载
router.use(authRoutes.routes(), authRoutes.allowedMethods())
router.use(clubRoutes.routes(), clubRoutes.allowedMethods())
router.use(eventRoutes.routes(), eventRoutes.allowedMethods())
router.use(messageRoutes.routes(), messageRoutes.allowedMethods())
router.use(userRoutes.routes(), userRoutes.allowedMethods())
router.use(adminRoutes.routes(), adminRoutes.allowedMethods())
router.use(favoriteRoutes.routes(), favoriteRoutes.allowedMethods())
router.use(likeRoutes.routes(), likeRoutes.allowedMethods())
router.use(clubAdminRoutes.routes(), clubAdminRoutes.allowedMethods())
router.use(invitationRoutes.routes(), invitationRoutes.allowedMethods())
router.use(topicMessageRoutes.routes(), topicMessageRoutes.allowedMethods())
router.use(optimizedRoutes.routes(), optimizedRoutes.allowedMethods())

module.exports = router