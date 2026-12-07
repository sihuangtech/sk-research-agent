import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { t } from './messages.mjs';
export const interactive = () => Boolean(process.stdin.isTTY && process.stdout.isTTY);
// 终端渲染时过滤不可信的控制序列（包括 OSC/CSI 的引入符）；不能让论文或工具输出伪装成终端指令。
export const safeText = (text) =>
  String(text ?? '').replace(
    /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,
    '',
  );
export async function ask(question, secret = false, cancel) {
  if (!interactive()) throw new Error(t('interactiveRequired'));
  cancel?.throwIfAborted();
  process.stderr.write(safeText(question) + ' ');
  const silent = new Writable({
    write(_chunk, _enc, done) {
      done();
    },
  });
  const io = createInterface({
    input: process.stdin,
    output: secret ? silent : process.stderr,
    terminal: true,
    historySize: 0,
  });
  const stop = new AbortController();
  io.once('SIGINT', () => stop.abort());
  // 区分 Ctrl+C 与 EOF：前者可以在取消发送后回到交互提示，后者应当退出。
  io.once('close', () =>
    stop.abort(Object.assign(new Error(t('inputEnded')), { code: 'CLI_EOF' })),
  );
  try {
    return await io.question('', {
      signal: cancel ? AbortSignal.any([stop.signal, cancel]) : stop.signal,
    });
  } finally {
    io.close();
    if (secret) process.stderr.write('\n');
  }
}
