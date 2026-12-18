import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

/**
 * Factory for consistent JSON-enveloped Express rate limiters.
 */
export function createRateLimiter({
  windowMs,
  max,
  code = 'RATE_LIMIT_EXCEEDED',
  message = 'Too many requests. Please try again later.',
  skipInTest = true,
  keyGenerator = undefined,
}) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => skipInTest && env.NODE_ENV === 'test',
    ...(keyGenerator ? { keyGenerator } : {}),
    message: {
      success: false,
      error: {
        code,
        message,
        details: [],
      },
    },
  });
}

export const apiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 240,
  message: 'Too many API requests. Please slow down.',
});

export const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many authentication attempts. Please try again later.',
});

export const messageLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  keyGenerator: (req) => req.user?.id || req.ip,
  message: 'Message rate limit exceeded. Please wait a moment.',
});
