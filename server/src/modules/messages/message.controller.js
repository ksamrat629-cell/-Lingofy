import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as messageService from './message.service.js';

export const listMessages = asyncHandler(async (req, res) => {
  const result = await messageService.listConversationMessages({
    userId: req.user.id,
    conversationId: req.params.conversationId,
    cursor: req.query.cursor,
    limit: req.query.limit,
  });

  return sendSuccess(res, 200, { messages: result.messages }, {
    hasMore: result.hasMore,
    nextCursor: result.nextCursor,
  });
});

export const sendMessageRest = asyncHandler(async (req, res) => {
  const result = await messageService.sendMessage({
    senderId: req.user.id,
    conversationId: req.params.conversationId,
    text: req.body.text,
    clientMessageId: req.body.clientMessageId,
    inputLanguage: req.body.inputLanguage,
  });

  const senderView = messageService.serializeMessage(
    result.messageDoc,
    result.senderLanguage
  );

  // If Socket.IO is attached and this is not an idempotent replay, broadcast live
  const io = req.app.get('io');
  if (io && !result.duplicate) {
    const recipientView = messageService.serializeMessage(
      result.messageDoc,
      result.recipientLanguage
    );

    io.to(`user:${req.user.id}`).emit('message:new', {
      conversationId: req.params.conversationId,
      message: senderView,
    });

    if (result.recipientId) {
      io.to(`user:${result.recipientId}`).emit('message:new', {
        conversationId: req.params.conversationId,
        message: recipientView,
      });
    }
  }

  return sendSuccess(res, result.duplicate ? 200 : 201, { message: senderView });
});

export const markConversationReadRest = asyncHandler(async (req, res) => {
  const result = await messageService.markConversationRead({
    userId: req.user.id,
    conversationId: req.params.conversationId,
    lastReadMessageId: req.body?.lastReadMessageId,
  });

  const io = req.app.get('io');
  if (io && result.messageIds.length > 0) {
    for (const senderId of result.senderIds) {
      io.to(`user:${senderId}`).emit('message:status', {
        conversationId: req.params.conversationId,
        messageIds: result.messageIds,
        status: 'read',
        timestamp: result.readAt,
        byUserId: req.user.id,
      });
    }
  }

  return sendSuccess(res, 200, {
    markedCount: result.messageIds.length,
    readAt: result.readAt,
  });
});

export const retryTranslation = asyncHandler(async (req, res) => {
  const result = await messageService.retryMessageTranslation({
    userId: req.user.id,
    messageId: req.params.messageId,
    targetLanguage: req.body?.targetLanguage,
  });

  const io = req.app.get('io');
  if (io) {
    io.to(`user:${req.user.id}`).emit('message:translation_updated', {
      conversationId: result.message.conversationId,
      message: result.message,
    });
  }

  return sendSuccess(res, 200, { message: result.message });
});
