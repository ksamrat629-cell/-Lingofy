import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { registerSchema, loginSchema } from '../src/modules/auth/auth.validation.js';
import { SUPPORTED_LANGUAGE_CODES } from '../src/config/languages.js';
import { ApiError } from '../src/utils/ApiError.js';
import { createApp } from '../src/app.js';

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

test('registerSchema accepts valid registration payload with supported language', () => {
  const result = registerSchema.parse({
    username: 'Aarav_01',
    email: 'AARAV@Example.com',
    password: 'StrongPassword123',
    displayName: 'Aarav Sharma',
    preferredLanguage: 'hi',
  });

  assert.equal(result.username, 'aarav_01');
  assert.equal(result.email, 'aarav@example.com');
  assert.equal(result.preferredLanguage, 'hi');
});

test('registerSchema rejects unsupported preferredLanguage and short password', () => {
  assert.throws(() =>
    registerSchema.parse({
      username: 'user1',
      email: 'user1@example.com',
      password: '123',
      displayName: 'User One',
      preferredLanguage: 'xx',
    })
  );
});

test('loginSchema validates identifier and password', () => {
  const parsed = loginSchema.parse({
    identifier: '  yuki_tanaka ',
    password: 'password123',
  });

  assert.equal(parsed.identifier, 'yuki_tanaka');
});

test('SUPPORTED_LANGUAGE_CODES includes en, hi, and ja', () => {
  assert.ok(SUPPORTED_LANGUAGE_CODES.includes('en'));
  assert.ok(SUPPORTED_LANGUAGE_CODES.includes('hi'));
  assert.ok(SUPPORTED_LANGUAGE_CODES.includes('ja'));
});

test('ApiError preserves statusCode and machine code', () => {
  const err = new ApiError(409, 'USER_ALREADY_EXISTS', 'Already registered');
  assert.equal(err.statusCode, 409);
  assert.equal(err.code, 'USER_ALREADY_EXISTS');
  assert.equal(err.isOperational, true);
});

test('HTTP endpoints: health, languages, auth guard, validation, and 404', async () => {
  await withTestServer(async (baseUrl) => {
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.success, true);
    assert.equal(healthJson.data.status, 'ok');

    const langRes = await fetch(`${baseUrl}/users/languages`);
    assert.equal(langRes.status, 200);
    const langJson = await langRes.json();
    assert.ok(Array.isArray(langJson.data.languages));
    assert.ok(langJson.data.languages.some((l) => l.code === 'hi'));

    const meRes = await fetch(`${baseUrl}/auth/me`);
    assert.equal(meRes.status, 401);
    const meJson = await meRes.json();
    assert.equal(meJson.success, false);
    assert.equal(meJson.error.code, 'UNAUTHORIZED');

    const invalidRegRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'a', email: 'bad', password: '123' }),
    });
    assert.equal(invalidRegRes.status, 400);
    const invalidRegJson = await invalidRegRes.json();
    assert.equal(invalidRegJson.error.code, 'VALIDATION_ERROR');
    assert.ok(invalidRegJson.error.details.length > 0);

    const notFoundRes = await fetch(`${baseUrl}/does-not-exist`);
    assert.equal(notFoundRes.status, 404);
    const notFoundJson = await notFoundRes.json();
    assert.equal(notFoundJson.error.code, 'ROUTE_NOT_FOUND');
  });
});
