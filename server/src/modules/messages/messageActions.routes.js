import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { messageLimiter } from '../../middlewares/rateLimiter.js';
import * as messageController from './message.controller.js';
import {
  messageIdParamsSchema,
  retryTranslationBodySchema,
} from './message.validation.js';

const router = Router();

router.use(requireAuth);

router.post(
  '/:messageId/retry-translation',
  messageLimiter,
  validate({ params: messageIdParamsSchema, body: retryTranslationBodySchema }),
  messageController.retryTranslation
);

export default router;
