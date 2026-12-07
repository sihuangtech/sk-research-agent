import { spawn } from 'node:child_process';
import { access, constants } from 'node:fs/promises';
import type { Project } from '../../shared/contracts.js';
import type { SandboxState } from '../../shared/partner.js';
import { DomainError } from '../errors.js';
import type { Store } from '../store.js';
import { sandboxPolicy, type SandboxPolicy } from './policy.js';
import { confine, type SandboxMode, seatbeltPath } from './wrappers.js';

const preferenceId = 'command-sandbox';
const succeeds = (command: string, args: string[]) =>
  new Promise<boolean>((resolve) => {
    const child = spawn(command, args, { stdio: 'ignore' });
    child.on('error', () => resolve(false));
    child.on('close', (code) => resolve(code === 0));
  });
let detected: Promise<SandboxMode | null> | undefined;
/** The confinement this machine offers. Windows has none; commands there rely on approvals. */
export function sandboxMode() {
  detected ??= (async (): Promise<SandboxMode | null> => {
    if (process.env.SECOND_MOON_SANDBOX === 'off') return null;
    if (process.platform === 'darwin') {
      const present = await access(seatbeltPath, constants.X_OK).then(
        () => true,
        () => false,
      );
      return present && (await succeeds(seatbeltPath, ['-p', '(version 1)(allow default)', 'true']))
        ? 'seatbelt'
        : null;
    }
    // Some distributions forbid unprivileged namespaces; a failed trial run means no sandbox.
    if (process.platform === 'linux')
      return (await succeeds('bwrap', ['--ro-bind', '/', '/', '--dev-bind', '/dev', '/dev', 'true']))
        ? 'bwrap'
        : null;
    return null;
  })();
  return detected;
}

/** The device-wide switch. Confinement is on wherever it is available unless turned off. */
export class SandboxPreference {
  constructor(private store: Store) {}
  async state(): Promise<SandboxState> {
    const mode = await sandboxMode();
    const saved = (await this.store.list('desktopPreferences')).find((p) => p.id === preferenceId);
    return { mode, enabled: Boolean(mode) && saved?.enabled !== false };
  }
  async set(enabled: boolean) {
    if (!(await sandboxMode())) throw new DomainError('sandboxUnavailable', 403);
    await this.store.put('desktopPreferences', { id: preferenceId, enabled });
    return this.state();
  }
  /** The sandbox for one agent turn, or `undefined` when commands run unconfined. */
  async forTurn(project: Project) {
    const { mode, enabled } = await this.state();
    if (!mode || !enabled) return undefined;
    return new CommandSandbox(mode, await sandboxPolicy(project.path, project.protectedPaths || []));
  }
}

/**
 * Confines the shell commands of one turn. A command the researcher explicitly approved (for
 * example installing a package) runs unconfined once: the approval card already showed it.
 */
export class CommandSandbox {
  private approved: string[] = [];
  constructor(
    readonly mode: SandboxMode,
    readonly policy: SandboxPolicy,
  ) {}
  /** Lets the next run of exactly this command leave the sandbox. */
  release(command: string) {
    this.approved.push(command);
  }
  wrap(command: string, cwd: string, shell = 'bash') {
    const index = this.approved.indexOf(command);
    if (index >= 0) {
      this.approved.splice(index, 1);
      return command;
    }
    return confine(this.mode, this.policy, command, cwd, shell);
  }
}
