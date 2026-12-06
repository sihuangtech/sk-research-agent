import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function signLauncher(path) {
  // Tauri does not see the PE file embedded by the NSIS installer hook.
  // Use the same SDK tool, certificate and timestamp as the Tauri release.
  const thumbprint = process.env.WINDOWS_CERTIFICATE_THUMBPRINT.replace(/\s/g, '');
  const timestamp = process.env.WINDOWS_TIMESTAMP_URL;
  const tool = findSignTool();
  execFileSync(
    tool,
    ['sign', '/fd', 'SHA256', '/sha1', thumbprint, '/d', 'Second Moon CLI', '/t', timestamp, path],
    { stdio: 'inherit' },
  );
  execFileSync(tool, ['verify', '/pa', path], { stdio: 'inherit' });
}

function findSignTool() {
  if (process.env.TAURI_WINDOWS_SIGNTOOL_PATH) return process.env.TAURI_WINDOWS_SIGNTOOL_PATH;
  const roots = execFileSync(
    'reg.exe',
    [
      'query',
      'HKLM\\SOFTWARE\\Microsoft\\Windows Kits\\Installed Roots',
      '/v',
      'KitsRoot10',
      '/reg:32',
    ],
    { encoding: 'utf8' },
  );
  const kits = roots.match(/^\s*KitsRoot10\s+REG_SZ\s+(.+?)\s*$/m)?.[1];
  if (!kits) throw new Error('Missing Windows SDK signing tools (KitsRoot10).');
  const bin = join(kits, 'bin');
  const versions = readdirSync(bin).filter((entry) => /^\d+\.\d+\.\d+\.\d+$/.test(entry));
  versions.sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  const arch = process.arch === 'ia32' ? 'x86' : process.arch;
  for (const version of [...versions, '']) {
    for (const target of new Set([arch, 'x64', 'x86'])) {
      const tool = join(bin, version, target, 'signtool.exe');
      if (existsSync(tool)) return tool;
    }
  }
  throw new Error('Windows SDK signtool.exe was not found.');
}
