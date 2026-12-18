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
import {
  conversationJoinSchema,
  messageSendSocketSchema,
  typingSocketSchema,
} from '../src/socket/socket.validation.js';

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

test('Socket.IO Zod schemas reject invalid conversationId and empty text', () => {
  assert.throws(() => conversationJoinSchema.parse({ conversationId: 'invalid' }));
  assert.throws(() =>
    messageSendSocketSchema.parse({
      conversationId: '507f1f77bcf86cd799439011',
      clientMessageId: 'c1',
      text: '   ',
    })
  );
  assert.throws(() => typingSocketSchema.parse({ conversationId: '123' }));
});

test('Phase 3 E2E: two separate user accounts exchange real-time messages, receipts, typing, and presence', async () => {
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
  let socketB;
  let socketC;

  try {
    // 1. Register three accounts: User A (hi), User B (ja), User C (unauthorized third party)
    const registerAccount = async (payload) => {
      const res = await fetch(`${baseUrl}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 201);
      return (await res.json()).data;
    };

    const userA = await registerAccount({
      username: 'aarav_hi',
      email: 'aarav@lingofy.test',
      password: 'Password123!',
      displayName: 'Aarav',
      preferredLanguage: 'hi',
    });

    const userB = await registerAccount({
      username: 'yuki_ja',
      email: 'yuki@lingofy.test',
      password: 'Password123!',
      displayName: 'Yuki',
      preferredLanguage: 'ja',
    });

    const userC = await registerAccount({
      username: 'intruder_en',
      email: 'intruder@lingofy.test',
      password: 'Password123!',
      displayName: 'Intruder',
      preferredLanguage: 'en',
    });

    // 2. User A discovers User B and creates 1-to-1 conversation
    const searchRes = await fetch(`${baseUrl}/users/search?q=yuki`, {
      headers: { Authorization: `Bearer ${userA.accessToken}` },
    });
    assert.equal(searchRes.status, 200);
    const searchJson = await searchRes.json();
    assert.equal(searchJson.data.users.length, 1);
    assert.equal(searchJson.data.users[0].id, userB.user.id);

    const convRes = await fetch(`${baseUrl}/conversations/direct`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${userA.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ recipientId: userB.user.id }),
    });
    assert.equal(convRes.status, 201);
    const conversationId = (await convRes.json()).data.conversation.id;

    // 3. Reject unauthenticated Socket.IO connection
    await assert.rejects(
      () =>
        new Promise((resolve, reject) => {
          const badSocket = createSocketClient(socketUrl, {
            auth: { token: 'invalid.jwt.token' },
            transports: ['websocket'],
          });
          badSocket.on('connect', () => {
            badSocket.disconnect();
            resolve();
          });
          badSocket.on('connect_error', (err) => {
            badSocket.disconnect();
            reject(err);
          });
        })
    );

    // 4. Connect Socket A, Socket B, and Socket C with valid JWTs
    const connectSocket = (token) =>
      new Promise((resolve, reject) => {
        const s = createSocketClient(socketUrl, {
          auth: { token },
          transports: ['websocket'],
        });
        s.on('connect', () => resolve(s));
        s.on('connect_error', reject);
      });

    socketA = await connectSocket(userA.accessToken);

    const bOnlinePromise = waitForEvent(
      socketA,
      'presence:update',
      (p) => p.userId === userB.user.id && p.isOnline === true
    );
    socketB = await connectSocket(userB.accessToken);
    const bOnline = await bOnlinePromise;
    assert.equal(bOnline.isOnline, true);

    socketC = await connectSocket(userC.accessToken);

    // 5. Security: User C cannot join or send messages in A<->B conversation
    const joinC = await emitAck(socketC, 'conversation:join', { conversationId });
    assert.equal(joinC.ok, false);
    assert.equal(joinC.error.code, 'FORBIDDEN');

    const sendC = await emitAck(socketC, 'message:send', {
      conversationId,
      clientMessageId: crypto.randomUUID(),
      text: 'Unauthorized message',
    });
    assert.equal(sendC.ok, false);
    assert.equal(sendC.error.code, 'FORBIDDEN');

    // 6. User A & User B join conversation room
    assert.equal((await emitAck(socketA, 'conversation:join', { conversationId })).ok, true);
    assert.equal((await emitAck(socketB, 'conversation:join', { conversationId })).ok, true);

    // 7. Typing indicators
    const typingStartPromise = waitForEvent(
      socketB,
      'typing:update',
      (p) => p.conversationId === conversationId && p.userId === userA.user.id && p.isTyping
    );
    socketA.emit('typing:start', { conversationId });
    await typingStartPromise;

    const typingStopPromise = waitForEvent(
      socketB,
      'typing:update',
      (p) => p.conversationId === conversationId && p.userId === userA.user.id && !p.isTyping
    );
    socketA.emit('typing:stop', { conversationId });
    await typingStopPromise;

    // 8. User A sends message -> User B receives -> delivered & read receipts reach User A
    const msgBPromise = waitForEvent(
      socketB,
      'message:new',
      (p) => p.conversationId === conversationId && p.message.senderId === userA.user.id
    );

    const ackA = await emitAck(socketA, 'message:send', {
      conversationId,
      clientMessageId: crypto.randomUUID(),
      text: 'नमस्ते युकी!',
    });
    assert.equal(ackA.ok, true);
    assert.equal(ackA.data.message.messageStatus, 'sent');

    const receivedByB = await msgBPromise;
    assert.equal(receivedByB.message.originalText, 'नमस्ते युकी!');
    assert.equal(receivedByB.message.originalLanguage, 'hi');

    const deliveredPromise = waitForEvent(
      socketA,
      'message:status',
      (p) => p.status === 'delivered' && p.messageIds.includes(ackA.data.message.id)
    );
    await emitAck(socketB, 'message:delivered', {
      conversationId,
      messageId: ackA.data.message.id,
    });
    await deliveredPromise;

    const readPromise = waitForEvent(
      socketA,
      'message:status',
      (p) => p.status === 'read' && p.messageIds.includes(ackA.data.message.id)
    );
    await emitAck(socketB, 'message:read', {
      conversationId,
      lastReadMessageId: ackA.data.message.id,
    });
    await readPromise;

    // 9. User B replies to User A
    const msgAPromise = waitForEvent(
      socketA,
      'message:new',
      (p) => p.conversationId === conversationId && p.message.senderId === userB.user.id
    );
    const ackB = await emitAck(socketB, 'message:send', {
      conversationId,
      clientMessageId: crypto.randomUUID(),
      text: 'こんにちは、アーラブ！',
    });
    assert.equal(ackB.ok, true);
    const receivedByA = await msgAPromise;
    assert.equal(receivedByA.message.originalText, 'こんにちは、アーラブ！');
    assert.equal(receivedByA.message.originalLanguage, 'ja');

    // 10. Verify message history persistence and User C REST access denial
    const historyRes = await fetch(`${baseUrl}/conversations/${conversationId}/messages`, {
      headers: { Authorization: `Bearer ${userA.accessToken}` },
    });
    assert.equal(historyRes.status, 200);
    const historyJson = await historyRes.json();
    assert.equal(historyJson.data.messages.length, 2);
    assert.equal(historyJson.data.messages[0].messageStatus, 'read');
    assert.equal(historyJson.data.messages[1].originalText, 'こんにちは、アーラブ！');

    const intruderHistoryRes = await fetch(
      `${baseUrl}/conversations/${conversationId}/messages`,
      { headers: { Authorization: `Bearer ${userC.accessToken}` } }
    );
    assert.equal(intruderHistoryRes.status, 403);

    // 11. Offline presence when User B disconnects
    const bOfflinePromise = waitForEvent(
      socketA,
      'presence:update',
      (p) => p.userId === userB.user.id && p.isOnline === false
    );
    socketB.disconnect();
    const bOffline = await bOfflinePromise;
    assert.equal(bOffline.isOnline, false);
    assert.ok(bOffline.lastSeenAt);
  } finally {
    socketA?.disconnect();
    socketB?.disconnect();
    socketC?.disconnect();
    io.close();
    await new Promise((resolve) => httpServer.close(resolve));
    await mongoose.connection.close();
    await mongod.stop();
    clearPresenceRegistry();
  }
});
