import type { Provider } from '../../../../shared/contracts';
import type { ProviderGroup } from '../../../../shared/provider-catalog';
import type { BillingMode } from '../../../../shared/providers';

// 本地模型和自定义无鉴权网关允许空密钥；已知云供应商只能使用此连接自己的凭据。
export function missingCredentials(provider: Provider) {
  return Boolean(
    !provider.hasKey &&
      provider.authMethod !== 'none' &&
      (provider.authMethod === 'oauth' || provider.presetId),
  );
}

export function canTestConnection(provider: Provider) {
  return Boolean(provider.model.trim() && !missingCredentials(provider));
}

export function connectionSnapshot(provider: Provider) {
  // 验证状态只描述此次测试的模型、端点和账号。凭据本身永不进指纹，替换密钥时显式失效。
  return JSON.stringify([
    provider.id,
    provider.model,
    provider.baseUrl,
    provider.api,
    provider.authMethod,
    provider.billing,
    provider.contextWindow,
    provider.maxTokens,
    !!provider.reasoning,
    !!provider.vision,
    provider.hasKey,
    provider.accountLabel,
  ]);
}

export function draftChanged(draft: Provider, saved: Provider, newKey: string) {
  // 测试接口只接收已保存连接的 ID。草稿或密钥有改动时禁测，防止测了旧模型却给新模型打勾。
  return Boolean(
    newKey || draft.name !== saved.name || connectionSnapshot(draft) !== connectionSnapshot(saved),
  );
}

export type CatalogFilter = 'allMethods' | 'oauth' | 'coding-plan' | 'api' | 'local';
export function filterCatalog(groups: ProviderGroup[], filter: CatalogFilter) {
  // 筛选的是品牌内的接入方式，不只是品牌本身；同一品牌的套餐密钥不能出现在账号登录页。
  if (filter === 'allMethods') return groups;
  return groups
    .map((group) => ({
      ...group,
      presets: group.presets.filter((p) =>
        filter === 'oauth'
          ? p.authMethod === 'oauth'
          : filter === 'coding-plan'
            ? p.authMethod === 'api_key' &&
              (p.billing === 'coding-plan' || p.billing === 'subscription')
            : p.billing === filter,
      ),
    }))
    .filter((group) => group.presets.length > 0);
}

export function billingLabel(id?: string, billing: BillingMode = 'api') {
  return id === 'poe-plan' ? 'poePoints' : billing;
}
