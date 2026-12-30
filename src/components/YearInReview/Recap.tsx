import { useEffect, useRef, useState } from 'react';
import { type Report, fmt, km, hours, trace, time, date } from './review';
import { personalBests } from '../Dashboard/utils/personalBests';
import { coverRoute } from './coverRoute';
import { REPORT_URL } from './edition';
import { encode } from 'uqr';

const lime = '#ceff00',
  white = '#f5f5f5',
  gray = '#bababa';
async function poster(r: Report) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1c1c1c';
  ctx.fillRect(0, 0, 1080, 1920);
  function text(
    s: string,
    x: number,
    y: number,
    size: number,
    color = white,
    weight = 700,
    max = 930
  ) {
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px Arial,"Microsoft YaHei",sans-serif';
    ctx.fillText(s, x, y, max);
  }
  function right(
    s: string,
    y: number,
    size: number,
    color = white,
    x = 1010,
    max = 420
  ) {
    ctx.textAlign = 'right';
    text(s, x, y, size, color, 700, max);
    ctx.textAlign = 'left';
  }
  function rule(y: number) {
    ctx.fillStyle = '#414141';
    ctx.fillRect(70, y, 940, 2);
  }
  const blue = '#74b3ff',
    orange = '#ff903e',
    green = '#69da9a';
  const route = coverRoute(r);
  text(r.year + ' 运动年报', 66, 122, 69);
  right('NEEWII.PAGE', 112, 39, lime);
  rule(171);
  text('全年运动距离  /  KM', 71, 258, 36, gray, 500);
  text(fmt(r.km), 58, 431, 180, lime, 900, 585);
  text('01.01  —  ' + r.end.slice(5).replace('-', '.'), 74, 502, 35, gray, 500);

  const tracks = (r.centuries.length >= 6 ? r.centuries : r.items)
    .filter((i) => i.summary_polyline)
    .sort((a, b) => b.distance - a.distance)
    .slice(0, 12);
  const columns = tracks.length > 6 ? 4 : 3;
  const rows = Math.ceil(tracks.length / columns);
  const cell = Math.min(360 / columns, 300 / Math.max(1, rows));
  tracks.forEach((item, j) => {
    ctx.save();
    const col = j % columns,
      row = Math.floor(j / columns);
    const count = Math.min(columns, tracks.length - row * columns);
    ctx.translate(
      835 + (col - count / 2 + 0.08) * cell,
      355 + (row - rows / 2 + 0.08) * cell
    );
    ctx.scale(cell * 0.0084, cell * 0.0084);
    ctx.strokeStyle = item === route?.item ? lime : blue;
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    ctx.stroke(new Path2D(trace(item)));
    ctx.restore();
  });
  rule(552);
  const stats = [
    [r.days.size, '运动天数'],
    [r.count, '运动次数'],
    [r.hours, '运动小时'],
    [r.climb, '爬升 / m'],
  ] as const;
  stats.forEach(([n, label], i) => {
    const x = 70 + i * 235;
    text(fmt(n), x, 641, 64, white, 700, 226);
    text(label, x, 697, 34, gray, 500);
  });
  const pitch = 944 / r.weeks;
  for (const { x, y, color } of r.heatmap) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(70 + x * pitch, 755 + y * pitch, pitch - 3, pitch - 3, 3);
    ctx.fill();
  }
  const main = new Set([...r.rides, ...r.runs, ...r.hikes]);
  const sports = [
    ['骑行', r.rides, blue],
    ['路跑', r.road, orange],
    ['越野跑', r.runs.filter((i) => !r.road.includes(i)), '#facc15'],
    ['徒步与步行', r.hikes, green],
    ['其他训练', r.items.filter((i) => !main.has(i)), '#ed95c8'],
  ] as const;
  const active = sports.filter(([, list]) => list.length);
  const lineHeight = Math.min(90, 350 / active.length);
  text('运动明细', 70, 976, 43);
  right('次数', 976, 30, gray, 495);
  right('距离 / km', 976, 30, gray, 768);
  right('时长 / h', 976, 30, gray);
  active.forEach(([label, list, color], i) => {
    const y = 1049 + i * lineHeight;
    rule(y - 49);
    ctx.fillStyle = color;
    ctx.fillRect(70, y - 30, 10, 32);
    text(label, 104, y, 37, white, 500);
    right(fmt(list.length), y, 37, white, 495);
    right(
      km(list) > 0
        ? km(list).toLocaleString('en-US', {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          })
        : '—',
      y,
      37,
      white,
      768
    );
    right(hours(list).toFixed(1), y, 37);
  });
  const highlights: {
    day: string;
    label: string;
    value: string;
    color: string;
  }[] = [];
  if (r.mountain)
    highlights.push({
      day: date(r.mountain),
      label: r.mountain.name,
      value: '爬升 ' + fmt(r.mountain.elevation_gain || 0) + ' m',
      color: blue,
    });
  if (route && route.item !== r.mountain)
    highlights.push({
      day: date(route.item),
      label: route.item.name,
      value: (route.item.distance / 1000).toFixed(1) + ' km',
      color: blue,
    });
  for (const best of personalBests(r.runs)) {
    if (best.activity && ['5K', '10K'].includes(best.key)) {
      highlights.push({
        day: date(best.activity),
        label: best.activity.name,
        value: best.key + '   ' + time(best.time),
        color: orange,
      });
    }
  }
  if (highlights.length < 4 && r.centuries.length)
    highlights.push({
      day: '全年',
      label: '百公里骑行',
      value: r.centuries.length + ' 次',
      color: blue,
    });
  if (highlights.length < 4 && r.hot[0])
    highlights.push({
      day: date(r.hot[0]),
      label: r.hot[0].name,
      value: r.hot[0].temperature_max + ' ℃',
      color: orange,
    });
  if (highlights.length < 4 && r.cold[0])
    highlights.push({
      day: date(r.cold[0]),
      label: r.cold[0].name,
      value: r.cold[0].temperature_min + ' ℃',
      color: blue,
    });
  if (highlights.length < 4)
    highlights.push({
      day: '全年',
      label: '最长连续运动',
      value: r.longestRun + ' 天',
      color: lime,
    });
  const top = 1049 + (active.length - 1) * lineHeight + 80;
  text('这几天，记得最清楚', 70, top, 43);
  highlights
    .sort((a, b) => a.day.localeCompare(b.day))
    .forEach(({ day, label, value, color }, i) => {
      const y =
        top +
        78 +
        i *
          Math.min(116, (1660 - top - 78) / Math.max(1, highlights.length - 1));
      rule(y - 43);
      text(day, 70, y, 33, gray, 500);
      text(label, 205, y, 36, white, 500, 490);
      right(value, y, 37, color, 1010, 290);
    });
  rule(1704);
  text('扫码查看完整年报', 70, 1795, 40, lime);
  text(REPORT_URL, 70, 1853, 29, white, 500, 738);

  // Render whole pixels, including the four-module quiet zone.
  const qr = encode(REPORT_URL, { ecc: 'M', border: 4 });
  const cellSize = Math.floor(180 / qr.size);
  const side = cellSize * qr.size;
  const left = 1010 - side;
  const topEdge = 1812 - Math.floor(side / 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(left, topEdge, side, side);
  ctx.fillStyle = '#000';
  qr.data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark)
        ctx.fillRect(
          left + x * cellSize,
          topEdge + y * cellSize,
          cellSize,
          cellSize
        );
    });
  });
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject()))
  );
}

