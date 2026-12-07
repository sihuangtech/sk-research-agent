import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { z } from 'zod';
import { DomainError, errorResponse } from '../errors.js';
import { fixture } from './helpers.js';

test('known failures keep their status and unexpected ones hide their details', async () => {
  const missing = await readFile('/second-moon/never/here.txt').catch((error) => error);
  const file = errorResponse(missing, 'en');
  assert.equal(file.status, 404);
  assert.equal(file.body.code, 'fileUnavailable');
  assert.doesNotMatch(JSON.stringify(file.body), /never\/here/);
  assert.equal(errorResponse(new DomainError('checkpointBusy', 409), 'en').status, 409);
  const invalid = errorResponse(z.object({ a: z.string() }).safeParse({}).error, 'en');
  assert.equal(invalid.status, 400);
  const crash = errorResponse(new TypeError('Cannot read secret.path of undefined'), 'en');
  assert.equal(crash.status, 500);
  assert.equal(crash.body.code, 'internalError');
  assert.doesNotMatch(crash.body.error, /secret/);
});

test('a malformed request body is a localized 400', async () => {
  const f = await fixture();
  try {
    const response = await f.server.app.inject({
      url: '/api/sandbox',
      method: 'PUT',
      headers: {
        authorization: `Bearer ${f.token}`,
        'content-type': 'application/json',
        'accept-language': 'en',
      },
      payload: '{"enabled":',
    });
    assert.equal(response.statusCode, 400);
    assert.equal(response.json().code, 'invalidRequest');
  } finally {
    await f.close();
  }
});
