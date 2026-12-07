import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';
import { verifyRuntime } from './verify-desktop-runtime.mjs';

const root = resolve(import.meta.dirname, '..');
process.chdir(root);
const env = process.env;
const required = (key) => {
  if (!env[key]) throw new Error('Required for public distribution: ' + key);
  return env[key];
};
const run = (bin, args) => execFileSync(bin, args, { cwd: root, stdio: 'inherit' });
const mac = process.platform === 'darwin';
if (!mac && process.platform !== 'win32')
  throw new Error('Build on the target Mac or Windows host.');
if (env.CARGO_BUILD_TARGET || env.CARGO_TARGET_DIR)
  throw new Error('Use native target and standard bundle paths.');
if (process.argv.length > 2)
  throw new Error('This release command does not accept target overrides.');
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const config = mac
  ? {}
  : {
      bundle: {
        windows: {
          certificateThumbprint: required('WINDOWS_CERTIFICATE_THUMBPRINT'),
          timestampUrl: required('WINDOWS_TIMESTAMP_URL'),
          digestAlgorithm: 'sha256',
        },
      },
    };
if (mac) {
  if (!required('APPLE_SIGNING_IDENTITY').startsWith('Developer ID Application:'))
    throw new Error('A Developer ID Application identity is required.');
  required('APPLE_NOTARY_PROFILE');
  if (
    !(env.APPLE_ID && env.APPLE_PASSWORD && env.APPLE_TEAM_ID) &&
    !(env.APPLE_API_ISSUER && env.APPLE_API_KEY && env.APPLE_API_KEY_PATH)
  )
    throw new Error('Configure Tauri Apple notarization credentials for the app.');
}
const cli = resolve('node_modules/@tauri-apps/cli/tauri.js');
if (!mac) env.SECOND_MOON_SIGN_WINDOWS_CLI = '1';
run(process.execPath, [
  cli,
  'build',
  '--bundles',
  mac ? 'app,dmg' : 'nsis',
  '--config',
  JSON.stringify(config),
]);
const bundle = resolve('src-tauri/target/release/bundle');
if (mac) {
  const app = join(bundle, 'macos', 'Second Moon.app');
  await verifyRuntime(
    join(app, 'Contents/MacOS/research-node'),
    join(app, 'Contents/Resources/runtime'),
  );
  run('codesign', ['--verify', '--deep', '--strict', app]);
  // V8 cannot start under the hardened runtime without the JIT entitlement. Hosted runners turn
  // off System Integrity Protection, so the smoke test above passes there either way.
  const entitlements = execFileSync(
    'codesign',
    ['-d', '--entitlements', '-', '--xml', join(app, 'Contents/MacOS/research-node')],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  );
  if (!entitlements.includes('com.apple.security.cs.allow-jit'))
    throw new Error('The bundled Node runtime is signed without com.apple.security.cs.allow-jit.');
  run('xcrun', ['stapler', 'validate', app]);
  run('spctl', ['--assess', '--type', 'execute', app]);
  const arch = { arm64: 'aarch64', x64: 'x64' }[process.arch];
  const dmg = join(bundle, 'dmg', 'Second Moon_' + version + '_' + arch + '.dmg');
  run('xcrun', [
    'notarytool',
    'submit',
    dmg,
    '--keychain-profile',
    env.APPLE_NOTARY_PROFILE,
    '--wait',
  ]);
  run('xcrun', ['stapler', 'staple', dmg]);
  run('xcrun', ['stapler', 'validate', dmg]);
} else {
  const dir = join(bundle, 'nsis');
  const suffix = '_' + version + '_' + process.arch + '-setup.exe';
  const names = readdirSync(dir).filter((name) => name.endsWith(suffix));
  if (names.length !== 1) throw new Error('Missing unambiguous native NSIS artifact.');
  env.SECOND_MOON_INSTALLER = join(dir, names[0]);
  run('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    "if ((Get-AuthenticodeSignature -LiteralPath $env:SECOND_MOON_INSTALLER).Status -ne 'Valid') { exit 1 }",
  ]);
}
