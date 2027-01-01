/* global require */
/* eslint @typescript-eslint/no-require-imports: "off" */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isAllowedRequest, isViteSocket } = require('./policy.cjs');

test('only same-origin read-only browser resources pass', () => {
  const origin = 'http://localhost:43179';

  assert.equal(isAllowedRequest(`${origin}/src/main.tsx`, 'GET', 'script', origin), true);
  assert.equal(isAllowedRequest(`${origin}/me`, 'GET', 'fetch', origin), false);
  assert.equal(isAllowedRequest(`${origin}/me`, 'POST', 'document', origin), false);
  assert.equal(isAllowedRequest('http://localhost:8888/me', 'GET', 'xhr', origin), false);
  assert.equal(isAllowedRequest('http://127.0.0.1:43179/', 'GET', 'document', origin), false);
  assert.equal(isAllowedRequest('not a url', 'GET', 'document', origin), false);
});

test('only the local Vite root websocket is allowed', () => {
  assert.equal(isViteSocket('ws://localhost:43179/?token=abc', '43179'), true);
  assert.equal(isViteSocket('ws://localhost:8888/', '43179'), false);
  assert.equal(isViteSocket('wss://localhost:43179/', '43179'), false);
  assert.equal(isViteSocket('ws://localhost:43179/other', '43179'), false);
});
