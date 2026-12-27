import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import polyline from '@mapbox/polyline';
import type { Plugin } from 'vite';
import type { Activity } from '../src/utils/utils';
import { GOALS } from '../src/components/Dashboard/goals';
import {
  isCycling,
  isRunning,
  isTrailRunning,
  isHiking,
} from '../src/components/Dashboard/utils/activityTypes';
import type {
  PaceBin,
  PaceRun,
} from '../src/components/Dashboard/utils/paceTimeline';

const DAY = 86400000;
const limit = 384;
const missing = -32768;
const date = (t: number) => new Date(t).toISOString().slice(0, 10);

// Project to screen coordinates once, before publishing. No GPS origin in the feed.
export function screenTrack(line?: string | null) {
  if (!line) return null;
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  let previous: number | undefined;
  const points = polyline.decode(line).map(([lat, lon]) => {
    const x: number = lon + 360 * Math.round(((previous ?? lon) - lon) / 360);
    previous = x;
    const y =
      (-Math.asinh(
        Math.tan((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180)
      ) *
        180) /
      Math.PI;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    return [x, y];
  });
  const size = Math.max(right - left, bottom - top);
  if (points.length < 2 || !(size > 0)) return null;
  const xy: number[][] = [];
  for (const [lon, lat] of points) {
    const x = Math.round(((lon - left) * 1023) / size),
      y = Math.round(((lat - top) * 1023) / size);
    const last = xy[xy.length - 1];
    if (!last || x !== last[0] || y !== last[1]) xy.push([x, y]);
  }
  // Retain the most prominent bends by splitting at the largest line error.
  const selected = new Set([0, xy.length - 1]);
  const spans: { a: number; b: number; at: number; error: number }[] = [];
  function split(a: number, b: number) {
    const [x, y] = xy[a],
      dx = xy[b][0] - x,
      dy = xy[b][1] - y;
    const length2 = dx * dx + dy * dy;
    let at = a,
      error = 1;
    for (let i = a + 1; i < b; i++) {
      const u = xy[i][0] - x,
        v = xy[i][1] - y;
      const t = length2
        ? Math.max(0, Math.min(1, (u * dx + v * dy) / length2))
        : 0;
      const d = (u - t * dx) ** 2 + (v - t * dy) ** 2;
      if (d > error) {
        error = d;
        at = i;
      }
    }
    if (at !== a) spans.push({ a, b, at, error });
  }
  split(0, xy.length - 1);
  while (spans.length && selected.size < limit) {
    let best = 0;
    for (let i = 1; i < spans.length; i++)
      if (spans[i].error > spans[best].error) best = i;
    const [{ a, b, at }] = spans.splice(best, 1);
    selected.add(at);
    split(a, at);
    split(at, b);
  }
  const buf = Buffer.alloc(selected.size * 4);
  [...selected]
    .sort((a, b) => a - b)
    .forEach((idx, i) => {
      buf.writeUInt16LE(xy[idx][0], 4 * i);
      buf.writeUInt16LE(xy[idx][1], 4 * i + 2);
    });
  return buf.toString('base64');
}

// Common time axis. A hole in one measurement must not shift the other curves.
export function curves(t?: PaceRun) {
  const out: Record<string, string> = {};
  if (!t || !Number.isFinite(t.elapsed_time) || t.elapsed_time <= 0) return out;
  const n = Math.min(168, Math.ceil(t.elapsed_time / 10)),
    step = t.elapsed_time / n;
  function add(name: string, bins?: PaceBin[]) {
    if (!bins?.length) return;
    const sum = new Float64Array(n),
      coverage = new Float64Array(n);
    for (const [start, end, value, state] of bins) {
      if (
        state !== 'running' ||
        value === null ||
        !Number.isFinite(value) ||
        !(end > start)
      )
        continue;
      if (['bpm', 'pace_s', 'speed10'].includes(name) && value <= 0) continue;
      // Dashboard cycling speed bins are seconds per km.
      const v = name === 'speed10' ? 36000 / value : value;
      for (
        let j = Math.max(0, Math.floor(start / step));
        j < n && j * step < end;
        j++
      ) {
        const dt = Math.min(end, (j + 1) * step) - Math.max(start, j * step);
        sum[j] += v * dt;
        coverage[j] += dt;
      }
    }
    const bytes = Buffer.alloc(2 * n);
    let count = 0;
    for (let j = 0; j < n; j++) {
      const v = Math.round(sum[j] / coverage[j]);
      const ok = coverage[j] >= 0.3 * step && v > missing && v <= 32767;
      bytes.writeInt16LE(ok ? v : missing, 2 * j);
      if (ok) count++;
    }
    if (count >= 3) out[name] = bytes.toString('base64');
  }
  add(
    'bpm',
    t.heartrate_bins ?? (t.metric === 'heartrate' ? t.bins : undefined)
  );
  add('alt_m', t.elevation_bins);
  if (t.metric === 'power')
    add(t.device_watts ? 'watts' : 'estimated_watts', t.bins);
  else if (t.metric !== 'heartrate')
    add(t.sport_group === 'ride' ? 'speed10' : 'pace_s', t.bins);
  return out;
}

function sport(type: string) {
  if (isRunning(type)) return isTrailRunning(type) ? 'trail' : 'run';
  if (isCycling(type) || type === 'Indoor Ride') return 'ride';
  if (isHiking(type)) return 'hike';
  return null;
}

export function buildFeed(
  records: Activity[],
  load: (id: string) => PaceRun | undefined,
  now = Date.now()
) {
  const today = Math.floor((now + 8 * 3600000) / DAY) * DAY;
  const asOf = date(today);
  const starts = [
    date(today - ((new Date(today).getUTCDay() + 6) % 7) * DAY),
    asOf.slice(0, 7) + '-01',
    asOf.slice(0, 4) + '-01-01',
    '',
  ];
  const totals = starts.map(() => [0, 0, 0]);
  const days = Array.from({ length: 7 }, (_, i) => ({
    date: date(today - (6 - i) * DAY),
    ids: [] as string[],
    longest: null as string | null,
  }));
  const files = new Map<string, string>();
  function put(file: string, record: unknown) {
    const body = JSON.stringify(record);
    if (Buffer.byteLength(body) > 6144)
      throw new Error('Footprints response too large: ' + file);
    files.set(file, body);
  }
  const tracks: string[] = [],
    races: string[] = [],
    featured: string[] = [];
  const rows = records
    .filter((r) => sport(r.type) && r.start_date_local.slice(0, 10) <= asOf)
    .sort(
      (a, b) =>
        b.start_date_local.localeCompare(a.start_date_local) ||
        b.run_id - a.run_id
    );
  const distances = new Map<string, number>();
  for (const a of rows) {
    if (!Number.isSafeInteger(a.run_id)) throw new Error('Invalid activity ID');
    const id = String(a.run_id),
      day = a.start_date_local.slice(0, 10),
      kind = sport(a.type);
    const col = kind === 'ride' ? 1 : kind === 'hike' ? 2 : 0;
    const dm = Math.round(a.distance * 10);
    distances.set(id, dm);
    starts.forEach((start, i) => {
      if (day >= start) totals[i][col] += dm;
    });
    const bucket = days.find((d) => d.date === day);
    if (bucket) {
      bucket.ids.push(id);
      if (!bucket.longest || dm > distances.get(bucket.longest)!)
        bucket.longest = id;
    }
    const track = screenTrack(a.summary_polyline);
    if (track) {
      tracks.push(id);
      if (a.is_race) races.push(id);
      if (a.is_race || a.distance >= (col === 1 ? 20000 : 5000))
        featured.push(id);
    }
    const t = load(id);
    const timeline = t?.id === a.run_id ? t : undefined;
    put('activity/' + id + '.json', {
      v: 1,
      id,
      kind,
      name: a.name,
      start: a.start_date_local,
      dm,
      moving: a.moving_time,
      speed_mps: a.average_speed,
      up_m: a.elevation_gain,
      bpm: a.average_heartrate ?? null,
      race: !!a.is_race,
      weather: [
        a.weather_code ?? null,
        a.temperature_min ?? null,
        a.temperature_max ?? null,
      ],
      track,
      elapsed_s: timeline?.elapsed_time ?? null,
      curves: curves(timeline),
    });
  }
  function album(name: string, ids: string[]) {
    const size = 48;
    for (let i = 0; i < ids.length; i += size) {
      put(name + '/' + i / size + '.json', {
        v: 1,
        album: name,
        page: i / size,
        ids: ids.slice(i, i + size),
      });
    }
    return { count: ids.length, pages: Math.ceil(ids.length / size) };
  }
  const { weekly, monthly, yearly } = GOALS.Run;
  const index = {
    v: 1,
    asOf,
    latest: rows.length ? String(rows[0].run_id) : null,
    days,
    totals_dm: totals,
    goals_km: [weekly, monthly, yearly],
    albums: {
      tracks: album('tracks', tracks),
      races: album('races', races),
      featured: album('featured', featured),
    },
  };
  const hash = createHash('sha256').update(JSON.stringify(index));
  for (const [file, body] of files) hash.update(file).update(body);
  put('index.json', { ...index, revision: hash.digest('hex').slice(0, 16) });
  return files;
}

// Immutable chronological batches. Appending a workout normally replaces only
// the last batch. The board validates the whole new set before switching to it.
export function offlinePack(feed: Map<string, string>, syncRun = '') {
  const index = JSON.parse(feed.get('index.json')!);
  const lines = [...feed]
    .filter(([file]) => file.startsWith('activity/'))
    .reverse();
  const files = new Map<string, string>();
  const parts = [];
  for (let start = 0; start < lines.length; start += 32) {
    const rows = lines.slice(start, start + 32);
    const body = rows.map(([, row]) => row + '\n').join('');
    const hash = createHash('sha256').update(body).digest('hex');
    files.set('packs/' + hash + '.txt', body);
    parts.push([hash, Buffer.byteLength(body), rows.length]);
  }
  const { revision, asOf, goals_km } = index;
  files.set(
    'offline.json',
    JSON.stringify({ v: 1, revision, asOf, goals_km, syncRun, parts })
  );
  return files;
}

export function footprints(): Plugin {
  let root: string;
  return {
    name: 'footprints-feed',
    apply: 'build',
    configResolved(config) {
      root = config.root;
    },
    writeBundle(options) {
      const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
      const timelines = resolve(root, 'public/data/activity-timelines');
      const index = resolve(timelines, 'index.json');
      const available = existsSync(index) ? read(index).activities : {};
      const feed = buildFeed(
        read(resolve(root, 'src/static/activities.json')),
        (id) => {
          if (available?.[id]?.state !== 'ready') return;
          const file = resolve(timelines, id + '.json');
          if (existsSync(file)) return read(file);
        }
      );
      const dir = resolve(options.dir!, 'data/footprints/v1');
      for (const [file, body] of [
        ...feed,
        ...offlinePack(feed, process.env.FOOTPRINTS_SYNC_ID),
      ]) {
        const dest = resolve(dir, file);
        mkdirSync(dirname(dest), { recursive: true });
        writeFileSync(dest, body);
      }
    },
  };
}
