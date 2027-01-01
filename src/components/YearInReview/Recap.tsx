import type { ReviewLanguage } from './language';
import { useReviewText, reviewText } from './language';
import { useEffect, useRef, useState } from 'react';
import { type Report, km, hours, time } from './review';
import { personalBests } from '../Dashboard/utils/personalBests';
import { coverRoute } from './coverRoute';
import { REPORT_URL } from './edition';
import { longPoster } from './longPoster';
import { distanceWheel } from './distanceWheel';
import avatar from './neewii.jpg';
import './recap.css';
import { encode } from 'uqr';

const lime = '#ceff00',
  white = '#f5f5f5',
  gray = '#bababa';
async function poster(r: Report, full: boolean, lang: ReviewLanguage) {
  const { fixed, t, fmt, date, ja, fr } = reviewText(lang);
  const url = REPORT_URL + (lang === 'zh' ? '' : '?lang=' + lang);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = full ? 6240 : 1920;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1c1c1c';
  ctx.fillRect(0, 0, 1080, canvas.height);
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
    ctx.fillText(t(s), x, y, max);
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
  text(
    ja
      ? r.year + '年の運動記録'
      : fr
        ? 'Bilan sportif ' + r.year
        : r.year + ' 运动年报',
    66,
    122,
    69
  );
  const cat = new Image();
  cat.src = avatar;
  await cat.decode();
  ctx.save();
  ctx.beginPath();
  ctx.arc(815, 97, 46, 0, 2 * Math.PI);
  ctx.clip();
  ctx.drawImage(cat, 769, 51, 92, 92);
  ctx.restore();
  right('Neewii', 113, 43, lime);
  rule(171);
  text('全年运动距离  /  KM', 71, 258, 36, gray, 500);
  text(fmt(r.km), 58, 431, 180, lime, 900, 585);
  text(
    '01.01  —  ' +
      (fr
        ? r.end.slice(5).split('-').reverse().join('.')
        : r.end.slice(5).replace('-', '.')),
    74,
    502,
    35,
    gray,
    500
  );
  const wheel = new Image();
  wheel.src = distanceWheel;
  await wheel.decode();
  ctx.drawImage(wheel, 650, 176, 370, 370);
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
  if (full) {
    await longPoster(ctx, r, active, lang);
    ctx.translate(0, canvas.height - 1920);
  } else {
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
          ? km(list).toLocaleString(fr ? 'fr-FR' : 'en-US', {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            })
          : '—',
        y,
        37,
        white,
        768
      );
      right(fixed(hours(list)), y, 37);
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
        value:
          (fr ? 'D+ ' : ja ? '獲得標高 ' : '爬升 ') +
          fmt(r.mountain.elevation_gain || 0) +
          ' m',
        color: blue,
      });
    if (route && route.item !== r.mountain)
      highlights.push({
        day: date(route.item),
        label: route.item.name,
        value: fixed(route.item.distance / 1000) + ' km',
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
        value: r.centuries.length + t(' 次'),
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
        value: r.longestRun + t(' 天'),
        color: lime,
      });
    const top = 1049 + (active.length - 1) * lineHeight + 80;
    text('这几天，记得最清楚', 70, top, 43);
    highlights
      .sort((a, b) =>
        fr
          ? a.day
              .split('/')
              .reverse()
              .join('')
              .localeCompare(b.day.split('/').reverse().join(''))
          : a.day.localeCompare(b.day)
      )
      .forEach(({ day, label, value, color }, i) => {
        const y =
          top +
          78 +
          i *
            Math.min(
              116,
              (1660 - top - 78) / Math.max(1, highlights.length - 1)
            );
        rule(y - 43);
        text(day, 70, y, 33, gray, 500);
        text(label, 205, y, 36, white, 500, 490);
        right(value, y, 37, color, 1010, 290);
      });
  }
  rule(1704);
  text('扫码查看完整年报', 70, 1795, 40, lime);
  text(url, 70, 1853, 29, white, 500, 738);

  // Render whole pixels, including the four-module quiet zone.
  const qr = encode(url, { ecc: 'M', border: 4 });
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
  const { t, fr, fmt, ja, lang } = useReviewText();
  const preview = useRef<HTMLDialogElement>(null);
  const [full, setFull] = useState(true);
  const [images, setImages] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    setImages([]);
    const urls: string[] = [];
    for (const [i, large] of [true, false].entries()) {
      poster(r, large, lang)
        .then((blob) => {
          if (!active) return;
          urls[i] = URL.createObjectURL(blob);
          setImages([...urls]);
        })
        .catch(() => {
          if (active) {
            urls[i] = '';
            setImages([...urls]);
          }
        });
    }
    return () => {
      active = false;
      urls.forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    };
  }, [r, lang]);
  const image = images[full ? 0 : 1];
  const title = full ? t('完整长图') : t('精简版');
  const save = image && (
    <a
      className="yr-recap-save"
      href={image}
      download={
        'Neewii-' +
        r.year +
        (lang === 'zh' ? '' : '-' + lang) +
        (full ? '-full' : '-tracks') +
        '.png'
      }
    >
      {ja ? title + 'を保存' : fr ? 'Télécharger' : '保存' + title} ↓
    </a>
  );
  const alt = ja
    ? r.year + '年の運動記録、' + fmt(r.km) + ' km、' + r.count + '回'
    : fr
      ? 'Bilan ' + r.year + ', ' + fmt(r.km) + ' km, ' + r.count + ' séances'
      : r.year +
        ' 运动年报，全年 ' +
        fmt(r.km) +
        ' 公里，运动 ' +
        r.count +
        t(' 次');
  return (
    <div className="yr-recap">
      <div className="yr-recap-controls">
        <h2>
          {ja ? '私の' : fr ? 'Mon année ' : '我的 '}
          {r.year}
        </h2>
        <div className="yr-recap-stats">
          <b>{fmt(r.km)}</b> km
          <p>
            {ja ? (
              <>
                {r.days.size}日 / {fmt(r.count)}回の運動
              </>
            ) : fr ? (
              <>
                {r.days.size} jours / {fmt(r.count)} séances
              </>
            ) : (
              <>
                {r.days.size} 天 / {fmt(r.count)} 次运动
              </>
            )}
          </p>
          <p className="yr-recap-note">
            {ja ? (
              <>
                「{t(r.items[0].name)}」で始まり、
                <br />「{t(r.items.at(-1)!.name)}」で締めくくった。
              </>
            ) : fr ? (
              <>
                Début · {t(r.items[0].name)}
                <br />
                Fin · {t(r.items.at(-1)!.name)}
              </>
            ) : (
              <>
                从「{r.items[0].name}」出发，
                <br />
                在「{r.items.at(-1)?.name}」收尾。
              </>
            )}
          </p>
        </div>
        <div role="group" aria-label={t('海报版本')}>
          {[true, false].map((v) => (
            <button
              type="button"
              key={String(v)}
              aria-pressed={full === v}
              onClick={() => setFull(v)}
            >
              {v ? t('完整长图') : t('精简版')}
            </button>
          ))}
        </div>
        <p>{full ? t('上下滚动阅读，点击放大。') : t('点击放大海报。')}</p>
        {save}
      </div>
      <div
        key={title}
        className="yr-scroll-poster"
        tabIndex={0}
        aria-label={title}
      >
        {image ? (
          <button
            type="button"
            aria-label={t('放大海报')}
            onClick={(e) => {
              const modal = preview.current!,
                box = e.currentTarget.parentElement!;
              const offset = box.scrollTop / box.scrollHeight;
              modal.showModal();
              const view = modal.querySelector('.yr-scroll-poster')!;
              view.scrollTop = offset * view.scrollHeight;
            }}
          >
            <img src={image} alt={alt} />
          </button>
        ) : (
          <p role="status">
            {image === ''
              ? t('生成失败，请重新打开这一页。')
              : t('正在绘制海报…')}
          </p>
        )}
      </div>
      <dialog
        className="yr-recap-lightbox"
        aria-label={t('海报预览')}
        ref={preview}
        onKeyDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        onClick={(e) => {
          if (e.target === e.currentTarget) preview.current?.close();
        }}
      >
        <div>
          {save}
          <button
            type="button"
            aria-label={t('关闭预览')}
            onClick={() => preview.current?.close()}
          >
            ×
          </button>
        </div>
        <div className="yr-scroll-poster" tabIndex={0}>
          {image && <img src={image} alt={alt} />}
        </div>
      </dialog>
    </div>
  );
}
