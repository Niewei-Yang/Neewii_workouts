import { buildYearGrid, getColorAll } from '../Dashboard/utils/heatmap';
import polyline from '@mapbox/polyline';
import {
  type Activity,
  isActivityExcludedFromTotals,
  convertMovingTime2Sec,
} from '@/utils/utils';
import {
  isCycling,
  isRunning,
  isHiking,
  isTrailRunning,
} from '../Dashboard/utils/activityTypes';

export const km = (list: Activity[]) =>
  list.reduce((v, i) => v + i.distance, 0) / 1000;
export const climb = (list: Activity[]) =>
  list.reduce((total, activity) => total + (activity.elevation_gain || 0), 0);
export const hours = (list: Activity[]) =>
  list.reduce((v, i) => v + convertMovingTime2Sec(i.moving_time), 0) / 3600;
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
export const date = (i: Activity) =>
  i.start_date_local.slice(5, 10).replace('-', '.');
export function time(s: number) {
  return [
    ...(s >= 3600 ? [Math.floor(s / 3600)] : []),
    Math.floor(s / 60) % 60,
    s % 60,
  ]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}
export function monthDay(item: Activity) {
  const [month, day] = item.start_date_local
    .slice(5, 10)
    .split('-')
    .map(Number);
  return month + ' 月 ' + day + ' 日';
}
export function trace(item: Activity) {
  const points = polyline.decode(item.summary_polyline || '');
  if (points.length < 2) return '';
  const scale = Math.cos((points[0][0] * Math.PI) / 180);
  const xs = points.map(([, lon]) => lon * scale);
  const ys = points.map(([lat]) => -lat);
  const mid = (values: number[]) =>
    (Math.max(...values) + Math.min(...values)) / 2;
  const x = mid(xs),
    y = mid(ys);
  const extent = Math.max(Math.max(...xs) - x, Math.max(...ys) - y);
  if (!extent) return '';
  return (
    'M' +
    points
      .map((_, i) =>
        [xs[i] - x, ys[i] - y]
          .map((v) => (50 + (45 * v) / extent).toFixed(2))
          .join(',')
      )
      .join(' ')
  );
}

