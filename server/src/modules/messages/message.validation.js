import { z } from 'zod';
import mongoose from 'mongoose';
import { SUPPORTED_LANGUAGE_CODES } from '../../config/languages.js';

const objectIdSchema = z
  .string()
  .refine((id) => mongoose.Types.ObjectId.isValid(id), 'Invalid identifier');

export const listMessagesQuerySchema = z.object({
  cursor: objectIdSchema.optional(),
  limit: z.coerce.number().int().min(1).max(60).default(30),
});

export const sendMessageBodySchema = z.object({
  clientMessageId: z.string().trim().min(1).max(100).optional(),
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(4000, 'Message cannot exceed 4000 characters'),
  inputLanguage: z
    .union([z.literal('auto'), z.enum(SUPPORTED_LANGUAGE_CODES)])
    .optional()
    .default('auto'),
});

export const markConversationReadBodySchema = z.object({
  lastReadMessageId: objectIdSchema.optional(),
});

export const messageIdParamsSchema = z.object({
  messageId: objectIdSchema,
});

export const retryTranslationBodySchema = z
  .object({
    targetLanguage: z.enum(SUPPORTED_LANGUAGE_CODES).optional(),
  })
  .optional()
  .default({});
