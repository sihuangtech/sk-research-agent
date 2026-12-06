import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import open from 'open';
import { EnvHttpProxyAgent } from 'undici';
import info from '../../package.json' with { type: 'json' };
import { latestCompatible, validateFeed, releasesPage } from '../../shared/distribution.js';
import type { RouteContext } from './context.js';
import { DomainError } from '../errors.js';

export function registerDesktopUpdate({ app }: RouteContext) {
  const dispatcher = new EnvHttpProxyAgent();
  app.addHook('onClose', () => dispatcher.close());
  app.get('/api/desktop/update', async () => {
    const env = parseEnv(
      await readFile(new URL('../../.env.desktop.release', import.meta.url), 'utf8'),
    );
    const url = validateFeed(env.DESKTOP_RELEASE_API) + '?per_page=100';
    try {
      const options = {
        dispatcher,
        headers: { Accept: 'application/vnd.github+json' },
        redirect: 'error' as const,
        signal: AbortSignal.timeout(8000),
      };
      const response = await fetch(url, options);
      if (!response.ok) throw new Error('Release feed unavailable');
      return {
        version: latestCompatible(
          await response.json(),
          info.version,
          process.platform,
          process.arch,
        ),
      };
    } catch {
      throw new DomainError('deskFailed', 502);
    }
  });
  app.post('/api/desktop/release-page', async () => {
    await open(releasesPage);
    return { ok: true };
  });
}
