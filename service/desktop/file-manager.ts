import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { win32 } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import type { RevealAdapter } from './reveal.js';

const run = promisify(execFile);
/**
 * 只使用系统文件管理器的「定位/选中」接口。命令和参数结构是固定的；
 * 用户路径来自项目校验器，不经过 shell，也不用系统默认应用打开目标。
 */
export function systemFileManager(desktop: boolean): RevealAdapter | undefined {
  if (!desktop) return;
  const options = { timeout: 5000, windowsHide: true, maxBuffer: 65536 };
  if (process.platform === 'darwin' && existsSync('/usr/bin/open'))
    return async (path) => {
      await run('/usr/bin/open', ['-R', path], options);
    };
  if (
    process.platform === 'linux' &&
    process.env.DBUS_SESSION_BUS_ADDRESS &&
    (process.env.WAYLAND_DISPLAY || process.env.DISPLAY) &&
    existsSync('/usr/bin/gdbus')
  ) {
    return async (path) => {
      await run(
        '/usr/bin/gdbus',
        [
          'call',
          '--session',
          '--dest',
          'org.freedesktop.FileManager1',
          '--object-path',
          '/org/freedesktop/FileManager1',
          '--method',
          'org.freedesktop.FileManager1.ShowItems',
          JSON.stringify([pathToFileURL(path).href]),
          '',
        ],
        options,
      );
    };
  }
  if (
    process.platform === 'win32' &&
    process.env.SystemRoot &&
    win32.isAbsolute(process.env.SystemRoot)
  ) {
    const explorer = win32.join(process.env.SystemRoot, 'explorer.exe');
    if (!existsSync(explorer)) return;
    return async (path) => {
      // Explorer 的参数协议以逗号分隔；无法无歧义表达时拒绝，不退化为普通打开。
      if (!/^[a-z]:\\/i.test(path) || /[",]/.test(path)) throw Error('unsupported path');
      try {
        await run(explorer, [`/select,${path}`], options);
      } catch (error) {
        // Explorer 将请求转交现有桌面进程时，正常交付也可能返回 1。
        if (!(error instanceof Error && 'code' in error && error.code === 1)) throw error;
      }
    };
  }
}
