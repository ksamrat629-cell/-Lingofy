import { z } from 'zod';
import mongoose from 'mongoose';
import { SUPPORTED_LANGUAGE_CODES } from '../../config/languages.js';

const AVATAR_DATA_URI_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_AVATAR_LENGTH = 350_000; // ~250KB binary image encoded in base64

export const avatarUrlSchema = z
  .union([
    z.literal(null),
    z.literal(''),
    z
      .string()
      .trim()
      .max(MAX_AVATAR_LENGTH, 'Profile image payload is too large (max ~250KB)')
      .refine(
        (val) => {
          if (AVATAR_DATA_URI_REGEX.test(val)) return true;
          try {
            const parsed = new URL(val);
            return parsed.protocol === 'https:' || parsed.protocol === 'http:';
          } catch {
            return false;
          }
        },
        { message: 'Avatar must be a valid http(s) URL or PNG/JPEG/WebP image' }
      ),
  ])
  .transform((val) => (val === '' ? null : val));

export const updateProfileSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1, 'Display name cannot be empty')
      .max(60, 'Display name must be at most 60 characters')
      .optional(),
    bio: z.string().trim().max(160, 'Bio must be at most 160 characters').optional(),
    avatarUrl: avatarUrlSchema.optional(),
    preferredLanguage: z
      .enum(SUPPORTED_LANGUAGE_CODES, {
        errorMap: () => ({ message: 'Selected language is not supported' }),
      })
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one profile field must be provided',
  });

export const searchUsersQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(2, 'Enter at least 2 characters to search')
    .max(80, 'Search query is too long'),
  limit: z.coerce.number().int().min(1).max(30).default(15),
});

export const userIdParamsSchema = z.object({
  userId: z
    .string()
    .refine((id) => mongoose.Types.ObjectId.isValid(id), 'Invalid user ID'),
});
