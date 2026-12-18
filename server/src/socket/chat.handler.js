import { ZodError } from 'zod';
import * as messageService from '../modules/messages/message.service.js';
import {
  conversationJoinSchema,
  messageDeliveredSocketSchema,
  messageReadSocketSchema,
  messageSendSocketSchema,
  typingSocketSchema,
} from './socket.validation.js';

function respondError(socket, ack, refEvent, err) {
  const code =
    err instanceof ZodError ? 'VALIDATION_ERROR' : err.code || 'SOCKET_ERROR';
  const message =
    err instanceof ZodError
      ? err.issues[0]?.message || 'Invalid socket payload'
      : err.message || 'Operation failed';

  if (typeof ack === 'function') {
    ack({ ok: false, error: { code, message } });
  } else {
    socket.emit('error:event', { code, message, refEvent });
  }
}

export function registerChatHandlers(io, socket) {
  const userId = socket.data.userId;
  const recentMessageTimestamps = [];
  const SOCKET_MSG_WINDOW_MS = 10_000;
  const SOCKET_MSG_MAX_PER_WINDOW = 30;

  function checkSocketMessageRateLimit() {
    const now = Date.now();
    while (
      recentMessageTimestamps.length > 0 &&
      now - recentMessageTimestamps[0] > SOCKET_MSG_WINDOW_MS
    ) {
      recentMessageTimestamps.shift();
    }
    if (recentMessageTimestamps.length >= SOCKET_MSG_MAX_PER_WINDOW) {
      return false;
    }
    recentMessageTimestamps.push(now);
    return true;
  }

  socket.on('conversation:join', async (rawPayload, ack) => {
    try {
      const { conversationId } = conversationJoinSchema.parse(rawPayload);
      await messageService.assertConversationMember(conversationId, userId);
      await socket.join(`conv:${conversationId}`);

      if (typeof ack === 'function') {
        ack({ ok: true, data: { conversationId } });
      }
    } catch (err) {
      respondError(socket, ack, 'conversation:join', err);
    }
  });

  socket.on('conversation:leave', async (rawPayload, ack) => {
    try {
      const { conversationId } = conversationJoinSchema.parse(rawPayload);
      await socket.leave(`conv:${conversationId}`);
      if (typeof ack === 'function') {
        ack({ ok: true });
      }
    } catch (err) {
      respondError(socket, ack, 'conversation:leave', err);
    }
  });

  socket.on('message:send', async (rawPayload, ack) => {
    try {
      if (!checkSocketMessageRateLimit()) {
        return respondError(socket, ack, 'message:send', {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'You are sending messages too quickly. Please wait a moment.',
        });
      }

      const payload = messageSendSocketSchema.parse(rawPayload);

      const result = await messageService.sendMessage({
        senderId: userId,
        conversationId: payload.conversationId,
        text: payload.text,
        clientMessageId: payload.clientMessageId,
        inputLanguage: payload.inputLanguage,
      });

      const senderView = messageService.serializeMessage(
        result.messageDoc,
        result.senderLanguage
      );

      if (!result.duplicate) {
        const recipientView = messageService.serializeMessage(
          result.messageDoc,
          result.recipientLanguage
        );

        // Emit to sender's personal room (syncs across sender's multiple tabs)
        io.to(`user:${userId}`).emit('message:new', {
          conversationId: payload.conversationId,
          message: senderView,
        });

        io.to(`user:${userId}`).emit('conversation:updated', {
          conversationId: payload.conversationId,
          lastMessage: {
            messageId: senderView.id,
            senderId: senderView.senderId,
            originalText: senderView.originalText,
            originalLanguage: senderView.originalLanguage,
            previewText: senderView.translatedText || senderView.originalText,
            createdAt: senderView.createdAt,
          },
          lastMessageAt: senderView.createdAt,
          incrementUnread: false,
        });

        if (result.recipientId) {
          io.to(`user:${result.recipientId}`).emit('message:new', {
            conversationId: payload.conversationId,
            message: recipientView,
          });

          io.to(`user:${result.recipientId}`).emit('conversation:updated', {
            conversationId: payload.conversationId,
            lastMessage: {
              messageId: recipientView.id,
              senderId: recipientView.senderId,
              originalText: recipientView.originalText,
              originalLanguage: recipientView.originalLanguage,
              previewText: recipientView.translatedText || recipientView.originalText,
              createdAt: recipientView.createdAt,
            },
            lastMessageAt: recipientView.createdAt,
            incrementUnread: true,
          });
        }
      }

      if (typeof ack === 'function') {
        ack({ ok: true, data: { message: senderView } });
      }
    } catch (err) {
      respondError(socket, ack, 'message:send', err);
    }
  });

  socket.on('message:delivered', async (rawPayload, ack) => {
    try {
      const { conversationId, messageId } =
        messageDeliveredSocketSchema.parse(rawPayload);

      const updated = await messageService.markMessageDelivered({
        userId,
        conversationId,
        messageId,
      });

      if (updated) {
        io.to(`user:${updated.senderId.toString()}`).emit('message:status', {
          conversationId,
          messageIds: [messageId],
          status: 'delivered',
          timestamp: updated.deliveredAt,
          byUserId: userId,
        });
      }

      if (typeof ack === 'function') {
        ack({ ok: true });
      }
    } catch (err) {
      respondError(socket, ack, 'message:delivered', err);
    }
  });

  socket.on('message:read', async (rawPayload, ack) => {
    try {
      const { conversationId, lastReadMessageId } =
        messageReadSocketSchema.parse(rawPayload);

      const result = await messageService.markConversationRead({
        userId,
        conversationId,
        lastReadMessageId,
      });

      if (result.messageIds.length > 0) {
        for (const senderId of result.senderIds) {
          io.to(`user:${senderId}`).emit('message:status', {
            conversationId,
            messageIds: result.messageIds,
            status: 'read',
            timestamp: result.readAt,
            byUserId: userId,
          });
        }
      }

      // Sync unread count reset across user's own tabs
      io.to(`user:${userId}`).emit('conversation:read_sync', {
        conversationId,
        readAt: result.readAt,
      });

      if (typeof ack === 'function') {
        ack({ ok: true, data: { markedCount: result.messageIds.length } });
      }
    } catch (err) {
      respondError(socket, ack, 'message:read', err);
    }
  });

  socket.on('typing:start', (rawPayload) => {
    try {
      const { conversationId } = typingSocketSchema.parse(rawPayload);
      const room = `conv:${conversationId}`;
      if (!socket.rooms.has(room)) return;

      socket.to(room).emit('typing:update', {
        conversationId,
        userId,
        isTyping: true,
      });
    } catch {
      // Ignore malformed typing bursts silently
    }
  });

  socket.on('typing:stop', (rawPayload) => {
    try {
      const { conversationId } = typingSocketSchema.parse(rawPayload);
      const room = `conv:${conversationId}`;
      if (!socket.rooms.has(room)) return;

      socket.to(room).emit('typing:update', {
        conversationId,
        userId,
        isTyping: false,
      });
    } catch {
      // Ignore malformed typing bursts silently
    }
  });
}
