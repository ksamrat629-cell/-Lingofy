import { env } from '../../config/env.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as authService from './auth.service.js';

export const REFRESH_COOKIE_NAME = 'lingofy_refresh_token';

function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production' || env.COOKIE_SAME_SITE === 'none',
    sameSite: env.COOKIE_SAME_SITE,
    path: '/api/v1/auth',
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  };
}

function extractRequestMeta(req) {
  return {
    userAgent: req.get('user-agent') || '',
    ipAddress: req.ip || '',
  };
}

export const register = asyncHandler(async (req, res) => {
  const result = await authService.registerUser(req.body, extractRequestMeta(req));

  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());

  return sendSuccess(res, 201, {
    user: result.user,
    accessToken: result.accessToken,
  });
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.loginUser(req.body, extractRequestMeta(req));

  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());

  return sendSuccess(res, 200, {
    user: result.user,
    accessToken: result.accessToken,
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  const result = await authService.refreshSession(rawRefreshToken, extractRequestMeta(req));

  res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions());

  return sendSuccess(res, 200, {
    user: result.user,
    accessToken: result.accessToken,
  });
});

export const logout = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  await authService.logoutSession(rawRefreshToken);

  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production' || env.COOKIE_SAME_SITE === 'none',
    sameSite: env.COOKIE_SAME_SITE,
    path: '/api/v1/auth',
  });

  return sendSuccess(res, 200, { message: 'Logged out successfully' });
});

export const me = asyncHandler(async (req, res) => {
  const user = await authService.getCurrentUser(req.user.id);
  return sendSuccess(res, 200, { user });
});
