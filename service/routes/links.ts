import open from 'open';
import { z } from 'zod';
import { DomainError } from '../errors.js';
import type { RouteContext } from './context.js';

/**
 * Opens a web page from an answer or a research record in the system browser, so links are never
 * followed inside the app window. Only plain http(s) addresses are accepted: no files, custom
 * schemes or embedded credentials.
 */
export function registerLinks({ app }: RouteContext) {
  app.post('/api/links/open', async (request) => {
    const { url } = z.object({ url: z.string().max(4000) }).strict().parse(request.body);
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new DomainError('invalidRequest');
    }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password)
      throw new DomainError('invalidRequest');
    await open(parsed.href);
    return { ok: true };
  });
}
