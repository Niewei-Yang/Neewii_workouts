import type { ReviewLanguage } from './language';
import { useReviewText, reviewText, monthName } from './language';
import { FlatTire } from './FlatTire';
import { SnackReceipt } from './SnackReceipt';
import { useState } from 'react';
import polyline from '@mapbox/polyline';
import type { Activity } from '@/utils/utils';
import { useActivityTimeline } from '../Dashboard/hooks/useActivityTimeline';
import {
  binAtTime,
  routePositionAtTime,
  type PaceRun,
} from '../Dashboard/utils/paceTimeline';
import { routeProjection, km, hours, time, type Report } from './review';

type Props = { r: Report };
const blue = '#74b3ff',
  orange = '#ff853e',
  green = '#66e9b7',
  purple = '#bd9bff';
export function Breakdown({ r }: Props) {
  const { fixed, t, fr, date, fmt, ja } = useReviewText();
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
        {fr ? ' « ' : '「'}
        {t(item.name)}
        {fr ? ' »' : '」'}
        {note}
      </span>
      <span>
        {fixed(item.distance / 1000)}
        {t(' 公里')}
      </span>
    </div>
  );
  const peak = Math.max(...starts);
  const hour = starts.indexOf(peak);
  return (
    <>
      <h2>{t('从时间上来说')}</h2>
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
            <p>{t('小时')}</p>
          </div>
        </div>
        <div className="yr-departures">
          <p>
            {ja ? (
              <>
                一番多い出発時間は
                <b>
                  {hour}時〜{hour + 1}時
                </b>
                、計<b>{peak}回</b>。
              </>
            ) : fr ? (
              <>
                Créneau favori,{' '}
                <b>
                  {hour} h – {hour + 1} h
                </b>{' '}
                · <b>{peak} départs</b>.
              </>
            ) : (
              <>
                最常在{' '}
                <b>
                  {hour}:00–{hour + 1}:00
                </b>{' '}
                出发，共 <b>{peak} 次</b>。
              </>
            )}
          </p>
          <div
            className="yr-hours"
            aria-label={t('按本地开始时间统计的运动次数')}
          >
            {starts.map((count, h) => (
              <i
                key={h}
                title={h + ':00–' + (h + 1) + ':00 · ' + count + t(' 次')}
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
              {[t('骑行'), t('跑步及越野'), t('步行与徒步'), t('其他锻炼')][i]}
            </span>
            <span>
              {fixed(v)} {fr ? 'h' : t('小时')}
            </span>
            <b>{fixed((100 * v) / (r.hours || 1))}%</b>
          </div>
        ))}
      </div>
      <div className="yr-starts">
        {morning && morning !== earliest && (
          <div>
            <p>
              {trainMorning
                ? t('清晨最早的一次出发，离高铁发车只剩 23 分钟。')
                : t('清晨最早的一次出发')}
            </p>
            {departure(morning)}
          </div>
        )}
        <div>
          <p>
            {lateRides
              ? t('最晚和最早的出发，都是和同学聚会后回家。')
              : t('全年最晚和最早的出发')}
          </p>
          {departure(latest, lateRides ? t('酒吧散场') : undefined)}
          {departure(earliest, lateRides ? t('桌游散场') : undefined)}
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
  const { fixed, fr, ja } = useReviewText();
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
      aria-label={
        labels.join(fr ? ', ' : '、') +
        (fr ? ', unité ' : ja ? '、単位 ' : '，单位 ') +
        unit
      }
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
            <path
              className="yr-plot-fill"
              d={line + ' L308,158 38,158 Z'}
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
                  r={
                    (month === i ? 4 : 2.6) +
                    (j === 0 && series[1]?.data[i] === data[i] ? 1.8 : 0)
                  }
                  stroke={month === i ? 'white' : '#202020'}
                  fill={color}
                >
                  <title>
                    {unit !== 'h' ? data[i] : fixed(data[i])} {unit}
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

const months = Array.from({ length: 12 }, (_, i) => String(i + 1));
const dimensions = [
  { key: 'hours', label: '运动时长', unit: 'h', noun: '时长' },
  { key: 'days', label: '运动天数', unit: '天', noun: '天数' },
  { key: 'count', label: '运动次数', unit: '次', noun: '次数' },
] as const;

function monthMemory(r: Report, month: number, lang: ReviewLanguage) {
  const { fixed, fmt, ja, fr } = reviewText(lang);
  const { ride, run, km: roadKm } = r.months[month];
  const rides = r.rides.filter(
    (i) => Number(i.start_date_local.slice(5, 7)) === month + 1
  );
  const memories = ja
    ? [
        ['1月は3回だけ走った。', '学内の3.9 kmから10.1 kmまで距離を伸ばした。'],
        ['学内ランは2回で合計6 km。', '洱海は自転車で一周するだけで127 km。'],
        [
          '今月のランは一度だけ。北京の西の山へ。',
          '3月最後の火曜日は自転車で老北へ。',
        ],
        [
          '4月は自転車で' + fixed(km(rides)) + ' km。',
          'あと' + fixed(1000 - km(rides)) + ' kmで1,000 kmだった。',
        ],
        [
          '百里画廊を2回走って' +
            fmt(km(rides.filter((i) => i.name.includes('百里画廊')))) +
            ' km。',
          'ランは100 kmまであと' + fixed(100 - roadKm) + ' km。',
        ],
        [
          '自転車は' + ride.days + '日、ランは' + run.days + '日。',
          '差は1日でも、自転車のほうが約15時間長かった。',
        ],
        [
          '7月はランが' + run.days + '日、自転車が' + ride.days + '日。',
          '初めて、走った日が自転車の日を上回った。',
        ],
        [
          '8月は自転車に' + ride.count + '回乗った。',
          '月末の四永周回で155 km走った。',
        ],
        [
          '自転車もランも' + ride.count + '回。',
          '松山の一日だけで248 km走った。',
        ],
        [
          '自転車は' + ride.count + '回、ランは' + run.count + '回。',
          'また引き分けだ。',
        ],
        [
          '30日中' + run.days + '日走った。',
          '合間に極寒の中で172 kmのライドも。',
        ],
        [
          '12月は' + fmt(roadKm) + ' km走った。',
          '最後の2回の日曜日は清河緑道を自転車で走った。',
        ],
      ]
    : fr
      ? [
          [
            'En janvier, trois courses seulement.',
            'Sur le campus, je suis passé de 3,9 à 10,1 km.',
          ],
          [
            'Deux courses sur le campus, à peine 6 km.',
            'Un tour du lac Erhai à vélo, et déjà 127 km.',
          ],
          [
            'Une seule course, dans les montagnes à l’ouest de Pékin.',
            'Mardi 31 mars, cap sur Laobei.',
          ],
          [
            'En avril, ' + fixed(km(rides)) + ' km à vélo.',
            'Encore ' +
              fixed(1000 - km(rides)) +
              ' km et j’atteignais les 1 000.',
          ],
          [
            'Deux tours de Baili Hualang, ' +
              fmt(km(rides.filter((i) => i.name.includes('百里画廊')))) +
              ' km.',
            'Il manquait ' + fixed(100 - roadKm) + ' km pour en courir 100.',
          ],
          [
            ride.days + ' jours à vélo, ' + run.days + ' à courir.',
            'Un jour d’écart, mais près de 15 h de plus à vélo.',
          ],
          [
            'En juillet, ' +
              run.days +
              ' jours de course et ' +
              ride.days +
              ' de vélo.',
            'Pour la première fois, les baskets prennent la tête.',
          ],
          [
            'En août, ' + ride.count + ' sorties à vélo.',
            'Dont 155 km sur la boucle de Siyong en fin de mois.',
          ],
          [
            ride.count + ' sorties à vélo et ' + run.count + ' à pied.',
            '248 km rien que pour Songshan.',
          ],
          [
            ride.count + ' sorties à vélo et ' + run.count + ' à pied.',
            'Encore une égalité.',
          ],
          [
            'Sur 30 jours, j’ai couru ' + run.days + ' jours.',
            'Et trouvé le temps de pédaler 172 km dans le froid.',
          ],
          [
            'En décembre, ' + fmt(roadKm) + ' km de course.',
            'Les deux derniers dimanches, à vélo le long de la Qinghe.',
          ],
        ]
      : [
          ['一月，只跑了三次。', '从校园里的 3.9 公里，跑到了 10.1 公里。'],
          [
            '两次校园跑，加起来才 6 公里。',
            '去了一趟洱海，一圈就骑了 127 公里。',
          ],
          [
            '这个月只跑了一次，跑进了京西的山里。',
            '三月的最后一天，周二，骑向老北。',
          ],
          [
            '四月，骑了 ' + fixed(km(rides)) + ' 公里。',
            '再骑 ' + fixed(1000 - km(rides)) + ' 公里，就凑满一千了。',
          ],
          [
            '两趟百里画廊，骑了 ' +
              fmt(km(rides.filter((i) => i.name.includes('百里画廊')))) +
              ' 公里。',
            '跑步还差 ' + fixed(100 - roadKm) + ' 公里就破百了。',
          ],
          [
            '骑车 ' + ride.days + ' 天，跑步 ' + run.days + ' 天。',
            '只差一天，骑车却多花了近 15 个小时。',
          ],
          [
            '七月，跑了 ' + run.days + ' 天，骑了 ' + ride.days + ' 天。',
            '第一次，穿跑鞋的日子比骑车的多。',
          ],
          [
            '八月又骑了 ' + ride.count + ' 次。',
            '月底那趟「四永大棒骨」，骑了 155 公里。',
          ],
          [
            '骑了 ' + ride.count + ' 次，也跑了 ' + run.count + ' 次。',
            '光是松山那一趟，就骑了 248 公里。',
          ],
          [
            '骑了 ' + ride.count + ' 次，也跑了 ' + run.count + ' 次。',
            '又是平局。',
          ],
          [
            '30 天里，跑了 ' + run.days + ' 天。',
            '抽空还骑了趟 172 公里的「大冻骨」。',
          ],
          [
            '十二月，跑了 ' + fmt(roadKm) + ' 公里。',
            '最后两个周日，都去清河绿道骑了车。',
          ],
        ];
  return memories[month];
}

export function Transition({ r }: Props) {
  const { fixed, t, fr, ja, lang } = useReviewText();
  const [dimension, setDimension] = useState<(typeof dimensions)[number]>(
    dimensions[0]
  );
  const [picked, pick] = useState<number>();
  const { key, noun } = dimension;
  const unit = fr
    ? { hours: 'h', days: 'j', count: '' }[key]
    : ja
      ? { hours: 'h', days: '日', count: '回' }[key]
      : dimension.unit;
  const cross = r.months.findIndex((m) => m.run[key] > m.ride[key]);
  const month = picked ?? Math.max(0, cross);
  const m = r.months[month];
  const display = (value: number) =>
    (key === 'hours' ? fixed(value) : value) + ' ' + unit;
  const [first, second] = monthMemory(r, month, lang);
  return (
    <>
      <div className="yr-tuesday-intro">
        <h2>{t('后来，还是周二。')}</h2>
        <p>
          {t('春天的周二，骑向老北。')}
          <br />
          {t('十一月的四个周二，都换上了跑鞋。')}
        </p>
      </div>
      <div className="yr-metrics">
        <div className="yr-dimensions" role="group" aria-label={t('统计维度')}>
          {dimensions.map((d) => (
            <button
              type="button"
              key={d.key}
              aria-pressed={key === d.key}
              onClick={() => {
                setDimension(d);
                pick(undefined);
              }}
            >
              {t(d.label)}
            </button>
          ))}
        </div>
        <div className="yr-crossover" aria-live="polite">
          {cross >= 0 && (
            <>
              {ja ? (
                <>
                  <b>{cross + 1}月</b>、ランの
                  {{ hours: '時間', days: '日数', count: '回数' }[key]}
                  が初めて自転車を上回った。
                </>
              ) : fr ? (
                <>
                  En <b>{monthName(cross)}</b>, la course dépasse le vélo pour
                  la première fois en{' '}
                  {
                    {
                      hours: 'durée',
                      count: 'nombre de séances',
                      days: 'jours actifs',
                    }[key]
                  }
                  .
                </>
              ) : (
                <>
                  <b>{cross + 1} 月</b>，跑步{noun}首次超过骑行。
                </>
              )}
            </>
          )}
        </div>
      </div>
      <Plot
        series={[
          { data: r.months.map((m) => m.ride[key]), color: blue },
          { data: r.months.map((m) => m.run[key]), color: orange },
        ]}
        unit={unit}
        labels={months}
        month={month}
        onSelect={pick}
      />
      <div className="yr-month-controls">
        <input
          type="range"
          aria-label={t('查看月份')}
          aria-valuetext={fr ? monthName(month) : month + 1 + ' 月'}
          min="0"
          max="11"
          value={month}
          onChange={(e) => pick(Number(e.target.value))}
        />
        <div className="yr-row yr-month" aria-live="polite">
          <strong>{fr ? monthName(month) : month + 1 + ' 月'}</strong>
          <span style={{ color: blue }}>
            {t('骑行')} {display(m.ride[key])}
          </span>
          <span style={{ color: orange }}>
            {t('跑步')} {display(m.run[key])}
          </span>
        </div>
        <div className="yr-month-note">
          {ja ? (
            <>トレイルランを含む{key === 'days' && ' · 同じ種目は1日1回まで'}</>
          ) : fr ? (
            <>
              Trail inclus{key === 'days' && ' · Un jour par sport au maximum'}
            </>
          ) : (
            <> 跑步含越野跑{key === 'days' && ' · 同一项目每天只计一次'}</>
          )}
        </div>
      </div>
      <p className="yr-month-memory" key={month} aria-live="polite">
        {first}
        <br />
        {second}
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
  const { t, fr, fmt, ja } = useReviewText();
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
      aria-label={
        ja
          ? t(data.name) + '、点は累計' + fmt(target) + ' km地点'
          : fr
            ? t(data.name) + ', point au km ' + fmt(target)
            : data.name + '，圆点为累计 ' + fmt(target) + ' 公里处'
      }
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
            {i === 0 && <path className="yr-run-tip" d={d} pathLength="1" />}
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
  const { fixed, t, fr, monthDay, ja } = useReviewText();
  const { data } = useActivityTimeline(item.run_id);
  const sample = data && milestoneSample(data, offset * 1000);
  const [play, replay] = useState(0);
  return (
    <>
      <p className="yr-run-caption">
        {monthDay(item)}
        {fr ? ' « ' : '「'}
        {t(item.name)}
        {fr ? ' »' : '」'}
      </p>
      <div className="yr-run-hit">
        {data && sample ? (
          <div className="yr-run-replay">
            <RunReplay key={play} data={data} sample={sample} target={target} />
            <button
              type="button"
              title={t('重播轨迹')}
              aria-label={t('重播轨迹')}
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
            <span>
              <b>{milestoneClock(item.start_date_local, sample.elapsed)}</b>
            </span>{' '}
            {ja ? (
              <>
                <span>{fixed(offset, 2)} km地点</span>
              </>
            ) : fr ? (
              <>
                <span>Au km {fixed(offset, 2)}</span>
              </>
            ) : (
              <>
                <span>跑到 {fixed(offset, 2)} km 处</span>
              </>
            )}
            {sample.heart != null && (
              <span>
                {ja ? (
                  <>
                    心拍数 <b>{Math.round(sample.heart)}</b> bpm
                  </>
                ) : fr ? (
                  <>
                    Pouls <b>{Math.round(sample.heart)}</b> bpm
                  </>
                ) : (
                  <>
                    心率 <b>{Math.round(sample.heart)}</b> 次/分
                  </>
                )}
              </span>
            )}
            <span>
              {fr ? 'Allure' : ja ? 'ペース' : '配速'}{' '}
              <b>{time(Math.round(sample.pace))}</b> /km
            </span>
          </p>
        )}
      </div>
    </>
  );
}

const milestoneMemories = [
  '第一个百公里，热身还没结束。',
  '四公里的节奏跑，离终点还剩四百多米。',
  '今晚要跑十五公里，第四公里就有了惊喜。',
  '八月的最后一晚，刚好凑齐四百。',
  '和黎哥一起，慢慢跑过第五百公里。',
  '在操场跑到 2.22 公里，全年正好六百。',
  '新鞋还没跑满一公里，今年已经跑了七百。',
  '三组练习，这趟刚跑过一半就到了八百。',
  '十二月第一天，离一千只差一百了。',
  '凑巧，这也是今年第 150 次路跑。',
  '年终最后一跑，又凑齐了一个百公里。',
];

function roadProgress({ road, dates }: Report) {
  const daily = Array<number>(dates.length).fill(0);
  const dayOf = (item: Activity) =>
    dates.indexOf(item.start_date_local.slice(0, 10));
  const marks: {
    item: Activity;
    day: number;
    target: number;
    offset: number;
  }[] = [];
  let meters = 0;
  for (const item of road) {
    const day = dayOf(item);
    daily[day] += item.distance;
    const previous = meters;
    meters += item.distance;
    while (meters >= (marks.length + 1) * 100000) {
      const target = (marks.length + 1) * 100;
      marks.push({ item, day, target, offset: target - previous / 1000 });
    }
  }
  const cumulative = [0];
  for (const distance of daily)
    cumulative.push(cumulative[cumulative.length - 1] + distance / 1000);
  return { cumulative, marks, first: dayOf(road[0]) };
}

function RoadChart({
  progress,
  selected,
  select,
}: {
  progress: ReturnType<typeof roadProgress>;
  selected: number;
  select: (index: number) => void;
}) {
  const { t, fr, fmt } = useReviewText();
  const { cumulative, marks } = progress;
  const top = Math.max(
    100,
    Math.ceil(cumulative[cumulative.length - 1] / 100) * 100
  );
  const x = (day: number) => 34 + (day * 308) / (cumulative.length - 1);
  const y = (distance: number) => 134 - (120 * distance) / top;
  const line = cumulative
    .map((v, i) =>
      i === 0 ? 'M34 134' : 'H' + x(i).toFixed(2) + 'V' + y(v).toFixed(2)
    )
    .join('');
  const tick = top >= 1000 ? 500 : Math.ceil(top / 300) * 100;
  const current = marks[selected];
  return (
    <svg
      viewBox="0 0 354 158"
      className="yr-road-chart"
      role="img"
      aria-label={t('全年路跑累计里程，单位公里')}
    >
      <defs>
        <linearGradient id="yr-road-fill" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor={orange} stopOpacity=".36" />
          <stop offset="1" stopColor={orange} stopOpacity=".03" />
        </linearGradient>
      </defs>
      {Array.from(
        { length: Math.floor(top / tick) + 1 },
        (_, i) => i * tick
      ).map((v) => (
        <g key={v}>
          <line
            x1="34"
            x2="342"
            y1={y(v)}
            y2={y(v)}
            stroke="#ffffff30"
            strokeDasharray={v ? '3 4' : undefined}
          />
          <text x="28" y={y(v) + 3} textAnchor="end">
            {fmt(v)}
          </text>
        </g>
      ))}
      {(fr
        ? ['Janv.', 'Mars', 'Juin', 'Sept.', 'Déc.']
        : [t('年初'), '3 月', '6 月', '9 月', '12 月']
      ).map((label, i) => (
        <text key={label} x={34 + 77 * i} y="152" textAnchor="middle">
          {label}
        </text>
      ))}
      <path
        d={line + 'V134Z'}
        className="yr-plot-fill"
        fill="url(#yr-road-fill)"
      />
      <path
        d={line}
        stroke={orange}
        fill="none"
        strokeLinejoin="round"
        pathLength="1"
      />
      {current && (
        <line
          x1={x(current.day + 1)}
          x2={x(current.day + 1)}
          y1={y(current.target)}
          y2="134"
          stroke={orange}
          strokeDasharray="2 3"
        />
      )}
      {marks.map(({ day, target }, i) => (
        <g
          key={target}
          transform={'translate(' + x(day + 1) + ' ' + y(target) + ')'}
          onClick={() => select(i)}
          cursor="pointer"
        >
          {selected === i && <circle r="9" fill={orange} opacity=".28" />}
          <circle
            r={selected === i ? 4.5 : 2.8}
            stroke={selected === i ? 'white' : orange}
            fill={selected === i ? orange : '#222'}
            strokeWidth="1.5"
          />
          <circle r="8" fill="transparent">
            <title>
              {fmt(target)}
              {t(' 公里')}
            </title>
          </circle>
        </g>
      ))}
    </svg>
  );
}

export function Running({ r }: Props) {
  const { fixed, t, fr, date, fmt, monthDay, ja } = useReviewText();
  const total = km(r.road);
  const progress = roadProgress(r);
  const { marks, first } = progress;
  const [selected, select] = useState(marks.length - 1);
  const hit = marks[selected];
  return (
    <div className="yr-running">
      <div className="yr-run-year">
        <h2>{t('这一年，跑了多远？')}</h2>
        <div className="yr-run-summary">
          <div className="yr-big">
            {fmt(total)} <i>km</i>
          </div>
          <div>
            {ja ? (
              <>
                <strong>年間ロードラン{r.road.length}回</strong>
              </>
            ) : fr ? (
              <>
                <strong>{r.road.length} sorties sur route</strong>
              </>
            ) : (
              <>
                <strong>全年路跑 {r.road.length} 次</strong>
              </>
            )}
            <p>
              {km(r.runs) > total
                ? (fr
                    ? 'Et en trail, '
                    : ja
                      ? 'ほかにトレイルラン '
                      : '另有越野跑 ') +
                  fixed(km(r.runs) - total) +
                  ' km'
                : (fr ? 'Moyenne de ' : ja ? '1回平均 ' : '平均每次 ') +
                  fixed(total / r.road.length) +
                  ' km'}
            </p>
          </div>
        </div>
        <RoadChart progress={progress} selected={selected} select={select} />
        {marks[9] && (
          <div className="yr-halves">
            <div>
              0–500 km{' '}
              <b>
                {marks[4].day - first}
                {fr ? ' j' : t(' 天')}
              </b>
              <small>
                {date(r.road[0])} — {date(marks[4].item)}
              </small>
            </div>
            <div>
              {fr ? '500–1 000' : '500–1,000'} km{' '}
              <b>
                {marks[9].day - marks[4].day}
                {fr ? ' j' : t(' 天')}
              </b>
              <small>
                {date(marks[4].item)} — {date(marks[9].item)}
              </small>
            </div>
          </div>
        )}
      </div>
      {hit ? (
        <div className="yr-run-moment">
          <div
            className="yr-run-steps"
            role="group"
            aria-label={t('选择百公里回放')}
          >
            {marks.map(({ target }, i) => (
              <button
                type="button"
                key={target}
                aria-label={
                  ja
                    ? target + ' km地点'
                    : fr
                      ? 'Km ' + target
                      : '第 ' + target + t(' 公里')
                }
                aria-pressed={selected === i}
                onClick={() => select(i)}
              >
                {target}
              </button>
            ))}
          </div>
          <div aria-live="polite">
            {ja ? (
              <>
                <h3>{fmt(hit.target)} km地点</h3>
              </>
            ) : fr ? (
              <>
                <h3>Km {fmt(hit.target)}</h3>
              </>
            ) : (
              <>
                <h3>第 {fmt(hit.target)} 公里</h3>
              </>
            )}
            <p className="yr-run-memory">{t(milestoneMemories[selected])}</p>
          </div>
          <RunningMilestone key={hit.target} {...hit} />
        </div>
      ) : (
        <div className="yr-run-moment">
          <h3>{t('第一趟路跑')}</h3>
          <p>
            {ja ? (
              <>
                初回は{monthDay(r.road[0])}の「{t(r.road[0].name)}」。
              </>
            ) : fr ? (
              <>
                Le {monthDay(r.road[0])}, {t(r.road[0].name)}.
              </>
            ) : (
              <>
                第一趟是 {monthDay(r.road[0])} 的「{r.road[0].name}」。
              </>
            )}
          </p>
        </div>
      )}
    </div>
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
  const { t } = useReviewText();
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
      aria-label={puncture?.label ?? t('活动轨迹叠加图')}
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
  const { fixed, t, fr, ja } = useReviewText();
  if (r.snacks.length) return <SnackReceipt r={r} />;
  const total = km(r.centuries);
  return (
    <>
      <h2>{t('长途骑行')}</h2>
      <p>
        {ja ? (
          <>
            100 km以上を{r.centuries.length}回、合計<b>{fixed(total, 2)} km</b>
            。
          </>
        ) : fr ? (
          <>
            {r.centuries.length} sorties de 100 km ou plus, soit{' '}
            <b>{fixed(total, 2)} km</b>.
          </>
        ) : (
          <>
            百公里骑行共 {r.centuries.length} 趟，合计{' '}
            <b>{fixed(total, 2)} 公里</b>。
          </>
        )}
      </p>
      <Routes items={r.centuries} />
      {ja ? (
        <>
          <p>1回平均{fixed(total / r.centuries.length)} km。</p>
        </>
      ) : fr ? (
        <>
          <p>En moyenne, {fixed(total / r.centuries.length)} km.</p>
        </>
      ) : (
        <>
          <p>平均每趟骑 {fixed(total / r.centuries.length)} 公里。</p>
        </>
      )}
    </>
  );
}
export function Puncture({ r }: Props) {
  const { fixed, t, fr, fmt, monthDay, ja } = useReviewText();
  const { punctureRide: ride, puncture: back } = r;
  if (!ride) return null;
  const legs = back ? [ride, back] : [ride];
  if (back && ride.run_id === 18152926352)
    return <FlatTire ride={ride} back={back} r={r} />;
  return (
    <>
      <h2>{t('爆胎那天')}</h2>
      <p>
        {monthDay(ride)}，{t(ride.name)}。
      </p>
      <Routes
        items={legs}
        puncture={{
          label: ja
            ? 'パンクした日の軌跡'
            : fr
              ? 'Trajet de la crevaison'
              : back
                ? '爆胎当天的骑行和汽车回程轨迹'
                : '爆胎当天的骑行轨迹',
          start: t('出发'),
          end: fr ? 'Arrivée' : ja ? 'ゴール' : '骑行终点',
        }}
      />
      <div className="yr-legs">
        {legs.map((leg, i) => (
          <div key={leg.run_id}>
            <small style={{ color: i ? orange : blue }}>
              {leg.start_date_local.slice(11, 16)} ·
              {i ? t('坐车回程') : fr ? 'Départ' : ja ? '出発' : '骑行出发'}
            </small>
            <b>{fixed(leg.distance / 1000)} km</b>
            <p>{t(leg.name)}</p>
          </div>
        ))}
      </div>
      {ride.elevation_gain != null && (
        <p>
          {ja ? (
            <>
              獲得標高は<b>{fmt(ride.elevation_gain)} m</b>。
            </>
          ) : fr ? (
            <>
              Dénivelé positif de <b>{fmt(ride.elevation_gain)} m</b>.
            </>
          ) : (
            <>
              这趟骑行，累计爬升 <b>{fmt(ride.elevation_gain)} 米</b>。
            </>
          )}
        </p>
      )}
    </>
  );
}
