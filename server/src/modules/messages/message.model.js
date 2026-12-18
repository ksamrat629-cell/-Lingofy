import mongoose from 'mongoose';

const translationEntrySchema = new mongoose.Schema(
  {
    text: { type: String, required: true },
    provider: { type: String, required: true },
    translatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const receiptEntrySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const mediaSchema = new mongoose.Schema(
  {
    audioUrl: { type: String },
    durationSec: { type: Number },
    mimeType: { type: String },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    clientMessageId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    messageType: {
      type: String,
      enum: ['text', 'voice', 'system'],
      default: 'text',
    },
    originalText: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    originalLanguage: {
      type: String,
      required: true,
      default: 'en',
    },
    languageSource: {
      type: String,
      enum: ['auto', 'manual', 'fallback'],
      default: 'fallback',
    },
    detectionConfidence: {
      type: Number,
      default: null,
    },
    translations: {
      type: Map,
      of: translationEntrySchema,
      default: () => new Map(),
    },
    translationStatus: {
      type: String,
      enum: ['pending', 'completed', 'not_needed', 'failed'],
      default: 'not_needed',
    },
    media: {
      type: mediaSchema,
      default: null,
    },
    messageStatus: {
      type: String,
      enum: ['sent', 'delivered', 'read'],
      default: 'sent',
    },
    deliveredTo: {
      type: [receiptEntrySchema],
      default: [],
    },
    readBy: {
      type: [receiptEntrySchema],
      default: [],
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

messageSchema.index({ conversationId: 1, createdAt: -1, _id: -1 });
messageSchema.index({ conversationId: 1, senderId: 1, clientMessageId: 1 }, { unique: true });
messageSchema.index({ conversationId: 1, messageStatus: 1 });

export const Message = mongoose.model('Message', messageSchema);
