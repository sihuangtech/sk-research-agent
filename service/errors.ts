import type { FastifyRequest } from 'fastify';
import { createInstance } from 'i18next';
import { z } from 'zod';
import { type Locale, resolveLocale } from '../shared/locale.js';
import zh from '../shared/locales/zh-CN.json' with { type: 'json' };
import { serviceCatalogs } from '../shared/translations.js';

export type MessageCode = keyof typeof zh;
const translations = createInstance();
void translations.init({
  initAsync: false,
  fallbackLng: false,
  resources: Object.fromEntries(
    Object.entries(serviceCatalogs).map(([locale, translation]) => [locale, { translation }]),
  ),
  interpolation: { escapeValue: false },
});
export function message(
  code: MessageCode,
  locale: Locale = 'zh-CN',
  values: Record<string, string> = {},
) {
  return String(translations.t(code, { lng: locale, ...values }));
}
export function requestLocale(request: FastifyRequest) {
  return resolveLocale(request.headers['accept-language']);
}
export class DomainError extends Error {
  constructor(
    readonly code: MessageCode,
    readonly statusCode = 400,
  ) {
    super(code);
    this.name = 'DomainError';
  }
}
// File system failures from a path the researcher typed or the project no longer has.
const fileErrors: Record<string, number> = {
  ENOENT: 404,
  ENOTDIR: 404,
  EISDIR: 400,
  EACCES: 403,
  EPERM: 403,
};
type Failure = Error & { statusCode?: number; code?: unknown };
/**
 * The status and body for a failed request. Known failures are explained in the request language;
 * anything unexpected becomes a generic 500 so internal paths and messages never reach the page.
 */
export function errorResponse(error: unknown, locale: Locale) {
  if (error instanceof DomainError || error instanceof z.ZodError)
    return {
      status: error instanceof z.ZodError ? 400 : error.statusCode,
      body: errorPayload(error, locale),
    };
  const failure = error as Failure;
  const code = typeof failure?.code === 'string' ? failure.code : '';
  if (code in fileErrors)
    return {
      status: fileErrors[code],
      body: { error: message('fileUnavailable', locale), code: 'fileUnavailable' },
    };
  // Fastify's own request errors (bad JSON, body too large, wrong content type) carry a 4xx status.
  if (code.startsWith('FST_') && failure.statusCode && failure.statusCode < 500)
    return {
      status: failure.statusCode,
      body: { error: message('invalidRequest', locale), code: 'invalidRequest' },
    };
  return { status: 500, body: { error: message('internalError', locale), code: 'internalError' } };
}
export function errorPayload(error: DomainError | z.ZodError, locale: Locale) {
  if (error instanceof DomainError) return { error: message(error.code, locale), code: error.code };
  return {
    error: message('invalidRequest', locale),
    code: 'invalidRequest',
    issues: error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: Object.hasOwn(zh, issue.message)
        ? message(issue.message as MessageCode, locale)
        : message('invalidRequest', locale),
    })),
  };
}
