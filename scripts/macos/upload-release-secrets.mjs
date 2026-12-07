#!/usr/bin/env node
// 把 macOS 签名与公证所需的密钥一次性存入 GitHub 仓库 Secrets（见 docs/releasing.zh.md）。
// 由维护者在自己的终端运行：证书导出密码随机生成，证书、私钥和 .p8 只经过本次运行的
// 私有临时目录，结束即删除；脚本只打印 Secret 名称，从不打印它们的值。
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { createInterface } from 'node:readline/promises';

if (process.platform !== 'darwin') throw new Error('请在存有证书的 Mac 上运行。');
const repo = process.argv[2] || 'sihuangtech/sk-research-agent';
const run = (bin, args, options = {}) =>
  execFileSync(bin, args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'], ...options });
// 只检查当前账号：gh 登录多个账号时，其他账号的令牌失效也会让 `gh auth status` 失败。
try {
  run('gh', ['auth', 'status', '--active'], { stdio: 'ignore' });
} catch {
  throw new Error('GitHub CLI 当前账号未登录，请先运行 gh auth login。');
}
const admin = run('gh', ['api', `repos/${repo}`, '--jq', '.permissions.admin']).trim();
if (admin !== 'true') throw new Error(`当前 GitHub 账号不是 ${repo} 的管理员，无法设置 Secrets。`);

const io = createInterface({ input: process.stdin, output: process.stdout });
const keyDir = join(homedir(), '.appstoreconnect/private_keys');
const found = existsSync(keyDir)
  ? readdirSync(keyDir).filter((n) => /^AuthKey_\w+\.p8$/.test(n))
  : [];
const fallback = found.length === 1 ? join(keyDir, found[0]) : '';
const p8 =
  (
    await io.question(`公证用 .p8 文件路径${fallback ? `（回车使用 ${fallback}）` : ''}：`)
  ).trim() || fallback;
if (!/^AuthKey_\w+\.p8$/.test(basename(p8)) || !existsSync(p8))
  throw new Error('找不到 AuthKey_<Key ID>.p8 文件。');
const keyId = basename(p8, '.p8').slice('AuthKey_'.length);
const issuer = (
  await io.question('Issuer ID（App Store Connect → 用户和访问 → 集成 → App Store Connect API）：')
).trim();
if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(issuer))
  throw new Error('Issuer ID 应是 UUID 格式，例如 69a6de7f-xxxx-xxxx-xxxx-xxxxxxxxxxxx。');

const work = mkdtempSync(join(tmpdir(), 'second-moon-secrets-'));
try {
  const exported = randomBytes(24).toString('hex');
  const env = { ...process.env, EXPORTED: exported };
  console.log(
    '\nmacOS 会弹窗请求导出钥匙串中的证书私钥，请输入登录密码并点「允许」（可能有多次）。',
  );
  run('security', [
    'export',
    '-k',
    join(homedir(), 'Library/Keychains/login.keychain-db'),
    '-t',
    'identities',
    '-f',
    'pkcs12',
    '-P',
    exported,
    '-o',
    join(work, 'all.p12'),
  ]);
  const pem = run(
    '/usr/bin/openssl',
    ['pkcs12', '-in', join(work, 'all.p12'), '-passin', 'env:EXPORTED', '-nodes'],
    { env },
  );
  // 每个 PEM 块前带 Bag Attributes；证书与其私钥共享同一个 localKeyID。
  const blocks = pem.split(/(?=Bag Attributes)/).map((text) => ({
    text,
    id: /localKeyID: ([\dA-F ]+)/.exec(text)?.[1].trim(),
    cert: /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/.exec(text)?.[0],
    key: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----[\s\S]+?-----END (?:RSA |EC )?PRIVATE KEY-----/.exec(
      text,
    )?.[0],
  }));
  const intermediate = (() => {
    try {
      return run('security', [
        'find-certificate',
        '-a',
        '-c',
        'Developer ID Certification Authority',
        '-p',
      ]);
    } catch {
      return '';
    }
  })();
  const valid = (cert) => {
    try {
      run('/usr/bin/openssl', ['x509', '-noout', '-checkend', '0'], { input: cert });
      return true;
    } catch {
      return false;
    }
  };
  const labelOf = (kind, text) =>
    new RegExp(`${kind}:[^/\\n,]+\\([A-Z\\d]{10}\\)`).exec(text)?.[0] || kind;
  const pack = (kind) => {
    // 只用未过期、带私钥的证书；同类证书不止一张时不替维护者挑选。
    const matches = blocks.filter(
      (b) => b.cert && b.text.includes(`${kind}:`) && blocks.some((k) => k.key && k.id === b.id),
    );
    const usable = matches.filter((b) => valid(b.cert));
    if (usable.length > 1)
      throw new Error(
        `找到多张 ${kind} 证书，请在钥匙串中只保留要用的那张：\n` +
          usable.map((b) => `  ${labelOf(kind, b.text)}`).join('\n'),
      );
    const cert = usable[0];
    const key = cert && blocks.find((b) => b.key && b.id === cert.id);
    if (!cert || !key) return null;
    const label = labelOf(kind, cert.text);
    writeFileSync(join(work, 'cert.pem'), `${cert.cert}\n${intermediate}`, { mode: 0o600 });
    writeFileSync(join(work, 'key.pem'), `${key.key}\n`, { mode: 0o600 });
    const password = randomBytes(24).toString('hex');
    run(
      '/usr/bin/openssl',
      [
        'pkcs12',
        '-export',
        '-in',
        join(work, 'cert.pem'),
        '-inkey',
        join(work, 'key.pem'),
        '-name',
        label,
        '-passout',
        'env:PACKED',
        '-out',
        join(work, 'one.p12'),
      ],
      { env: { ...process.env, PACKED: password } },
    );
    const body = readFileSync(join(work, 'one.p12')).toString('base64');
    rmSync(join(work, 'key.pem'));
    return { label, body, password };
  };
  const app = pack('Developer ID Application');
  if (!app) throw new Error('登录钥匙串里没有带私钥的 Developer ID Application 证书。');
  const installer = pack('Developer ID Installer');
  const secrets = {
    APPLE_CERTIFICATE: app.body,
    APPLE_CERTIFICATE_PASSWORD: app.password,
    APPLE_API_ISSUER: issuer,
    APPLE_API_KEY: keyId,
    APPLE_API_KEY_P8: readFileSync(p8, 'utf8'),
    ...(installer && {
      APPLE_INSTALLER_CERTIFICATE: installer.body,
      APPLE_INSTALLER_CERTIFICATE_PASSWORD: installer.password,
    }),
  };
  console.log(`\n将上传到 ${repo}：`);
  console.log(`  应用签名证书：${app.label}`);
  console.log(`  安装器证书：${installer ? installer.label : '无（只发布 DMG）'}`);
  console.log(`  公证密钥：${keyId}（Issuer ${issuer}）`);
  const answer = await io.question('请确认以上都是公司账号下的证书和密钥。输入 y 上传：');
  io.close();
  // 取消时不能直接退出进程：下面的 finally 必须删除临时目录里导出的证书和私钥。
  if (answer.trim().toLowerCase() !== 'y') console.log('已取消，没有上传任何内容。');
  else {
    for (const [name, value] of Object.entries(secrets)) {
      run('gh', ['secret', 'set', name, '--repo', repo], {
        input: value,
        stdio: ['pipe', 'ignore', 'inherit'],
      });
      console.log(`已设置 ${name}`);
    }
    console.log(`\n全部 Secret 已存入 ${repo}。`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
