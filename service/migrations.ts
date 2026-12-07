/**
 * Database schema, one step per version. A step runs once, in order, inside the same atomic batch
 * that records its version, so an interrupted upgrade leaves the previous version intact.
 *
 * To change the schema or reshape stored JSON, append a step; never edit a released one. Records
 * keep their JSON in `data`, so a reshaping step can use SQLite's JSON functions, for example
 * `UPDATE records SET data = json_set(data, '$.field', 'value') WHERE kind = 'sessions'`.
 */
export const migrations: string[][] = [
  // 1: the layout every release up to 0.12 created without recording a version.
  [
    'CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL)',
    'CREATE INDEX IF NOT EXISTS records_kind ON records(kind)',
    'CREATE TABLE IF NOT EXISTS execution_events (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, data TEXT NOT NULL)',
    'CREATE INDEX IF NOT EXISTS execution_project ON execution_events(project_id)',
  ],
];
export const schemaVersion = migrations.length;
