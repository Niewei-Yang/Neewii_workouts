import { useReviewText } from './language';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import polyline from '@mapbox/polyline';
import { isSnackRide } from './SnackReceipt';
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
type Track = {
  start: string;
  type: Kind;
  points: number[];
  item: Report['items'][number];
  path: Path2D;
  cells: Set<number>;
};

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

// Approximate kilometre cells at the latitude of the map centre. Sample
// the segments as well as fixes so sparse polylines don't skip whole cells.
const cellSize = size / (span * 85.15);
function visitCells(points: number[][]) {
  const cells = new Set<number>();
  let lastX = 0,
    lastY = 0;
  for (const [i, [lat, lon]] of points.entries()) {
    const x = (lon - 116.24) * 85.15,
      y = (mercator(lat) - mid) * 85.15;
    const steps = Math.max(1, Math.ceil(Math.hypot(x - lastX, y - lastY) * 10));
    if (i && steps <= 500) {
      for (let j = 0; j <= steps; j++) {
        const u = lastX + ((x - lastX) * j) / steps,
          v = lastY + ((y - lastY) * j) / steps;
        if (Math.max(Math.abs(u), Math.abs(v)) <= (span * 85.15) / 2)
          cells.add((Math.floor(u) + 100) * 256 + Math.floor(v) + 100);
      }
    }
    lastX = x;
    lastY = y;
  }
  return cells;
}
function centre(cell: number) {
  return [
    size / 2 + (Math.floor(cell / 256) - 99.5) * cellSize,
    size / 2 - ((cell % 256) - 99.5) * cellSize,
  ];
}
function paintCell(ctx: CanvasRenderingContext2D, cell: number, color: string) {
  const [x, y] = centre(cell);
  ctx.fillStyle = color;
  ctx.fillRect(
    x - cellSize * 0.45,
    y - cellSize * 0.45,
    cellSize * 0.9,
    cellSize * 0.9
  );
}

function explore(old: Set<number>, tracks: Track[]) {
  const dates = new Map<number, Set<string>>();
  const fresh = new Set<number>();
  for (const { cells, start } of tracks) {
    for (const cell of cells) {
      if (!dates.has(cell)) dates.set(cell, new Set());
      dates.get(cell)!.add(start.slice(0, 10));
      if (!old.has(cell)) fresh.add(cell);
    }
  }
  const overview = layer();
  for (const k of old)
    paintCell(overview.ctx, k, dates.has(k) ? '#ff9b59' : '#aaa');
  for (const k of fresh) paintCell(overview.ctx, k, '#ceff00');
  const byFrequency = [...dates].sort((a, b) => a[1].size - b[1].size);
  const busiest = byFrequency[byFrequency.length - 1];
  const heat = layer();
  for (const [cell, days] of byFrequency) {
    const [x, y] = centre(cell);
    const intensity = Math.log2(days.size + 1);
    if (days.size >= 4) {
      const radius = cellSize * intensity * 1.25;
      const glow = heat.ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, days.size > 50 ? '#e8ff00ee' : '#ff813e66');
      glow.addColorStop(1, '#ff813e00');
      heat.ctx.fillStyle = glow;
      heat.ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
    }
  }
  for (const [cell, days] of dates)
    paintCell(
      heat.ctx,
      cell,
      days.size > 50
        ? '#efff81'
        : days.size >= 4
          ? '#ffa446'
          : days.size >= 2
            ? '#f5b783'
            : '#94b7ed99'
    );
  return { old, fresh, overview, heat, busiest };
}

async function drawTracks(r: Report) {
  const old = new Set<number>();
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
      if (!inside) continue;
      const cells = ['Ride', 'Run', 'Hike', 'Trail Run'].includes(type)
        ? visitCells(points)
        : new Set<number>();
      if (!isNew) for (const cell of cells) old.add(cell);
      (isNew ? current : previous).count++;
      if (isNew)
        tracks.push({
          start: a.start_date_local,
          type,
          points: projected,
          item: a,
          path,
          cells,
        });
      if (!isNew) previous.ctx.stroke(path);
      current.ctx.stroke(path);
    }
  }
  tracks.sort((a, b) => a.start.localeCompare(b.start));
  return { previous, current, tracks, grid: explore(old, tracks) };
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
  onProgress: (value: ReplayProgress | null) => void,
  onEnd: () => void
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
    const progress = Math.min(1, (now - start) / 6000);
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
      onEnd();
    }
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

