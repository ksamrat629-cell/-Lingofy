/**
 * Base contract for all Lingofy translation providers (Google, Mock, DeepL, Azure, etc.).
 * Every provider must implement detectLanguage(text) and translateText({ text, sourceLang, targetLang }).
 */
export class BaseTranslationProvider {
  constructor(name) {
    this.name = name;
  }

  /**
   * @param {string} _text
   * @returns {Promise<{ language: string | null, confidence: number }>}
   */
  async detectLanguage(_text) {
    throw new Error(`${this.name}: detectLanguage() not implemented`);
  }

  /**
   * @param {{ text: string, sourceLang: string, targetLang: string }} _params
   * @returns {Promise<{ translatedText: string, detectedSourceLanguage?: string, provider: string }>}
   */
  async translateText(_params) {
    throw new Error(`${this.name}: translateText() not implemented`);
  }
}
