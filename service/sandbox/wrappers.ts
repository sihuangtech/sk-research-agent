import { type SandboxPolicy, shellWord } from './policy.js';

export type SandboxMode = 'seatbelt' | 'bwrap';
export const seatbeltPath = '/usr/bin/sandbox-exec';

const sbplString = (path: string) => `"${path.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
/**
 * A macOS Seatbelt profile that allows everything except writing outside the writable folders.
 * Seatbelt applies the last matching rule, so protected paths are denied after the project is
 * allowed; both the path itself and everything below it are covered, so a command can neither
 * replace the protected folder nor create it when it does not exist yet.
 */
export function seatbeltProfile(policy: SandboxPolicy) {
  const allowed = [policy.project, ...policy.writable].map((p) => `(subpath ${sbplString(p)})`);
  const lines = ['(version 1)', '(allow default)', '(deny file-write*)'];
  lines.push(`(allow file-write* ${allowed.join(' ')})`);
  if (policy.readOnly.length) {
    const denied = policy.readOnly.flatMap((p) => [
      `(literal ${sbplString(p)})`,
      `(subpath ${sbplString(p)})`,
    ]);
    lines.push(`(deny file-write* ${denied.join(' ')})`);
  }
  return lines.join('\n');
}
/**
 * Bubblewrap arguments: the whole system read-only, the project and caches writable, protected
 * paths bound read-only again on top. Devices stay shared so GPUs keep working; the network is
 * not cut off, because literature and data downloads are ordinary research work.
 */
export function bwrapArguments(policy: SandboxPolicy, cwd: string) {
  const args = ['--die-with-parent', '--ro-bind', '/', '/', '--dev-bind', '/dev', '/dev'];
  for (const path of policy.writable) if (path !== '/dev') args.push('--bind-try', path, path);
  args.push('--bind', policy.project, policy.project);
  for (const path of policy.readOnly) args.push('--ro-bind-try', path, path);
  args.push('--chdir', cwd);
  return args;
}
/**
 * Rewrites a shell command so that it runs confined. The result is still a shell command, so it can
 * replace the original wherever a shell is spawned.
 */
export function confine(
  mode: SandboxMode,
  policy: SandboxPolicy,
  command: string,
  cwd: string,
  shell = 'bash',
) {
  if (mode === 'seatbelt')
    return `exec ${seatbeltPath} -p ${shellWord(seatbeltProfile(policy))} ${shell} -c ${shellWord(command)}`;
  const args = bwrapArguments(policy, cwd).map(shellWord).join(' ');
  return `exec bwrap ${args} -- ${shell} -c ${shellWord(command)}`;
}
