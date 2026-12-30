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
    for (const { ctx } of [previous, current]) {
      ctx.strokeStyle = colorForRun({ type });
      ctx.lineWidth = type === 'Train' ? 7.2 : 5.1;
      ctx.setLineDash(type === 'Train' ? [15, 12] : []);
      ctx.globalAlpha = type === 'RoadTrip' ? 0.65 : 0.98;
    }
    for (const a of queues[index]) {
      if (performance.now() - start > 6) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        start = performance.now();
      }
      const points = polyline.decode(a.summary_polyline!);
      if (points.length < 2) continue;
      const isNew = a.start_date_local.startsWith(r.year + '-');
      const path = new Path2D();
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
        lastX = x;
        lastY = y;
      }
      if (inside) (isNew ? current : previous).count++;
      if (!isNew) previous.ctx.stroke(path);
      current.ctx.stroke(path);
    }
  }
  return [previous, current];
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

export function Beijing({ r }: { r: Report }) {
  const [current, setCurrent] = useState(true);
  const container = useRef<HTMLDivElement>(null);
  const [counts, setCounts] = useState<number[]>([]);
  useEffect(() => {
    const node = container.current!;
    let active = true;
    prepareBeijing(r).then((layers) => {
      if (!active) return;
      node.replaceChildren(...layers.map((l) => l.canvas));
      setCounts(layers.map((l) => l.count));
    });
    return () => {
      active = false;
    };
  }, [r]);
  const loops = r.rides.filter((i) => i.name.includes('周二老北'));
  return (
    <>
      <h2>北京，常走的路</h2>
      <div className="yr-switch">
        {[r.year - 1, r.year].map((label, i) => (
          <button
            key={label}
            aria-pressed={current === Boolean(i)}
            onClick={() => setCurrent(Boolean(i))}
          >
            {label} 年底
          </button>
        ))}
      </div>
      <div className="yr-beijing">
        <img src={basemap} alt="" />
        <div
          ref={container}
          className="yr-paths"
          data-current={current}
          role="img"
          aria-label="北京周边活动轨迹（不含飞行）"
        />
      </div>
      <small className="yr-map-credit">
        <a href="https://openfreemap.org/">OpenFreeMap</a>{' '}
        <a href="https://openmaptiles.org/">© OpenMapTiles</a>{' '}
        <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>{' '}
        <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">
          SRTM
        </a>
      </small>
      <p className="yr-counts" aria-live="polite">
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
          累计 <b>{counts.length ? counts[0] + counts[1] : '…'}</b>{' '}
          条轨迹，今年新增 <b>{counts[1] ?? '…'}</b> 条。
        </span>
      </p>
    </>
  );
}
