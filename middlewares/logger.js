function koaLogger() {
  return async (ctx, next) => {
    const start = Date.now()
    
    try {
      await next()
    } finally {
      const duration = Date.now() - start
      const method = ctx.method
      const url = ctx.url
      const status = ctx.status
      
      console.log(`${method} ${url} ${status} - ${duration}ms`)
    }
  }
}

module.exports = { koaLogger }