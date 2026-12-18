import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as createSocketClient } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { initSocketServer } from '../src/socket/index.js';
import { clearPresenceRegistry } from '../src/socket/presence.handler.js';
import { GoogleTranslationProvider } from '../src/modules/translation/providers/google.provider.js';
import { MockTranslationProvider } from '../src/modules/translation/providers/mock.provider.js';
import { BaseTranslationProvider } from '../src/modules/translation/providers/base.provider.js';
import * as translationService from '../src/modules/translation/translation.service.js';

function waitForEvent(socket, eventName, predicate = () => true, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for socket event "${eventName}"`));
    }, timeoutMs);

    function handler(payload) {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(eventName, handler);
        resolve(payload);
      }
    }

    socket.on(eventName, handler);
  });
}

function emitAck(socket, eventName, payload) {
  return new Promise((resolve) => {
    socket.emit(eventName, payload, resolve);
  });
}

test('GoogleTranslationProvider calls v2 detect & translate endpoints and decodes HTML entities', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });

    if (url.includes('/detect')) {
      return {
        ok: true,
        json: async () => ({
          data: { detections: [[{ language: 'ja', confidence: 0.98 }]] },
        }),
      };
    }

    return {
      ok: true,
      json: async () => ({
        data: {
          translations: [
            {
              translatedText: 'I&#39;m &quot;fine&quot; today &amp; happy.',
              detectedSourceLanguage: 'ja',
            },
          ],
        },
      }),
    };
  };

  const provider = new GoogleTranslationProvider({
    apiKey: 'test-google-key',
    fetchImpl: fakeFetch,
  });

  const detected = await provider.detectLanguage('今日は元気です。');
  assert.equal(detected.language, 'ja');
  assert.equal(detected.confidence, 0.98);

  const translated = await provider.translateText({
    text: '今日は元気です。',
    sourceLang: 'ja',
    targetLang: 'en',
  });
  assert.equal(translated.translatedText, 'I\'m "fine" today & happy.');
  assert.equal(translated.provider, 'google');
  assert.equal(calls.length, 2);
  assert.ok(calls[0].url.includes('key=test-google-key'));
});

test('TranslationService handles auto-detect, low-confidence fallback, manual override, and cache hits', async () => {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  let translateCalls = 0;
  class SpyProvider extends BaseTranslationProvider {
    constructor() {
      super('spy');
    }
    async detectLanguage(text) {
      if (text === 'ok') return { language: 'en', confidence: 0.4 };
      return { language: 'hi', confidence: 0.94 };
    }
    async translateText({ text, targetLang }) {
      translateCalls += 1;
      return {
        translatedText: `[${targetLang}] ${text}`,
        provider: this.name,
      };
    }
  }

  translationService.setTranslationProvider(new SpyProvider());

  try {
    // Auto-detect (confident)
    const autoRes = await translationService.resolveSourceLanguage({
      text: 'नमस्ते',
      inputLanguage: 'auto',
      senderPreferredLanguage: 'en',
    });
    assert.equal(autoRes.originalLanguage, 'hi');
    assert.equal(autoRes.languageSource, 'auto');

    // Fallback when confidence < 0.70
    const fallbackRes = await translationService.resolveSourceLanguage({
      text: 'ok',
      inputLanguage: 'auto',
      senderPreferredLanguage: 'ja',
    });
    assert.equal(fallbackRes.originalLanguage, 'ja');
    assert.equal(fallbackRes.languageSource, 'fallback');

    // Manual override
    const manualRes = await translationService.resolveSourceLanguage({
      text: 'ok',
      inputLanguage: 'hi',
      senderPreferredLanguage: 'en',
    });
    assert.equal(manualRes.originalLanguage, 'hi');
    assert.equal(manualRes.languageSource, 'manual');

    // First call hits provider, second identical call hits MongoDB cache
    const first = await translationService.translateForTarget({
      text: 'नमस्ते',
      sourceLang: 'hi',
      targetLang: 'ja',
    });
    assert.equal(first.cached, false);
    assert.equal(first.translatedText, '[ja] नमस्ते');

    const second = await translationService.translateForTarget({
      text: 'नमस्ते',
      sourceLang: 'hi',
      targetLang: 'ja',
    });
    assert.equal(second.cached, true);
    assert.equal(second.translatedText, '[ja] नमस्ते');
    assert.equal(translateCalls, 1);
  } finally {
    translationService.resetTranslationProvider();
    await mongoose.connection.close();
    await mongod.stop();
  }
});

test('Phase 4 E2E: EN<->JA and HI<->JA two-way translation, original preservation, graceful failure & retry', async () => {
  clearPresenceRegistry();
  translationService.setTranslationProvider(new MockTranslationProvider());

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = initSocketServer(httpServer);
  app.set('io', io);

  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = httpServer.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;
  const socketUrl = `http://127.0.0.1:${port}`;

  let socketEn;
  let socketJa;
  let socketHi;

  try {
    const registerAccount = async (payload) => {
      const res = await fetch(`${baseUrl}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 201);
      return (await res.json()).data;
    };

    const userEn = await registerAccount({
      username: 'alex_en',
      email: 'alex@lingofy.test',
      password: 'Password123!',
      displayName: 'Alex',
      preferredLanguage: 'en',
    });

    const userJa = await registerAccount({
      username: 'yuki_ja2',
      email: 'yuki2@lingofy.test',
      password: 'Password123!',
      displayName: 'Yuki',
      preferredLanguage: 'ja',
    });

    const userHi = await registerAccount({
      username: 'aarav_hi2',
      email: 'aarav2@lingofy.test',
      password: 'Password123!',
      displayName: 'Aarav',
      preferredLanguage: 'hi',
    });

    const createConv = async (token, recipientId) => {
      const res = await fetch(`${baseUrl}/conversations/direct`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ recipientId }),
      });
      assert.equal(res.status, 201);
      return (await res.json()).data.conversation.id;
    };

    const convEnJa = await createConv(userEn.accessToken, userJa.user.id);
    const convHiJa = await createConv(userHi.accessToken, userJa.user.id);

    const connectSocket = (token) =>
      new Promise((resolve, reject) => {
        const s = createSocketClient(socketUrl, {
          auth: { token },
          transports: ['websocket'],
        });
        s.on('connect', () => resolve(s));
        s.on('connect_error', reject);
      });

    socketEn = await connectSocket(userEn.accessToken);
    socketJa = await connectSocket(userJa.accessToken);
    socketHi = await connectSocket(userHi.accessToken);

    // --- 1. English -> Japanese ---
    const jaFromEnPromise = waitForEvent(
      socketJa,
      'message:new',
      (p) => p.conversationId === convEnJa && p.message.senderId === userEn.user.id
    );
    const ackEn = await emitAck(socketEn, 'message:send', {
      conversationId: convEnJa,
      clientMessageId: crypto.randomUUID(),
      text: 'Hello, how are you?',
      inputLanguage: 'auto',
    });
    assert.equal(ackEn.ok, true);
    const jaFromEn = await jaFromEnPromise;
    assert.equal(jaFromEn.message.originalText, 'Hello, how are you?');
    assert.equal(jaFromEn.message.originalLanguage, 'en');
    assert.equal(jaFromEn.message.translatedText, 'こんにちは、お元気ですか？');
    assert.equal(jaFromEn.message.translationStatus, 'completed');

    // --- 2. Japanese -> English ---
    const enFromJaPromise = waitForEvent(
      socketEn,
      'message:new',
      (p) => p.conversationId === convEnJa && p.message.senderId === userJa.user.id
    );
    await emitAck(socketJa, 'message:send', {
      conversationId: convEnJa,
      clientMessageId: crypto.randomUUID(),
      text: '今日は元気です。',
      inputLanguage: 'auto',
    });
    const enFromJa = await enFromJaPromise;
    assert.equal(enFromJa.message.originalText, '今日は元気です。');
    assert.equal(enFromJa.message.originalLanguage, 'ja');
    assert.equal(enFromJa.message.translatedText, 'I am fine today.');

    // --- 3. Hindi -> Japanese ---
    const jaFromHiPromise = waitForEvent(
      socketJa,
      'message:new',
      (p) => p.conversationId === convHiJa && p.message.senderId === userHi.user.id
    );
    await emitAck(socketHi, 'message:send', {
      conversationId: convHiJa,
      clientMessageId: crypto.randomUUID(),
      text: 'नमस्ते, आप कैसे हैं?',
      inputLanguage: 'auto',
    });
    const jaFromHi = await jaFromHiPromise;
    assert.equal(jaFromHi.message.originalText, 'नमस्ते, आप कैसे हैं?');
    assert.equal(jaFromHi.message.originalLanguage, 'hi');
    assert.equal(jaFromHi.message.translatedText, 'こんにちは、お元気ですか？');

    // --- 4. Japanese -> Hindi ---
    const hiFromJaPromise = waitForEvent(
      socketHi,
      'message:new',
      (p) => p.conversationId === convHiJa && p.message.senderId === userJa.user.id
    );
    await emitAck(socketJa, 'message:send', {
      conversationId: convHiJa,
      clientMessageId: crypto.randomUUID(),
      text: '今日は元気です。',
      inputLanguage: 'auto',
    });
    const hiFromJa = await hiFromJaPromise;
    assert.equal(hiFromJa.message.originalText, '今日は元気です。');
    assert.equal(hiFromJa.message.originalLanguage, 'ja');
    assert.equal(hiFromJa.message.translatedText, 'मैं आज ठीक हूँ।');

    // --- 5. Graceful Translation API Failure + Retry Recovery ---
    class FailingProvider extends BaseTranslationProvider {
      constructor() {
        super('failing');
      }
      async detectLanguage() {
        throw new Error('Upstream unavailable');
      }
      async translateText() {
        throw new Error('Upstream unavailable');
      }
    }
    translationService.setTranslationProvider(new FailingProvider());

    const failedMsgPromise = waitForEvent(
      socketJa,
      'message:new',
      (p) => p.conversationId === convHiJa && p.message.originalText === 'धन्यवाद'
    );
    const ackFailed = await emitAck(socketHi, 'message:send', {
      conversationId: convHiJa,
      clientMessageId: crypto.randomUUID(),
      text: 'धन्यवाद',
      inputLanguage: 'hi',
    });
    assert.equal(ackFailed.ok, true);
    const failedMsg = await failedMsgPromise;
    assert.equal(failedMsg.message.originalText, 'धन्यवाद');
    assert.equal(failedMsg.message.translationStatus, 'failed');
    assert.equal(failedMsg.message.translatedText, null);

    // Unauthorized User (Alex) cannot trigger retry-translation on Aarav<->Yuki message
    const unauthRetry = await fetch(
      `${baseUrl}/messages/${failedMsg.message.id}/retry-translation`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${userEn.accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );
    assert.equal(unauthRetry.status, 403);

    // Restore Mock provider and verify Yuki retries successfully
    translationService.setTranslationProvider(new MockTranslationProvider());
    const retryRes = await fetch(
      `${baseUrl}/messages/${failedMsg.message.id}/retry-translation`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${userJa.accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );
    assert.equal(retryRes.status, 200);
    const retryJson = await retryRes.json();
    assert.equal(retryJson.data.message.translationStatus, 'completed');
    assert.equal(retryJson.data.message.originalText, 'धन्यवाद');
    assert.equal(retryJson.data.message.translatedText, 'ありがとうございます');
  } finally {
    translationService.resetTranslationProvider();
    socketEn?.disconnect();
    socketJa?.disconnect();
    socketHi?.disconnect();
    io.close();
    await new Promise((resolve) => httpServer.close(resolve));
    await mongoose.connection.close();
    await mongod.stop();
    clearPresenceRegistry();
  }
});
