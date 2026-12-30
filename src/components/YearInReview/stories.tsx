import { Track } from './Track';
import { useState } from 'react';
import polyline from '@mapbox/polyline';
import type { Activity } from '@/utils/utils';
import { useActivityTimeline } from '../Dashboard/hooks/useActivityTimeline';
import {
  binAtTime,
  routePositionAtTime,
  type PaceRun,
} from '../Dashboard/utils/paceTimeline';
import { personalBests } from '../Dashboard/utils/personalBests';
import { km, hours, fmt, date, monthDay, time, type Report } from './review';

type Props = { r: Report };
const blue = '#74b3ff',
  orange = '#ff853e',
  green = '#66e9b7',
  purple = '#bd9bff';
function number(n: number) {
  return n.toFixed(1);
}
function milestone(list: Activity[], target: number) {
  let meters = 0;
  return list.find((i) => (meters += i.distance) >= target * 1000);
}

export function Breakdown({ r }: Props) {
  const sets = [r.rides, r.runs, r.hikes];
  const values = sets.map(hours);
  values.push(Math.max(0, r.hours - values.reduce((a, b) => a + b, 0)));
  const colors = [blue, orange, green, purple];
  const starts = Array<number>(24).fill(0);
  const clock = (item: Activity) => item.start_date_local.slice(11, 16);
  const byTime = [...r.items].sort((a, b) => clock(a).localeCompare(clock(b)));
  for (const item of byTime) starts[Number(clock(item).slice(0, 2))]++;
  const earliest = byTime[0];
  const latest = byTime[byTime.length - 1];
  const morning = byTime.find(
    (item) => clock(item) >= '05:00' && clock(item) < '12:00'
  );
  const trainMorning =
    morning?.start_date_local.startsWith('2026-06-22 06:08') &&
    r.history.some(
      (item) =>
        item.type === 'Train' &&
        item.start_date_local.startsWith('2026-06-22 06:31') &&
        item.name.includes('D5151')
    );
  const lateRides =
    latest.start_date_local.startsWith('2026-02-27 23:48') &&
    earliest.start_date_local.startsWith('2026-02-19 00:07');
  const departure = (item: Activity, note?: string) => (
    <div className="yr-start-meta">
      <span>
        {date(item)} <b>{clock(item)}</b>
      </span>
      <span>
        「{item.name}」{note}
      </span>
      <span>{number(item.distance / 1000)} 公里</span>
    </div>
  );
  const peak = Math.max(...starts);
  const hour = starts.indexOf(peak);
  return (
    <>
      <h2>从时间上来说</h2>
      <div className="yr-time-summary">
        <div className="yr-ring">
          <svg viewBox="0 0 110 110" aria-hidden="true">
            {values.map((v, i) => (
              <circle
                key={i}
                cx="55"
                cy="55"
                r="48"
                pathLength="100"
                fill="none"
                strokeWidth="9"
                stroke={colors[i]}
                strokeDasharray={
                  Math.max(0, (v / (r.hours || 1)) * 100 - 0.45) + ' 100'
                }
                strokeDashoffset={
                  (-values.slice(0, i).reduce((a, b) => a + b, 0) /
                    (r.hours || 1)) *
                  100
                }
              />
            ))}
          </svg>
          <div>
            <b>{fmt(r.hours)}</b>
            <p>小时</p>
          </div>
        </div>
        <div className="yr-departures">
          <p>
            最常在{' '}
            <b>
              {hour}:00–{hour + 1}:00
            </b>{' '}
            出发，共 <b>{peak} 次</b>。
          </p>
          <div className="yr-hours" aria-label="按本地开始时间统计的运动次数">
            {starts.map((count, h) => (
              <i
                key={h}
                title={h + ':00–' + (h + 1) + ':00 · ' + count + ' 次'}
                className={count === peak ? 'peak' : undefined}
                style={{
                  height: count ? 'max(2px, ' + (100 * count) / peak + '%)' : 0,
                }}
              />
            ))}
          </div>
          <div className="yr-hour-labels">
            {['00', '06', '12', '18', '24'].map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        </div>
      </div>
      <div>
        {values.map((v, i) => (
          <div className="yr-row" key={i}>
            <span style={{ color: colors[i] }}>
              {['骑行', '跑步及越野', '步行与徒步', '其他锻炼'][i]}
            </span>
            <span>{number(v)} 小时</span>
            <b>{number((100 * v) / (r.hours || 1))}%</b>
          </div>
        ))}
      </div>
      <div className="yr-starts">
        {morning && morning !== earliest && (
          <div>
            <p>
              {trainMorning
                ? '清晨最早的一次出发，离高铁发车只剩 23 分钟。'
                : '清晨最早的一次出发'}
            </p>
            {departure(morning)}
          </div>
        )}
        <div>
          <p>
            {lateRides
              ? '最晚和最早的出发，都是和同学聚会后回家。'
              : '全年最晚和最早的出发'}
          </p>
          {departure(latest, lateRides ? '酒吧散场' : undefined)}
          {departure(earliest, lateRides ? '桌游散场' : undefined)}
        </div>
      </div>
    </>
  );
}

function Plot({
  series,
  labels,
  unit,
  month,
  onSelect,
}: {
  series: { data: number[]; color: string }[];
  labels: string[];
  unit: string;
  month?: number;
  onSelect?: (i: number) => void;
}) {
  const max = Math.max(1, ...series.flatMap((s) => s.data));
  const step = 10 ** Math.floor(Math.log10(max / 4));
  const top = Math.ceil(max / (step * 4)) * step * 4;
  const x = (i: number, length: number) =>
    38 + (270 * i) / Math.max(1, length - 1);
  const marker = month === undefined ? null : x(month, 12);
  return (
    <svg
      className="yr-plot"
      viewBox="0 0 324 194"
      role="img"
      aria-label={labels.join('、') + '，单位 ' + unit}
    >
      <defs>
        {series.map(({ color }, i) => (
          <linearGradient
            key={color}
            id={'yr-fill' + i}
            x1="0"
            x2="0"
            y1="0"
            y2="1"
          >
            <stop offset="0" stopColor={color} stopOpacity=".35" />
            <stop offset="1" stopColor={color} stopOpacity=".02" />
          </linearGradient>
        ))}
      </defs>
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <line
            x1="38"
            x2="308"
            y1={158 - 35 * i}
            y2={158 - 35 * i}
            stroke="#ffffff28"
            strokeDasharray={i ? '3 4' : 'none'}
          />
          <text
            x="30"
            y={161 - 35 * i}
            textAnchor="end"
            fill="#bbb"
            fontSize="10"
          >
            {Number(((top * i) / 4).toPrecision(4))}
          </text>
        </g>
      ))}
      <text x="30" y="6" fontSize="9" textAnchor="end" fill="#aaa">
        {unit}
      </text>
      {marker !== null && (
        <line
          x1={marker}
          x2={marker}
          y1="13"
          y2="162"
          stroke="#ceff00"
          strokeDasharray="2 3"
        />
      )}
      {series.map(({ data, color }, j) => {
        const points = data.map((v, i) => [
          x(i, data.length),
          158 - (140 * v) / top,
        ]);
        const line = 'M' + points.map((p) => p.join(',')).join(' ');
        return (
          <g key={color}>
            <polygon
              points={'38,158 ' + line.slice(1) + ' 308,158'}
              fill={'url(#yr-fill' + j + ')'}
            />
            <path
              d={line}
              pathLength="1"
              stroke={color}
              strokeLinejoin="round"
              fill="none"
            />
            {data.length <= 13 &&
              points.map(([cx, cy], i) => (
                <circle
                  key={i}
                  cx={cx}
                  cy={cy}
                  r={month === i ? 4 : 2.6}
                  stroke={month === i ? 'white' : '#202020'}
                  fill={color}
                >
                  <title>
                    {data[i].toFixed(1)} {unit}
                  </title>
                </circle>
              ))}
          </g>
        );
      })}
      {labels.map((s, i) => (
        <g key={i}>
          <text
            x={x(i, labels.length)}
            y="180"
            textAnchor="middle"
            fill={month === i ? '#ceff00' : '#bbb'}
            fontSize="10"
          >
            {s}
          </text>
          {onSelect && (
            <rect
              x={x(i, labels.length) - 12}
              width="24.5"
              height="188"
              fill="transparent"
              cursor="pointer"
              onClick={() => onSelect(i)}
            />
          )}
        </g>
      ))}
    </svg>
  );
}

