const Router = require('@koa/router');
const { User, Message } = require('../models');
const { hashPassword, comparePassword } = require('../utils/password');
const { signJwt, verifyJwt } = require('../utils/jwt');

const router = new Router({ prefix: '/auth' });
// 路由前缀：/api/auth

// 接口：POST /api/auth/register
// 功能：用户注册，创建账号并返回JWT与基础资料
router.post('/register', async (ctx) => {
    const { username, password, nickname } = ctx.request.body || {};
    if (!username || !password) {
        ctx.throw(400, 'username and password are required');
    }
    const existed = await User.findOne({ where: { username } });
    if (existed) {
        ctx.throw(409, 'username already exists');
    }
    const hashed = await hashPassword(password);
    const user = await User.create({ username, password: hashed, nickname });
    
    // 发送欢迎消息
    try {
        await Message.create({
            user_id: user.id,
            type: 'system',
            title: '欢迎加入校园社团平台！',
            message: `欢迎您，${user.nickname || user.username}！感谢您加入我们的校园社团平台。在这里您可以：\n\n• 浏览和加入各种有趣的社团\n• 参与社团活动和讨论\n• 与其他同学交流互动\n• 发现更多校园生活乐趣\n\n祝您使用愉快！如有任何问题，请随时联系我们。`,
            data: JSON.stringify({
                type: 'welcome',
                userId: user.id,
                username: user.username
            })
        });
    } catch (error) {
        console.error('发送欢迎消息失败:', error);
        // 不影响注册流程，只记录错误
    }
    
    const token = signJwt({ uid: user.id, username: user.username, role: user.role });
    ctx.body = { success: true, token, user: { id: user.id, username: user.username, nickname: user.nickname, role: user.role } };
});

// 接口：POST /api/auth/login
// 功能：用户登录，校验用户名密码并返回JWT与基础资料
router.post('/login', async (ctx) => {
    const { username, password } = ctx.request.body || {};
    if (!username || !password) {
        ctx.throw(400, 'username and password are required');
    }
    const user = await User.findOne({ where: { username } });
    if (!user) {
        ctx.throw(401, 'invalid credentials');
    }

    // 检查用户是否被封禁
    if (user.status === 'banned') {
        ctx.throw(403, 'Account banned');
    }

    const isOk = await comparePassword(password, user.password);
    if (!isOk) {
        ctx.throw(401, 'invalid credentials');
    }
    const token = signJwt({ uid: user.id, username: user.username, role: user.role });
    ctx.body = { success: true, token, user: { id: user.id, username: user.username, nickname: user.nickname, role: user.role } };
});

// 中间件：鉴权，校验并解析Authorization中的JWT，放入ctx.state.user
function authMiddleware() {
    return async (ctx, next) => {
        const auth = ctx.headers.authorization || '';
        const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
        if (!token) {
            ctx.throw(401, 'no token');
        }
        try {
            const payload = verifyJwt(token);
            ctx.state.user = payload;
            await next();
        } catch (e) {
            ctx.throw(401, 'invalid token');
        }
    };
}

// 接口：GET /api/auth/profile（需鉴权）
// 功能：获取当前登录用户的个人资料
router.get('/profile', authMiddleware(), async (ctx) => {
    const { uid } = ctx.state.user;
    const user = await User.findByPk(uid, { attributes: ['id', 'username', 'nickname', 'role', 'avatar', 'signature', 'gender', 'birthdate'] });
    ctx.body = { success: true, user };
});

// 接口：POST /api/auth/change-password（需鉴权）
// 功能：修改当前登录用户的密码
router.post('/change-password', authMiddleware(), async (ctx) => {
    const { uid } = ctx.state.user;
    const { oldPassword, newPassword } = ctx.request.body || {};

    if (!oldPassword || !newPassword) {
        ctx.throw(400, 'oldPassword and newPassword are required');
    }

    const user = await User.findByPk(uid);
    if (!user) {
        ctx.throw(404, 'User not found');
    }

    const isOldPasswordValid = await comparePassword(oldPassword, user.password);
    if (!isOldPasswordValid) {
        ctx.throw(400, 'Invalid old password');
    }

    const hashedNewPassword = await hashPassword(newPassword);
    user.password = hashedNewPassword;
    await user.save();

    ctx.body = { success: true, message: 'Password changed successfully' };
});

module.exports = router;
