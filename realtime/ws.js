const WebSocket = require('ws');
const { verifyJwt } = require('../utils/jwt');
const { Message } = require('../models');

const userIdToSockets = new Map();

function addConnection(userId, socket) {
  if (!userIdToSockets.has(userId)) userIdToSockets.set(userId, new Set());
  userIdToSockets.get(userId).add(socket);
}

function removeConnection(userId, socket) {
  const set = userIdToSockets.get(userId);
  if (!set) return;
  set.delete(socket);
  if (set.size === 0) userIdToSockets.delete(userId);
}

function broadcastToUsers(userIds, payload) {
  const data = JSON.stringify(payload);
  for (const uid of userIds) {
    const set = userIdToSockets.get(uid);
    if (!set) continue;
    for (const ws of set) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    }
  }
}

async function notifyUser(userId, type, message, extra = {}) {
  try {
    await Message.create({ user_id: userId, type, message, extra });
  } catch (e) {
    // swallow db error to not block realtime
  }
  broadcastToUsers([userId], { type, message, ...extra });
}

function initWebsocket(server) {
  const wss = new WebSocket.Server({ server, path: '/ws' });
  wss.on('connection', (ws, req) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const token = url.searchParams.get('token') || '';
    let uid = null;
    try {
      const payload = verifyJwt(token);
      uid = payload.uid;
    } catch (e) {
      ws.close(4001, 'invalid token');
      return;
    }
    addConnection(uid, ws);
    ws.on('close', () => removeConnection(uid, ws));
    ws.on('error', () => removeConnection(uid, ws));
    ws.send(JSON.stringify({ type: 'welcome', message: 'connected' }));
  });
  return wss;
}

module.exports = { initWebsocket, notifyUser };


