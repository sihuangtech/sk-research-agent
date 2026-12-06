import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Provider } from '../../shared/contracts.js';
import { groupProviderPresets } from '../../shared/provider-catalog.js';
import {
  billingLabel,
  canTestConnection,
  connectionSnapshot,
  draftChanged,
  filterCatalog,
} from '../../frontend/src/components/settings/connectionState.js';
import { presets } from '../connections/catalog.js';

const saved: Provider = {
  id: 'a',
  name: 'Research',
  baseUrl: 'https://example.test',
  api: 'openai-completions',
  model: 'model-a',
  contextWindow: 8192,
  maxTokens: 2048,
  hasKey: true,
  authMethod: 'api_key',
  billing: 'api',
  presetId: 'openai-api',
};

test('connection tests are only offered for saved models with the right credentials', () => {
  assert.equal(canTestConnection(saved), true);
  assert.equal(canTestConnection({ ...saved, model: ' ' }), false);
  assert.equal(canTestConnection({ ...saved, hasKey: false }), false);
  assert.equal(canTestConnection({ ...saved, authMethod: 'oauth', hasKey: false }), false);
  assert.equal(canTestConnection({ ...saved, authMethod: 'none', hasKey: false }), true);
  assert.equal(canTestConnection({ ...saved, presetId: undefined, hasKey: false }), true);
  assert.equal(draftChanged({ ...saved }, saved, ''), false);
  assert.equal(draftChanged({ ...saved, model: 'model-b' }, saved, ''), true);
  assert.equal(draftChanged({ ...saved, baseUrl: 'https://another.test' }, saved, ''), true);
  assert.equal(draftChanged(saved, saved, 'new-secret'), true);
  assert.notEqual(connectionSnapshot(saved), connectionSnapshot({ ...saved, hasKey: false }));
});

test('catalog filters remove other billing options inside each brand, without changing the source', () => {
  const groups = groupProviderPresets(presets);
  const accounts = filterCatalog(groups, 'oauth');
  assert.ok(accounts.length);
  assert.deepEqual(
    accounts.find((g) => g.id === 'openai')?.presets.map((p) => p.id),
    ['chatgpt'],
  );
  assert.ok(accounts.every((g) => g.presets.every((p) => p.authMethod === 'oauth')));
  for (const method of ['coding-plan', 'api', 'local'] as const) {
    const filtered = filterCatalog(groups, method);
    assert.ok(filtered.length);
    assert.ok(
      filtered.every(
        (g) =>
          g.presets.length &&
          g.presets.every(
            (p) =>
              p.billing === method ||
              (method === 'coding-plan' &&
                p.billing === 'subscription' &&
                p.authMethod === 'api_key'),
          ),
      ),
    );
  }
  assert.equal(
    filterCatalog(groups, 'allMethods').flatMap((g) => g.presets).length,
    presets.length,
  );
  assert.equal(billingLabel('poe-plan', 'coding-plan'), 'poePoints');
  assert.equal(billingLabel('kimi-plan', 'coding-plan'), 'coding-plan');
});
