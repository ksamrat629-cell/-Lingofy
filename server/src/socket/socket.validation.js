import { z } from 'zod';
import mongoose from 'mongoose';
import { SUPPORTED_LANGUAGE_CODES } from '../config/languages.js';

const objectIdSchema = z
  .string()
  .refine((id) => mongoose.Types.ObjectId.isValid(id), 'Invalid identifier');

export const conversationJoinSchema = z.object({
  conversationId: objectIdSchema,
});

export const messageSendSocketSchema = z.object({
  conversationId: objectIdSchema,
  clientMessageId: z.string().trim().min(1).max(100),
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

export const messageDeliveredSocketSchema = z.object({
  conversationId: objectIdSchema,
  messageId: objectIdSchema,
});

export const messageReadSocketSchema = z.object({
  conversationId: objectIdSchema,
  lastReadMessageId: objectIdSchema.optional(),
});

export const typingSocketSchema = z.object({
  conversationId: objectIdSchema,
});
