import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Provider } from '../../shared/contracts.js';
import { providerBrandId } from '../../shared/provider-catalog.js';
import { presetById, presetModels } from '../connections/catalog.js';
import { connectionRuntime, createModelRuntime } from '../connections/runtime.js';
import { fixture } from './helpers.js';

const routes = [
  ['qwen-personal', 'qwen', 'token-plan.maas.qwencloudapi.com'],
  ['qwen-personal-cn', 'qwen', 'token-plan.maas.qianwenaiapi.com'],
  ['mimo-plan-ams', 'mimo', 'token-plan-ams.xiaomimimo.com'],
  ['mimo-plan-sgp', 'mimo', 'token-plan-sgp.xiaomimimo.com'],
  ['opencode-go', 'opencode-go', 'opencode.ai'],
  ['poe-plan', 'poe-plan', 'api.poe.com'],
] as const;

test('new subscription routes resolve their model and credentials without automations or API fallback', async () => {
  const f = await fixture();
  try {
    for (const [id, brand, host] of routes) {
      const preset = presetById(id)!;
      assert.equal(providerBrandId(id), brand);
      assert.equal(preset.authMethod, 'api_key');
      assert.equal(preset.interactiveOnly, true);
      assert.equal(preset.billing, id === 'poe-plan' ? 'subscription' : 'coding-plan');
      assert.ok((await presetModels(preset)).length, id);
      const key = `test-only-${id}`;
      const p: Provider = await f.call('/providers', 'POST', {
        name: id,
        presetId: id,
        apiKey: key,
        baseUrl: 'https://not-the-plan.example',
      });
      const { runtime, model } = await createModelRuntime(p, f.secrets);
      assert.equal(model.baseUrl, p.baseUrl);
      assert.equal(new URL(model.baseUrl).hostname, host);
      assert.equal((await runtime.getAuth(model))?.auth.apiKey, key);
      // 同一厂商的第二个账号既不能读走第一个账号的密钥，也不能借用本地免密占位符。
      const empty: Provider = await f.call('/providers', 'POST', {
        name: id,
        presetId: id,
        apiKey: '  ',
      });
      const scoped = await connectionRuntime(empty, f.secrets);
      assert.equal(await scoped.runtime.getAuth(scoped.sdkId), undefined);
      await assert.rejects(createModelRuntime(empty, f.secrets), { code: 'keyMissing' });
      const denied = await f.server.app.inject({
        url: '/api/automations',
        method: 'POST',
        headers: { authorization: `Bearer ${f.token}` },
        payload: {
          projectId: f.project.id,
          providerId: p.id,
          name: 'blocked',
          prompt: 'x',
          intervalMinutes: 5,
        },
      });
      assert.equal(denied.statusCode, 400, id);
    }
    for (const id of ['qwen-token', 'qwen-token-cn']) {
      const preset = presetById(id)!;
      const p: Provider = await f.call('/providers', 'POST', {
        name: id,
        presetId: id,
        apiKey: 'team-key',
      });
      assert.equal((await createModelRuntime(p, f.secrets)).model.baseUrl, preset.baseUrl);
    }
    const openai: Provider = await f.call('/providers', 'POST', {
      name: 'empty API',
      presetId: 'openai-api',
    });
    await assert.rejects(createModelRuntime(openai, f.secrets), { code: 'keyMissing' });
    const local: Provider = await f.call('/providers', 'POST', {
      name: 'local',
      presetId: 'ollama',
      model: 'my-local',
    });
    assert.equal((await createModelRuntime(local, f.secrets)).model.id, 'my-local');
  } finally {
    await f.close();
  }
});
