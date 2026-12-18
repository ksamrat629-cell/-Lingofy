import mongoose from 'mongoose';

const translationCacheSchema = new mongoose.Schema(
  {
    cacheKey: {
      type: String,
      required: true,
      unique: true,
    },
    sourceLang: {
      type: String,
      required: true,
    },
    targetLang: {
      type: String,
      required: true,
    },
    sourceText: {
      type: String,
      required: true,
    },
    translatedText: {
      type: String,
      required: true,
    },
    provider: {
      type: String,
      required: true,
    },
    hitCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

translationCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const TranslationCache = mongoose.model('TranslationCache', translationCacheSchema);
