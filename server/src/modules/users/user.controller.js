import { SUPPORTED_LANGUAGES } from '../../config/languages.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as userService from './user.service.js';

export function getSupportedLanguages(_req, res) {
  return sendSuccess(res, 200, { languages: SUPPORTED_LANGUAGES });
}

export const searchUsers = asyncHandler(async (req, res) => {
  const users = await userService.searchUsers({
    currentUserId: req.user.id,
    q: req.query.q,
    limit: req.query.limit,
  });

  return sendSuccess(res, 200, { users });
});

export const getUserProfile = asyncHandler(async (req, res) => {
  const user = await userService.getPublicUserById(req.params.userId);
  return sendSuccess(res, 200, { user });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await userService.updateMyProfile(req.user.id, req.body);
  return sendSuccess(res, 200, { user });
});
