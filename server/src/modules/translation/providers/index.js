
import { env } from '../../../config/env.js';
import { GoogleTranslationProvider } from './google.provider.js';
import { MockTranslationProvider } from './mock.provider.js';
import { LibreTranslateProvider } from './libretranslate.provider.js';

export function createTranslationProvider(
  providerName = env.TRANSLATION_PROVIDER
) {
  if (providerName === 'google') {
    return new GoogleTranslationProvider({
      apiKey: env.GOOGLE_TRANSLATE_API_KEY,
    });
  }

  if (providerName === 'libretranslate') {
    return new LibreTranslateProvider({
      baseUrl: env.LIBRETRANSLATE_BASE_URL,
    });
  }

  return new MockTranslationProvider();
}
