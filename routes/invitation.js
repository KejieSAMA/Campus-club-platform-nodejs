const Router = require('@koa/router')
const { verifyJwt } = require('../utils/jwt')
const { User, Club, ClubMember, Invitation, Message } = require('../models')

const router = new Router({ prefix: '/invitation' })

function auth(ctx) {
  const auth = ctx.headers.authorization || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (!token) ctx.throw(401, 'no token')
  try { return verifyJwt(token) } catch { ctx.throw(401, 'invalid token') }
}

// 接口：GET /api/invitation/search（需鉴权）
// 功能：搜索用户（团长权限）
router.get('/search', async (ctx) => {
  const payload = auth(ctx)
  const { q, clubId } = ctx.query
  
  if (!q || !clubId) {
    ctx.throw(400, 'Search query and clubId are required')
  }
  
  // 检查是否为团长
  const membership = await ClubMember.findOne({
    where: { user_id: payload.uid, club_id: clubId, role: 'owner' }
  })
  
  if (!membership) {
    ctx.throw(403, 'Only club owners can search users')
  }
  
  // 搜索用户（排除已经是社团成员的用户）
  const existingMembers = await ClubMember.findAll({
    where: { club_id: clubId },
    attributes: ['user_id']
  })
  
  const existingMemberIds = existingMembers.map(m => m.user_id)
  
  const users = await User.findAll({
    where: {
      id: { [require('sequelize').Op.notIn]: existingMemberIds },
      [require('sequelize').Op.or]: [
        { username: { [require('sequelize').Op.like]: `%${q}%` } },
        { nickname: { [require('sequelize').Op.like]: `%${q}%` } }
      ]
    },
    attributes: ['id', 'username', 'nickname', 'avatar'],
    limit: 10
  })
  
  ctx.body = { success: true, users }
})

// 接口：POST /api/invitation/send（需鉴权）
// 功能：发送邀请
router.post('/send', async (ctx) => {
  const payload = auth(ctx)
  const { clubId, inviteeId, message } = ctx.request.body
  
  if (!clubId || !inviteeId) {
    ctx.throw(400, 'Club ID and invitee ID are required')
  }
  
  // 检查是否为团长
  const membership = await ClubMember.findOne({
    where: { user_id: payload.uid, club_id: clubId, role: 'owner' }
  })
  
  if (!membership) {
    ctx.throw(403, 'Only club owners can send invitations')
  }
  
  // 检查是否已经邀请过
  const existingInvitation = await Invitation.findOne({
    where: { club_id: clubId, invitee_id: inviteeId, status: 'pending' }
  })
  
  if (existingInvitation) {
    ctx.throw(400, 'Invitation already sent to this user')
  }
  
  // 创建邀请
  const invitation = await Invitation.create({
    club_id: clubId,
    inviter_id: payload.uid,
    invitee_id: inviteeId,
    message: message || ''
  })
  
  // 发送消息通知
  const club = await Club.findByPk(clubId)
  const inviter = await User.findByPk(payload.uid)
  
  await Message.create({
    user_id: inviteeId,
    type: 'invitation',
    title: '社团邀请',
    message: `${inviter.nickname || inviter.username} 邀请您加入社团 "${club.name}"`,
    data: JSON.stringify({
      invitationId: invitation.id,
      clubId: clubId,
      clubName: club.name,
      inviterName: inviter.nickname || inviter.username
    })
  })
  
  ctx.body = { success: true, message: '邀请发送成功' }
})

// 接口：GET /api/invitation/received（需鉴权）
// 功能：获取收到的邀请
router.get('/received', async (ctx) => {
  const payload = auth(ctx)
  const { page = 1, limit = 20 } = ctx.query
  
  const invitations = await Invitation.findAndCountAll({
    where: { invitee_id: payload.uid },
    include: [
      { model: Club, as: 'club', attributes: ['id', 'name', 'description'] },
      { model: User, as: 'inviter', attributes: ['id', 'username', 'nickname'] }
    ],
    order: [['created_at', 'DESC']],
    limit: parseInt(limit),
    offset: (parseInt(page) - 1) * parseInt(limit)
  })
  
  ctx.body = {
    success: true,
    invitations: invitations.rows,
    total: invitations.count,
    page: parseInt(page),
    limit: parseInt(limit)
  }
})

// 接口：POST /api/invitation/:id/respond（需鉴权）
// 功能：回应邀请（同意/拒绝）
router.post('/:id/respond', async (ctx) => {
  const payload = auth(ctx)
  const { id } = ctx.params
  const { action } = ctx.request.body // 'accept' or 'reject'
  
  if (!['accept', 'reject'].includes(action)) {
    ctx.throw(400, 'Invalid action')
  }
  
  const invitation = await Invitation.findOne({
    where: { id, invitee_id: payload.uid, status: 'pending' },
    include: [{ model: Club, as: 'club' }]
  })
  
  if (!invitation) {
    ctx.throw(404, 'Invitation not found')
  }
  
  if (action === 'accept') {
    // 同意邀请，加入社团
    await ClubMember.create({
      club_id: invitation.club_id,
      user_id: payload.uid,
      role: 'member',
      status: 'approved'
    })
    
    // 更新邀请状态
    await invitation.update({ status: 'accepted' })
    
    // 发送确认消息
    await Message.create({
      user_id: invitation.inviter_id,
      type: 'system',
      title: '邀请已接受',
      message: `${payload.nickname || payload.username} 已接受您的社团邀请`,
      data: JSON.stringify({
        clubId: invitation.club_id,
        clubName: invitation.club.name
      })
    })
    
    ctx.body = { success: true, message: '已成功加入社团' }
  } else {
    // 拒绝邀请
    await invitation.update({ status: 'rejected' })
    
    // 发送拒绝消息
    await Message.create({
      user_id: invitation.inviter_id,
      type: 'system',
      title: '邀请已拒绝',
      message: `${payload.nickname || payload.username} 拒绝了您的社团邀请`,
      data: JSON.stringify({
        clubId: invitation.club_id,
        clubName: invitation.club.name
      })
    })
    
    ctx.body = { success: true, message: '已拒绝邀请' }
  }
})

module.exports = router
