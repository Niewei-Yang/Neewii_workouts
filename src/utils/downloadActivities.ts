import type { Activity } from './utils';

export async function retry<T>(
  task: () => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  try {
    return await task();
  } catch (error) {
    if (
      signal?.aborted ||
      (typeof navigator !== 'undefined' && navigator.onLine === false)
    )
      throw error;
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (signal?.aborted) throw error;
    return task();
  }
}

type ActivityAsset = { url: string; bytes: number };

export class ActivityDownloadError extends Error {
  constructor(
    readonly url: string,
    cause: unknown
  ) {
    super(`活动数据下载失败：${url.split('/').pop()}`, { cause });
  }
}

async function decodeRecords(data: Blob): Promise<Activity[]> {
  const records: unknown = JSON.parse(await data.text());
  if (!Array.isArray(records))
    throw new Error('Activity data must be an array');
  return records as Activity[];
}

// A slow connection can keep downloading as long as it is making progress.
async function fetchPart(
  asset: ActivityAsset,
  group?: AbortSignal,
  onBytes?: (size: number) => void
): Promise<Blob> {
  const request = new AbortController();
  const abort = () => request.abort();
  let timer = setTimeout(abort, 12000);
  group?.addEventListener('abort', abort);
  try {
    const response = await fetch(asset.url, { signal: request.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (
      !response.body ||
      response.headers.get('content-type')?.includes('text/html')
    ) {
      throw new Error('Expected activity data');
    }
    const reader = response.body.getReader();
    const bytes: Uint8Array<ArrayBuffer>[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes.push(value);
      received += value.byteLength;
      onBytes?.(received);
      clearTimeout(timer);
      timer = setTimeout(abort, 12000);
    }
    if (received !== asset.bytes) throw new Error('Incomplete activity data');
    return new Blob(bytes);
  } catch (error) {
    throw new ActivityDownloadError(asset.url, error);
  } finally {
    clearTimeout(timer);
    group?.removeEventListener('abort', abort);
  }
}

export function downloadActivities(
  full: ActivityAsset,
  parts: ActivityAsset[],
  report?: (message: string) => void
) {
  return downloadFile(full, parts, decodeRecords, report);
}

export function downloadTracks(full: ActivityAsset, parts: ActivityAsset[]) {
  const decode = async (blob: Blob): Promise<Record<number, string>> =>
    JSON.parse(await blob.text());
  const load = () => downloadFile(full, parts, decode);
  return parts.length ? load() : retry(load);
}

async function downloadFile<T>(
  full: ActivityAsset,
  parts: ActivityAsset[],
  decode: (blob: Blob) => Promise<T>,
  report?: (message: string) => void
): Promise<T> {
  try {
    const data = await fetchPart(full, undefined, (size) =>
      report?.(`已收到 ${Math.ceil(size / 1024)} KiB 运动数据`)
    );
    return await decode(data);
  } catch (error) {
    if (!parts.length) throw error;
  }

  // Keep request pressure bounded and restore byte order before decoding UTF-8.
  const group = new AbortController();
  const chunks: Blob[] = [];
  let next = 0;
  let completed = 0;
  const reportRecovery = () =>
    report?.(`正在分段恢复运动数据（${completed} / ${parts.length}）`);
  reportRecovery();
  async function worker() {
    while (!group.signal.aborted && next < parts.length) {
      const index = next++;
      chunks[index] = await retry(
        () => fetchPart(parts[index], group.signal),
        group.signal
      );
      completed++;
      reportRecovery();
    }
  }
  try {
    await Promise.all(
      Array.from({ length: Math.min(4, parts.length) }, worker)
    );
    return await decode(new Blob(chunks));
  } finally {
    group.abort();
  }
}

// Never pair a stale summary with another build's GPS files.
function summaryCache(
  url: string,
  records?: Activity[]
): Promise<Activity[] | undefined> {
  return new Promise((resolve, reject) => {
    const db = indexedDB.open('workouts:' + new URL('.', url).pathname, 1);
    db.onupgradeneeded = () => db.result.createObjectStore('summary');
    db.onerror = () => reject(db.error);
    db.onblocked = () => resolve(undefined);
    db.onsuccess = () => {
      const connection = db.result;
      try {
        const store = connection
          .transaction('summary', records ? 'readwrite' : 'readonly')
          .objectStore('summary');
        const req = records
          ? store.put({ url, records }, 'latest')
          : store.get('latest');
        req.onsuccess = () =>
          resolve(req.result?.url === url ? req.result.records : undefined);
        req.onerror = () => reject(req.error);
      } catch (error) {
        reject(error);
      } finally {
        connection.close();
      }
    };
  });
}
export async function loadSummary(
  full: ActivityAsset,
  parts: ActivityAsset[],
  report: (message: string) => void
) {
  const cached = await Promise.race([
    summaryCache(full.url).catch(() => undefined),
    new Promise<undefined>((resolve) =>
      setTimeout(() => resolve(undefined), 150)
    ),
  ]);
  if (Array.isArray(cached)) return cached;
  const records = await downloadActivities(full, parts, report);
  void summaryCache(full.url, records).catch(() => {});
  return records;
}
