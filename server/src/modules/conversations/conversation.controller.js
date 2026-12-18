import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as conversationService from './conversation.service.js';

export const listConversations = asyncHandler(async (req, res) => {
  const conversations = await conversationService.listUserConversations(
    req.user.id,
    req.query.limit
  );
  return sendSuccess(res, 200, { conversations });
});

export const createDirectConversation = asyncHandler(async (req, res) => {
  const { conversation, created } =
    await conversationService.findOrCreateDirectConversation(
      req.user.id,
      req.body.recipientId
    );

  return sendSuccess(res, created ? 201 : 200, { conversation });
});

export const getConversation = asyncHandler(async (req, res) => {
  const conversation = await conversationService.getConversationForUser(
    req.user.id,
    req.params.conversationId
  );
  return sendSuccess(res, 200, { conversation });
});
