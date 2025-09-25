const Koa = require('koa')
const http = require('http')
const Router = require('@koa/router')
const bodyParser = require('koa-bodyparser')
const cors = require('@koa/cors')

const { koaLogger } = require('./middlewares/logger')
const { errorHandler } = require('./middlewares/error')
const apiRoutes = require('./routes')
const config = require('./config')
const { initDatabaseConnection } = require('./models')

const app = new Koa()

// 中间件配置
app.use(cors())
app.use(bodyParser())
app.use(koaLogger())
app.use(errorHandler())

// 路由配置
const router = new Router({ prefix: '/api' })
router.use(apiRoutes.routes(), apiRoutes.allowedMethods())
app.use(router.routes()).use(router.allowedMethods())

const port = process.env.PORT || config.port || 3000

// 错误处理
app.on('error', (err, ctx) => {
  console.error('App error:', err)
})

async function bootstrap() {
  await initDatabaseConnection()
  
  const server = http.createServer(app.callback())
  
  // 初始化 WebSocket
  try {
    const { initWebsocket } = require('./realtime/ws')
    initWebsocket(server)
  } catch (e) {
    console.warn('WebSocket init failed:', e.message)
  }
  
  server.listen(port, () => {
    console.log(`Server listening on http://localhost:${port}`)
  })
}

if (require.main === module) {
  bootstrap().catch((err) => {
    console.error('Failed to start server:', err)
    process.exit(1)
  })
}

module.exports = app