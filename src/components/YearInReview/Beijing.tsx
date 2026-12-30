import { useEffect, useRef, useState } from 'react';
import polyline from '@mapbox/polyline';
import basemap from './beijing.webp';
import { colorForRun } from '@/utils/utils';
import type { Report } from './review';
import './beijing.css';

// beijing.webp is a square Web Mercator crop centred on 116.24° E.
// Leave 2.5% above the Songshan ride and below the Gu'an ride.
const mercator = (lat: number) =>
  (180 / Math.PI) * Math.asinh(Math.tan((lat * Math.PI) / 180));
const north = mercator(40.72684);
const south = mercator(39.42748);
const span = (north - south) / 0.95;
const mid = (north + south) / 2;
const regionY = mercator(39.78);
const size = 1440;

const kinds = [
  'RoadTrip',
  'Train',
  'Ride',
  'Hike',
  'Trail Run',
  'Run',
  'Other',
] as const;
type Kind = (typeof kinds)[number];
type Track = { start: string; type: Kind; points: number[] };

function styleTrack(ctx: CanvasRenderingContext2D, type: Kind) {
  ctx.strokeStyle = colorForRun({ type });
  ctx.lineWidth = type === 'Train' ? 7.2 : 5.1;
  ctx.setLineDash(type === 'Train' ? [15, 12] : []);
  ctx.globalAlpha = type === 'RoadTrip' ? 0.65 : 0.98;
}

function layer() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.lineCap = ctx.lineJoin = 'round';
  return { canvas, ctx, count: 0 };
}

async function drawTracks(r: Report) {
  const previous = layer();
  const current = layer();
  const tracks: Track[] = [];
  const queues = kinds.map(() => [] as Report['history']);
  for (const a of r.history) {
    if (a.type === 'Flight' || !a.summary_polyline) continue;
    const type =
      a.subtype === 'trail' || a.type === 'TrailRun' ? 'Trail Run' : a.type;
    const index = kinds.findIndex((k) => k === type);
    queues[index < 0 ? kinds.length - 1 : index].push(a);
  }
  let start = performance.now();
  for (const [index, type] of kinds.entries()) {
    styleTrack(previous.ctx, type);
    styleTrack(current.ctx, type);
    for (const a of queues[index]) {
      if (performance.now() - start > 6) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        start = performance.now();
      }
      const points = polyline.decode(a.summary_polyline!);
      if (points.length < 2) continue;
      const isNew = a.start_date_local.startsWith(r.year + '-');
      const path = new Path2D();
      const projected: number[] = [];
      let inside = false;
      let lastX = Infinity,
        lastY = Infinity;
      for (const [lat, lon] of points) {
        const latY = mercator(lat);
        // Keep the original regional count independent of the narrower crop.
        if (
          Math.abs(lon - 116.35) <= 1.66 &&
          Math.abs(latY - regionY) <= (3.32 * 210) / 400
        )
          inside = true;
        const x = size * (0.5 + (lon - 116.24) / span);
        const y = size * (0.5 + (mid - latY) / span);
        if (Math.abs(x - lastX) < 1 && Math.abs(y - lastY) < 1) continue;
        path.lineTo(x, y);
        if (isNew) projected.push(x, y);
        lastX = x;
        lastY = y;
      }
      if (inside) (isNew ? current : previous).count++;
      if (inside && isNew)
        tracks.push({ start: a.start_date_local, type, points: projected });
      if (!isNew) previous.ctx.stroke(path);
      current.ctx.stroke(path);
    }
  }
  tracks.sort((a, b) => a.start.localeCompare(b.start));
  return { previous, current, tracks };
}

const cache = new WeakMap<Report, ReturnType<typeof drawTracks>>();
export function prepareBeijing(r: Report) {
  let layers = cache.get(r);
  if (!layers) {
    const image = new Image();
    image.src = basemap;
    layers = drawTracks(r);
    cache.set(r, layers);
  }
  return layers;
}

type ReplayProgress = { date: string; added: number };

