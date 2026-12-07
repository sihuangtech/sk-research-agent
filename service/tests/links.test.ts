import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkTarget } from '../../frontend/src/state/links.js';
import { fixture } from './helpers.js';

test('answer links open web pages outside the app and project files in the reader', () => {
  const root = '/work/study';
  const cases: [string | undefined, unknown][] = [
    ['https://doi.org/10.1000/x', { kind: 'web', url: 'https://doi.org/10.1000/x' }],
    ['http://example.org/a b', { kind: 'web', url: 'http://example.org/a%20b' }],
    ['papers/method.pdf#page=5', { kind: 'file', path: 'papers/method.pdf', page: 5 }],
    ['./figures/../figures/fig%201.png', { kind: 'file', path: 'figures/fig 1.png' }],
    ['/work/study/notes.md', { kind: 'file', path: 'notes.md' }],
    ['file:///work/study/paper.pdf#page=2', { kind: 'file', path: 'paper.pdf', page: 2 }],
    ['../secrets.txt', { kind: 'none' }],
    ['/etc/passwd', { kind: 'none' }],
    ['file:///etc/hosts', { kind: 'none' }],
    ['javascript:alert(1)', { kind: 'none' }],
    ['https://user:pw@example.org', { kind: 'none' }],
    ['tauri://localhost/', { kind: 'none' }],
    ['mailto:someone@example.org', { kind: 'none' }],
    ['#section', { kind: 'none' }],
    [undefined, { kind: 'none' }],
  ];
  for (const [href, expected] of cases)
    assert.deepEqual(linkTarget(href, root), expected, String(href));
  assert.deepEqual(linkTarget('C:\\Study\\a.csv', 'C:\\Study'), { kind: 'file', path: 'a.csv' });
});

test('the service opens only plain web addresses', async () => {
  const f = await fixture();
  try {
    for (const url of ['file:///etc/hosts', 'javascript:alert(1)', 'https://a:b@example.org', 'x'])
      assert.equal(
        (
          await f.server.app.inject({
            url: '/api/links/open',
            method: 'POST',
            headers: { authorization: `Bearer ${f.token}` },
            payload: { url },
          })
        ).statusCode,
        400,
        url,
      );
  } finally {
    await f.close();
  }
});
