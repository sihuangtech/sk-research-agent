import { execFileSync } from 'node:child_process';
import {
  access,
  chmod,
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

// 默认只创建本机测试用未签名安装器。设置 APPLE_INSTALLER_IDENTITY 时进入发布模式：用
// Developer ID Installer 签名整个 .pkg 并单独公证、装订；不能因为 .app 已签名便宣称 .pkg 已签名。
if (process.platform !== 'darwin' || process.argv.length !== 2)
  throw new Error('不接受目标覆盖参数；发布模式只通过环境变量开启。');
const identity = process.env.APPLE_INSTALLER_IDENTITY;
const notary = process.env.APPLE_NOTARY_PROFILE;
if (identity && !identity.startsWith('Developer ID Installer:'))
  throw new Error('发布安装器需要 Developer ID Installer 身份。');
if (identity && !notary) throw new Error('发布安装器需要 APPLE_NOTARY_PROFILE 用于公证。');
const root = resolve(import.meta.dirname, '..');
const version = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).version;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('不支持的 Installer 版本号。');
const bundle = join(root, 'src-tauri/target/release/bundle');
const app = join(bundle, 'macos/Second Moon.app');
const plist = join(app, 'Contents/Info.plist');
const read = (exe, args) => execFileSync(exe, args, { encoding: 'utf8' }).trim();
const run = (exe, args) => execFileSync(exe, args, { stdio: 'inherit' });
const get = (key) => read('/usr/bin/plutil', ['-extract', key, 'raw', '-o', '-', plist]);
const id = 'cn.skstudio.researchagent.desktop';
if (get('CFBundleIdentifier') !== id || get('CFBundleShortVersionString') !== version)
  throw new Error('请先构建当前版本的正式 .app（src-tauri/target/release）。');
const executables = ['agentic-research', 'research-node'].map((f) =>
  join(app, 'Contents/MacOS', f),
);
const arches = executables.map((file) => read('/usr/bin/lipo', ['-archs', file]));
const arch = arches[0];
if (!['arm64', 'x86_64'].includes(arch) || arch !== arches[1])
  throw new Error('要求同架构的原生应用和 CLI runtime；不会用包名猜架构。');
await Promise.all(executables.map((file) => access(file, constants.X_OK)));
await access(join(app, 'Contents/Resources/runtime/scripts/second-moon.mjs'));
const source = join(root, 'scripts/macos');
const pkg = join(
  bundle,
  'pkg',
  `Second Moon_${version}_${arch === 'arm64' ? 'aarch64' : 'x64'}${identity ? '' : '-local'}.pkg`,
);
await mkdir(dirname(pkg), { recursive: true });
const work = await mkdtemp(join(tmpdir(), 'second-moon-pkg-'));
try {
  const payload = join(work, 'payload');
  const scripts = join(work, 'scripts');
  await mkdir(payload);
  await mkdir(scripts);
  // 利用系统 ditto 保留应用内的签名、权限、符号链接等元数据，既不重签也不改动 .app。
  run('/usr/bin/ditto', [app, join(payload, 'Second Moon.app')]);
  for (const name of ['preinstall', 'postinstall', 'install-cli', 'launcher']) {
    const path = join(scripts, name);
    await copyFile(
      name === 'launcher' ? join(source, 'secondmoon') : join(source, 'installer', name),
      path,
    );
    await chmod(path, 0o755);
  }
  const config = join(work, 'components.plist');
  const properties = [
    {
      RootRelativeBundlePath: 'Second Moon.app',
      BundleHasStrictIdentifier: true,
      BundleIsRelocatable: false,
      BundleIsVersionChecked: true,
      BundleOverwriteAction: 'upgrade',
    },
  ];
  await writeFile(config, JSON.stringify(properties));
  run('/usr/bin/plutil', ['-convert', 'xml1', config]);
  const component = 'second-moon-component.pkg';
  run('/usr/bin/pkgbuild', [
    '--root',
    payload,
    '--install-location',
    '/Applications',
    '--identifier',
    id + '.installer',
    '--version',
    version,
    '--component-plist',
    config,
    '--ownership',
    'recommended',
    '--scripts',
    scripts,
    join(work, component),
  ]);

  // 只向启动卷系统域安装。架构与真实 Mach-O 一致，不允许安装器把命令或 .app 移至用户目录。
  const dist = join(work, 'Distribution');
  await writeFile(
    dist,
    `<?xml version="1.0" encoding="UTF-8"?>
<installer-gui-script minSpecVersion="2">
  <title>Second Moon${identity ? '' : ' (Local Test)'}</title>
  <options customize="never" require-scripts="false" hostArchitectures="${arch}"/>
  <domains enable_anywhere="false" enable_currentUserHome="false" enable_localSystem="true"/>
  <choices-outline><line choice="main"/></choices-outline>
  <choice id="main" visible="false"><pkg-ref id="${id}.installer"/></choice>
  <pkg-ref id="${id}.installer" version="${version}" onConclusion="none">#${component}</pkg-ref>
  <pkg-ref id="${id}.installer"><must-close><app id="${id}"/></must-close></pkg-ref>
</installer-gui-script>`,
  );
  const archive = join(work, 'local.pkg');
  const signing = identity ? ['--sign', identity, '--timestamp'] : [];
  run('/usr/bin/productbuild', [
    '--distribution',
    dist,
    '--package-path',
    work,
    ...signing,
    archive,
  ]);
  // 临时生成成功后才发布本机产物；不破坏之前的有效包，也不碰钥匙串或访问网络。
  const check = join(work, 'inspection');
  run('/usr/sbin/pkgutil', ['--expand', archive, check]);
  await access(join(check, component, 'Bom'));
  const output = await mkdtemp(join(dirname(pkg), '.stage-'));
  try {
    const next = join(output, 'local.pkg');
    await copyFile(archive, next);
    // Tauri 若在打包中途重建了 .app，就不能把旧快照冒充本次构建；保留原输出，请在构建结束后重跑。
    run('/usr/bin/diff', ['-qr', join(payload, 'Second Moon.app'), app]);
    await rename(next, pkg);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
  if (identity) {
    run('/usr/sbin/pkgutil', ['--check-signature', pkg]);
    run('/usr/bin/xcrun', ['notarytool', 'submit', pkg, '--keychain-profile', notary, '--wait']);
    run('/usr/bin/xcrun', ['stapler', 'staple', pkg]);
    run('/usr/bin/xcrun', ['stapler', 'validate', pkg]);
    run('/usr/sbin/spctl', ['--assess', '--type', 'install', pkg]);
    console.log('已生成签名并公证的安装器：' + pkg);
  } else console.log('已生成本机测试安装器（未签名、未公证）：' + pkg);
} finally {
  await rm(work, { recursive: true, force: true });
}
