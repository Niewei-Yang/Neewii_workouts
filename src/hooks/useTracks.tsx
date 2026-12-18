import { useEffect, useMemo, useState } from 'react';
import type { Activity } from '@/utils/utils';
import { routes } from 'virtual:activity-downloads';
import { fetchPart, retry } from '@/utils/downloadActivities';

type Lines = Record<number, string>;
const pending = new Map<string, Promise<Lines>>();
function loadYear(year: string) {
  const existing = pending.get(year);
  if (existing) return existing;
  const task = retry(
    async () =>
      JSON.parse(await (await fetchPart(routes[year])).text()) as Lines
  ).catch((error) => {
    pending.delete(year);
    throw error;
  });
  pending.set(year, task);
  return task;
}

export function useTracks(records: Activity[], filter?: string) {
  const years = [...new Set(records.map((r) => r.start_date_local.slice(0, 4)))]
    .filter((y) => routes[y])
    .sort()
    .reverse();
  const key = (
    filter && records.some((r) => r.start_date_local.startsWith(filter))
      ? years.filter((y) => y === filter)
      : years
  ).join(',');
  const [lines, setLines] = useState<Record<string, Lines>>({});
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    const queue = key ? key.split(',') : [];
    async function worker() {
      while (!cancelled && queue.length) {
        const year = queue.shift()!;
        try {
          const data = await loadYear(year);
          if (!cancelled)
            setLines((prev) =>
              prev[year] === data ? prev : { ...prev, [year]: data }
            );
        } catch {
          if (!cancelled) setFailed(true);
        }
      }
    }
    void worker();
    void worker();
    return () => {
      cancelled = true;
    };
  }, [key, attempt]);
  const activities = useMemo(
    () =>
      records.map((r) => {
        const line = lines[r.start_date_local.slice(0, 4)]?.[r.run_id];
        return line ? { ...r, summary_polyline: line } : r;
      }),
    [records, lines]
  );
  const notice = failed ? (
    <button className="p-3 text-sm" onClick={() => setAttempt((n) => n + 1)}>
      部分轨迹未加载，点击重试
    </button>
  ) : key && key.split(',').some((y) => !lines[y]) ? (
    <small role="status">正在加载轨迹…</small>
  ) : null;
  return { activities, notice };
}
