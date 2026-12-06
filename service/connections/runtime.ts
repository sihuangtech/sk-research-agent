import {
  InMemoryCredentialStore,
  type Provider as NativeProvider,
  type Model,
} from '@earendil-works/pi-ai';
import { ModelRuntime } from '@earendil-works/pi-coding-agent';
import type { Provider } from '../../shared/contracts.js';
import { DomainError } from '../errors.js';
import type { SecretStore } from '../providers.js';
import { presetById } from './catalog.js';
import { ConnectionCredentials } from './credentials.js';
import { chatGPTPayload } from './payload.js';
import type { ModelChoice } from '../../shared/providers.js';

// hasKey 是给界面看的快照，不是凭据。内置云端方案不允许直接借用环境变量、
// 其他连接的密钥或免密本地网关的占位值；草稿仍可以先保存再补密钥。
function needsKey(provider: Provider) {
  const preset = presetById(provider.presetId);
  return !!provider.hasKey || Boolean(preset && preset.authMethod !== 'none');
}

export async function connectionRuntime(provider: Provider, secrets: SecretStore) {
  const preset = presetById(provider.presetId);
  const sdkId = preset?.sdkProvider || provider.id;
  const credentials = new ConnectionCredentials(secrets, provider.id, sdkId);
  const runtime = await ModelRuntime.create({
    credentials,
    modelsPath: null,
    refreshOnCreate: false,
  });
  const builtin = preset?.sdkProvider ? runtime.getProvider(sdkId) : undefined;
  if (builtin) {
    const native: NativeProvider = {
      ...builtin,
      // 用当前连接的凭据替代 SDK 的默认取钥逻辑，尤其不能在额度不足时换计费通道。
      auth:
        provider.authMethod === 'oauth'
          ? {
              oauth: builtin.auth.oauth,
            }
          : {
              apiKey: {
                name: 'Connection key',
                resolve: async ({ credential }) =>
                  credential?.key?.trim() ? { auth: { apiKey: credential.key.trim() } } : undefined,
              },
            },
    };
    if (preset?.id === 'chatgpt') {
      const saved = await credentials.read(sdkId);
      const accountModels =
        saved?.type === 'oauth' ? (saved.accountModels as ModelChoice[] | undefined) : undefined;
      if (accountModels)
        native.getModels = () =>
          accountModels.map((m) => ({
            ...(builtin.getModels().find((known) => known.id === m.id) || {
              id: m.id,
              name: m.name,
              provider: sdkId,
              api: 'openai-responses' as const,
              baseUrl: preset.baseUrl,
              reasoning: m.reasoning,
              input: ['text' as const],
              cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
              contextWindow: m.contextWindow,
              maxTokens: m.maxTokens,
            }),
          }));
      native.getAllModels = native.getModels;
      const openai = builtin as NativeProvider<'openai-responses'>;
      native.stream = (model, context, options) =>
        openai.stream(model as Model<'openai-responses'>, context, {
          ...options,
          onPayload: chatGPTPayload,
        } as Parameters<typeof openai.stream>[2]);
      native.streamSimple = (model, context, options) =>
        builtin.streamSimple(model, context, { ...options, onPayload: chatGPTPayload });
    }
    runtime.registerNativeProvider(native);
  } else {
    const saved = await credentials.read(sdkId);
    const key = saved?.type === 'api_key' ? saved.key?.trim() : undefined;
    const custom = await ModelRuntime.create({
      credentials: new InMemoryCredentialStore(),
      modelsPath: null,
      refreshOnCreate: false,
    });
    custom.registerProvider(provider.id, {
      baseUrl: provider.baseUrl,
      api: provider.api,
      authHeader: Boolean(key),
      models: [
        {
          id: provider.model,
          name: provider.model,
          api: provider.api,
          reasoning: provider.reasoning || false,
          input: provider.vision ? ['text', 'image'] : ['text'],
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
          contextWindow: provider.contextWindow,
          maxTokens: provider.maxTokens,
        },
      ],
    });
    // Pi 的自定义免鉴权服务需要一个内存占位值。只对本地/显式自定义免鉴权网关
    // 这么做。Poe 等有固定身份的方案缺少密钥时不能伪装成免鉴权服务。
    if (key) await custom.setRuntimeApiKey(provider.id, key);
    else if (!needsKey(provider)) await custom.setRuntimeApiKey(provider.id, 'local-no-key');
    return { runtime: custom, credentials, sdkId };
  }
  return { runtime, credentials, sdkId };
}
export async function createModelRuntime(provider: Provider, secrets: SecretStore) {
  const { runtime, sdkId, credentials } = await connectionRuntime(provider, secrets);
  const saved = await credentials.read(sdkId);
  if (provider.authMethod === 'oauth') {
    if (saved?.type !== 'oauth') throw new DomainError('keyMissing');
  } else if (needsKey(provider) && (saved?.type !== 'api_key' || !saved.key?.trim())) {
    throw new DomainError('keyMissing');
  }
  const model = runtime.getModel(sdkId, provider.model);
  if (!model) throw new DomainError('invalidModel');
  return { runtime, model };
}
