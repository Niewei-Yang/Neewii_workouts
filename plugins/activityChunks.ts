import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

const moduleId = 'virtual:activity-downloads';
const sourcePath = 'src/static/activities.json';

// Split bytes, so even a single long GPS track can be recovered in small requests.
export function splitActivityData(data: Buffer, limit = 48 * 1024): Buffer[] {
  if (!Number.isSafeInteger(limit) || limit < 1)
    throw new RangeError('Invalid chunk size');
  const parts: Buffer[] = [];
  for (let offset = 0; offset < data.length; offset += limit) {
    parts.push(data.subarray(offset, offset + limit));
  }
  return parts;
}

export function separateTracks<
  T extends {
    start_date_local: string;
    run_id: number;
    summary_polyline?: string | null;
  },
>(records: T[]) {
  const tracks = new Map<string, Record<number, string>>();
  const summary = records.map(({ summary_polyline, ...record }) => {
    if (summary_polyline) {
      const year = record.start_date_local.slice(0, 4);
      if (!tracks.has(year)) tracks.set(year, {});
      tracks.get(year)![record.run_id] = summary_polyline;
    }
    return record;
  });
  return { summary, tracks };
}

export function activityChunks(): Plugin {
  let file: string;
  let development: boolean;
  let base: string;
  type Asset = { ref: string; bytes: number };
  type Download = { full: Asset; parts: Asset[] };
  let downloads: { summary: Download; routes: Record<string, Download> };
  return {
    name: 'activity-downloads',
    configResolved(config) {
      base = config.base;
      file = resolve(config.root, sourcePath);
      development = config.command === 'serve';
    },
    resolveId(id) {
      if (id === moduleId) return '\0' + id;
    },
    load(id) {
      if (id !== '\0' + moduleId) return;
      if (development) {
        return `export const routes = {}; export default () => import('/${sourcePath}').then(m => m.default);`;
      }
      this.addWatchFile(file);
      const records: unknown = JSON.parse(readFileSync(file, 'utf8'));
      if (!Array.isArray(records)) this.error('Activity data must be an array');
      const { summary, tracks } = separateTracks(records);
      const emitAsset = (name: string, source: Buffer) => {
        this.emitFile({ type: 'asset', name, source });
        return { ref: name, bytes: source.length };
      };
      const emitDownload = (name: string, value: unknown, limit?: number) => {
        const data = Buffer.from(JSON.stringify(value));
        const parts = splitActivityData(data, limit);
        return {
          full: emitAsset(name + '.json', data),
          parts:
            parts.length > 1
              ? parts.map((part, i) =>
                  emitAsset(name + '-part-' + i + '.bin', part)
                )
              : [],
        };
      };
      downloads = {
        summary: emitDownload('activities', summary),
        routes: Object.fromEntries(
          Array.from(tracks, ([year, lines]) => [
            year,
            emitDownload('tracks-' + year, lines, 96 * 1024),
          ])
        ),
      };
      // Data hashes belong to the HTML snapshot, not the JS dependency graph.
      return `import { loadSummary } from '/src/utils/downloadActivities';
        const { summary, routes } = JSON.parse(document.getElementById('activity-files').textContent,
          (key, value) => key === 'url' ? new URL(value, document.baseURI).href : value);
        export { routes };
        export default report => loadSummary(summary.full, summary.parts, report);`;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_, context) {
        if (!context.bundle) return;
        const urls = new Map<string, string>();
        for (const file of Object.values(context.bundle)) {
          if (file.type === 'asset') {
            for (const name of file.names) urls.set(name, base + file.fileName);
          }
        }
        const files = JSON.stringify(downloads, (_key, value) => {
          if (!value?.ref) return value;
          const url = urls.get(value.ref);
          if (!url) throw new Error('Missing asset: ' + value.ref);
          return { url, bytes: value.bytes };
        }).replaceAll('<', '\\u003c');
        return [
          {
            tag: 'script',
            attrs: { type: 'application/json', id: 'activity-files' },
            children: files,
            injectTo: 'head',
          },
        ];
      },
    },
  };
}
