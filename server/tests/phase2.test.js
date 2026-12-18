import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { env } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { toPublicUser, toSelfUser } from '../src/modules/users/user.serializer.js';
import {
  updateProfileSchema,
  searchUsersQuerySchema,
  userIdParamsSchema,
} from '../src/modules/users/user.validation.js';
import {
  createDirectConversationSchema,
  conversationIdParamsSchema,
} from '../src/modules/conversations/conversation.validation.js';

async function withTestServer(fn) {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('toPublicUser hides private fields like email and passwordHash', () => {
  const doc = {
    _id: { toString: () => '507f1f77bcf86cd799439011' },
    username: 'yuki',
    email: 'yuki@example.com',
    passwordHash: 'secret-hash',
    displayName: 'Yuki Tanaka',
    avatarUrl: 'https://example.com/yuki.png',
    bio: 'Tokyo',
    preferredLanguage: 'ja',
    accountType: 'personal',
    isOnline: true,
    lastSeenAt: new Date('2026-01-01T00:00:00Z'),
  };

  const pub = toPublicUser(doc);
  assert.equal(pub.id, '507f1f77bcf86cd799439011');
  assert.equal(pub.displayName, 'Yuki Tanaka');
  assert.equal('email' in pub, false);
  assert.equal('passwordHash' in pub, false);

  const self = toSelfUser(doc);
  assert.equal(self.email, 'yuki@example.com');
  assert.equal('passwordHash' in self, false);
});

test('updateProfileSchema accepts valid URL, base64 image, and supported languages', () => {
  const parsed = updateProfileSchema.parse({
    displayName: 'Aarav Updated',
    preferredLanguage: 'hi',
    avatarUrl: 'https://cdn.example.com/avatar.png',
  });
  assert.equal(parsed.preferredLanguage, 'hi');

  const dataUriParsed = updateProfileSchema.parse({
    avatarUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
  });
  assert.ok(dataUriParsed.avatarUrl.startsWith('data:image/jpeg;base64,'));
});

test('updateProfileSchema rejects javascript: URI and empty payload', () => {
  assert.throws(() =>
    updateProfileSchema.parse({
      avatarUrl: 'javascript:alert(1)',
    })
  );
  assert.throws(() => updateProfileSchema.parse({}));
});

test('search and conversation validation schemas enforce minimum query & ObjectId format', () => {
  assert.throws(() => searchUsersQuerySchema.parse({ q: 'a' }));
  assert.equal(searchUsersQuerySchema.parse({ q: 'aarav' }).limit, 15);

  assert.throws(() => userIdParamsSchema.parse({ userId: 'not-an-object-id' }));
  assert.throws(() => createDirectConversationSchema.parse({ recipientId: 'bad-id' }));
  assert.throws(() => conversationIdParamsSchema.parse({ conversationId: 'bad-id' }));
});

test('Phase 2 protected endpoints enforce JWT auth and request validation', async () => {
  const validToken = jwt.sign(
    { sub: '507f1f77bcf86cd799439011', accountType: 'personal' },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '5m' }
  );

  await withTestServer(async (baseUrl) => {
    const unauthSearch = await fetch(`${baseUrl}/users/search?q=aarav`);
    assert.equal(unauthSearch.status, 401);

    const unauthConv = await fetch(`${baseUrl}/conversations`);
    assert.equal(unauthConv.status, 401);

    const shortSearch = await fetch(`${baseUrl}/users/search?q=a`, {
      headers: { Authorization: `Bearer ${validToken}` },
    });
    assert.equal(shortSearch.status, 400);
    const shortJson = await shortSearch.json();
    assert.equal(shortJson.error.code, 'VALIDATION_ERROR');

    const badDirect = await fetch(`${baseUrl}/conversations/direct`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${validToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ recipientId: 'invalid' }),
    });
    assert.equal(badDirect.status, 400);

    const badPatch = await fetch(`${baseUrl}/users/me`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${validToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ preferredLanguage: 'xx' }),
    });
    assert.equal(badPatch.status, 400);
  });
});
