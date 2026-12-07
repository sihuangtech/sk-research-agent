import { setTimeout as wait } from 'node:timers/promises';
import { t } from './messages.mjs';
import { ask, interactive, safeText } from './terminal.mjs';

// 参数中的密钥可能进入 Shell history/进程列表。仅接受隐藏的 TTY 输入或调用者显式提供的环境值。
export async function connect(call, v, key, signal) {
  if (!v.preset) throw new Error(t('presetRequired'));
  const preset = (await call('/provider-presets')).find((p) => p.id === v.preset);
  if (!preset) throw new Error(t('unknownPreset'));
  if (preset.authMethod === 'oauth' && !interactive()) throw new Error(t('oauthInteractive'));
  const apiKey =
    preset.authMethod === 'api_key' ? key || (await ask(t('enterKey'), true, signal)) : undefined;
  if (preset.authMethod === 'api_key' && !apiKey?.trim()) throw new Error(t('keyEmpty'));
  signal?.throwIfAborted();
  const saved = await call('/providers', 'POST', {
    name: v.name || preset.name,
    presetId: preset.id,
    ...(v.model ? { model: v.model } : {}),
    apiKey,
  });
  // OAuth 连接先创建再登录。即使用户取消也保留 ID，可直接重试 login，无需创建重复记录。
  console.log(
    safeText(t('connectionSaved', { id: saved.id, name: saved.name, billing: saved.billing })),
  );
  if (preset.authMethod === 'oauth') await login(call, saved.id, signal);
}

export async function login(call, providerId, signal) {
  if (!interactive()) throw new Error(t('browserInteractive'));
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
        throw new Error(t('signInFailed'));
      if (auth.userCode && auth.userCode !== code) {
        code = auth.userCode;
        console.error(safeText(t('deviceCode', { code })));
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
    console.log(t('signInDone'));
  } finally {
    await call(`/provider-logins/${id}`, 'DELETE').catch(() => {});
  }
}
