import { Router } from 'express';
import { validate } from '../../middlewares/validate.middleware.js';
import { messageLimiter } from '../../middlewares/rateLimiter.js';
import { conversationIdParamsSchema } from '../conversations/conversation.validation.js';
import * as messageController from './message.controller.js';
import {
  listMessagesQuerySchema,
  markConversationReadBodySchema,
  sendMessageBodySchema,
} from './message.validation.js';

const router = Router({ mergeParams: true });

router.get(
  '/',
  validate({ params: conversationIdParamsSchema, query: listMessagesQuerySchema }),
  messageController.listMessages
);

router.post(
  '/',
  messageLimiter,
  validate({ params: conversationIdParamsSchema, body: sendMessageBodySchema }),
  messageController.sendMessageRest
);

router.post(
  '/read',
  validate({
    params: conversationIdParamsSchema,
    body: markConversationReadBodySchema,
  }),
  messageController.markConversationReadRest
);

export default router;
