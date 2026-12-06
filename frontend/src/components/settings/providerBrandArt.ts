import claude from '@lobehub/icons-static-svg/icons/claude-color.svg?url';
import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg?url';
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg?url';
import grok from '@lobehub/icons-static-svg/icons/grok.svg?url';
import kimi from '@lobehub/icons-static-svg/icons/kimi-color.svg?url';
import lmstudio from '@lobehub/icons-static-svg/icons/lmstudio.svg?url';
import minimax from '@lobehub/icons-static-svg/icons/minimax-color.svg?url';
import mistral from '@lobehub/icons-static-svg/icons/mistral-color.svg?url';
import ollama from '@lobehub/icons-static-svg/icons/ollama.svg?url';
import openai from '@lobehub/icons-static-svg/icons/openai.svg?url';
import opencode from '@lobehub/icons-static-svg/icons/opencode.svg?url';
import openrouter from '@lobehub/icons-static-svg/icons/openrouter-color.svg?url';
import poe from '@lobehub/icons-static-svg/icons/poe-color.svg?url';
import qwen from '@lobehub/icons-static-svg/icons/qwen-color.svg?url';
import siliconCloud from '@lobehub/icons-static-svg/icons/siliconcloud-color.svg?url';
import volcengine from '@lobehub/icons-static-svg/icons/volcengine-color.svg?url';
import mimo from '@lobehub/icons-static-svg/icons/xiaomimimo.svg?url';
import zai from '@lobehub/icons-static-svg/icons/zai.svg?url';

// 显式导入实际接入的品牌；Vite 只打包这些静态资源，设置页面不向图片 CDN、厂商
// 或第三方发送请求。Lobe Icons 是独立的标识库，不是厂商的认证 SDK。
type Mark = { url: string; mono?: true };
export const providerBrandArt = new Map<string, Mark>([
  ['openai', { url: openai, mono: true }],
  ['anthropic-api', { url: claude }],
  ['gemini-api', { url: gemini }],
  ['grok-api', { url: grok, mono: true }],
  ['deepseek-api', { url: deepseek }],
  ['openrouter-api', { url: openrouter }],
  ['mistral-api', { url: mistral }],
  ['kimi', { url: kimi }],
  ['zai', { url: zai, mono: true }],
  ['minimax', { url: minimax }],
  ['qwen', { url: qwen }],
  ['mimo', { url: mimo, mono: true }],
  ['siliconflow-api', { url: siliconCloud }],
  ['volcengine-api', { url: volcengine }],
  ['ollama', { url: ollama, mono: true }],
  ['lmstudio', { url: lmstudio, mono: true }],
  ['opencode-go', { url: opencode, mono: true }],
  ['poe-plan', { url: poe }],
]);
