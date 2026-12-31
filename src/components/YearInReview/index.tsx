import { TYPE_PALETTES } from '../Dashboard/utils/heatmap';
import { activityTypeLabel } from '../Dashboard/utils/activityTypes';
import { yearStats } from '@assets/index';
import { loadSvgComponent } from '@/utils/svgUtils';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { REPORT_YEAR, REPORT_PATH } from './edition';
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { useActivityRecords } from '@/hooks/useActivityRecords';
import {
  type Activity,
  convertMovingTime2Sec,
  isActivityExcludedFromTotals,
} from '@/utils/utils';
import { monthDay, review, date, fmt, km, type Report } from './review';
import './review.css';
import './stories.css';

import { Weather } from './Weather';
import { Best } from './Best';
import { Elevation } from './Elevation';
import { Track } from './Track';
import { coverRoute } from './coverRoute';
import avatar from './neewii.jpg';
import { personalBests } from '../Dashboard/utils/personalBests';
import { Breakdown, Transition, Running, Snack, Puncture } from './stories';
import { Beijing, prepareBeijing } from './Beijing';
import { Recap } from './Recap';
import { Decade, hasDecade } from './Decade';
const pad = (n: number) => String(n).padStart(2, '0');

function Counter({ value }: { value: number }) {
  const [n, set] = useState(() =>
    matchMedia('(prefers-reduced-motion: reduce)').matches ? value : 0
  );
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const start = performance.now();
    let frame: number;
    function tick(now: number) {
      const t = Math.max(0, Math.min(1, (now - start) / 950));
      set(value * (1 - (1 - t) ** 4));
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    tick(start);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{fmt(n)}</>;
}

function Cover({ r }: { r: Report }) {
  const route = useMemo(() => coverRoute(r), [r]);
  return (
    <>
      <div className="yr-title">
        <div className="yr-cover-author">
          <img src={avatar} alt="" />
          Neewii
        </div>
        <h1>{r.year}</h1>
        <h2>{r.echo ? '十年后' : '我的运动日历'}</h2>
        <p>
          年度运动报告 <span> / </span> 01.01 —{' '}
          {r.end.slice(5).replace('-', '.')}
        </p>
      </div>
      {route && (
        <figure className="yr-hero">
          <svg
            viewBox="0 0 100 100"
            role="img"
            aria-label={route.item.name + '的轨迹'}
          >
            {route.relief && (
              <image href={route.relief} width="100" height="100" />
            )}
            <path d={route.path} className="yr-shadow" />
            <path d={route.path} pathLength="1" className="yr-line" />
            <circle
              cx={route.x}
              cy={route.y}
              r="1.35"
              fill="#171717"
              stroke="#ceff00"
              strokeWidth=".55"
            />
            <circle cx={route.x} cy={route.y} r=".48" fill="white" />
          </svg>
          <figcaption>
            <small>
              {date(route.item)} ·{' '}
              {route.item === r.longest ? '最长骑行' : '年度轨迹'}
            </small>
            <strong>{route.item.name}</strong>
            <span>{(route.item.distance / 1000).toFixed(1)} km</span>
          </figcaption>
        </figure>
      )}
    </>
  );
}

const DistanceWheel = lazy(() =>
  loadSvgComponent(yearStats, `./year_${REPORT_YEAR}.svg`)
);

function openingTitle(r: Report) {
  const openingPlace = r.items[0].location_country
    ?.split(/[,，]/)
    .map((part) => part.trim())
    .find((part) => part.endsWith('镇'))
    ?.replace(/镇$/, '');
  return (
    monthDay(r.items[0]) +
    '，' +
    (openingPlace ? '在' + openingPlace : '') +
    '开张'
  );
}

function Totals({ r }: { r: Report }) {
  const last = km(
    r.history.filter(
      (i) =>
        !isActivityExcludedFromTotals(i.type) &&
        i.start_date_local.startsWith(r.year - 1 + '-')
    )
  );
  const delta = Math.round(r.km - last);
  let meters = 0;
  const crossing = r.items.findIndex((item) => {
    meters += item.distance;
    return meters > last * 1000;
  });
  const milestone = last > 0 ? r.items[crossing] : undefined;
  return (
    <>
      <h2>{openingTitle(r)}</h2>
      <div className="yr-total">
        <p>累计运动距离</p>
        <strong>
          <Counter value={r.km} />
        </strong>{' '}
        km
      </div>
      <div
        className="yr-distance-wheel"
        role="img"
        aria-label={r.year + ' 年每日运动距离，辐条越长，距离越远'}
      >
        <Suspense fallback={null}>
          <DistanceWheel />
        </Suspense>
      </div>
      <svg
        className="yr-year-grid"
        viewBox={'0 0 ' + r.weeks * 10 + ' 70'}
        role="img"
        aria-label={r.days.size + ' 天的运动足迹'}
      >
        {r.heatmap.map((day) => (
          <rect
            key={day.date}
            x={day.x * 10}
            y={day.y * 10}
            width="8"
            height="8"
            rx="2"
            fill={day.color}
          >
            <title>
              {day.date} · {day.count} 次运动
            </title>
          </rect>
        ))}
      </svg>
      <div className="yr-stats">
        {[
          [r.days.size, '天', '有运动记录'],
          [r.count, '次', '运动次数'],
          [r.hours, '小时', '运动时长'],
          [r.climb, '米', '累计爬升'],
        ].map(([v, u, label]) => (
          <div key={label}>
            <b>{fmt(Number(v))}</b> {u}
            <p>{label}</p>
          </div>
        ))}
      </div>
      <p>
        {last > 0 && delta !== 0 && (
          <>
            比上年{delta > 0 ? '多' : '少'} <b>{fmt(Math.abs(delta))} 公里</b>。
            <br />
          </>
        )}
        {milestone && (
          <>
            {monthDay(milestone)}，今年第 {crossing + 1} 次运动。
            <br />
            {milestone.name === '晚上竹文化公园骑行'
              ? '夜骑竹文化公园时，里程就超过了去年全年。'
              : '这一次，累计里程超过了去年全年。'}
          </>
        )}
      </p>
    </>
  );
}

function Calendar({ r }: { r: Report }) {
  const gapIndex = r.gap ? r.dates.indexOf(r.gap) : -1;
  const entry = (offset: number, name: string) =>
    r.items.find(
      (item) =>
        item.start_date_local.slice(0, 10) === r.dates[gapIndex + offset] &&
        item.name === name
    );
  const ride = entry(-r.longestRun, '午后长陵骑行');
  const snow = entry(r.longestRun, '看雪');
  const summerToSnow = r.gap === '2026-09-07' && ride && snow;
  return (
    <>
      <h2>{r.gap ? '空的那一格' : '运动日历'}</h2>
      {summerToSnow && (
        <p>
          {monthDay(ride)} {ride.start_date_local.slice(11, 16)}「{ride.name}」
          <br />
          {monthDay(snow)} {snow.start_date_local.slice(11, 16)}「{snow.name}」
        </p>
      )}
      <p>
        {summerToSnow && r.gapTrip === '去吃淮阳府' ? (
          <>
            从夏天到下雪，差一点就能连续运动 <b>{2 * r.longestRun + 1} 天</b>。
            <br />
            可惜，9 月 7 日去吃淮阳府，连胜就断了。
          </>
        ) : r.gap ? (
          <>
            <b>{2 * r.longestRun + 1} 天</b>里只空了一格。
            <br />
            {Number(r.gap.slice(5, 7))} 月 {Number(r.gap.slice(8))}{' '}
            日，我歇了一天。
          </>
        ) : (
          <>最长连续记录 {r.longestRun} 天</>
        )}
      </p>
      <div className="yr-calendar-panel">
        <div className="yr-key">
          {Object.entries(TYPE_PALETTES)
            .filter(([type]) =>
              r.heatmap.some((day) => day.count && day.type === type)
            )
            .map(([type, colors]) => (
              <span key={type}>
                <span>
                  {colors.map((color) => (
                    <i key={color} style={{ backgroundColor: color }} />
                  ))}
                </span>
                {activityTypeLabel(type, 'zh')}
              </span>
            ))}
        </div>
        <div className="yr-calendar" aria-label={r.days.size + '天有运动记录'}>
          {Array.from({ length: 12 }, (_, i) => {
            const dates = r.heatmap.filter(
              (day) => day.date.slice(5, 7) === pad(i + 1)
            );
            return (
              <div key={i}>
                <small>{pad(i + 1)} 月</small>
                <div>
                  {dates.map(({ date, count, type, color, y }, j) => (
                    <i
                      key={date}
                      title={
                        date +
                        (count
                          ? ' · ' +
                            activityTypeLabel(type, 'zh') +
                            ' · ' +
                            count +
                            ' 次运动'
                          : '')
                      }
                      className={date === r.gap ? 'gap' : count ? 'active' : ''}
                      style={{
                        backgroundColor: color,
                        gridColumnStart: j ? undefined : y + 1,
                        animationDelay: i * 45 + 'ms',
                      }}
                    >
                      {count > 1 && (
                        <span className={count >= 10 ? 'compact' : undefined}>
                          {count}
                        </span>
                      )}
                    </i>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p>
        {r.gap ? (
          <>
            那一格前后，刚好各有 <b>{r.longestRun} 天</b>。
          </>
        ) : (
          <>一年里，我运动了 {r.days.size} 天。</>
        )}
      </p>
    </>
  );
}

function Rides({ r }: { r: Report }) {
  const [selectedId, select] = useState<number>();
  const [phase, setPhase] = useState<'start' | 'highlight' | 'story' | 'done'>(
    'start'
  );
  const tracks = r.centuries.length
    ? r.centuries
    : [...r.rides].sort((a, b) => b.distance - a.distance).slice(0, 18);
  const selected = tracks.find((i) => i.run_id === selectedId) ?? tracks[0];
  const tuesdays = r.centuries.filter((ride) =>
    ride.name.includes('周二老北拉练')
  );
  const hasStory = tuesdays.length > 1;
  const manual = selectedId !== undefined;
  const story = phase === 'story';
  const highlight = story || (!manual && phase === 'highlight');

  useEffect(() => {
    if (
      !hasStory ||
      manual ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const timers = [
      window.setTimeout(() => setPhase('highlight'), 3000),
      window.setTimeout(() => setPhase('story'), 4000),
      window.setTimeout(() => setPhase('done'), 7000),
    ];
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [hasStory, manual]);
  return (
    <>
      <h2>{rideTitle(r)}</h2>
      <p>
        全年骑行 <b>{fmt(r.rideKm)} 公里</b>，共 {r.rides.length} 次。
        <br />
        {r.centuries.length ? (
          <>
            <b>{r.centuries.length} 趟</b>过百，
            {r.centuries[0].name.includes('洱海') ? (
              <>头一趟就绕了洱海一圈。</>
            ) : (
              <>
                第一次是 {monthDay(r.centuries[0])} 的「{r.centuries[0].name}
                」。
              </>
            )}
          </>
        ) : (
          <>
            最远的一次，骑了{' '}
            <b>{((r.longest?.distance ?? 0) / 1000).toFixed(1)} 公里</b>。
          </>
        )}
      </p>
      {r.rideMilestones.length > 0 && (
        <table className="yr-ride-log" aria-label="每一千公里对应的骑行">
          <thead>
            <tr>
              <th>累计里程</th>
              <th>日期</th>
              <th>骑行记录</th>
            </tr>
          </thead>
          <tbody>
            {r.rideMilestones.map(({ km, ride }) => (
              <tr key={km}>
                <td>
                  <b>{fmt(km)} km</b>
                </td>
                <td>
                  <time dateTime={ride.start_date_local.slice(0, 10)}>
                    {date(ride)}
                  </time>
                </td>
                <td>{ride.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="yr-collection">
        <div className="yr-wall" data-highlight={highlight}>
          {tracks.map((i, index) => {
            const order = tuesdays.indexOf(i);
            const showTime = story && order >= 0;
            const start = i.start_date_local.slice(11, 16);
            return (
              <button
                type="button"
                key={i.run_id}
                className={order >= 0 ? 'yr-tuesday' : undefined}
                style={{
                  transitionDelay:
                    !manual && highlight && order >= 0
                      ? order * 200 + 'ms'
                      : undefined,
                }}
                aria-pressed={selected === i && (!highlight || manual)}
                onClick={() => {
                  setPhase(
                    hasStory &&
                      order >= 0 &&
                      !(story && selectedId === i.run_id)
                      ? 'story'
                      : 'done'
                  );
                  select(i.run_id);
                }}
                title={i.name}
                aria-label={
                  i.name +
                  '，' +
                  (i.distance / 1000).toFixed(1) +
                  ' 公里' +
                  (showTime ? '，' + start + ' 出发' : '')
                }
              >
                <Track item={i} delay={index * 35} />
                <span>{showTime ? start : (i.distance / 1000).toFixed(1)}</span>
              </button>
            );
          })}
        </div>
        {selected && (
          <div aria-live="polite" className="yr-ride-detail">
            {story ? (
              <>
                <strong>那段时间，每逢周二。</strong>
                <p>下午五点半，骑向老北。</p>
              </>
            ) : (
              <>
                <small>
                  {date(selected)} / {(selected.distance / 1000).toFixed(1)} KM
                </small>
                <p>
                  {selected.name} · {selected.moving_time.split('.')[0]}
                  {selected === r.longest ? ' · 全年最远' : ''}
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}

// Keep street or campus names but omit building and house numbers.
function startPlace(item: Activity) {
  const parts =
    item.location_country?.split(/[,，]/).map((s) => s.trim()) ?? [];
  const city = parts.findLast((s) => s.endsWith('市'))?.replace(/市$/, '');
  const district = parts.find((s) => /[区县]$/.test(s));
  const street = parts
    .find((s) => /大学|校区|街|路|大道/.test(s))
    ?.replace(/\d+号.*/, '')
    .replace('北京航空航天大学（沙河校区）', '北航沙河校区');
  return [city, street || district].filter(Boolean).join(' · ');
}

function Finale({ r }: { r: Report }) {
  if (hasDecade(r)) return <Decade r={r} />;
  const last = r.longest || r.items[r.items.length - 1];
  const year = Number(r.first.start_date_local.slice(0, 4));
  const extraMeters = Math.round(last.distance - r.first.distance * 1000);
  const rideSeconds = convertMovingTime2Sec(last.moving_time);
  const decade =
    r.echo &&
    extraMeters > 0 &&
    r.first.location_country?.includes('宜宾市') &&
    last.location_country?.includes('沙河校区');
  return (
    <>
      <h2>
        {r.echo ? `从第 1 条到第 ${fmt(r.longestRideNumber)} 条` : '第一条记录'}
      </h2>
      {[r.first, last].map(
        (i, j) =>
          i && (
            <div className="yr-memory" key={j}>
              <Track item={i} />
              <div>
                <time
                  dateTime={i.start_date_local.slice(0, 19).replace(' ', 'T')}
                >
                  {i.start_date_local.slice(0, 10).replaceAll('-', '.')}{' '}
                  {i.start_date_local.slice(11, 19)}
                </time>
                <p className="yr-start-place">{startPlace(i)}</p>
                <div>
                  <b>
                    {(i.distance / (j ? 1000 : 1)).toFixed(j && decade ? 3 : 1)}
                  </b>{' '}
                  {j ? 'km' : 'm'}
                </div>
                <p>{i.name}</p>
              </div>
            </div>
          )
      )}
      <p>
        {decade ? (
          <span className="yr-memory-story">
            <span>
              那天下午，我在宜宾跑了{' '}
              {convertMovingTime2Sec(r.first.moving_time)} 秒。
            </span>
            <span>
              十年后，我从沙河出发，骑了 {Math.floor(rideSeconds / 3600)} 小时{' '}
              {Math.floor(rideSeconds / 60) % 60} 分钟。
            </span>
            <span>当年那段路，要跑多少遍才抵得上这趟骑行？</span>
            <span>
              跑完 <b>1,000 遍</b>，还差 <b>{extraMeters} 米</b>。
            </span>
          </span>
        ) : r.echo ? (
          <>
            十年前那趟「{r.first.name}」，跑了 {r.first.distance.toFixed(1)}{' '}
            米。
            <br />
            翻回今年的封面，码表上是 {(last.distance / 1000).toFixed(1)}
            。这回是公里。
          </>
        ) : (
          <>
            我从 {year} 年的「{r.first.name}」开始记。
            <br />
            {r.longest ? '今年骑得最远的那次，' : '今年最近这条，'}叫「
            {last.name}」。
          </>
        )}
      </p>
    </>
  );
}
function rideTitle(r: Report) {
  return r.centuries[0]?.name.includes('洱海')
    ? '从洱海开始'
    : r.centuries.length
      ? '百公里骑行'
      : '最远的一骑';
}

function chapters(r: Report) {
  const pages = [
    {
      Page: Cover,
      label: r.echo ? '十年后' : '我的运动日历',
      chapter: 'YEAR IN MOTION',
    },
    { Page: Totals, label: openingTitle(r), chapter: 'OVERVIEW' },
    {
      Page: Calendar,
      label: r.gap ? '空的那一格' : '运动日历',
      chapter: 'CONSISTENCY',
    },
    { Page: Breakdown, label: '从时间上来说', chapter: 'BREAKDOWN' },
    { Page: Rides, label: rideTitle(r), chapter: 'CYCLING' },
    { Page: Elevation, label: '一路向上', chapter: 'ELEVATION' },
    { Page: Transition, label: '后来，还是周二。', chapter: 'TRANSITION' },
    { Page: Running, label: '这一年，跑了多远？', chapter: 'RUNNING' },
    { Page: Best, label: '一秒的事', chapter: 'PERSONAL BEST' },
    { Page: Weather, label: '冷暖之间', chapter: 'WEATHER' },
    {
      Page: Snack,
      label: r.snacks.length ? '吃个肉夹馍' : '长途骑行',
      chapter: 'SIDE TRIPS',
    },
    { Page: Puncture, label: '爆胎那天', chapter: 'TRAVEL' },
    { Page: Beijing, label: '北京，常走的路', chapter: 'BEIJING' },
    { Page: Finale, label: '后来，又是一个午后。', chapter: 'A DECADE' },
    { Page: Recap, label: '我的 ' + r.year, chapter: 'RECAP' },
  ];

  const best = personalBests(r.runs);
  return pages.filter(({ Page }) => {
    if (Page === Rides) return r.rides.length > 0;
    if (Page === Elevation) return r.climb > 0;
    if (Page === Transition) return r.rides.length && r.runs.length;
    if (Page === Running) return r.road.length > 0;
    if (Page === Best)
      return best.some((b) => b.activity && ['5K', '10K'].includes(b.key));
    if (Page === Weather) return r.hot.length > 0 && r.cold.length > 0;
    if (Page === Snack) return r.snacks.length || r.centuries.length;
    if (Page === Puncture) return !!r.punctureRide;
    if (Page === Beijing)
      return r.history.some(
        (i) =>
          i.type === 'Ride' &&
          i.summary_polyline &&
          i.start_date_local.startsWith(r.year + '-')
      );
    if (Page === Finale) return r.first !== (r.longest || r.items.at(-1));
    return true;
  });
}

export default function YearInReview() {
  const records = useActivityRecords();
  const { year } = useParams();
  const { hash } = useLocation();
  const r = useMemo(() => review(records, REPORT_YEAR), [records]);
  if (year !== String(REPORT_YEAR))
    return <Navigate to={{ pathname: REPORT_PATH, hash }} replace />;
  if (!r)
    return (
      <main className="yr yr-empty">
        <p>{REPORT_YEAR} 年还没有运动记录。</p>
        <Link to="/dashboard/summary">返回运动统计</Link>
      </main>
    );
  return <Reader r={r} />;
}

function Reader({ r }: { r: Report }) {
  const pages = useMemo(() => chapters(r), [r]);
  const navigate = useNavigate();
  const menu = useRef<HTMLDialogElement>(null);
  const { hash, state } = useLocation();
  const returnTo =
    typeof state?.returnTo === 'string' &&
    /^\/dashboard(?:[/?#]|$)/.test(state.returnTo)
      ? state.returnTo
      : '/dashboard';
  const slug = (chapter: string) => chapter.toLowerCase().replaceAll(' ', '-');
  const index = Math.max(
    0,
    pages.findIndex((p) => slug(p.chapter) === hash.slice(1))
  );
  const go = useCallback(
    (i: number) => {
      const next = Math.max(0, Math.min(pages.length - 1, i));
      navigate(
        { hash: next ? '#' + slug(pages[next].chapter) : '' },
        { replace: true, state }
      );
    },
    [navigate, pages, state]
  );
  useEffect(() => {
    if (pages[index + 1]?.Page === Beijing) void prepareBeijing(r);
  }, [index, r, pages]);
  useEffect(() => {
    const old = document.title;
    document.title = r.year + ' 年度运动报告 · NEEWII.PAGE';
    return () => {
      document.title = old;
    };
  }, [r.year]);
  const lastWheel = useRef(-Infinity);
  const start = useRef(0);
  useEffect(() => {
    const step = (n: number) => go(index + n);
    function wheel(e: WheelEvent) {
      if ((e.target as Element)?.closest?.('.yr-scroll-poster')) return;
      if (menu.current?.open || e.ctrlKey || Math.abs(e.deltaY) < 8) return;
      const wall = (e.target as Element)?.closest?.('.yr-wall');
      if (
        wall &&
        (e.deltaY > 0
          ? wall.scrollTop + wall.clientHeight < wall.scrollHeight - 1
          : wall.scrollTop > 0)
      )
        return;
      e.preventDefault();
      if (performance.now() - lastWheel.current > 650) {
        step(Math.sign(e.deltaY));
        lastWheel.current = performance.now();
      }
    }
    function key(e: KeyboardEvent) {
      if (
        (e.target as Element)?.closest?.('.yr-scroll-poster') &&
        !['ArrowLeft', 'ArrowRight'].includes(e.key)
      )
        return;
      if (menu.current?.open || e.target instanceof HTMLInputElement) return;
      if (e.key === 'Home') go(0);
      if (e.key === 'End') go(pages.length - 1);
      if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(e.key)) step(1);
      if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) step(-1);
    }
    window.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', key);
    };
  }, [go, index, pages]);
  const { Page, chapter } = pages[index];

  return (
    <main className="yr" lang="zh-CN">
      <div className="yr-bar">
        <Link to="/dashboard" className="yr-logo">
          NEEWII<span>.</span>PAGE
        </Link>
        <button
          onClick={() => menu.current?.showModal()}
          aria-haspopup="dialog"
        >
          <svg
            viewBox="0 0 20 20"
            width="17"
            height="17"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M2 4h2m3 0h11M2 10h2m3 0h11M2 16h2m3 0h11" />
          </svg>
          目录
        </button>
        <Link
          to={returnTo}
          replace
          aria-label="关闭年度回顾"
          title="关闭年度回顾"
        >
          ×
        </Link>
      </div>
      <dialog
        ref={menu}
        aria-label="年度报告目录"
        onClick={(e) => {
          if (e.target === menu.current) menu.current.close();
        }}
      >
        <div>
          <div className="yr-menu-title">
            {r.year} 年度运动报告
            <button aria-label="关闭目录" onClick={() => menu.current?.close()}>
              ×
            </button>
          </div>
          {pages.map(({ label }, i) => (
            <button
              key={label}
              aria-current={i === index ? 'step' : undefined}
              onClick={() => {
                menu.current?.close();
                go(i);
              }}
            >
              <span>{pad(i + 1)}</span>
              {label}
            </button>
          ))}
        </div>
      </dialog>
      <section
        data-page={chapter}
        onTouchStart={(e) => {
          start.current = e.touches[0].clientY;
        }}
        onTouchEnd={(e) => {
          if ((e.target as Element).closest('input, .yr-scroll-poster')) return;
          const dy = start.current - e.changedTouches[0].clientY;
          const wall = (e.target as Element).closest('.yr-wall');
          if (wall && wall.scrollHeight > wall.clientHeight + 1) return;
          if (Math.abs(dy) > 45)
            go(Math.max(0, Math.min(pages.length - 1, index + Math.sign(dy))));
        }}
      >
        <header>
          <nav aria-label="报告进度">
            {pages.map(({ label }, i) => (
              <button
                type="button"
                key={label}
                title={label}
                aria-label={label}
                data-read={i < index}
                aria-current={i === index ? 'step' : undefined}
                onClick={() => go(i)}
              />
            ))}
          </nav>
          <small lang="en">
            {Page === Finale &&
            r.year - Number(r.first.start_date_local.slice(0, 4)) !== 10
              ? 'LOOKING BACK'
              : Page === Puncture
                ? 'FLAT TIRE'
                : chapter}
          </small>
          <span aria-live="polite">
            <span className="sr-only">{pages[index].label}</span>
            {pad(index + 1)} / {pad(pages.length)}
          </span>
        </header>
        <article key={index} aria-label={pages[index].label}>
          <Page r={r} />
        </article>
        <footer>
          {index > 0 && (
            <button type="button" onClick={() => go(index - 1)}>
              ← 上一页
            </button>
          )}
          <button type="button" onClick={() => go((index + 1) % pages.length)}>
            {index === 0
              ? '开始回顾 →'
              : index === pages.length - 1
                ? '再看一次 ↻'
                : '下一页 →'}
          </button>
        </footer>
      </section>
    </main>
  );
}
