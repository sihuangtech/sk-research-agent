import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

// npm installs the musl builds of native packages next to the glibc ones, and some packages ship
// prebuilds for every architecture. The desktop runtime only ever loads the glibc build for its
// own architecture, and the AppImage bundler (linuxdeploy) stops on the others because it cannot
// inspect them. Removing them also keeps the packages smaller.
export function pruneRuntime(nodeModules, platform = process.platform, arch = process.arch) {
  const removed = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const path = join(dir, entry.name);
      const foreignPrebuild =
        dir.endsWith('prebuilds') && !entry.name.startsWith(`${platform}-${arch}`);
      if (/musl/i.test(entry.name) || foreignPrebuild) {
        rmSync(path, { recursive: true, force: true });
        removed.push(path);
      } else walk(path);
    }
  };
  walk(nodeModules);
  console.log(`Removed ${removed.length} native builds for other C libraries or architectures.`);
  return removed;
}