export function Recap({ r }: { r: Report }) {
  const preview = useRef<HTMLDialogElement>(null);
  const [image, setImage] = useState('');

  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true,
      url = '';
    setImage('');
    setFailed(false);
    poster(r)
      .then((blob) => {
        if (active) {
          url = URL.createObjectURL(blob);
          setImage(url);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [r]);
  return (
    <>
      <h2>我的 {r.year}</h2>
      {image ? (
        <>
          <button
            type="button"
            className="yr-poster"
            aria-label="放大海报"
            onClick={() => preview.current?.showModal()}
          >
            <img
              src={image}
              alt={r.year + ' 年运动海报，累计 ' + fmt(r.km) + ' 公里'}
            />
          </button>
          <dialog
            className="yr-preview"
            aria-label="海报预览"
            ref={preview}
            onKeyDown={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            onClick={() => preview.current?.close()}
          >
            <img src={image} alt={r.year + ' 年运动海报'} />
            <button type="button" aria-label="关闭预览">
              ×
            </button>
          </dialog>
        </>
      ) : (
        <p className="yr-poster yr-loading" role="status">
          {failed ? '海报生成失败，请重新打开这一页。' : '正在绘制海报…'}
        </p>
      )}
      {image ? (
        <a
          className="yr-save"
          href={image}
          download={'Neewii-' + r.year + '-tracks.png'}
        >
          保存海报 ↓
        </a>
      ) : (
        <span className="yr-save" style={{ visibility: 'hidden' }}>
          保存海报 ↓
        </span>
      )}
    </>
  );
}