// Draw only the newly reached segments on each frame, keeping earlier tracks intact.
function replayTracks(
  node: HTMLDivElement,
  { previous, current, tracks }: Awaited<ReturnType<typeof drawTracks>>,
  onProgress: (value: ReplayProgress | null) => void
) {
  const { canvas, ctx } = layer();
  ctx.drawImage(previous.canvas, 0, 0);
  node.replaceChildren(canvas);
  const total = tracks.reduce((n, track) => n + track.points.length / 2, 0);
  const start = performance.now();
  let frame = 0,
    index = 0,
    point = 0,
    drawn = 0;
  const tick = (now: number) => {
    const progress = Math.min(1, (now - start) / 10000);
    const limit = Math.floor(total * progress);
    while (drawn < limit && index < tracks.length) {
      const { points, type, start: date } = tracks[index];
      if (point === 0) {
        styleTrack(ctx, type);
        onProgress({
          date: date.slice(0, 10).replaceAll('-', '.'),
          added: index + 1,
        });
        point = 2;
        drawn++;
      }
      ctx.beginPath();
      ctx.moveTo(points[point - 2], points[point - 1]);
      while (point < points.length && drawn < limit) {
        ctx.lineTo(points[point], points[point + 1]);
        point += 2;
        drawn++;
      }
      ctx.stroke();
      if (point >= points.length) {
        index++;
        point = 0;
      }
    }
    if (progress < 1) frame = requestAnimationFrame(tick);
    else {
      // Restore the original activity-type stacking order.
      node.replaceChildren(current.canvas);
      onProgress(null);
    }
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

export function Beijing({ r }: { r: Report }) {
  const [view, setView] = useState<'intro' | 'previous' | 'replay'>('intro');
  const current = view === 'replay';
  const mapImage = useRef<HTMLImageElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const [counts, setCounts] = useState<number[]>([]);
  const [progress, setProgress] = useState<ReplayProgress | null>(null);
  const added = progress?.added ?? counts[1];
  useEffect(() => {
    const node = container.current!;
    let active = true;
    let stop: (() => void) | undefined;
    prepareBeijing(r).then(async (layers) => {
      if (!active) return;
      const { previous, current, tracks } = layers;
      setCounts([previous.count, current.count]);
      if (view !== 'replay') {
        node.replaceChildren(previous.canvas);
        if (view === 'intro') {
          await mapImage.current?.decode().catch(() => undefined);
          if (!active) return;
          const timer = window.setTimeout(() => setView('replay'), 1000);
          stop = () => window.clearTimeout(timer);
        }
      } else if (
        tracks.length &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        stop = replayTracks(node, layers, setProgress);
      } else {
        node.replaceChildren(current.canvas);
      }
    });
    return () => {
      active = false;
      stop?.();
    };
  }, [r, view]);
  const loops = r.rides.filter((i) => i.name.includes('周二老北'));
  return (
    <>
      <h2>北京，常走的路</h2>
      <div className="yr-switch">
        {[r.year - 1, r.year].map((label, i) => (
          <button
            key={label}
            aria-pressed={current === Boolean(i)}
            onClick={() => {
              if (i && current) return;
              setProgress(null);
              setView(i ? 'replay' : 'previous');
            }}
          >
            {label} 年底
          </button>
        ))}
      </div>
      <div className="yr-beijing">
        <div className="yr-basemap">
          <img ref={mapImage} src={basemap} alt="" />
        </div>
        <div
          ref={container}
          className="yr-paths"
          role="img"
          aria-label="北京周边活动轨迹（不含飞行）"
        />
        {progress && <span className="yr-replay-date">{progress.date}</span>}
      </div>
      <small className="yr-map-credit">
        <a href="https://openfreemap.org/">OpenFreeMap</a>{' '}
        <a href="https://openmaptiles.org/">© OpenMapTiles</a>{' '}
        <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>{' '}
        <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">
          SRTM
        </a>
      </small>
      <p className="yr-counts" aria-live={progress ? 'off' : 'polite'}>
        <span aria-hidden={current}>
          累计 <b>{counts[0] ?? '…'}</b> 条轨迹。
        </span>
        <span aria-hidden={!current}>
          {loops.length > 1 && (
            <>
              光是「周二老北拉练」，就骑了 {loops.length} 趟。
              <br />
            </>
          )}
          累计 <b>
            {counts.length ? counts[0] + added : '…'}
          </b> 条轨迹，今年新增 <b>{added ?? '…'}</b> 条。
        </span>
      </p>
    </>
  );
}
