import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/libsql';
import { sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type {
  Automation,
  Conversation,
  Job,
  Memory,
  Project,
  Provider,
} from '../shared/contracts.js';
import { DomainError } from './errors.js';
import { migrations, schemaVersion } from './migrations.js';
import type { Checkpoint } from '../shared/partner.js';
import type { ArtifactRun, ExecutionEvent, ResearchEntry } from '../shared/research.js';

// Business records only. Pi JSONL remains the sole source of conversation history.
const records = sqliteTable('records', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  data: text('data').notNull(),
});
interface Collections {
  desktopPreferences: { id: 'desktop-computer-use' | 'command-sandbox'; enabled: boolean };
  projects: Project;
  sessions: Conversation;
  providers: Provider;
  memories: Memory;
  jobs: Job;
  automations: Automation;
  research: ResearchEntry;
  checkpoints: Checkpoint;
}
export class Store {
  private constructor(
    private client: ReturnType<typeof createClient>,
    private db: ReturnType<typeof drizzle>,
  ) {}
  static async open(directory: string) {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const client = createClient({ url: `file:${join(directory, 'research.sqlite')}` });
    await client.execute('PRAGMA journal_mode=WAL');
    try {
      await Store.migrate(client);
    } catch (error) {
      client.close();
      throw error;
    }
    return new Store(client, drizzle(client));
  }
  /** Brings the schema up to this release. A database from a newer release is never touched. */
  private static async migrate(client: ReturnType<typeof createClient>) {
    await client.execute('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    const row = (await client.execute("SELECT value FROM meta WHERE key = 'schema_version'")).rows[0];
    const current = row ? Number(row.value) : 0;
    if (!Number.isSafeInteger(current) || current > schemaVersion)
      throw Object.assign(new DomainError('storeTooNew'), { statusCode: 409 });
    for (let version = current + 1; version <= schemaVersion; version++)
      await client.batch(
        [
          ...migrations[version - 1],
          {
            sql: "INSERT INTO meta (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            args: [String(version)],
          },
        ],
        'write',
      );
  }
  async list<K extends keyof Collections>(kind: K): Promise<Collections[K][]> {
    return (await this.db.select().from(records).where(eq(records.kind, kind))).map((r) =>
      JSON.parse(r.data),
    );
  }
  async get<K extends keyof Collections>(kind: K, id: string): Promise<Collections[K]> {
    const row = (
      await this.db
        .select()
        .from(records)
        .where(and(eq(records.kind, kind), eq(records.id, id)))
    )[0];
    if (!row) throw Object.assign(new DomainError('notFound'), { statusCode: 404 });
    return JSON.parse(row.data);
  }
  async put<K extends keyof Collections>(kind: K, value: Collections[K]) {
    await this.db
      .insert(records)
      .values({ id: value.id, kind, data: JSON.stringify(value) })
      .onConflictDoUpdate({ target: records.id, set: { data: JSON.stringify(value) } });
    return value;
  }
  async remove(kind: keyof Collections, id: string) {
    await this.db.delete(records).where(and(eq(records.kind, kind), eq(records.id, id)));
  }
  async appendExecution(event: ExecutionEvent) {
    await this.client.execute({
      sql: 'INSERT INTO execution_events (id, project_id, data) VALUES (?, ?, ?)',
      args: [event.id, event.projectId, JSON.stringify(event)],
    });
  }
  async executions(projectId: string): Promise<ExecutionEvent[]> {
    const result = await this.client.execute({
      sql: 'SELECT data FROM execution_events WHERE project_id = ? ORDER BY rowid DESC',
      args: [projectId],
    });
    return result.rows.map((r) => JSON.parse(String(r.data)));
  }
  async artifactRuns(projectId: string, path: string): Promise<ArtifactRun[]> {
    // Match historical records, not current disk state. Return only the latest 12 exact matches.
    const result = await this.client.execute({
      sql: `SELECT e.data, (
        SELECT json_extract(s.data,'$.arguments.command') FROM execution_events s
        WHERE s.project_id=e.project_id AND json_extract(s.data,'$.callId')=json_extract(e.data,'$.callId')
          AND json_extract(s.data,'$.phase')='started' ORDER BY s.rowid DESC LIMIT 1
      ) AS command FROM execution_events e WHERE e.project_id=?
      AND EXISTS (SELECT 1 FROM json_each(e.data,'$.files') f WHERE json_extract(f.value,'$.path')=?)
      ORDER BY e.rowid DESC LIMIT 12`,
      args: [projectId, path],
    });
    return result.rows.map((row) => {
      const { id, tool, phase, createdAt, sessionId, exitCode }: ExecutionEvent = JSON.parse(
        String(row.data),
      );
      return {
        id,
        tool,
        phase,
        createdAt,
        sessionId,
        exitCode,
        command: typeof row.command === 'string' ? row.command : undefined,
      };
    });
  }
  close() {
    this.client.close();
  }
}