export function Elevation({ r }: Props) {
  const ride = r.mountain;
  const loop = r.rides.find(
    (i) =>
      i !== ride &&
      i.name.includes('百里画廊') &&
      i.name.includes('小圈') &&
      i.start_date_local < ride.start_date_local
  );
  const pair = loop && ride?.name.includes('百里画廊');
  const { data } = useActivityTimeline(ride?.run_id ?? 0);
  const profile = (data?.elevation_bins ?? [])
    .map((bin) => bin[2])
    .filter((v): v is number => typeof v === 'number');
  return (
    <>
      <h2>{pair ? '这也叫「小圈」？' : '爬得最多的一天'}</h2>
      <div>
        <p>全年累计爬升</p>
        <div className="yr-big">
          {fmt(r.climb)} <i>m</i>
        </div>
        {pair && loop && (
          <p>
            {monthDay(loop)}，我给 {number(loop.distance / 1000)}{' '}
            公里的骑行取名「{loop.name}」。
          </p>
        )}
      </div>
      {ride && (
        <>
          <div>
            <small>{date(ride)} / 骑行单次爬升最高</small>
            <p>
              {ride.name} · {number(ride.distance / 1000)} km
            </p>
          </div>
          {profile.length > 1 && (
            <Plot
              series={[{ data: profile, color: blue }]}
              unit="m"
              labels={['出发', '海拔随时间变化', '结束']}
            />
          )}
          <p>
            {pair ? '再去百里画廊，光爬升就有' : '这次骑行累计爬升'}{' '}
            <b>{fmt(ride.elevation_gain || 0)} 米</b>。
            {profile.length > 1 && (
              <>
                {' '}
                <br />
                最高处海拔约 {fmt(Math.max(...profile))} 米。
              </>
            )}
          </p>
        </>
      )}
    </>
  );
}
const months = Array.from({ length: 12 }, (_, i) => String(i + 1));
export function Transition({ r }: Props) {
  const cross = r.months.findIndex((m) => m.run > m.ride);
  const [month, set] = useState(cross < 0 ? 0 : cross);
  const m = r.months[month];
  const firstRide = r.rides.find(
    (i) =>
      Number(i.start_date_local.slice(5, 7)) === month + 1 &&
      i.distance >= 100000
  );
  const race = r.runs.find(
    (i) =>
      Number(i.start_date_local.slice(5, 7)) === month + 1 &&
      i.name.includes('万米') &&
      i.distance >= 10000
  );
  return (
    <>
      <h2>{cross > 0 ? cross + 1 + ' 月，跑步反超' : '骑车和跑步'}</h2>
      <p>
        每月运动时长 · 小时
        <br />
        <span style={{ color: blue }}>● 骑行</span>{' '}
        <span style={{ color: orange }}>● 跑步及越野</span>
      </p>
      <Plot
        series={[
          { data: r.months.map((m) => m.ride), color: blue },
          { data: r.months.map((m) => m.run), color: orange },
        ]}
        unit="h"
        labels={months}
        month={month}
        onSelect={set}
      />
      <div>
        <input
          type="range"
          aria-label="查看月份"
          min="0"
          max="11"
          value={month}
          onChange={(e) => set(Number(e.target.value))}
        />
        <div className="yr-row yr-month" aria-live="polite">
          <strong>{month + 1} 月</strong>
          <span style={{ color: blue }}>骑行 {number(m.ride)} h</span>
          <span style={{ color: orange }}>跑步 {number(m.run)} h</span>
        </div>
      </div>
      <p>
        {firstRide && race ? (
          <>
            {monthDay(race)}，跑万米测速。
            <br />
            {monthDay(firstRide)} 的「{firstRide.name}」，
            {number(firstRide.distance / 1000)} 公里。
          </>
        ) : (
          <>
            {month + 1} 月，骑车和跑步合起来花了{' '}
            <b>{number(m.ride + m.run)} 小时</b>。
            {cross >= 0 &&
              month === cross &&
              '这是今年跑步时间第一次超过骑车。'}
          </>
        )}
      </p>
    </>
  );
}

