import mongoose from 'mongoose';

const lastMessageSnapshotSchema = new mongoose.Schema(
  {
    messageId: { type: mongoose.Schema.Types.ObjectId, default: null },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    originalText: { type: String, default: '' },
    originalLanguage: { type: String, default: '' },
    translations: {
      type: Map,
      of: String,
      default: undefined,
    },
    messageType: {
      type: String,
      enum: ['text', 'voice', 'system'],
      default: 'text',
    },
    createdAt: { type: Date, default: null },
  },
  { _id: false }
);

const groupMetaSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, maxlength: 80 },
    avatarUrl: { type: String, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { _id: false }
);

const conversationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['direct', 'group'],
      default: 'direct',
    },
    // Sorted "<minUserId>_<maxUserId>" for 1-to-1 chats to prevent duplicate rooms
    directPairKey: {
      type: String,
      unique: true,
      sparse: true,
    },
    participantIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
    ],
    // Future-ready group metadata (not exposed in Phase 2)
    groupMeta: {
      type: groupMetaSchema,
      default: null,
    },
    lastMessage: {
      type: lastMessageSnapshotSchema,
      default: null,
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

conversationSchema.index({ participantIds: 1, lastMessageAt: -1 });

export const Conversation = mongoose.model('Conversation', conversationSchema);
