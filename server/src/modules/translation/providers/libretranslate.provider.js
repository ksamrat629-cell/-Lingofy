
import { BaseTranslationProvider } from './base.provider.js';

const LIBRETRANSLATE_BASE_URL =
  process.env.LIBRETRANSLATE_BASE_URL || 'http://localhost:5000';

const REQUEST_TIMEOUT_MS = 10000;

export class LibreTranslateProvider extends BaseTranslationProvider {
  constructor({ baseUrl = LIBRETRANSLATE_BASE_URL, fetchImpl = globalThis.fetch } = {}) {
    super('libretranslate');
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.fetchImpl = fetchImpl;
  }

  async request(path, body) {
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => '');
      throw new Error(
        `LibreTranslate HTTP ${res.status}: ${errorText}`
      );
    }

    return res.json();
  }

  async detectLanguage(text) {
    const json = await this.request('/detect', { q: text });

    const detection = Array.isArray(json) ? json[0] : null;

    if (!detection?.language) {
      return { language: null, confidence: 0 };
    }

    return {
      language: detection.language,
      confidence: typeof detection.confidence === 'number'
        ? detection.confidence
        : 0,
    };
  }

  async translateText({ text, sourceLang, targetLang }) {
    const json = await this.request('/translate', {
      q: text,
      source: sourceLang || 'auto',
      target: targetLang,
      format: 'text',
    });

    if (typeof json?.translatedText !== 'string' || !json.translatedText.trim()) {
      throw new Error('Invalid response from LibreTranslate');
    }

    return {
      translatedText: json.translatedText,
      detectedSourceLanguage: sourceLang,
      provider: this.name,
    };
  }
}
