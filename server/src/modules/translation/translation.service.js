import crypto from 'node:crypto';
import { SUPPORTED_LANGUAGE_CODES } from '../../config/languages.js';
import { TranslationCache } from './translationCache.model.js';
import { createTranslationProvider } from './providers/index.js';

const DETECTION_CONFIDENCE_THRESHOLD = 0.7;
const CACHE_TTL_DAYS = 30;

let activeProvider = createTranslationProvider();

export function setTranslationProvider(provider) {
  activeProvider = provider;
}

export function resetTranslationProvider() {
  activeProvider = createTranslationProvider();
}

export function getTranslationProvider() {
  return activeProvider;
}

function normalizeLanguageCode(rawCode) {
  if (!rawCode || typeof rawCode !== 'string') return null;
  const base = rawCode.trim().toLowerCase().split(/[-_]/)[0];
  return SUPPORTED_LANGUAGE_CODES.includes(base) ? base : null;
}

function buildCacheKey(providerName, sourceLang, targetLang, text) {
  return crypto
    .createHash('sha256')
    .update(`${providerName}:${sourceLang}:${targetLang}:${text.trim()}`)
    .digest('hex');
}

/**
 * Resolves the message's source language:
 * 1. Manual override if inputLanguage != 'auto'
 * 2. Automatic language detection via active provider
 * 3. Fallback to sender's preferredLanguage when detection is uncertain or fails
 */
export async function resolveSourceLanguage({
  text,
  inputLanguage = 'auto',
  senderPreferredLanguage = 'en',
}) {
  if (inputLanguage && inputLanguage !== 'auto') {
    const normalized = normalizeLanguageCode(inputLanguage);

    if (!normalized) {
      throw new Error(`Unsupported input language: ${inputLanguage}`);
    }

    return {
      originalLanguage: normalized,
      languageSource: 'manual',
      detectionConfidence: null,
    };
}

  try {
    const detected = await activeProvider.detectLanguage(text);
    const normalized = normalizeLanguageCode(detected?.language);
    const confidence = typeof detected?.confidence === 'number' ? detected.confidence : 0;

    if (normalized && confidence >= DETECTION_CONFIDENCE_THRESHOLD) {
      return {
        originalLanguage: normalized,
        languageSource: 'auto',
        detectionConfidence: confidence,
      };
    }

    return {
      originalLanguage: senderPreferredLanguage,
      languageSource: 'fallback',
      detectionConfidence: confidence,
    };
  } catch (err) {
    console.warn('[TranslationDetectFallback]', err.message);
    return {
      originalLanguage: senderPreferredLanguage,
      languageSource: 'fallback',
      detectionConfidence: null,
    };
  }
}

/**
 * Translates text into targetLang using MongoDB TranslationCache first,
 * falling back to the active TranslationProvider and degrading gracefully on failure.
 */
export async function translateForTarget({ text, sourceLang, targetLang }) {
  if (!targetLang || sourceLang === targetLang) {
    return {
      translationStatus: 'not_needed',
      translatedText: null,
      provider: activeProvider.name,
      cached: false,
    };
  }

  const trimmed = text.trim();
  const cacheKey = buildCacheKey(activeProvider.name, sourceLang, targetLang, trimmed);

  try {
    const cached = await TranslationCache.findOne({ cacheKey }).lean();
    if (cached) {
      TranslationCache.updateOne({ _id: cached._id }, { $inc: { hitCount: 1 } }).catch(() => {});
      return {
        translationStatus: 'completed',
        translatedText: cached.translatedText,
        provider: cached.provider,
        cached: true,
      };
    }
  } catch (cacheReadErr) {
    console.warn('[TranslationCacheReadError]', cacheReadErr.message);
  }

  try {
    const result = await activeProvider.translateText({
      text: trimmed,
      sourceLang,
      targetLang,
    });
    if (!result?.translatedText) {
  throw new Error('Translation provider returned empty translation');
}

    const expiresAt = new Date(Date.now() + CACHE_TTL_DAYS * 24 * 60 * 60 * 1000);
    try {
      await TranslationCache.updateOne(
        { cacheKey },
        {
          $setOnInsert: {
            cacheKey,
            sourceLang,
            targetLang,
            sourceText: trimmed,
            translatedText: result.translatedText,
            provider: result.provider || activeProvider.name,
            expiresAt,
          },
        },
        { upsert: true }
      );
    } catch (cacheWriteErr) {
      console.warn('[TranslationCacheWriteError]', cacheWriteErr.message);
    }

    return {
      translationStatus: 'completed',
      translatedText: result.translatedText,
      provider: result.provider || activeProvider.name,
      cached: false,
    };
  } catch (err) {
    console.warn('[TranslationProviderError]', err.message);
    return {
      translationStatus: 'failed',
      translatedText: null,
      provider: activeProvider.name,
      cached: false,
      error: err.message,
    };
  }
}
