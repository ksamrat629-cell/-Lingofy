import { BaseTranslationProvider } from './base.provider.js';

const GOOGLE_V2_BASE = 'https://translation.googleapis.com/language/translate/v2';
const REQUEST_TIMEOUT_MS = 4500;

function decodeHtmlEntities(text) {
  if (!text || typeof text !== 'string') return text;
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)));
}

/**
 * Google Cloud Translation API v2 REST provider.
 * Uses GOOGLE_TRANSLATE_API_KEY exclusively on the backend.
 */
export class GoogleTranslationProvider extends BaseTranslationProvider {
  constructor({ apiKey, fetchImpl = globalThis.fetch } = {}) {
    super('google');
    this.apiKey = apiKey || '';
    this.fetchImpl = fetchImpl;
  }

  async requestGoogle(path, body) {
    if (!this.apiKey) {
      throw new Error('GOOGLE_TRANSLATE_API_KEY is not configured');
    }

    const url = `${GOOGLE_V2_BASE}${path}?key=${encodeURIComponent(this.apiKey)}`;
    let lastError;

    // 1 retry on transient network or 5xx errors
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await this.fetchImpl(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          const err = new Error(`Google Translate HTTP ${res.status}: ${errText}`);
          if (res.status >= 500 && attempt === 0) {
            lastError = err;
            continue;
          }
          throw err;
        }

        return await res.json();
      } catch (err) {
        lastError = err;
        if (attempt === 1) throw err;
      }
    }

    throw lastError;
  }

  async detectLanguage(text) {
    const json = await this.requestGoogle('/detect', { q: text });
    const detection = json?.data?.detections?.[0]?.[0];
    if (!detection || !detection.language || detection.language === 'und') {
      return { language: null, confidence: 0 };
    }

    return {
      language: detection.language,
      confidence: typeof detection.confidence === 'number' ? detection.confidence : 0,
    };
  }

  async translateText({ text, sourceLang, targetLang }) {
    const payload = {
      q: text,
      target: targetLang,
      format: 'text',
    };
    if (sourceLang && sourceLang !== 'auto') {
      payload.source = sourceLang;
    }

    const json = await this.requestGoogle('', payload);
    const translation = json?.data?.translations?.[0];
    if (!translation || typeof translation.translatedText !== 'string') {
      throw new Error('Invalid response from Google Cloud Translation API v2');
    }

    return {
      translatedText: decodeHtmlEntities(translation.translatedText),
      detectedSourceLanguage: translation.detectedSourceLanguage || sourceLang,
      provider: this.name,
    };
  }
}