type Layers = Awaited<ReturnType<typeof drawTracks>>;
type View = 'previous' | 'tracks' | 'grid' | 'heat';
const modes = [
  ['tracks', '轨迹地图'],
  ['grid', '探索网格'],
  ['heat', '常走的路'],
] as const;
type Story = {
  title: string;
  lat: number;
  lon: number;
  label: [number, number];
  text: string;
  match: (item: Track['item']) => boolean;
};
const stories: Story[] = [
  {
    title: '沙河校区',
    lat: 40.156,
    lon: 116.258,
    label: [73, 43],
    text: '地图越画越大。最亮的地方，还是学校。',
    match: () => false,
  },
  {
    title: '松山',
    lat: 40.62446,
    lon: 115.7238,
    label: [14, 17],
    text: '9 月 5 日，松山到白河堡。247.6 公里，全年最远的一骑。',
    match: (i) => i.name.includes('松山-白河堡'),
  },
  {
    title: '百里画廊',
    lat: 40.63489,
    lon: 116.50066,
    label: [78, 15],
    text: '先骑了 181 公里的「小圈」。19 天后，又来骑了 224 公里。',
    match: (i) => i.name.includes('百里画廊'),
  },
  {
    title: '长陵村',
    lat: 40.2954,
    lon: 116.24725,
    label: [66, 29],
    text: '12 趟骑行，675.03 公里。配送费 0 元，就是自提有点远。',
    match: (i) => i.type === 'Ride' && isSnackRide(i),
  },
  {
    title: '妙峰山',
    lat: 40.07014,
    lon: 116.00579,
    label: [17, 43],
    text: '坡快爬完了，胎爆了。那天，货拉拉把我和自行车一起送回了终点。',
    match: (i) => i.name.includes('爆胎'),
  },
  {
    title: '香山',
    lat: 40.00327,
    lon: 116.17487,
    label: [24, 58],
    text: '1 月 17 日，早上九点四十一分，走进香山的雪里。',
    match: (i) => i.name.includes('雪中香山'),
  },
  {
    title: '老北',
    lat: 39.911,
    lon: 116.2055,
    label: [43, 73],
    text: '那段时间，每逢周二。下午五点半，骑向老北。',
    match: (i) => i.name.includes('周二老北'),
  },
  {
    title: '温榆河',
    lat: 39.93123,
    lon: 116.64289,
    label: [81, 68],
    text: '12 月 13 日，温榆河左堤路。107.8 公里，骑完今年最后一趟百公里。',
    match: (i) => i.name.includes('温榆河左堤路'),
  },
];

function showStory(node: HTMLDivElement, layers: Layers, story: Story) {
  const { ctx, canvas } = layer();
  ctx.globalAlpha = 0.15;
  ctx.drawImage(layers.current.canvas, 0, 0);
  ctx.globalAlpha = 1;
  for (const track of layers.tracks.filter((t) => story.match(t.item))) {
    ctx.strokeStyle = track.type === 'RoadTrip' ? '#ff9857' : '#ceff00';
    ctx.setLineDash(track.type === 'RoadTrip' ? [12, 9] : []);
    ctx.lineWidth = 7;
    ctx.stroke(track.path);
  }
  node.replaceChildren(canvas);
}

export function storyPins() {
  return stories.map(({ title, label, lon, lat }) => ({
    title,
    label,
    x: 0.5 + (lon - 116.24) / span,
    y: 0.5 + (mid - mercator(lat)) / span,
  }));
}

