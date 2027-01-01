import type { ReviewLanguage } from './language';
import { reviewText } from './language';
import polyline from '@mapbox/polyline';
import { isActivityExcludedFromTotals, type Activity } from '@/utils/utils';
import { loadActivity } from '../Dashboard/hooks/useActivityTimeline';
import { hours, km, routeProjection, time, trace, type Report } from './review';
import { prepareBeijing, storyPins } from './Beijing';
import relief from './beijing.webp';
import { progression } from './Best';
import { expenses } from './FlatTire';
import { isSnackRide, snackTotal } from './SnackReceipt';

const lime = '#ceff00',
  blue = '#74b3ff',
  orange = '#ff903e',
  white = '#f5f5f5',
  muted = '#bcbcbc';
export async function longPoster(
  c: CanvasRenderingContext2D,
  r: Report,
  sports: readonly (readonly [string, Activity[], string])[],
  lang: ReviewLanguage
) {
  const { fixed, t, fmt, date, ja, fr } = reviewText(lang);
  const decimal = (n: number) =>
    n.toLocaleString(fr ? 'fr-FR' : 'en-US', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
  const bg = new Image();
  bg.src = relief;
  const [layers, profile, base] = await Promise.all([
    prepareBeijing(r),
    r.longest ? loadActivity(r.longest.run_id).catch(() => null) : null,
    bg
      .decode()
      .then(() => bg)
      .catch(() => null),
  ]);
  function label(
    s: string | number,
    x: number,
    y: number,
    size = 34,
    color = white,
    align: 'left' | 'center' | 'right' = 'left',
    max = 940,
    weight = 600
  ) {
    c.font = weight + ' ' + size + 'px Arial,"Microsoft YaHei",sans-serif';
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(t(String(s)), x, y, max);
    c.textAlign = 'left';
  }
  function line(coords: number[][], color: string, width = 3) {
    c.beginPath();
    c.strokeStyle = color;
    c.lineWidth = width;
    coords.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  }
  function dot(x: number, y: number, color: string, radius = 7) {
    c.beginPath();
    c.arc(x, y, radius, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }
  function route(
    a: Activity,
    x: number,
    y: number,
    size: number,
    color: string
  ) {
    c.save();
    c.translate(x, y);
    c.scale(size / 100, size / 100);
    c.strokeStyle = color;
    c.lineWidth = 430 / size;
    c.stroke(new Path2D(trace(a)));
    c.restore();
  }
  function heading(y: number, title: string, tag: string) {
    line(
      [
        [70, y - 68],
        [1010, y - 68],
      ],
      '#484848',
      2
    );
    label(title, 70, y, 48, white, 'left', fr ? 590 : 940);
    label(tag, 1010, y - 3, 29, lime, 'right');
  }
  c.lineCap = 'round';
  c.lineJoin = 'round';
  label(
    ja
      ? r.dates.length + '日のうち' + r.days.size + '日運動'
      : fr
        ? r.days.size + ' jours actifs sur ' + r.dates.length
        : r.dates.length + ' 天里，有 ' + r.days.size + ' 天在路上。',
    70,
    947,
    41
  );
  label(
    ja
      ? '最長連続' +
          r.longestRun +
          '日 / 休み' +
          (r.dates.length - r.days.size) +
          '日'
      : fr
        ? 'Série de ' +
          r.longestRun +
          ' j / Repos ' +
          (r.dates.length - r.days.size) +
          ' j'
        : '最长连续 ' +
          r.longestRun +
          ' 天   /   休息 ' +
          (r.dates.length - r.days.size) +
          ' 天',
    1010,
    945,
    29,
    muted,
    'right'
  );
  const monthly = r.months.map((_, m) =>
    r.items.filter((a) => Number(a.start_date_local.slice(5, 7)) === m + 1)
  );
  const max = Math.max(1, ...monthly.map(hours));
  monthly.forEach((items, i) => {
    const x = 111 + i * 78;
    const month = new Set(items);
    let total = 0;
    let top = 1188;
    for (const [, list, color] of sports) {
      total += hours(list.filter((item) => month.has(item)));
      const next = 1188 - Math.round((176 * total) / max);
      c.fillStyle = color;
      c.fillRect(x - 26, next, 52, top - next);
      top = next;
    }
    label(
      new Set(items.map((a) => a.start_date_local.slice(0, 10))).size,
      x,
      top - 12,
      28,
      white,
      'center'
    );
    label(i + 1, x, 1226, 27, muted, 'center');
  });
  label('柱顶数字为运动天数', 70, 1275, 28, muted);
  ['运动项目', '次数', '距离 / km', '时长 / h', '时间占比'].forEach((s, i) =>
    label(
      s,
      [70, 398, 635, 818, 1010][i],
      1338,
      30,
      muted,
      i ? 'right' : 'left'
    )
  );
  sports.forEach(([name, list, color], i) => {
    const y = 1400 + 55 * i;
    dot(81, y - 12, color, 9);
    label(name, 108, y, 33);
    [
      list.length,
      km(list) ? decimal(km(list)) : '—',
      decimal(hours(list)),
      fixed((100 * hours(list)) / r.hours) + (fr ? ' %' : '%'),
    ].forEach((s, j) =>
      label(
        s,
        [398, 635, 818, 1010][j],
        y,
        33,
        j === 3 ? color : white,
        'right'
      )
    );
  });
  heading(1744, '后来，还是周二。', '每月运动时长 / h');
  const high =
    Math.ceil(
      Math.max(...r.months.flatMap((m) => [m.run.hours, m.ride.hours])) / 10
    ) * 10;
  const mx = (i: number) => 131 + 77 * i;
  for (let i = 0; i <= 2; i++) {
    const y = 2010 - i * 95;
    line(
      [
        [130, y],
        [985, y],
      ],
      '#414141',
      2
    );
    label((high * i) / 2, 105, y + 9, 25, muted, 'right');
  }
  r.months.forEach((_, i) => label(i + 1, mx(i), 2050, 26, muted, 'center'));
  for (const [key, color] of [
    ['ride', blue],
    ['run', orange],
  ] as const) {
    const pts = r.months.map((m, i) => [
      mx(i),
      2010 - (190 * m[key].hours) / high,
    ]);
    line(pts, color, 5);
    pts.forEach(([x, y]) => dot(x, y, color));
  }
  dot(80, 2110, blue, 9);
  label('骑行：春天的周二，骑向老北。', 110, 2122, 34);
  dot(80, 2166, orange, 9);
  label('跑步：十一月的四个周二，都换上了跑鞋。', 110, 2178, 34);
  heading(2320, '这一年，走了多远？', '骑行  /  路跑');
  label(decimal(r.rideKm) + ' km', 70, 2410, 60, blue);
  label(decimal(km(r.road)) + ' km', 565, 2410, 60, orange);
  label(
    r.rides.length +
      (fr ? ' sorties · ' : ja ? '回のライド · ' : ' 次骑行   ·   ') +
      r.centuries.length +
      (fr ? ' ≥ 100 km' : ja ? '回が100 km以上' : ' 趟百公里'),
    70,
    2465,
    30,
    muted
  );
  label(
    r.road.length +
      (fr ? ' courses · ' : ja ? '回のラン · ' : ' 次路跑   ·   ') +
      r.road.filter((item) => item.distance >= 10000).length +
      (fr ? ' ≥ 10 km' : ja ? '回が10 km以上' : ' 次 10KM+'),
    565,
    2465,
    30,
    muted
  );
  const ride = r.longest!;
  route(ride, 72, 2490, 224, blue);
  label(date(ride), 315, 2550, 29, muted);
  label(ride.name, 315, 2604, 31, white, 'left', 213);
  label(fixed(ride.distance / 1000, 3) + ' km', 315, 2660, 33, blue);
  const pbBaseline = (row: number) => 2540 + row * 228 + 166;
  const elevationBase = pbBaseline(1);
  const samples = (profile?.elevation_bins ?? []).flatMap(([t, , h]) =>
    h == null ? [] : [[t, h]]
  );
  if (samples.length) {
    const peak = Math.max(...samples.map((v) => v[1]));
    const path = samples.map(([t, h]) => [
      70 + (450 * t) / samples.at(-1)![0],
      elevationBase - (112 * h) / peak,
    ]);
    line(path, blue, 3);
    c.lineTo(520, elevationBase);
    c.lineTo(70, elevationBase);
    c.fillStyle = '#74b3ff29';
    c.fill();
  }
  const { series } = progression(r);
  (['5K', '10K'] as const).forEach((key, i) => {
    const pts = series[key],
      best = pts.at(-1);
    if (!best) return;
    const baseline = pbBaseline(i);
    const y = baseline - 166;
    label(key + (fr ? ' · Record' : ' PB'), 565, y, 33, orange);
    label(time(best.seconds), 1010, y, 46, white, 'right');
    let prev = baseline;
    const step = 416 / Math.max(1, pts.length - 1);
    const path = pts.map(({ seconds }, j) => [
      553 + j * step,
      baseline -
        (105 * (pts[0].seconds - seconds)) /
          Math.max(1, pts[0].seconds - best.seconds),
    ]);
    line(
      path.flatMap(([x, h]) => {
        const p = [
          [x, prev],
          [x, h],
        ];
        prev = h;
        return p;
      }),
      orange,
      4
    );
    path.forEach(([x, h], j) => {
      if (j === pts.length - 1) {
        line(
          [
            [x, h],
            [x + 28, h],
          ],
          orange,
          4
        );
        c.save();
        c.font =
          '42px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('🥇', x + 28, h);
        c.restore();
        return;
      }
      dot(x, h, orange, 6);
      label(
        time(pts[j].seconds),
        x + step / 2,
        h - 12,
        25,
        muted,
        'center',
        step - 6
      );
    });
  });
  const highest = r.items.reduce((best, item) =>
    (item.elevation_gain ?? 0) > (best.elevation_gain ?? 0) ? item : best
  );
  label(
    (fr ? 'D+ total  ' : ja ? '累積標高 ' : '累计爬升  ') + fmt(r.climb) + ' m',
    70,
    3005,
    33,
    muted
  );
  label(
    (fr ? 'D+ max  ' : ja ? '1回の最高 ' : '单次活动最高  ') +
      fmt(highest.elevation_gain ?? 0) +
      ' m  ·  ' +
      date(highest),
    1010,
    3005,
    31,
    muted,
    'right'
  );

  heading(3140, '比成绩更值得记住的事', '2026  /  路上');
  const snacks = r.rides.filter(isSnackRide);
  label('吃个肉夹馍', 70, 3282, 42, orange);
  label(
    snacks.length +
      (fr ? ' sorties · ' : ja ? '回のライド · ' : ' 趟骑行  ·  ') +
      fixed(km(snacks), 2) +
      ' km',
    70,
    3355,
    34
  );
  label('配送费 0 元，就是自提有点远。', 70, 3420, 30, muted);
  c.fillStyle = '#292929';
  c.fillRect(610, 3192, 400, 304);
  label('昌顺马记', 641, 3250, fr ? 26 : 36, white, 'left', fr ? 165 : 940);
  label('微信支付', 978, 3248, 26, muted, 'right');
  const paid = snacks.filter((a) => snackTotal([a]) > 0);
  for (const [i, [key, n]] of [
    ['付款', paid.length + (fr ? '' : ja ? '件' : ' 笔')],
    ['朋友请客', snacks.length - paid.length + (fr ? '' : ja ? '回' : ' 趟')],
    ['实付', '¥ ' + fixed(snackTotal(snacks), 2)],
  ].entries()) {
    const y = 3314 + i * 70;
    if (i === 2) {
      c.setLineDash([6, 8]);
      line(
        [
          [641, y - 48],
          [978, y - 48],
        ],
        '#777',
        2
      );
      c.setLineDash([]);
    }
    label(key, 641, y, 31, muted);
    label(n, 978, y, 34, i === 2 ? orange : white, 'right');
  }
  if (r.punctureRide && r.puncture) {
    const pair = [r.punctureRide, r.puncture].map((a) =>
      polyline.decode(a.summary_polyline ?? '')
    );
    const project = routeProjection(pair.flat());
    c.save();
    c.translate(632, 3530);
    c.scale(1.14, 1.14);
    pair.forEach((pts, i) => {
      if (i) c.setLineDash([9, 7]);
      line(
        pts.map((p) => project(p).split(',').map(Number)),
        i ? orange : blue,
        i ? 4 : 6
      );
    });
    c.restore();
    label('爆胎那天·TEAM100', 70, 3580, 42, blue);
    label('选手一个个过去，我还在等货拉拉。', 70, 3640, 31);
    expenses.forEach(({ name, cents }, i) => {
      label(name, 70, 3700 + i * 48, 29, muted);
      label(
        '¥ ' + fixed(cents / 100, 2),
        581,
        3700 + i * 48,
        29,
        i ? white : orange,
        'right'
      );
    });
    label('三天后，周二。老北见。', 70, 3814, 35);
    label('骑行', 744, 3814, 27, blue, 'center');
    label('货拉拉回程', 905, 3814, 27, orange, 'center');
  }
  const low = r.cold[0].temperature_min!,
    highTemp = r.hot[0].temperature_max!;
  label('冷暖之间', 70, 3920, fr ? 32 : 40, white, 'left', 250);
  label(fixed(low) + '℃', 342, 3920, 42, blue);
  label('—', 514, 3920, 34, muted);
  label(fixed(highTemp) + '℃', 582, 3920, 42, orange);
  label(
    (fr ? 'Écart ' : ja ? '気温差 ' : '温差 ') + fixed(highTemp - low) + '℃',
    1010,
    3920,
    33,
    white,
    'right'
  );
  const cold = r.cold[0],
    hot = r.hot[0];
  label(
    (fr ? 'Min.  ' : ja ? '最低 ' : '最冷  ') +
      date(cold) +
      '  ' +
      t(cold.name),
    70,
    3985,
    28,
    muted,
    'left',
    515
  );
  label(
    (fr ? 'Max.  ' : ja ? '最高 ' : '最热  ') + date(hot) + '  ' + t(hot.name),
    1010,
    3985,
    28,
    muted,
    'right',
    405
  );
  heading(4110, '北京，常走的路', '每格约 1 km²');
  const { grid } = layers;
  c.save();
  c.translate(380, 4160);
  if (base) {
    c.globalAlpha = 0.42;
    c.filter = 'grayscale(1)';
    c.drawImage(base, 0, 0, 650, 650);
    c.filter = 'none';
    c.globalAlpha = 1;
  }
  c.drawImage(grid.heat.canvas, 0, 0, 650, 650);
  for (const {
    title,
    x,
    y,
    label: [lx, ly],
  } of storyPins()) {
    const px = x * 650,
      py = y * 650,
      tx = lx * 6.5,
      ty = ly * 6.5,
      color = title === '沙河校区' ? lime : white;
    line(
      [
        [px, py],
        [tx, ty],
      ],
      color,
      2
    );
    dot(px, py, color, 5);
    const w = title.length * 26 + 16;
    c.fillStyle = '#1c1c1ceb';
    c.fillRect(tx - w / 2, ty - 21, w, 42);
    label(title, tx, ty + 9, fr ? 21 : 26, color, 'center', w - 6);
  }
  c.restore();
  [
    grid.old.size + grid.fresh.size,
    grid.fresh.size,
    grid.busiest[1].size,
  ].forEach((v, i) => {
    label(
      fmt(v) +
        (fr
          ? i === 2
            ? ' j'
            : ''
          : ja
            ? i === 2
              ? '日'
              : 'マス'
            : i === 2
              ? ' 天'
              : ' 格'),
      70,
      4270 + 140 * i,
      56,
      i === 2 ? lime : white
    );
    label(
      ['累计探索', '今年新点亮', '经过沙河校区这一格'][i],
      70,
      4318 + 140 * i,
      29,
      muted
    );
  });
  label('地图越画越大。', 70, 4657, 35);
  label('最亮的地方，', 70, 4711, 35);
  label('还是学校。', 70, 4765, 35);
  label(
    'OpenFreeMap  © OpenMapTiles  © OpenStreetMap  SRTM',
    1010,
    4846,
    21,
    muted,
    'right'
  );
  heading(4980, '后来，又是一个午后。', '2016  —  2026');
  const records = r.history.filter(
    (i) => !isActivityExcludedFromTotals(i.type)
  );
  const before = records.length - r.count;
  const tied = r.items[before - 1];
  label(
    ja
      ? '過去10年で' + fmt(before) + '回。今年は' + date(tied) + 'に並んだ。'
      : fr
        ? fmt(before) +
          ' séances en dix ans. Total égalé le ' +
          date(tied) +
          '.'
        : '过去十年记了 ' +
          fmt(before) +
          ' 次。今年 ' +
          date(tied) +
          ' 就追平了。',
    70,
    5063,
    36
  );
  const day = r.dates.indexOf(tied.start_date_local.slice(0, 10)) + 1;
  label(
    ja
      ? 'わずか' + day + '日。その後さらに' + fmt(r.count - before) + '回。'
      : fr
        ? 'En ' +
          day +
          ' jours. Puis ' +
          fmt(r.count - before) +
          ' séances de plus.'
        : '只用了 ' +
          day +
          ' 天。后来，又记了 ' +
          fmt(r.count - before) +
          ' 次。',
    70,
    5118,
    36,
    lime
  );
  for (let y = 2016; y <= r.year; y++) {
    const n = records.filter((a) =>
        a.start_date_local.startsWith(y + '-')
      ).length,
      x = 109 + (y - 2016) * 86,
      h = (174 * n) / r.count;
    c.fillStyle = y === r.year ? lime : '#7995b2';
    c.fillRect(x - 24, 5360 - h, 48, h);
    label(n, x, 5347 - h, 27, y === r.year ? lime : white, 'center');
    label(y, x, 5400, 25, muted, 'center');
  }
  r.decade.forEach((a, i) => {
    const x = 177 + i * 240,
      color = i === 3 ? lime : blue;
    route(a, x - 84, 5470, 168, color);
    label(
      fr
        ? a.start_date_local.slice(0, 10).split('-').reverse().join('/')
        : a.start_date_local.slice(0, 10).replaceAll('-', '.'),
      x,
      5702,
      28,
      muted,
      'center'
    );
    label(
      ja
        ? fmt([1, 636, 800, 1000][i]) + '回目'
        : fr
          ? 'N° ' + fmt([1, 636, 800, 1000][i])
          : '第 ' + fmt([1, 636, 800, 1000][i]) + ' 条',
      x,
      5750,
      32,
      color,
      'center'
    );
  });
  label('第一条，午后跑步。', 70, 5874, 54);
  label('第一千条，也是。', 70, 5954, 54, lime);
}
