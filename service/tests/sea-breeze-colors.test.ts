import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(
  new URL('../../frontend/src/styles/sea-breeze.css', import.meta.url),
  'utf8',
);

// WCAG 相对亮度：sRGB 要先线性化，不能直接用 RGB 通道平均值估算文字是否清晰。
function luminance(hex: string) {
  const rgb = [1, 3, 5]
    .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

test('Sea Breeze text, actions and focus remain legible in both desktop palettes', () => {
  const palettes = [...css.matchAll(/:root(?:\[data-theme="light"\])?\s*\{([^}]+)\}/g)];
  assert.equal(palettes.length, 2);
  for (const [, block] of palettes) {
    const tokens = Object.fromEntries(
      [...block.matchAll(/--([a-z-]+):\s*(#[a-f\d]{6});/gi)].map(([, k, v]) => [k, v]),
    );
    const check = (a: string, b: string, minimum: number) => {
      const first = luminance(tokens[a]),
        second = luminance(tokens[b]);
      const ratio = (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
      assert.ok(ratio >= minimum, `${a} on ${b}: ${ratio.toFixed(2)}:1`);
    };
    for (const foreground of [
      'ink',
      'subtle',
      'muted',
      'accent',
      'link',
      'warn',
      'error',
      'success',
    ]) {
      for (const surface of ['paper', 'rail', 'panel', 'raised', 'active'])
        check(foreground, surface, 4.5);
    }
    check('on-button', 'button', 4.5);
    check('on-button', 'button-hover', 4.5);
    check('error', 'error-surface', 4.5);
    check('warn', 'warn-surface', 4.5);
    check('ink', 'editor-selection', 4.5);
    check('rule', 'paper', 3);
    check('rule', 'panel', 3);
  }
});
