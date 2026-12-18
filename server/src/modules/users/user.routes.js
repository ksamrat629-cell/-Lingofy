import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import * as userController from './user.controller.js';
import {
  searchUsersQuerySchema,
  updateProfileSchema,
  userIdParamsSchema,
} from './user.validation.js';

const router = Router();

router.get('/languages', userController.getSupportedLanguages);

router.get(
  '/search',
  requireAuth,
  validate({ query: searchUsersQuerySchema }),
  userController.searchUsers
);

router.patch(
  '/me',
  requireAuth,
  validate({ body: updateProfileSchema }),
  userController.updateProfile
);

router.get(
  '/:userId',
  requireAuth,
  validate({ params: userIdParamsSchema }),
  userController.getUserProfile
);

export default router;
