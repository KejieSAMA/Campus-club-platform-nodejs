## 校园社团综合平台 - 后端服务

基于 Koa + Sequelize + MySQL 的后端，提供用户、社团、活动、消息与 WebSocket 实时通知能力，支持微信小程序与 H5 端。

### 技术栈
- Koa, @koa/router, koa-bodyparser, @koa/cors
- Sequelize + MySQL2
- JWT 鉴权, bcrypt 密码哈希
- WebSocket (ws)

### 目录结构（核心）
```
server/
  app.js
  config/index.js
  middlewares/{error.js, logger.js}
  models/{index.js, user.js, club.js, clubMember.js, event.js, eventSignup.js, message.js}
  routes/{index.js, auth.js, club.js, event.js, message.js}
  utils/{jwt.js, password.js}
  realtime/ws.js
```

### 环境配置（必填）
在 `server` 目录创建 `.env`：
```
NODE_ENV=development
PORT=3000

JWT_SECRET=dev_secret_change_me

DB_DIALECT=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=campus_club
DB_USER=root
DB_PASS=你的数据库密码
```

初始化数据库（任选其一）：
```
CREATE DATABASE campus_club DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
-- 推荐使用专用用户：
-- CREATE USER 'club_user'@'%' IDENTIFIED BY 'StrongPassword!';
-- GRANT ALL PRIVILEGES ON campus_club.* TO 'club_user'@'%';
-- FLUSH PRIVILEGES;
```

### 安装与启动
```
npm install
npm run dev
```
服务默认启动在 `http://localhost:3000`，健康检查：`GET /api/health`

### 鉴权说明（JWT）
- 注册/登录返回 `token`
- 需要鉴权的接口在请求头携带：`Authorization: Bearer <token>`

### WebSocket 连接
- 地址：`ws://localhost:3000/ws?token=<JWT>`
- 事件：服务端推送 JSON，如：`{"type":"welcome","message":"connected"}`
- 业务通知：`type` 可能为 `club_apply_result`、`event_signup_result` 等

### API 一览（简要）

Auth（无需鉴权）
- `POST /api/auth/register` body: `{ username, password, nickname? }`
- `POST /api/auth/login` body: `{ username, password }`
- `GET /api/auth/profile` header: `Authorization`

Club（需鉴权）
- `POST /api/clubs` body: `{ name, description?, cover? }` 创建社团（自动成为 owner）
- `GET /api/clubs` 社团列表
- `POST /api/clubs/:id/apply` 申请加入社团
- `POST /api/clubs/:id/approve` body: `{ memberId, approve }` 管理员/owner 审批

Event（需鉴权）
- `POST /api/events` body: `{ club_id, title, start_time, end_time, content?, location?, cover? }` 管理员/owner 创建活动
- `GET /api/events/by-club/:clubId` 按社团查看活动
- `POST /api/events/:id/signup` 报名活动
- `POST /api/events/:id/approve` body: `{ signupId, approve }` 管理员/owner 审批报名

Message（需鉴权）
- `GET /api/messages` 当前用户的消息列表
- `POST /api/messages/read` body: `{ ids: number[] }` 批量标记已读

### 同步与建表
- 启动时自动 `sequelize.sync()` 创建/更新表结构

### 常见问题
- 连接数据库失败：确认 MySQL 已运行、账号密码正确、端口（3306）无冲突
- JWT 无效：确认请求头 `Authorization: Bearer <token>`


