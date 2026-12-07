import { readFileSync } from 'node:fs';
import { createInstance } from 'i18next';
import languages from '../../shared/languages.json' with { type: 'json' };

// The CLI speaks the language named by SECOND_MOON_LANGUAGE; anything unregistered falls back to
// Simplified Chinese, the CLI's original language. Only the chosen catalog is read from disk.
const requested = process.env.SECOND_MOON_LANGUAGE;
export const locale = languages.some((l) => l.code === requested) ? requested : 'zh-CN';
const catalog = JSON.parse(
  readFileSync(new URL(`../../shared/locales/cli/${locale}.json`, import.meta.url), 'utf8'),
);
const i18n = createInstance();
void i18n.init({
  initAsync: false,
  lng: locale,
  fallbackLng: false,
  keySeparator: false,
  resources: { [locale]: { translation: catalog } },
  interpolation: { escapeValue: false },
});
/** A CLI message in the selected language. */
export const t = (key, values = {}) => String(i18n.t(key, values));
/** The localized title of a research stage; the instruction sent to the model is not translated. */
export const stageTitle = (id) => t(`stage.${id}`);