export function review(records: Activity[], year: number) {
  const history = records
    .filter((i) => !isActivityExcludedFromTotals(i.type))
    .sort((a, b) => a.start_date_local.localeCompare(b.start_date_local));
  const items = history.filter((i) =>
    i.start_date_local.startsWith(year + '-')
  );
  if (!items.length) return null;
  const rides = items.filter((i) => isCycling(i.type));
  const rideMilestones: { km: number; ride: Activity }[] = [];
  let rideMeters = 0;
  let nextKm = 1000;
  for (const ride of rides) {
    if (!Number.isFinite(ride.distance)) continue;
    rideMeters += ride.distance;
    while (rideMeters >= nextKm * 1000) {
      rideMilestones.push({ km: nextKm, ride });
      nextKm += 1000;
    }
  }
  const longest = rides.reduce<Activity | undefined>(
    (best, i) => (!best || i.distance > best.distance ? i : best),
    undefined
  );
  const days = new Set(items.map((i) => i.start_date_local.slice(0, 10)));
  const start = Date.UTC(year, 0, 1);
  const dates = Array.from(
    { length: (Date.UTC(year + 1, 0, 1) - start) / 86400000 },
    (_, i) => new Date(start + i * 86400000).toISOString().slice(0, 10)
  );
  const streaks: { start: number; length: number }[] = [];
  dates.forEach((date, index) => {
    if (!days.has(date)) return;
    if (!days.has(dates[index - 1])) streaks.push({ start: index, length: 0 });
    streaks[streaks.length - 1].length++;
  });
  const longestRun = Math.max(...streaks.map((s) => s.length));
  const best = streaks.filter((s) => s.length === longestRun);
  const pair = best.find(
    (s, i) => best[i + 1]?.start === s.start + s.length + 1
  );
  const gap = pair ? dates[pair.start + pair.length] : null;
  const runs = items.filter((i) => isRunning(i.type));
  const road = runs.filter((i) => !isTrailRunning(i.type));
  const hikes = items.filter((i) => isHiking(i.type));
  const monthlyStats = (list: Activity[]) => ({
    hours: hours(list),
    days: new Set(list.map((i) => i.start_date_local.slice(0, 10))).size,
    count: list.length,
  });
  const months = Array.from({ length: 12 }, (_, m) => {
    const inMonth = (i: Activity) =>
      Number(i.start_date_local.slice(5, 7)) === m + 1;
    return {
      ride: monthlyStats(rides.filter(inMonth)),
      run: monthlyStats(runs.filter(inMonth)),
      km: km(road.filter(inMonth)),
    };
  });
  const mountain = rides
    .filter((i) => i.elevation_gain)
    .sort((a, b) => (b.elevation_gain ?? 0) - (a.elevation_gain ?? 0))[0];
  const snacks = rides.filter((i) => i.name.includes('肉夹馍'));
  const hot = items
    .filter((i) => i.temperature_max != null)
    .sort((a, b) => Number(b.temperature_max) - Number(a.temperature_max))
    .slice(0, 3);
  const cold = items
    .filter((i) => i.temperature_min != null)
    .sort((a, b) => Number(a.temperature_min) - Number(b.temperature_min))
    .slice(0, 3);
  const { grid } = buildYearGrid(year, items, false, true);
  const heatmap = grid.flatMap((week, x) =>
    week.map((day, i) => ({
      date: day.date,
      x,
      y: x === 0 ? 7 - week.length + i : i,
      count: day.activities.length,
      type: day.domType,
      color: getColorAll(day.typeRatio, day.domType, '#383838'),
    }))
  );
  const first = history[0];
  const echo =
    !!longest &&
    year - Number(first.start_date_local.slice(0, 4)) === 10 &&
    Math.abs(first.distance - longest.distance / 1000) < 1;
  const punctureRide = rides.find((i) => i.name.includes('爆胎'));
  const puncture =
    punctureRide &&
    records.find(
      (i) =>
        i.type === 'RoadTrip' &&
        i.start_date_local.slice(0, 10) ===
          punctureRide.start_date_local.slice(0, 10) &&
        i.start_date_local > punctureRide.start_date_local &&
        i.name.includes('爆胎')
    );
  return {
    decade: [history[0], history[635], history[799], history[999]],
    echo,
    longestRideNumber: longest ? history.indexOf(longest) + 1 : 0,
    puncture,
    punctureRide,
    heatmap,
    weeks: grid.length,
    year,
    items,
    history: records.filter(
      (i) => i.start_date_local.slice(0, 4) <= String(year)
    ),
    runs,
    road,
    hikes,
    months,
    mountain,
    snacks,
    hot,
    cold,
    first,
    days,
    dates,
    gap,
    gapTrip: gap
      ? records.find(
          (i) => i.type === 'RoadTrip' && i.start_date_local.startsWith(gap)
        )?.name
      : undefined,
    longestRun,
    longest,
    rides,
    centuries: rides.filter((i) => i.distance >= 100000),
    rideMilestones,
    rideKm: rideMeters / 1000,
    km: km(items),
    count: items.length,
    hours: hours(items),
    climb: climb(items),
    end: items[items.length - 1].start_date_local.slice(0, 10),
  };
}
export type Report = NonNullable<ReturnType<typeof review>>;
export function routeProjection(points: number[][]) {
  const xs = points.map((p) => p[1]),
    ys = points.map((p) => p[0]);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minY = Math.min(...ys),
    maxY = Math.max(...ys);
  const ratio = Math.cos(((maxY + minY) * Math.PI) / 360);
  const scale = Math.min(
    284 / ((maxX - minX) * ratio || 1),
    204 / (maxY - minY || 1)
  );
  return ([lat, lon]: number[]) =>
    [
      160 + (lon - (minX + maxX) / 2) * scale * ratio,
      120 - (lat - (minY + maxY) / 2) * scale,
    ]
      .map((n) => n.toFixed(2))
      .join(',');
}
