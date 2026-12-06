import { setTimeout as wait } from 'node:timers/promises';
import { ask, interactive, safeText } from './terminal.mjs';

// 参数中的密钥可能进入 Shell history/进程列表。仅接受隐藏的 TTY 输入或调用者显式提供的环境值。
export async function connect(call, v, key, signal) {
  if (!v.preset) throw new Error('connect 需要 --preset；先用 catalog 查看接入方式。');
  const preset = (await call('/provider-presets')).find((p) => p.id === v.preset);
  if (!preset) throw new Error('未识别的供应商预设。');
  if (preset.authMethod === 'oauth' && !interactive())
    throw new Error('账号授权必须在交互式终端中完成。');
  const apiKey =
    preset.authMethod === 'api_key'
      ? key || (await ask('输入套餐或 API Key（不回显）：', true, signal))
      : undefined;
  if (preset.authMethod === 'api_key' && !apiKey?.trim()) throw new Error('密钥不能为空。');
  signal?.throwIfAborted();
  const saved = await call('/providers', 'POST', {
    name: v.name || preset.name,
    presetId: preset.id,
    ...(v.model ? { model: v.model } : {}),
    apiKey,
  });
  // OAuth 连接先创建再登录。即使用户取消也保留 ID，可直接重试 login，无需创建重复记录。
  console.log(safeText(`连接：${saved.id}  ${saved.name}  (${saved.billing})`));
  if (preset.authMethod === 'oauth') await login(call, saved.id, signal);
}

export async function login(call, providerId, signal) {
  if (!interactive()) throw new Error('浏览器授权需要交互式终端。');
  signal?.throwIfAborted();
  const { id } = await call(`/providers/${providerId}/login`, 'POST');
  let opened = false;
  let lastPrompt;
  let code;
  try {
    for (;;) {
      signal?.throwIfAborted();
      const auth = await call(`/provider-logins/${id}`);
      signal?.throwIfAborted();
      if (auth.status === 'connected') break;
      if (auth.status !== 'waiting' || Date.now() >= auth.expiresAt)
        throw new Error('授权已失败、过期或取消。');
      if (auth.userCode && auth.userCode !== code) {
        code = auth.userCode;
        console.error(safeText('请在供应商验证页输入本次设备码：' + code));
      }
      if (auth.browserReady && !opened) {
        await call(`/provider-logins/${id}/open`, 'POST');
        opened = true;
      }
      if (auth.prompt && auth.prompt.id !== lastPrompt) {
        lastPrompt = auth.prompt.id;
        const choices = auth.prompt.options
          ?.map((o) => `${o.value ?? o.id}: ${o.label}`)
          .join(' / ');
        const value = await ask(
          [auth.prompt.message, choices].filter(Boolean).join(' — '),
          true,
          signal,
        );
        await call(`/provider-logins/${id}/answer`, 'POST', { promptId: lastPrompt, value });
      }
      await wait(600, undefined, { signal });
    }
    console.log('授权成功。请使用 models 查看可用模型，然后以 model 选择模型。');
  } finally {
    await call(`/provider-logins/${id}`, 'DELETE').catch(() => {});
  }
}