// Integrate sampled pace and normalize to the recorded distance to limit drift.
function milestoneSample(data: PaceRun, meters: number) {
  if (data.metric !== 'pace' || !data.distance || !data.route_points?.length)
    return;
  const lengths = data.bins.map(([start, end, pace, state]) =>
    state === 'running' && pace && pace > 0 ? ((end - start) * 1000) / pace : 0
  );
  let remaining = (meters / data.distance) * lengths.reduce((a, b) => a + b, 0);
  for (const [i, length] of lengths.entries()) {
    if (length && remaining <= length) {
      const [start, end, pace] = data.bins[i];
      const elapsed = start + ((end - start) * remaining) / length;
      const position = routePositionAtTime(data.route_points, elapsed);
      if (!position || !pace) return;
      const heart = binAtTime(data.heartrate_bins ?? [], elapsed)?.[2];
      return { position, elapsed, pace, heart };
    }
    remaining -= length;
  }
}

function routeProjection(points: number[][]) {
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

// Split at the interpolated GPS fix so repeated laps stop on the right pass.
function RunReplay({
  data,
  sample,
  target,
}: {
  data: PaceRun;
  sample: NonNullable<ReturnType<typeof milestoneSample>>;
  target: number;
}) {
  const before: number[][] = [],
    after: number[][] = [];
  for (const [second, lon, lat] of data.route_points ?? []) {
    if (lat == null || lon == null) continue;
    (second < sample.elapsed ? before : after).push([lat, lon]);
  }
  const mark = [sample.position[1], sample.position[0]];
  before.push(mark);
  after.unshift(mark);
  const project = routeProjection([...before, ...after]);
  return (
    <svg
      className="yr-map"
      viewBox="0 0 320 240"
      role="img"
      aria-label={data.name + '，圆点为累计 ' + fmt(target) + ' 公里处'}
    >
      {[before, after].map((points, i) => {
        const d = 'M' + points.map(project).join(' ');
        return (
          <g
            key={i}
            className={i ? 'yr-run-after' : 'yr-run-before'}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path className="yr-run-line" d={d} pathLength="1" />
            <path className="yr-run-tip" d={d} pathLength="1" />
          </g>
        );
      })}
      <g transform={`translate(${project(mark)})`}>
        <circle className="yr-run-wave" r="12" />
        <circle className="yr-run-wave yr-run-echo" r="12" />
        <g className="yr-run-pin">
          <circle r="16" fill={orange} opacity=".35" />
          <circle r="7" fill={orange} stroke="white" strokeWidth="3" />
        </g>
      </g>
    </svg>
  );
}

function milestoneClock(startLocal: string, elapsed: number) {
  const [hour, minute, second] = startLocal
    .slice(11, 19)
    .split(':')
    .map(Number);
  const seconds = hour * 3600 + minute * 60 + second + Math.round(elapsed);
  return new Date(seconds * 1000).toISOString().slice(11, 19);
}

function RunningMilestone({
  item,
  offset,
  target,
}: {
  item: Activity;
  offset: number;
  target: number;
}) {
  const { data } = useActivityTimeline(item.run_id);
  const sample = data && milestoneSample(data, offset * 1000);
  const [play, replay] = useState(0);
  return (
    <>
      <p className="yr-run-caption">
        {monthDay(item)}「{item.name}」· 跑到 <b>{offset.toFixed(2)} km</b>
      </p>
      <div className="yr-run-hit">
        {data && sample ? (
          <div className="yr-run-replay">
            <RunReplay key={play} data={data} sample={sample} target={target} />
            <button
              type="button"
              title="重播轨迹"
              aria-label="重播轨迹"
              onClick={() => replay((n) => n + 1)}
            >
              ↻
            </button>
          </div>
        ) : (
          <Routes items={[item]} />
        )}
        {sample && (
          <p className="yr-run-story" key={play}>
            <b>{milestoneClock(item.start_date_local, sample.elapsed)}</b>
            ，我跑完了今年的第 {fmt(target)} 公里。
            <br />
            那一刻，
            {sample.heart != null && (
              <>
                心率 <b>{Math.round(sample.heart)}</b> 次/分，
              </>
            )}
            配速 <b>{time(Math.round(sample.pace))}</b> /km。
          </p>
        )}
      </div>
    </>
  );
}

export function Running({ r }: Props) {
  const total = km(r.road),
    target = Math.floor(total / 1000) * 1000;
  const hit = target ? milestone(r.road, target) : undefined;
  const offset = hit ? target - km(r.road.slice(0, r.road.indexOf(hit))) : 0;
  const cumulative = [0];
  for (const m of r.months)
    cumulative.push(cumulative[cumulative.length - 1] + m.km);
  return (
    <div className="yr-running">
      <div className="yr-run-year">
        <h2>这一年，跑了多远？</h2>
        <div className="yr-run-summary">
          <div className="yr-big">
            {fmt(total)} <i>km</i>
          </div>
          <div>
            <strong>全年路跑 {r.road.length} 次</strong>
            <p>
              {km(r.runs) > total
                ? '另有越野跑 ' + number(km(r.runs) - total) + ' km'
                : '平均每次 ' + number(total / r.road.length) + ' km'}
            </p>
          </div>
        </div>
        <Plot
          series={[{ data: cumulative, color: orange }]}
          unit="km"
          labels={['年初', '3 月', '6 月', '9 月', '12 月']}
        />
        {cumulative[9] > 0 && cumulative[9] < total && (
          <p>
            前九个月跑了 {fmt(cumulative[9])} 公里，最后三个月跑了{' '}
            <b>{fmt(total - cumulative[9])} 公里</b>。
          </p>
        )}
      </div>
      {hit ? (
        <div className="yr-run-moment">
          <h3>第 {fmt(target)} 公里</h3>
          <RunningMilestone item={hit} offset={offset} target={target} />
        </div>
      ) : (
        <div className="yr-run-moment">
          <h3>第一趟路跑</h3>
          <p>
            第一趟是 {monthDay(r.road[0])} 的「{r.road[0].name}」。
          </p>
        </div>
      )}
    </div>
  );
}

export function Best({ r }: Props) {
  const best = personalBests(r.runs).filter(
    (b) => b.activity && (b.key === '5K' || b.key === '10K')
  );
  const close = best.find((b) => b.time % 60 === 59);
  return (
    <>
      <h2>{close ? '一秒的事' : '今年跑得最快时'}</h2>
      {best.map(({ key, activity, time: seconds }) => {
        if (!activity) return null;
        const pace = Math.round(seconds / parseInt(key));
        const previous = personalBests(
          r.history.filter(
            (run) => run.start_date_local < activity.start_date_local
          )
        ).find((b) => b.key === key);
        const gain = previous ? previous.time - seconds : 0;
        return (
          <div className="yr-result" key={key}>
            <div className="yr-best-effort">
              <div>
                <small>{key} / 年度最佳分段</small>
                <div className="yr-big yr-clock" data-long={seconds >= 3600}>
                  {time(seconds)}
                </div>
              </div>
              {activity.summary_polyline && <Track item={activity} />}
            </div>
            <p>
              {date(activity)} · {activity.name}
            </p>
            <p>
              平均配速 <b>{time(pace)} / km</b>
              {previous && gain > 0 ? (
                <>
                  <br />
                  比原 PB {time(previous.time)} 快{' '}
                  <b>
                    {gain >= 60 && Math.floor(gain / 60) + ' 分 '}
                    {gain % 60 !== 0 && (gain % 60) + ' 秒'}
                  </b>
                </>
              ) : null}
            </p>
          </div>
        );
      })}
      <p>
        {close ? (
          <>
            {close.key} 跑了 {time(close.time)}。<br />
            再慢一秒，就得写 {time(close.time + 1)} 了。
          </>
        ) : (
          <>
            今年第一趟跑了 {number(r.runs[0].distance / 1000)} 公里，叫「
            {r.runs[0].name}」。
          </>
        )}
      </p>
    </>
  );
}

function Temperatures({ r }: Props) {
  const ranges = months.map((_, index) => {
    const items = r.items.filter(
      (i) => Number(i.start_date_local.slice(5, 7)) === index + 1
    );
    const min = Math.min(...items.map((i) => i.temperature_min ?? Infinity));
    const max = Math.max(...items.map((i) => i.temperature_max ?? -Infinity));
    return { min, max };
  });
  const min = Math.min(0, ...ranges.map((d) => d.min));
  const max = Math.max(1, ...ranges.map((d) => d.max));
  const y = (n: number) => 8 + ((max - n) / (max - min)) * 59;
  return (
    <figure className="yr-temperatures">
      <figcaption>各月运动气温范围 · ℃</figcaption>
      <svg viewBox="0 0 330 88" role="img" aria-label="每月运动最低至最高气温">
        <defs>
          <linearGradient
            id="yr-temperature"
            x1="0"
            x2="0"
            y1="8"
            y2="67"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor={orange} />
            <stop offset=".48" stopColor="#ffcc91" />
            <stop offset="1" stopColor={blue} />
          </linearGradient>
        </defs>
        <line
          x1="0"
          x2="330"
          y1={y(0)}
          y2={y(0)}
          stroke="#777"
          strokeDasharray="2 3"
        />
        {ranges.map((d, i) => (
          <g key={i} transform={'translate(' + (13 + i * 27.6) + ' 0)'}>
            {Number.isFinite(d.min + d.max) && (
              <rect
                x="-3.5"
                y={y(d.max)}
                width="7"
                height={Math.max(2, y(d.min) - y(d.max))}
                rx="3.5"
                fill="url(#yr-temperature)"
              >
                <title>
                  {i + 1} 月 · {d.min} 至 {d.max} ℃
                </title>
              </rect>
            )}
            <text y="84" fill="#bbb" textAnchor="middle" fontSize="10">
              {i + 1}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}
export function Weather({ r }: Props) {
  const high = r.hot[0]?.temperature_max,
    low = r.cold[0]?.temperature_min;
  if (high == null || low == null) return null;
  const namedRide = r.hot.find((i) => i.name.includes('热傻了'));
  return (
    <>
      <h2>冷暖之间</h2>
      {[r.hot, r.cold].map((list, j) => (
        <div
          className="yr-weather"
          key={j}
          style={{ color: j ? blue : orange }}
        >
          <small>
            {j ? '最低气温' : '最高气温'} · TOP {list.length}
          </small>
          <ol>
            {list.map((item, i) => (
              <li key={item.run_id}>
                <span className="yr-rank">{i + 1}</span>
                <div>
                  <strong>{item.name}</strong>
                  <div className="yr-weather-meta">
                    {date(item)} {item.start_date_local.slice(11, 16)} ·{' '}
                    {number(item.distance / 1000)} km
                  </div>
                </div>
                <b>
                  {j ? item.temperature_min : item.temperature_max}
                  <i>℃</i>
                </b>
              </li>
            ))}
          </ol>
        </div>
      ))}
      <Temperatures r={r} />
      <p>
        {namedRide ? (
          <>
            「热傻了」排第{['一', '二', '三'][r.hot.indexOf(namedRide)]}。
            {r.hot.length === 3 &&
              r.hot.every((i) => date(i) === date(namedRide)) && (
                <>前三名都在 {monthDay(namedRide)}。</>
              )}
          </>
        ) : (
          <>
            从 {monthDay(r.cold[0])} 的最低温到 {monthDay(r.hot[0])}{' '}
            的最高温，差了 <b>{number(high - low)}℃</b>。
          </>
        )}
      </p>
    </>
  );
}

// All tracks in a panel share one local projection and scale.
function Routes({
  items,
  puncture,
}: {
  items: Activity[];
  puncture?: { label: string; start: string; end: string };
}) {
  const routes = items.map((i) => {
    const line = polyline.decode(i.summary_polyline || '');
    const step = Math.max(
      1,
      Math.ceil(line.length / Math.min(650, 50000 / items.length))
    );
    return line.filter((_, j) => j % step === 0 || j === line.length - 1);
  });
  const points = routes.flat();
  if (!points.length) return null;
  const project = routeProjection(points);
  return (
    <svg
      className="yr-map"
      viewBox="0 0 320 240"
      role="img"
      aria-label={puncture?.label ?? '活动轨迹叠加图'}
    >
      {routes.map(
        (line, j) =>
          line.length > 1 && (
            <path
              key={j}
              d={'M' + line.map(project).join(' ')}
              pathLength={puncture ? undefined : 1}
              fill="none"
              stroke={
                puncture
                  ? j === 0
                    ? blue
                    : orange
                  : j % 2
                    ? orange
                    : '#ffc476'
              }
              opacity={puncture ? 1 : 0.7}
              strokeLinecap="round"
              strokeLinejoin="round"
              style={
                puncture
                  ? {
                      strokeWidth: j === 0 ? 2.6 : 1.9,
                      strokeDasharray: j === 0 ? 'none' : '4 4',
                      animation: 'none',
                    }
                  : { animationDelay: Math.min(j * 0.06, 1) + 's' }
              }
            />
          )
      )}
      {puncture &&
        routes[0].length > 1 &&
        [routes[0][0], routes[0][routes[0].length - 1]].map((point, i) => {
          const [x, y] = project(point).split(',').map(Number);
          return (
            <g key={i}>
              <circle
                cx={x}
                cy={y}
                r="4"
                stroke={i ? orange : blue}
                strokeWidth="2"
                fill="#181818"
              />
              <text
                x={x + (x > 160 ? -10 : 10)}
                y={y + 4}
                textAnchor={x > 160 ? 'end' : 'start'}
                fill="white"
                stroke="#1e1e1e"
                strokeWidth="4"
                paintOrder="stroke"
                fontSize="11"
              >
                {i ? puncture.end : puncture.start}
              </text>
            </g>
          );
        })}
    </svg>
  );
}
export function Snack({ r }: Props) {
  const food = r.snacks.length > 0;
  const list = food ? r.snacks : r.centuries;
  const shortest = list.reduce((a, b) => (a.distance < b.distance ? a : b));
  const total = km(list);
  return (
    <>
      <h2>{food ? '吃个肉夹馍' : '长途骑行'}</h2>
      <p>
        {food ? '为了这一口，骑了' : '百公里骑行共'} {list.length} 趟，合计{' '}
        <b>{total.toFixed(2)} 公里</b>。
      </p>
      <Routes items={list} />
      {food && (
        <table className="yr-ride-log" aria-label="肉夹馍骑行记录">
          <tbody>
            {list.map((ride) => (
              <tr key={ride.run_id}>
                <td>
                  <time dateTime={ride.start_date_local.slice(0, 10)}>
                    {date(ride)}
                  </time>
                </td>
                <td>{ride.name}</td>
                <td>
                  <b>{(ride.distance / 1000).toFixed(2)} km</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p>
        {food && shortest.name.includes('休闲') ? (
          <>
            最短的那趟也骑了 <b>{(shortest.distance / 1000).toFixed(2)} 公里</b>
            。
            <br />
            我还真好意思管它叫「{shortest.name}」。
          </>
        ) : (
          <>平均每趟骑 {number(total / list.length)} 公里。</>
        )}
      </p>
    </>
  );
}

export function Puncture({ r }: Props) {
  const { punctureRide: ride, puncture: back } = r;
  if (!ride) return null;
  const legs = back ? [ride, back] : [ride];
  const huolala =
    back?.name.includes('妙峰山') &&
    ride.start_date_local.startsWith('2026-04-18');
  return (
    <>
      <h2>爆胎那天</h2>
      <p>
        {monthDay(ride)}，
        {huolala ? (
          <>
            骑到妙峰山，爆胎了。
            <br />
            我和自行车一起坐<b>货拉拉</b>回了比赛终点。
          </>
        ) : (
          ride.name + '。'
        )}
      </p>
      <Routes
        items={legs}
        puncture={
          huolala
            ? {
                label: '蓝色实线是骑行，橙色虚线是坐货拉拉回比赛终点的路线',
                start: '起点 / 比赛终点',
                end: '换乘货拉拉',
              }
            : {
                label: back
                  ? '爆胎当天的骑行和汽车回程轨迹'
                  : '爆胎当天的骑行轨迹',
                start: '出发',
                end: '骑行终点',
              }
        }
      />
      <div className="yr-legs">
        {legs.map((leg, i) => (
          <div key={leg.run_id}>
            <small style={{ color: i ? orange : blue }}>
              {leg.start_date_local.slice(11, 16)} ·
              {i ? (huolala ? '货拉拉回程' : '坐车回程') : '骑行出发'}
            </small>
            <b>{number(leg.distance / 1000)} km</b>
            <p>{leg.name}</p>
          </div>
        ))}
      </div>
      {ride.elevation_gain != null && (
        <p>
          这趟骑行，累计爬升 <b>{fmt(ride.elevation_gain)} 米</b>。
        </p>
      )}
    </>
  );
}