export function Beijing({ r }: { r: Report }) {
  const { t, fr, fmt, ja } = useReviewText();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [view, setView] = useState<View>(reduced ? 'heat' : 'previous');
  const [auto, setAuto] = useState(!reduced);
  const [story, setStory] = useState<Story>();
  const [layers, setLayers] = useState<Layers>();
  const [progress, setProgress] = useState<ReplayProgress | null>(null);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    prepareBeijing(r).then((value) => {
      if (active) setLayers(value);
    });
    return () => {
      active = false;
    };
  }, [r]);
  useLayoutEffect(() => {
    if (!layers) return;
    const node = container.current!;
    const { previous, current, grid } = layers;
    if (story && story !== stories[0]) {
      showStory(node, layers, story);
      return;
    }
    if (view === 'previous') {
      node.replaceChildren(previous.canvas);
      if (auto) {
        const id = window.setTimeout(() => setView('tracks'), 1100);
        return () => window.clearTimeout(id);
      }
      return;
    }
    if (!auto) {
      node.replaceChildren(
        view === 'tracks'
          ? current.canvas
          : view === 'grid'
            ? grid.overview.canvas
            : grid.heat.canvas
      );
      return;
    }

    let fade: Animation | undefined;
    function fadeOut(next: 'grid' | 'heat') {
      fade = node.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 450,
        easing: 'ease-in-out',
        fill: 'forwards',
      });
      fade.onfinish = () => {
        if (next === 'heat') setAuto(false);
        setView(next);
      };
    }
    let timer = 0;
    let stopReplay: (() => void) | undefined;
    if (view === 'tracks') {
      stopReplay = replayTracks(node, layers, setProgress, () =>
        fadeOut('grid')
      );
    } else {
      node.replaceChildren(grid.overview.canvas);
      timer = window.setTimeout(() => fadeOut('heat'), 2450);
    }
    return () => {
      stopReplay?.();
      window.clearTimeout(timer);
      fade?.cancel();
    };
  }, [view, layers, auto, story]);

  function change(next: View, play = false) {
    setProgress(null);
    setStory(undefined);
    setAuto(play);
    setView(next);
  }
  function choose(s: Story) {
    const next = story === s || s === stories[0] ? undefined : s;
    setAuto(false);
    setProgress(null);
    setStory(next);
    if (s === stories[0]) setView('heat');
    else if (view === 'previous') setView('tracks');
  }
  const grid = layers?.grid;
  const days = grid?.busiest?.[1].size ?? 0;
  const count =
    progress?.added ??
    (view === 'grid' ? grid?.fresh.size : layers?.current.count) ??
    0;
  const focus = story ?? (view === 'heat' ? stories[0] : undefined);
  const markers = view !== 'previous' && !auto;
  return (
    <>
      <div className="yr-city-title">
        <h2>{t('北京，常走的路')}</h2>
        {!reduced && (
          <button type="button" onClick={() => change('previous', true)}>
            {t('↻ 重播')}
          </button>
        )}
      </div>
      <div className="yr-switch" role="group" aria-label={t('北京地图模式')}>
        {modes.map(([mode, label]) => (
          <button
            type="button"
            key={mode}
            aria-pressed={
              view === mode || (mode === 'tracks' && view === 'previous')
            }
            onClick={() => change(mode)}
          >
            {t(label)}
          </button>
        ))}
      </div>
      <div className="yr-beijing" data-view={view}>
        <div className="yr-basemap">
          <img src={basemap} alt="" />
        </div>
        <div
          ref={container}
          className="yr-paths"
          role="img"
          aria-label={t('北京周边轨迹与运动网格')}
        />
        {progress && auto && (
          <span className="yr-replay-date">{progress.date}</span>
        )}
        {markers &&
          stories.map((s) => {
            const [x, y] = s.label;
            const px = 100 * (0.5 + (s.lon - 116.24) / span),
              py = 100 * (0.5 + (mid - mercator(s.lat)) / span);
            return (
              <div
                className="yr-city-pin"
                key={t(s.title)}
                data-active={focus === s}
              >
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <line
                    x1={px}
                    y1={py}
                    x2={x}
                    y2={y}
                    stroke="currentColor"
                    strokeWidth=".26"
                  />
                  <circle
                    cx={px}
                    cy={py}
                    r={focus === s ? 1.35 : 0.85}
                    fill="currentColor"
                    stroke="#111"
                    strokeWidth=".35"
                  />
                </svg>
                <button
                  type="button"
                  aria-pressed={focus === s}
                  style={{ left: x + '%', top: y + '%' }}
                  onClick={() => choose(s)}
                >
                  {t(s.title)}
                </button>
              </div>
            );
          })}
      </div>
      <div className="yr-city-info" aria-live={auto ? 'off' : 'polite'}>
        {!layers ? (
          t('正在整理轨迹…')
        ) : story && story !== stories[0] ? (
          <>
            <strong>{t(story.title)}</strong>
            <p>{t(story.text)}</p>
            <button type="button" onClick={() => setStory(undefined)}>
              {t('← 回到全图')}
            </button>
          </>
        ) : view === 'heat' ? (
          <>
            <p>
              {ja ? (
                <>
                  今年は<b>{days}日</b>、沙河キャンパスのそばを通った。
                </>
              ) : fr ? (
                <>
                  <b>{days} jours</b> de passage près du campus de Shahe.
                </>
              ) : (
                <>
                  今年有 <b>{days} 天</b>，我的轨迹经过沙河校区附近这一格。
                </>
              )}
            </p>
            <strong>
              {t('地图越画越大。')}
              <br />
              {t('最亮的地方，还是学校。')}
            </strong>
            <small>{t('每格约 1 km² · 按运动天数着色，越亮越常去')}</small>
          </>
        ) : view === 'grid' && grid ? (
          <>
            {ja ? (
              <>
                <strong>新たに{fmt(count)}マスを探索</strong>
              </>
            ) : fr ? (
              <>
                <strong>{fmt(count)} nouvelles cases</strong>
              </>
            ) : (
              <>
                <strong>今年新点亮 {count.toLocaleString('en-US')} 格</strong>
              </>
            )}
            <p>
              {ja ? (
                <>
                  {fmt(grid.old.size)}マスから{fmt(grid.old.size + count)}
                  マスへ。
                </>
              ) : fr ? (
                <>
                  De {fmt(grid.old.size)} à {fmt(grid.old.size + count)} cases.
                </>
              ) : (
                <>
                  从 {grid.old.size} 格，到{' '}
                  {(grid.old.size + count).toLocaleString('en-US')} 格。
                </>
              )}
            </p>
            <small>
              {t('每格约 1 km²')} · <b>{t('新足迹')}</b>&emsp;
              <em>{t('重访')}</em>&emsp;往年足迹
            </small>
          </>
        ) : (
          <>
            <div className="yr-city-years">
              {[r.year - 1, r.year].map((year, i) => (
                <button
                  key={year}
                  type="button"
                  aria-pressed={i ? view === 'tracks' : view === 'previous'}
                  onClick={() => change(i ? 'tracks' : 'previous')}
                >
                  {ja ? (
                    year + '年末'
                  ) : fr ? (
                    <>Fin {year}</>
                  ) : (
                    <> {year} 年底</>
                  )}
                </button>
              ))}
            </div>
            <p>
              {ja ? (
                <>
                  合計
                  <b>
                    {fmt(
                      layers.previous.count + (view === 'tracks' ? count : 0)
                    )}
                  </b>
                  ルート。
                </>
              ) : fr ? (
                <>
                  <b>
                    {fmt(
                      layers.previous.count + (view === 'tracks' ? count : 0)
                    )}
                  </b>{' '}
                  tracés.{' '}
                </>
              ) : (
                <>
                  累计{' '}
                  <b>
                    {layers.previous.count + (view === 'tracks' ? count : 0)}
                  </b>{' '}
                  条轨迹。
                </>
              )}

              {view === 'tracks' && (
                <>
                  {ja ? (
                    <>
                      今年は<b>{count}</b>ルート増えた。
                    </>
                  ) : fr ? (
                    <>
                      <b>{count}</b> de plus cette année.
                    </>
                  ) : (
                    <>
                      今年新增 <b>{count}</b> 条。
                    </>
                  )}
                </>
              )}
            </p>
            <small>{t('北京周边记录')}</small>
          </>
        )}
      </div>
      {markers && !story && (
        <div className="yr-pin-hint">{t('点选地图上的地名，重温那一天。')}</div>
      )}
      <small className="yr-map-credit">
        <a href="https://openfreemap.org/">OpenFreeMap</a>{' '}
        <a href="https://openmaptiles.org/">© OpenMapTiles</a>{' '}
        <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>{' '}
        <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">
          SRTM
        </a>
      </small>
    </>
  );
}
