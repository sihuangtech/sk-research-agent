import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { groupProviderPresets } from '../../shared/provider-catalog.js';
import { presets } from '../connections/catalog.js';

test('catalog and saved presets resolve offline brand art, with an explicit neutral fallback', async () => {
  // 让 Vite 解析真实 npm 子路径与静态资源，同时禁用端口和文件监听。
  // 这样不需要启动桌面或访问个人账号，也能测到包升级后素材是否缺失。
  const vite = await createServer({
    root: fileURLToPath(new URL('../../frontend', import.meta.url)),
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { ProviderBrandMark } = await vite.ssrLoadModule(
      '/src/components/settings/ProviderBrandMark.tsx',
    );
    const render = (id: string) => renderToStaticMarkup(createElement(ProviderBrandMark, { id }));
    const ids = new Set([
      ...presets.map((p) => p.id),
      ...groupProviderPresets(presets).map((g) => g.id),
    ]);
    for (const id of ids) {
      const html = render(id);
      assert.match(html, /aria-hidden="true"/, id);
      assert.doesNotMatch(html, /(?:src|href)="https?:/i, id);
      if (id === 'groq-api') assert.match(html, /lucide-plug/, id);
      else assert.doesNotMatch(html, /lucide-plug/, id);
    }
    assert.match(render('user-defined-endpoint'), /lucide-plug/);
  } finally {
    await vite.close();
  }
});
