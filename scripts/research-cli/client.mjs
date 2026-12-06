import { randomBytes } from 'node:crypto';
import { lstat, mkdir, open, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export function loopback(value) {
  const url = new URL(value);
  if (
    url.protocol !== 'http:' ||
    !['127.0.0.1', '[::1]'].includes(url.hostname) ||
    !url.port ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw new Error('只接受带明确端口的本机回环地址，例如 http://127.0.0.1:4019。');
  return url.origin;
}

export const locale = process.env.SECOND_MOON_LANGUAGE || 'zh-CN';
const statusError = (status, body) => {
  // 只报告公开错误码；绝不打印 HTTP 头、环境或可能包含输入密钥的整段错误响应。
  const code =
    typeof body?.code === 'string' && /^[a-zA-Z0-9_.-]+$/.test(body.code)
      ? body.code
      : 'requestFailed';
  return new Error(`请求失败：${status} ${code}`);
};

export async function lockProfile(dir) {
  await mkdir(dir, { mode: 0o700, recursive: true });
  const s = await lstat(dir);
  if (!s.isDirectory() || (process.getuid && (s.uid !== process.getuid() || s.mode & 0o077)))
    throw new Error('CLI 资料目录必须为当前用户独占的目录（Unix 权限 0700），不能是符号链接。');
  const lock = join(dir, '.active');
  // 启动服务会恢复中断任务。先互斥，避免第二个 CLI 误将正在执行的轮次认作崩溃遗留。
  let fd;
  try {
    fd = await open(lock, 'wx', 0o600);
  } catch (e) {
    if (e.code === 'EEXIST')
      throw new Error(`此 CLI 配置已被占用；若上次崩溃，请先确认进程已退出再移除 ${lock}。`);
    throw e;
  }
  const release = async () => {
    await fd.close();
    await unlink(lock);
  };
  try {
    await fd.writeFile(String(process.pid));
    const entries = await readdir(dir);
    const marker = '.second-moon-cli-profile';
    if (!entries.includes(marker)) {
      if (entries.some((n) => n !== '.active'))
        throw new Error('不会把未知非空目录作为 CLI 配置（尤其不能使用桌面版的数据库目录）。');
      await writeFile(join(dir, marker), 'v1\n', { flag: 'wx', mode: 0o600 });
    } else if ((await readFile(join(dir, marker), 'utf8')) !== 'v1\n')
      throw new Error('CLI 资料目录格式无法识别。');
    return release;
  } catch (error) {
    await release();
    throw error;
  }
}

export async function client() {
  const address = process.env.SECOND_MOON_URL;
  const token = process.env.AGENTIC_TOKEN;
  delete process.env.AGENTIC_TOKEN;
  delete process.env.VITE_AGENTIC_TOKEN;
  if (address) {
    const origin = loopback(address);
    if (!token || token.length < 24) throw new Error('外部本机服务需要明确设置 AGENTIC_TOKEN。');
    const call = async (path, method = 'GET', body) => {
      const result = await fetch(`${origin}/api${path}`, {
        method,
        redirect: 'error',
        signal: AbortSignal.timeout(60000),
        headers: {
          authorization: 'Bearer ' + token,
          'accept-language': locale,
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await result.json();
      if (!result.ok) throw statusError(result.status, data);
      return data;
    };
    return { call, close: async () => {} };
  }
  // 默认直接复用服务的路由和鉴权，不监听端口；临时 bearer 只活在本进程内，不写文件。
  const directory = resolve(
    process.env.SECOND_MOON_CLI_HOME || join(homedir(), '.second-moon', 'cli'),
  );
  const release = await lockProfile(directory);
  try {
    const { createServer } = await import('../../dist/service/server.js').catch((e) => {
      if (e.code === 'ERR_MODULE_NOT_FOUND')
        throw new Error(
          'CLI 运行时尚未构建或依赖不全。请在第二月亮仓库运行 npm ci 和 npm run build。',
        );
      throw e;
    });
    const secret = randomBytes(32).toString('hex');
    const { KeychainSecrets } = await import('../../dist/service/providers.js');
    // 独立凭据命名空间：即使导入的数据中恰好出现相同的连接 UUID，也不能借用桌面端密钥。
    const secrets = new KeychainSecrets('cn.skstudio.researchagent.cli');
    const { app } = await createServer({
      dataDir: directory,
      token: secret,
      scheduler: false,
      secrets,
    });
    const call = async (path, method = 'GET', body) => {
      const r = await app.inject({
        url: '/api' + path,
        method,
        payload: body,
        headers: { authorization: 'Bearer ' + secret, 'accept-language': locale },
      });
      const data = r.json();
      if (r.statusCode >= 300) throw statusError(r.statusCode, data);
      return data;
    };
    return {
      call,
      close: async () => {
        try {
          await app.close();
        } finally {
          await release();
        }
      },
    };
  } catch (error) {
    await release();
    throw error;
  }
}
