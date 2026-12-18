import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../modules/users/user.model.js';
import {
  handleUserConnected,
  handleUserDisconnected,
} from './presence.handler.js';
import { registerChatHandlers } from './chat.handler.js';

function extractSocketToken(socket) {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.trim();
  }

  const header = socket.handshake.headers?.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }

  return null;
}

export function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_ORIGINS,
      credentials: true,
    },
  });

  // Verify JWT during Socket.IO handshake before allowing any socket connection
  io.use(async (socket, next) => {
    try {
      const token = extractSocketToken(socket);
      if (!token) {
        return next(new Error('UNAUTHORIZED: Missing authentication token'));
      }

      const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
      const user = await User.findById(payload.sub).select('_id accountType').lean();
      if (!user) {
        return next(new Error('UNAUTHORIZED: User not found'));
      }

      socket.data.userId = user._id.toString();
      socket.data.accountType = user.accountType || 'personal';
      return next();
    } catch {
      return next(new Error('UNAUTHORIZED: Invalid or expired token'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.data.userId;
    await socket.join(`user:${userId}`);

    registerChatHandlers(io, socket);

    try {
      await handleUserConnected(io, socket);
    } catch (err) {
      console.error('[SocketPresenceConnectError]', err);
    }

    socket.on('disconnect', async () => {
      try {
        await handleUserDisconnected(io, socket);
      } catch (err) {
        console.error('[SocketPresenceDisconnectError]', err);
      }
    });
  });

  return io;
}
