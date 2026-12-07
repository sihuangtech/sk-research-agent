import { execFileSync, spawnSync } from 'node:child_process';
import { chmod, copyFile, cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Packages the installed official Node runtime and npm release artifacts; never builds upstream agents.
const root = resolve(import.meta.dirname, '..');
const runtime = join(root, 'src-tauri', 'runtime');
const target = execFileSync('rustc', ['--print', 'host-tuple'], { encoding: 'utf8' }).trim();
if (process.env.CARGO_BUILD_TARGET && process.env.CARGO_BUILD_TARGET !== target)
  throw new Error('请在目标平台原生构建，Node 与原生 npm 依赖必须匹配目标架构');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
function run(args, cwd) {
  const r = spawnSync(npm, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) throw new Error(`npm ${args.join(' ')} 失败`);
}
// TypeScript 不会删除已移除模块的旧 JS；每次只从源码生成干净的桌面运行时。
await rm(join(root, 'dist'), { recursive: true, force: true });
run(['exec', '--', 'tsc'], root);
await mkdir(runtime, { recursive: true });
await mkdir(join(runtime, 'frontend'), { recursive: true });
// 只打包本次编译的服务；不要把旧版本遗留的更新源或已删除模块带入安装包。
await rm(join(runtime, 'dist'), { recursive: true, force: true });
await cp(join(root, 'dist'), join(runtime, 'dist'), { recursive: true });
// CLI 与桌面共用编译后的服务，但默认使用独立本机数据目录。只带入口、模块和阶段定义，
// 不复制项目源码、私有配置或开发用 .env。用户可直接借用安装包自带的 Node。
await mkdir(join(runtime, 'scripts'), { recursive: true });
await mkdir(join(runtime, 'shared'), { recursive: true });
await copyFile(join(root, 'scripts/second-moon.mjs'), join(runtime, 'scripts/second-moon.mjs'));
await cp(join(root, 'scripts/research-cli'), join(runtime, 'scripts/research-cli'), {
  recursive: true,
});
await copyFile(
  join(root, 'shared/research-workflow.json'),
  join(runtime, 'shared/research-workflow.json'),
);
// The CLI reads its messages from the shared catalogs, one file per registered language.
await copyFile(join(root, 'shared/languages.json'), join(runtime, 'shared/languages.json'));
await cp(join(root, 'shared/locales/cli'), join(runtime, 'shared/locales/cli'), {
  recursive: true,
});
// Install outside the checkout: a parent workspace must not satisfy missing production modules.
const isolated = await mkdtemp(join(tmpdir(), 'second-moon-production-'));
try {
  await mkdir(join(isolated, 'frontend'));
  for (const path of ['package.json', 'package-lock.json', 'frontend/package.json']) {
    await copyFile(join(root, path), join(isolated, path));
    await copyFile(join(root, path), join(runtime, path));
  }
  run(['ci', '--omit=dev', '--workspaces=false', '--ignore-scripts'], isolated);
  await cp(join(runtime, 'dist'), join(isolated, 'dist'), { recursive: true });
  execFileSync(
    process.execPath,
    ['--input-type=module', '-e', "await import('./dist/service/server.js')"],
    { cwd: isolated, stdio: 'inherit' },
  );
  await cp(join(isolated, 'node_modules'), join(runtime, 'node_modules'), {
    recursive: true,
    verbatimSymlinks: true,
  });
} finally {
  await rm(isolated, { recursive: true, force: true });
}
if (process.platform === 'linux') {
  const { pruneRuntime } = await import('./linux/prune-runtime.mjs');
  pruneRuntime(join(runtime, 'node_modules'));
}
// A notarized release needs every native npm module signed; local test builds stay unsigned.
const identity = process.env.APPLE_SIGNING_IDENTITY;
if (process.platform === 'darwin' && identity?.startsWith('Developer ID Application:')) {
  const { signRuntime } = await import('./macos/sign-runtime.mjs');
  signRuntime(runtime, identity);
}
const binaries = join(root, 'src-tauri', 'binaries');
await mkdir(binaries, { recursive: true });
const nodePath = join(
  binaries,
  `research-node-${target}${process.platform === 'win32' ? '.exe' : ''}`,
);
if (process.platform === 'darwin') {
  const arch = { arm64: 'arm64', x64: 'x86_64' }[process.arch];
  if (!arch || !target.startsWith(process.arch === 'arm64' ? 'aarch64-' : 'x86_64-'))
    throw new Error('Node and Rust must match the native macOS target');
  const slices = execFileSync('lipo', ['-archs', process.execPath], { encoding: 'utf8' })
    .trim()
    .split(/\s+/);
  if (!slices.includes(arch))
    throw new Error('Installed Node runtime lacks the target architecture');
  if (slices.length > 1)
    execFileSync('lipo', [process.execPath, '-thin', arch, '-output', nodePath]);
  else await copyFile(process.execPath, nodePath);
} else await copyFile(process.execPath, nodePath);
await chmod(nodePath, 0o755);
if (process.platform === 'win32') {
  const launcher = join(binaries, 'secondmoon-windows.exe');
  execFileSync(
    'rustc',
    [
      '--edition=2021',
      '-C',
      'opt-level=s',
      '-C',
      'strip=symbols',
      '-C',
      'panic=abort',
      '-C',
      'target-feature=+crt-static',
      join(root, 'scripts/windows/secondmoon.rs'),
      '-o',
      launcher,
    ],
    { stdio: 'inherit' },
  );
  if (process.env.SECOND_MOON_SIGN_WINDOWS_CLI === '1') {
    const { signLauncher } = await import('./windows/sign-launcher.mjs');
    signLauncher(launcher);
  }
}
console.log(`已准备官方 Node 运行时及 npm 发布依赖：${target}`);
