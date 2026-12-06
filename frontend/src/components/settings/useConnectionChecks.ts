import { useRef, useState } from 'react';
import type { Provider } from '../../../../shared/contracts';
import { request } from '../../api';
import { canTestConnection, connectionSnapshot } from './connectionState';

type Check = { snapshot: string } & (
  | { status: 'testing' }
  | { status: 'passed'; latency: number }
  | { status: 'failed'; error: unknown }
);

export function useConnectionChecks() {
  const [checks, setChecks] = useState<Record<string, Check>>({});
  const runs = useRef(new Map<string, symbol>());
  const current = (p: Provider) =>
    checks[p.id]?.snapshot === connectionSnapshot(p) ? checks[p.id] : undefined;
  const clear = (id: string) => {
    runs.current.delete(id);
    setChecks((all) => {
      const next = { ...all };
      delete next[id];
      return next;
    });
  };
  const test = async (p: Provider) => {
    if (!canTestConnection(p) || runs.current.has(p.id)) return;
    const token = Symbol();
    runs.current.set(p.id, token);
    const snapshot = connectionSnapshot(p);
    const update = (value: Check) => {
      if (runs.current.get(p.id) === token) setChecks((all) => ({ ...all, [p.id]: value }));
    };
    update({ status: 'testing', snapshot });
    try {
      const { latencyMs } = await request<{ latencyMs: number }>(`/providers/${p.id}/test`, 'POST');
      update({ status: 'passed', latency: latencyMs, snapshot });
    } catch (error) {
      update({ status: 'failed', error, snapshot });
    } finally {
      if (runs.current.get(p.id) === token) runs.current.delete(p.id);
    }
  };
  return { current, clear, test };
}

export type ConnectionChecks = ReturnType<typeof useConnectionChecks>;
