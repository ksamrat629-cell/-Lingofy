import { BaseTranslationProvider } from './base.provider.js';

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const KANA_RE = /[\u3040-\u309F\u30A0-\u30FF]/;
const CJK_RE = /[\u4E00-\u9FFF]/;
const SPANISH_HINT_RE = /[¿¡ñáéíóúü]|\b(hola|gracias|buenos|buenas|estoy|mañana|hasta)\b/i;
const LATIN_WORD_RE = /[A-Za-z]{2,}/g;

// Realistic phrasebook for local development and automated testing across EN, HI, and JA
const MOCK_PHRASEBOOK = {
  'en:ja': {
    'hello, how are you?': 'こんにちは、お元気ですか？',
    'hello': 'こんにちは',
    'thank you': 'ありがとうございます',
    'good morning': 'おはようございます',
    'see you tomorrow': 'また明日会いましょう',
  },
  'ja:en': {
    '今日は元気です。': 'I am fine today.',
    '今日は元気です': 'I am fine today.',
    'こんにちは、お元気ですか？': 'Hello, how are you?',
    'こんにちは': 'Hello',
    'ありがとうございます': 'Thank you',
  },
  'hi:ja': {
    'नमस्ते, आप कैसे हैं?': 'こんにちは、お元気ですか？',
    'नमस्ते': 'こんにちは',
    'मैं आज ठीक हूँ।': '今日は元気です。',
    'धन्यवाद': 'ありがとうございます',
  },
  'ja:hi': {
    'こんにちは、お元気ですか？': 'नमस्ते, आप कैसे हैं?',
    '今日は元気です。': 'मैं आज ठीक हूँ।',
    '今日は元気です': 'मैं आज ठीक हूँ।',
    'こんにちは': 'नमस्ते',
    'ありがとうございます': 'धन्यवाद',
  },
  'en:hi': {
    'hello, how are you?': 'नमस्ते, आप कैसे हैं?',
    'hello': 'नमस्ते',
    'thank you': 'धन्यवाद',
  },
  'hi:en': {
    'नमस्ते, आप कैसे हैं?': 'Hello, how are you?',
    'नमस्ते': 'Hello',
    'मैं आज ठीक हूँ।': 'I am fine today.',
    'धन्यवाद': 'Thank you',
  },
  'en:es': {
    'hello, how are you?': 'Hola, ¿cómo estás?',
    'how are you?': '¿Cómo estás?',
    'hello': 'Hola',
    'hi': 'Hola',
    'i am fine': 'Estoy bien',
    'i am fine today.': 'Hoy estoy bien.',
    'thank you': 'Gracias',
    'good morning': 'Buenos días',
    'good night': 'Buenas noches',
    'see you tomorrow': 'Hasta mañana',
  },
  'es:en': {
    'hola, ¿cómo estás?': 'Hello, how are you?',
    '¿cómo estás?': 'How are you?',
    'hola': 'Hello',
    'estoy bien': 'I am fine',
    'hoy estoy bien.': 'I am fine today.',
    'gracias': 'Thank you',
    'buenos días': 'Good morning',
    'buenas noches': 'Good night',
    'hasta mañana': 'See you tomorrow',
  },
};

/**
 * Zero-cost local development & testing provider supporting script-based
 * language detection (with low confidence for ambiguous tokens) and
 * deterministic translations for EN, HI, and JA.
 */
export class MockTranslationProvider extends BaseTranslationProvider {
  constructor() {
    super('mock');
  }

  async detectLanguage(text) {
    const trimmed = text.trim();
    if (!trimmed) {
      return { language: null, confidence: 0 };
    }

    if (DEVANAGARI_RE.test(trimmed)) {
      return { language: 'hi', confidence: 0.96 };
    }

    if (KANA_RE.test(trimmed)) {
      return { language: 'ja', confidence: 0.96 };
    }

    if (CJK_RE.test(trimmed)) {
      return { language: 'ja', confidence: 0.78 };
    }

    if (SPANISH_HINT_RE.test(trimmed)) {
      return { language: 'es', confidence: 0.88 };
    }

    const latinWords = trimmed.match(LATIN_WORD_RE) || [];
    // Very short tokens like "ok", "123", or emojis yield low confidence to test fallback
    if (latinWords.length === 0 || (latinWords.length === 1 && latinWords[0].length <= 2)) {
      return { language: 'en', confidence: 0.45 };
    }

    return { language: 'en', confidence: 0.9 };
  }

  async translateText({ text, sourceLang, targetLang }) {
    if (sourceLang === targetLang) {
      return { translatedText: text, detectedSourceLanguage: sourceLang, provider: this.name };
    }

    const pairKey = `${sourceLang}:${targetLang}`;
    const lookupKey = text.trim().toLowerCase();
    const directMatch = MOCK_PHRASEBOOK[pairKey]?.[lookupKey] || MOCK_PHRASEBOOK[pairKey]?.[text.trim()];

    if (directMatch) {
      return {
        translatedText: directMatch,
        detectedSourceLanguage: sourceLang,
        provider: this.name,
      };
    }

    return {
      translatedText: `[${targetLang.toUpperCase()}] ${text}`,
      detectedSourceLanguage: sourceLang,
      provider: this.name,
    };
  }
}
