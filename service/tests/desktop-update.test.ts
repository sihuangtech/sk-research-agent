import assert from 'node:assert/strict';
import { test } from 'node:test';
import { latestCompatible, validateFeed, releasesApi } from '../../shared/distribution.js';
import { fixture } from './helpers.js';

const release = (tag_name: string, name: string) => ({
  tag_name,
  draft: false,
  prerelease: false,
  assets: [{ name, state: 'uploaded' }],
});
test('only newer stable releases with an uploaded native installer are offered', () => {
  const mac = release('v0.13.0', 'Second.Moon_0.13.0_aarch64.dmg');
  const win = release('v0.14.0', 'Second.Moon_0.14.0_x64-setup.exe');
  const data = [
    win,
    mac,
    { ...mac, tag_name: 'v0.15.0', draft: true },
    { ...mac, tag_name: 'v0.16.0', prerelease: true },
    release('v1.0.0', 'sources.zip'),
  ];
  assert.equal(latestCompatible(data, '0.12.0', 'darwin', 'arm64'), '0.13.0');
  assert.equal(latestCompatible(data, '0.12.0', 'win32', 'x64'), '0.14.0');
  assert.equal(latestCompatible(data, '0.13.0', 'darwin', 'arm64'), null);
  assert.equal(latestCompatible(data, '0.12.0', 'darwin', 'x64'), null);
  assert.equal(latestCompatible([], '0.12.0', 'win32', 'x64'), null);
});
test('release feed rejects missing, loopback and wrong public destinations', () => {
  for (const url of [undefined, 'http://localhost', 'https://127.0.0.1', 'https://example.com']) {
    assert.throws(() => validateFeed(url));
  }
  assert.equal(validateFeed(releasesApi), releasesApi);
});
test('desktop update API distinguishes no update, compatible update and network failure', async (t) => {
  const f = await fixture();
  try {
    let response = new Response('[]');
    t.mock.method(globalThis, 'fetch', async () => response);
    assert.deepEqual(await f.call('/desktop/update'), { version: null });
    const suffix = process.platform === 'darwin' ? '.dmg' : '-setup.exe';
    const arch = process.arch === 'arm64' ? 'aarch64' : 'x64';
    response = Response.json([release('v10.0.0', 'Second.Moon_10.0.0_' + arch + suffix)]);
    assert.deepEqual(await f.call('/desktop/update'), {
      version: ['win32', 'darwin'].includes(process.platform) ? '10.0.0' : null,
    });
    response = new Response(null, { status: 503 });
    const fail = await f.server.app.inject({
      url: '/api/desktop/update',
      headers: { authorization: 'Bearer ' + f.token },
    });
    assert.equal(fail.statusCode, 502);
  } finally {
    await f.close();
  }
});
