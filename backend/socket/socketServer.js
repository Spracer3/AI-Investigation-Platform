import { Server } from 'socket.io';

const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',')
  : ['http://localhost:5173', 'http://localhost:3000', 'http://localhost:5174', 'http://localhost:5175', 'http://localhost:5176'];

const HISTORY_LIMIT = 200;

// In-memory stores (sufficient for hackathon/prototype)
const caseMessages = new Map(); // caseId → Message[]
const casePresence = new Map(); // caseId → Map<userId, UserInfo>
const caseNotes = new Map(); // caseId → string (latest note text)

let _io = null;

export function getIO() {
  return _io;
}

function getHistory(caseId) {
  if (!caseMessages.has(caseId)) caseMessages.set(caseId, []);
  return caseMessages.get(caseId);
}

function addMessage(caseId, msg) {
  const history = getHistory(caseId);
  history.push(msg);
  if (history.length > HISTORY_LIMIT) history.shift();
  return msg;
}

function getPresence(caseId) {
  if (!casePresence.has(caseId)) casePresence.set(caseId, new Map());
  return casePresence.get(caseId);
}

const VALID_MSG_TYPES = ['TEXT', 'EVIDENCE_LINK', 'SYSTEM', 'AI_INSIGHT'];

function sanitize(str = '') {
  return String(str).slice(0, 4000).replace(/<[^>]*>/g, '');
}

export function attachSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: ALLOWED_ORIGINS,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 30000,
    pingInterval: 10000,
  });

  _io = io;

  io.on('connection', (socket) => {
    const { caseId, userId, userName } = socket.handshake.query;

    if (!caseId || !userId) {
      socket.disconnect(true);
      return;
    }

    const user = {
      id: sanitize(userId),
      name: sanitize(userName || 'Anonymous'),
    };

    const roomId = `case:${caseId}`;

    // ── JOIN ────────────────────────────────────────────────────
    socket.on('investigation:join', ({ caseId: cid, user: u }) => {
      socket.join(`case:${cid}`);

      const presence = getPresence(cid);
      presence.set(u.id, { ...u, socketId: socket.id, joinedAt: Date.now() });

      // Send history + presence + latest note to joining user only
      socket.emit('investigation:history', getHistory(cid));
      io.to(`case:${cid}`).emit('investigation:presence', [...presence.values()]);

      if (caseNotes.has(cid)) {
        socket.emit('notes:current', { content: caseNotes.get(cid) });
      }

      // System message
      const sysMsg = {
        id: `sys-${Date.now()}`,
        caseId: cid,
        type: 'SYSTEM',
        text: `${u.name} joined the investigation`,
        timestamp: Date.now(),
      };
      addMessage(cid, sysMsg);
      io.to(`case:${cid}`).emit('investigation:system', sysMsg);
    });

    // ── CHAT MESSAGE ────────────────────────────────────────────
    socket.on('investigation:message', (raw) => {
      if (!raw || !raw.caseId) {
        socket.emit('investigation:error', { message: 'Invalid message' });
        return;
      }

      const msg = {
        id: `${Date.now()}-${user.id}`,
        caseId: sanitize(raw.caseId),
        sender: user,
        text: sanitize(raw.text || ''),
        type: VALID_MSG_TYPES.includes(raw.type) ? raw.type : 'TEXT',
        evidenceId: raw.evidenceId ? sanitize(String(raw.evidenceId)) : null,
        timestamp: Date.now(),
      };

      addMessage(msg.caseId, msg);
      // Broadcast to room except sender (sender does optimistic add)
      socket.to(`case:${msg.caseId}`).emit('investigation:message', msg);
    });

    // ── COLLABORATIVE NOTES ─────────────────────────────────────
    // Simple last-write-wins sync (no Yjs server needed for prototype)
    socket.on('notes:get', ({ caseId: cid }) => {
      if (caseNotes.has(cid)) {
        socket.emit('notes:current', { content: caseNotes.get(cid) });
      }
    });

    socket.on('notes:update', ({ caseId: cid, content }) => {
      if (!cid || typeof content !== 'string') return;
      caseNotes.set(cid, content.slice(0, 50000));
      // Broadcast to everyone else in the room
      socket.to(`case:${cid}`).emit('notes:update', {
        content,
        updatedBy: user.name,
        timestamp: Date.now(),
      });
    });

    // ── LIVE EVIDENCE FEED ──────────────────────────────────────
    // Called from evidence routes after create/delete
    // (See Step 2 — evidence routes modification)
    socket.on('evidence:broadcast', ({ caseId: cid, action, evidence }) => {
      socket.to(`case:${cid}`).emit('evidence:update', { action, evidence });
    });

    // ── WEBRTC SIGNALING ────────────────────────────────────────
    // Relay SDP offers/answers and ICE candidates between peers
    // The server is a dumb relay — it never interprets SDP content

    socket.on('webrtc:offer', ({ caseId: cid, to, offer }) => {
      // Send offer to specific target socket
      socket.to(`case:${cid}`).emit('webrtc:offer', {
        from: user.id,
        fromName: user.name,
        offer,
      });
    });

    socket.on('webrtc:answer', ({ caseId: cid, to, answer }) => {
      socket.to(`case:${cid}`).emit('webrtc:answer', {
        from: user.id,
        answer,
      });
    });

    socket.on('webrtc:ice-candidate', ({ caseId: cid, candidate }) => {
      socket.to(`case:${cid}`).emit('webrtc:ice-candidate', {
        from: user.id,
        candidate,
      });
    });

    socket.on('webrtc:call-end', ({ caseId: cid }) => {
      socket.to(`case:${cid}`).emit('webrtc:call-end', { from: user.id });
    });

    // ── LEAVE + DISCONNECT ──────────────────────────────────────
    socket.on('investigation:leave', ({ caseId: cid, user: u }) => {
      handleLeave(cid, u, socket, io);
    });

    socket.on('disconnect', () => {
      for (const [cid, presence] of casePresence.entries()) {
        for (const [uid, info] of presence.entries()) {
          if (info.socketId === socket.id) {
            handleLeave(cid, { id: uid, name: info.name }, socket, io);
          }
        }
      }
    });
  });

  return io;
}

function handleLeave(caseId, user, socket, io) {
  const roomId = `case:${caseId}`;
  socket.leave(roomId);
  const presence = getPresence(caseId);
  presence.delete(user.id);
  io.to(roomId).emit('investigation:presence', [...presence.values()]);

  const sysMsg = {
    id: `sys-${Date.now()}`,
    caseId,
    type: 'SYSTEM',
    text: `${user.name} left the investigation`,
    timestamp: Date.now(),
  };
  addMessage(caseId, sysMsg);
  io.to(roomId).emit('investigation:system', sysMsg);
}
