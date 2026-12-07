import { access, constants, mkdir, readFile, writeFile } from 'node:fs/promises';
import {
  createBashToolDefinition,
  createEditToolDefinition,
  createWriteToolDefinition,
  type ToolDefinition,
} from '@earendil-works/pi-coding-agent';
import type { Project } from '../../shared/contracts.js';
import type { Locale } from '../../shared/locale.js';
import { message } from '../errors.js';
import type { CommandSandbox } from '../sandbox/index.js';
import { assertWritable } from './protected-files.js';

/**
 * Pi's own file and shell tools, with two changes where the work actually happens:
 * - `write` and `edit` refuse protected paths on the absolute path Pi resolved, so no spelling of
 *   the path (absolute, `..`, links, letter case) reaches a protected file;
 * - `bash` runs each command inside the sandbox when this turn has one.
 * Defined under the built-in names, they replace the built-in tools for this session.
 */
export function localTools(
  project: Project,
  locale: Locale,
  sandbox?: CommandSandbox,
): ToolDefinition[] {
  const protectedPaths = project.protectedPaths || [];
  const refusal = () => message('guardProtected', locale);
  const writable = (path: string) => assertWritable(project.path, path, protectedPaths, refusal);
  const save = async (path: string, content: string) => {
    await writable(path);
    await writeFile(path, content, 'utf-8');
  };
  const tools: ToolDefinition[] = [
    createWriteToolDefinition(project.path, {
      operations: {
        writeFile: save,
        mkdir: async (directory) => {
          await writable(directory);
          await mkdir(directory, { recursive: true });
        },
      },
    }) as unknown as ToolDefinition,
    createEditToolDefinition(project.path, {
      operations: {
        readFile: (path) => readFile(path),
        writeFile: save,
        access: (path) => access(path, constants.R_OK | constants.W_OK),
      },
    }) as unknown as ToolDefinition,
  ];
  if (sandbox)
    tools.push(
      createBashToolDefinition(project.path, {
        spawnHook: (context) => ({
          ...context,
          command: sandbox.wrap(context.command, context.cwd),
        }),
      }) as unknown as ToolDefinition,
    );
  return tools;
}
