import mongoose from 'mongoose';
import { SUPPORTED_LANGUAGE_CODES } from '../../config/languages.js';

const businessProfileSchema = new mongoose.Schema(
  {
    companyName: { type: String, trim: true, maxlength: 100 },
    category: { type: String, trim: true, maxlength: 60 },
    verified: { type: Boolean, default: false },
    autoReplyEnabled: { type: Boolean, default: false },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 30,
      match: /^[a-z0-9_]+$/,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60,
    },
    avatarUrl: {
      type: String,
      default: null,
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 160,
      default: '',
    },
    preferredLanguage: {
      type: String,
      required: true,
      enum: SUPPORTED_LANGUAGE_CODES,
      default: 'en',
    },
    // Future-ready account type & business profile (Phase 2+)
    accountType: {
      type: String,
      enum: ['personal', 'business'],
      default: 'personal',
    },
    businessProfile: {
      type: businessProfileSchema,
      default: null,
    },
    // Presence tracking for Socket.IO (Phase 3)
    isOnline: {
      type: Boolean,
      default: false,
    },
    activeSocketCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ displayName: 'text', username: 'text' });

export const User = mongoose.model('User', userSchema);
