import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { validateFeed } from '../shared/distribution.ts';

export async function verifyRuntime(executable, runtime) {
  const config = parseEnv(await readFile(join(runtime, 'dist/.env.desktop.release'), 'utf8'));
  validateFeed(config.DESKTOP_RELEASE_API);
  const version = JSON.parse(await readFile(join(runtime, 'package.json'), 'utf8')).version;
  const data = await mkdtemp(join(tmpdir(), 'second-moon-smoke-'));
  const token = randomUUID();
  const socket = createServer();
  let child;
  try {
    socket.listen(0, '127.0.0.1');
    await once(socket, 'listening');
    const port = socket.address().port;
    await new Promise((done) => socket.close(done));
    const endpoint = 'http://127.0.0.1:' + port + '/api';
    const headers = { Authorization: 'Bearer ' + token };
    child = spawn(
      resolve(executable),
      [
        join(resolve(runtime), 'dist/service/main.js'),
        '--port',
        String(port),
        '--data-dir',
        data,
        '--parent-pid',
        String(process.pid),
      ],
      {
        cwd: data,
        env: { ...process.env, AGENTIC_TOKEN: token, NODE_OPTIONS: '' },
        stdio: ['ignore', 'ignore', 'pipe'],
      },
    );
    const exit = once(child, 'exit');
    let logs = '';
    child.stderr.on('data', (chunk) => {
      logs = (logs + chunk.toString()).slice(-3000);
    });
    for (let i = 0; i < 80; i++) {
      if (child.exitCode !== null || child.signalCode)
        throw new Error('Packaged Agent exited: ' + logs);
      const res = await fetch(endpoint + '/health', {
        headers,
        signal: AbortSignal.timeout(500),
      }).catch(() => null);
      if (res?.ok) {
        const health = await res.json();
        if (!health.ok || health.runtime !== 'pi' || health.version !== version)
          throw new Error('Unexpected Agent identity/version');
        await fetch(endpoint + '/shutdown', {
          method: 'POST',
          headers,
          signal: AbortSignal.timeout(5000),
        });
        await Promise.race([exit, delay(3000, undefined, { ref: false })]);
        console.log('Packaged Agent health verified: ' + version + ' (' + process.arch + ')');
        return;
      }
      await delay(150);
    }
    throw new Error('Packaged Agent did not become healthy: ' + logs);
  } finally {
    if (child && child.exitCode === null && !child.signalCode) {
      const stopped = once(child, 'exit');
      child.kill();
      await stopped;
    }
    if (socket.listening) socket.close();
    await rm(data, { recursive: true, force: true });
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const contents = resolve(
    import.meta.dirname,
    '../src-tauri/target/debug/bundle/macos/Second Moon.app/Contents',
  );
  await verifyRuntime(
    process.argv[2] || join(contents, 'MacOS/research-node'),
    process.argv[3] || join(contents, 'Resources/runtime'),
  );
}
