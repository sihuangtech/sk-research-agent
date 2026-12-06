import { InMemoryCredentialStore } from '@earendil-works/pi-ai';
import { ModelRuntime } from '@earendil-works/pi-coding-agent';
import type { ModelChoice, ProviderPreset } from '../../shared/providers.js';
import catalog from './presets.json' with { type: 'json' };
import apiCatalog from './api-presets.json' with { type: 'json' };

export const presets = [...catalog, ...apiCatalog] as ProviderPreset[];
const catalogRuntime = ModelRuntime.create({
  credentials: new InMemoryCredentialStore(),
  modelsPath: null,
  refreshOnCreate: false,
});
export const presetById = (id?: string) => presets.find((p) => p.id === id);

// OpenCode Go 按模型分别使用 Anthropic、Google 或 OpenAI 协议。显示和保存 SDK
// 提供的该模型专用 Go 端点，避免让用户把共同的套餐入口误认为实际请求的完整 URL。
export async function presetEndpoint(preset: ProviderPreset, modelId: string) {
  if (preset.id === 'opencode-go' && preset.sdkProvider) {
    const model = (await catalogRuntime).getModel(preset.sdkProvider, modelId);
    if (model?.baseUrl) return model.baseUrl;
  }
  return preset.baseUrl;
}

export async function presetModels(preset: ProviderPreset): Promise<ModelChoice[]> {
  const runtime = await catalogRuntime;
  const models = preset.sdkProvider ? runtime.getModels(preset.sdkProvider) : [];
  return (preset.models || models.map((m) => m.id)).map((id) => {
    const model = models.find((m) => m.id === id);
    return {
      id,
      name: model?.name || id,
      api: (model?.api as ModelChoice['api']) || preset.api,
      contextWindow: model?.contextWindow || 128000,
      maxTokens: model?.maxTokens || 8192,
      reasoning: model?.reasoning || false,
      vision: model?.input.includes('image') || false,
    };
  });
}
