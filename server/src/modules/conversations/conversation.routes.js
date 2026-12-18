import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import * as conversationController from './conversation.controller.js';
import {
  conversationIdParamsSchema,
  createDirectConversationSchema,
  listConversationsQuerySchema,
} from './conversation.validation.js';
import messageRoutes from '../messages/message.routes.js';
import { markConversationReadRest } from '../messages/message.controller.js';
import { markConversationReadBodySchema } from '../messages/message.validation.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/',
  validate({ query: listConversationsQuerySchema }),
  conversationController.listConversations
);

router.post(
  '/direct',
  validate({ body: createDirectConversationSchema }),
  conversationController.createDirectConversation
);

router.get(
  '/:conversationId',
  validate({ params: conversationIdParamsSchema }),
  conversationController.getConversation
);

router.post(
  '/:conversationId/read',
  validate({
    params: conversationIdParamsSchema,
    body: markConversationReadBodySchema,
  }),
  markConversationReadRest
);

router.use('/:conversationId/messages', messageRoutes);

export default router;
