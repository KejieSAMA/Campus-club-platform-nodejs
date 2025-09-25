const Router = require('@koa/router');
const { Message } = require('../models');
const { verifyJwt } = require('../utils/jwt');

const router = new Router({ prefix: '/messages' });
// 路由前缀：/api/messages

function auth(ctx) {
  const auth = ctx.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) ctx.throw(401, 'no token');
  try {
    return verifyJwt(token);
  } catch (e) {
    ctx.throw(401, 'invalid token');
  }
}

// 接口：GET /api/messages（需鉴权）
// 功能：获取当前用户的消息列表（按时间倒序）
router.get('/', async (ctx) => {
  const user = auth(ctx);
  const list = await Message.findAll({ where: { user_id: user.uid }, order: [['id','DESC']] });
  ctx.body = { success: true, list };
});

// 接口：GET /api/messages/list（需鉴权）
// 功能：获取当前用户的消息列表，支持按类型筛选
router.get('/list', async (ctx) => {
  const user = auth(ctx);
  const { type } = ctx.query;
  
  let whereClause = { user_id: user.uid };
  if (type) {
    whereClause.type = type;
  }
  
  const messages = await Message.findAll({ 
    where: whereClause, 
    order: [['created_at','DESC']] 
  });
  
  ctx.body = { success: true, messages };
});

// 接口：POST /api/messages/read（需鉴权）
// 功能：批量将消息标记为已读，body: { ids: number[] }
router.post('/read', async (ctx) => {
  const user = auth(ctx);
  const { ids } = ctx.request.body || {};
  if (!Array.isArray(ids) || ids.length === 0) ctx.throw(400, 'ids required');
  await Message.update({ is_read: true }, { where: { id: ids, user_id: user.uid } });
  ctx.body = { success: true };
});

module.exports = router;
