import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as createSocketClient } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { initSocketServer } from '../src/socket/index.js';
import { clearPresenceRegistry } from '../src/socket/presence.handler.js';
import { createRateLimiter } from '../src/middlewares/rateLimiter.js';

function extractCookieValue(setCookieHeader, cookieName) {
  if (!setCookieHeader) return null;
  const match = setCookieHeader.match(new RegExp(`${cookieName}=([^;]+)`));
  return match ? `${cookieName}=${match[1]}` : null;
}

test('Rate limiter middleware enforces max threshold and returns 429 JSON envelope', async () => {
  const miniApp = express();
  miniApp.use(
    '/limited',
    createRateLimiter({
      windowMs: 10_000,
      max: 2,
      skipInTest: false,
      message: 'Custom limit exceeded',
    }),
    (_req, res) => res.json({ ok: true })
  );

  const server = http.createServer(miniApp);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const r1 = await fetch(`http://127.0.0.1:${port}/limited`);
    const r2 = await fetch(`http://127.0.0.1:${port}/limited`);
    const r3 = await fetch(`http://127.0.0.1:${port}/limited`);

    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(r3.status, 429);
    const json = await r3.json();
    assert.equal(json.success, false);
    assert.equal(json.error.code, 'RATE_LIMIT_EXCEEDED');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Phase 5 E2E: auth lifecycle, refresh reuse detection, malformed JSON, privacy isolation, and health', async () => {
  clearPresenceRegistry();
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

  let socketA;

  try {
    // 1. Health endpoint reports connected DB and attaches X-Request-Id header
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    assert.ok(healthRes.headers.get('x-request-id'));
    const healthJson = await healthRes.json();
    assert.equal(healthJson.data.database, 'connected');

    // 2. Malformed JSON yields 400 INVALID_JSON cleanly
    const badJsonRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"identifier": "broken",',
    });
    assert.equal(badJsonRes.status, 400);
    assert.equal((await badJsonRes.json()).error.code, 'INVALID_JSON');

    // 3. Register User A, User B, User C
    const regA = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'user_alpha',
        email: 'alpha@lingofy.test',
        password: 'StrongPass123!',
        displayName: 'Alpha',
        preferredLanguage: 'en',
      }),
    });
    assert.equal(regA.status, 201);
    const cookie1 = extractCookieValue(
      regA.headers.get('set-cookie'),
      'lingofy_refresh_token'
    );
    assert.ok(cookie1);
    const dataA = (await regA.json()).data;

    // 4. Invalid credentials return 401
    const badLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'alpha@lingofy.test', password: 'WrongPassword!' }),
    });
    assert.equal(badLogin.status, 401);
    assert.equal((await badLogin.json()).error.code, 'INVALID_CREDENTIALS');

    // 5. Valid login + Refresh token rotation + Reuse detection
    const goodLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'user_alpha', password: 'StrongPass123!' }),
    });
    assert.equal(goodLogin.status, 200);
    const loginCookie = extractCookieValue(
      goodLogin.headers.get('set-cookie'),
      'lingofy_refresh_token'
    );

    const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: loginCookie },
    });
    assert.equal(refreshRes.status, 200);
    const rotatedCookie = extractCookieValue(
      refreshRes.headers.get('set-cookie'),
      'lingofy_refresh_token'
    );
    assert.ok(rotatedCookie && rotatedCookie !== loginCookie);

    // Reusing old invalidated refresh cookie triggers 401 REFRESH_TOKEN_REUSED and revokes rotated session
    const reuseRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: loginCookie },
    });
    assert.equal(reuseRes.status, 401);
    assert.equal((await reuseRes.json()).error.code, 'REFRESH_TOKEN_REUSED');

    const postRevokeRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: rotatedCookie },
    });
    assert.equal(postRevokeRes.status, 401);

    // 6. Register User B & User C and verify privacy isolation
    const regB = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'user_beta',
        email: 'beta@lingofy.test',
        password: 'StrongPass123!',
        displayName: 'Beta',
        preferredLanguage: 'ja',
      }),
    });
    const dataB = (await regB.json()).data;

    const regC = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'user_gamma',
        email: 'gamma@lingofy.test',
        password: 'StrongPass123!',
        displayName: 'Gamma',
        preferredLanguage: 'hi',
      }),
    });
    const dataC = (await regC.json()).data;

    // Search results expose public fields only (never email/passwordHash)
    const searchRes = await fetch(`${baseUrl}/users/search?q=beta`, {
      headers: { Authorization: `Bearer ${dataA.accessToken}` },
    });
    assert.equal(searchRes.status, 200);
    const searchUser = (await searchRes.json()).data.users[0];
    assert.equal('email' in searchUser, false);
    assert.equal('passwordHash' in searchUser, false);

    // A <-> B conversation creation and REST message send
    const convRes = await fetch(`${baseUrl}/conversations/direct`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${dataA.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ recipientId: dataB.user.id }),
    });
    const convId = (await convRes.json()).data.conversation.id;

    const sendRes = await fetch(`${baseUrl}/conversations/${convId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${dataA.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        clientMessageId: crypto.randomUUID(),
        text: 'Hello, how are you?',
      }),
    });
    assert.equal(sendRes.status, 201);

    // User C cannot read conversation, load messages, send message, or mark read
    const cConvRes = await fetch(`${baseUrl}/conversations/${convId}`, {
      headers: { Authorization: `Bearer ${dataC.accessToken}` },
    });
    assert.equal(cConvRes.status, 403);

    const cMsgsRes = await fetch(`${baseUrl}/conversations/${convId}/messages`, {
      headers: { Authorization: `Bearer ${dataC.accessToken}` },
    });
    assert.equal(cMsgsRes.status, 403);

    const cPostMsgRes = await fetch(`${baseUrl}/conversations/${convId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${dataC.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: 'Sneaky' }),
    });
    assert.equal(cPostMsgRes.status, 403);

    const cReadRes = await fetch(`${baseUrl}/conversations/${convId}/read`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${dataC.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    assert.equal(cReadRes.status, 403);

    // 7. Socket.IO burst rate limit check
    socketA = await new Promise((resolve, reject) => {
      const s = createSocketClient(socketUrl, {
        auth: { token: dataA.accessToken },
        transports: ['websocket'],
      });
      s.on('connect', () => resolve(s));
      s.on('connect_error', reject);
    });

    let rateLimitedAck = null;
    for (let i = 0; i < 32; i += 1) {
      const ack = await new Promise((resolve) => {
        socketA.emit(
          'message:send',
          {
            conversationId: convId,
            clientMessageId: crypto.randomUUID(),
            text: `Burst ${i}`,
          },
          resolve
        );
      });
      if (!ack.ok && ack.error?.code === 'RATE_LIMIT_EXCEEDED') {
        rateLimitedAck = ack;
        break;
      }
    }
    assert.ok(rateLimitedAck, 'Expected socket message rate limiter to trigger after 30 messages');
  } finally {
    socketA?.disconnect();
    io.close();
    await new Promise((resolve) => httpServer.close(resolve));
    await mongoose.connection.close();
    await mongod.stop();
    clearPresenceRegistry();
  }
});
