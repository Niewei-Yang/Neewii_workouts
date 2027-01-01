import { useReviewText } from './language';
import { useEffect, useMemo, useState } from 'react';
import polyline from '@mapbox/polyline';
import type { Activity } from '@/utils/utils';
import { useActivityTimeline } from '../Dashboard/hooks/useActivityTimeline';
import type { PaceRun } from '../Dashboard/utils/paceTimeline';
import { routeProjection, type Report } from './review';
import { snackTotal } from './SnackReceipt';
import './flatTire.css';

const stages = [
  ['07:55', '出发'],
  ['11:17', '爆胎等车'],
  ['12:31', '坐车回程'],
  ['14:11', '换胎结账'],
];
const durations = [5600, 5400, 4000, 0];
export const expenses = [
  { clock: '11:21', name: '货拉拉 · 我和自行车', cents: 12385 },
  { clock: '14:11', name: 'TPU内胎+安装费', cents: 5000 },
];
const cost = expenses.reduce((sum, row) => sum + row.cents, 0) / 100;
const blue = '#74b3ff',
  amber = '#ffad56';

function buildReplay(ride: Activity, back: Activity, data: PaceRun | null) {
  const fixes = (data?.route_points ?? []).flatMap(([t, lon, lat]) =>
    lon == null || lat == null ? [] : [{ t, coords: [lat, lon] }]
  );
  const outbound = fixes.length
    ? fixes.map((p) => p.coords)
    : polyline.decode(ride.summary_polyline || '');
  const inbound = polyline.decode(back.summary_polyline || '');
  const project = routeProjection([...outbound, ...inbound]);
  const samples = (data?.elevation_bins ?? []).flatMap(([start, , height]) =>
    height == null ? [] : [{ start, height }]
  );
  const duration = data?.elapsed_time || 1;
  const peak = Math.max(1, ...samples.map((p) => p.height));
  const profile = samples.map(({ start, height }) => [
    (320 * start) / duration,
    55 - (49 * height) / peak,
  ]);
  // GPS and altitude are sampled independently. Both share elapsed seconds.
  const line = outbound.map(project);
  const frames = Array.from({ length: 301 }, (_, i) => {
    const elapsed = (i / 300) * duration;
    const fix = fixes.length
      ? fixes.findLastIndex((p) => p.t <= elapsed)
      : Math.floor((i / 300) * (line.length - 1));
    const h = samples.findLastIndex((p) => p.start <= elapsed);
    return {
      fix: Math.max(0, fix),
      height: samples[h]?.height,
      profile: profile[h],
    };
  });
  return {
    line,
    frames,
    profile: profile
      .map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1))
      .join(' '),
    home: inbound.map(project),
  };
}

// A vignette of the wait, independent of the recorded GPS track.
function PassingRiders() {
  return (
    <div className="yr-passers" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <svg
          key={i}
          viewBox="0 0 60 44"
          style={{ animationDelay: i * 1.05 + 's' }}
        >
          <g
            stroke="currentColor"
            strokeWidth="1.6"
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            <circle cx="13" cy="31" r="10.5" />
            <circle cx="47" cy="31" r="10.5" />
            <path d="M13 31L24 19L30 31H13 M30 31L41 18L24 19L22 15 M47 31L40 15H45M19 15H25" />
            <path strokeWidth="3.5" d="M23 14L31 6L40 15M23 14L33 20L28 31" />
          </g>
          <circle cx="36" cy="5" r="4" fill="currentColor" />
        </svg>
      ))}
    </div>
  );
}

function ReplayMap({
  route,
  stage,
  fraction,
  ride,
  back,
}: {
  route: ReturnType<typeof buildReplay>;
  stage: number;
  fraction: number;
  ride: Activity;
  back: Activity;
}) {
  const { fixed, t, fr, fmt, ja } = useReviewText();
  const { line, home, frames, profile } = route;
  const frame = frames[stage === 0 ? Math.round(300 * fraction) : 300];
  const last =
    stage === 2 ? Math.floor((home.length - 1) * fraction) : home.length - 1;
  const marker = stage >= 2 ? home[last] : line[frame.fix];
  const end = line.at(-1);
  return (
    <div className="yr-trip-visual">
      <svg
        className="yr-trip-map"
        viewBox="0 0 320 240"
        role="img"
        aria-label={t('蓝色骑行轨迹，橙色虚线为货拉拉回程')}
      >
        <polyline points={line.join(' ')} stroke="#ffffff24" />
        <polyline
          points={line.slice(0, frame.fix + 1).join(' ')}
          stroke={blue}
          strokeWidth="2.6"
        />
        {stage >= 2 && (
          <polyline
            points={home.slice(0, last + 1).join(' ')}
            stroke={amber}
            strokeWidth="2.3"
            strokeDasharray="4 4"
          />
        )}
        <g transform={'translate(' + line[0] + ')'}>
          <circle r="4" stroke={blue} />
          <text x="-9" y="-9" textAnchor="end">
            {t('起点 / 比赛终点')}
          </text>
        </g>
        {stage > 0 && (
          <g transform={'translate(' + end + ')'}>
            <circle r="5" stroke={amber} />
            <text x="10" y="4">
              {t('妙峰山 · 爆胎')}
            </text>
          </g>
        )}
        {marker && (
          <g transform={'translate(' + marker + ')'}>
            <circle r="10" fill={stage ? amber : blue} opacity=".25" />
            <circle
              r="4"
              fill={stage ? amber : blue}
              stroke="white"
              strokeWidth="1.5"
            />
          </g>
        )}
      </svg>
      <div className="yr-trip-key">
        <span>
          {t('骑行')} {fixed(ride.distance / 1000, 2) + ' km'}
        </span>
        <span>
          {fr ? 'Lalamove' : ja ? 'ララムーブ' : '货拉拉'}{' '}
          {fixed(back.distance / 1000, 2) + ' km'}
        </span>
      </div>
      {profile && (
        <div className="yr-trip-height">
          <div>
            {fr ? 'Altitude' : ja ? '標高' : '骑行海拔'}{' '}
            <b>{fmt(frame.height ?? 0)} m</b>{' '}
            <span>
              {fr ? 'D+' : t('累计爬升')} {fmt(ride.elevation_gain || 0)} m
            </span>
          </div>
          <svg
            viewBox="0 0 320 58"
            preserveAspectRatio="none"
            role="img"
            aria-label={t('骑行海拔随时间变化')}
          >
            <defs>
              <clipPath id="yr-trip-clip">
                <rect width={stage ? 320 : fraction * 320} height="58" />
              </clipPath>
            </defs>
            <polyline points={profile} stroke="#ffffff38" fill="none" />
            <g clipPath="url(#yr-trip-clip)">
              <polygon
                points={'0,56 ' + profile + ' 320,56'}
                fill={blue}
                opacity=".15"
              />
              <polyline
                points={profile}
                stroke={blue}
                fill="none"
                strokeWidth="1.6"
              />
            </g>
            {frame.profile && (
              <circle
                cx={frame.profile[0]}
                cy={frame.profile[1]}
                r="3"
                fill="white"
              />
            )}
          </svg>
        </div>
      )}
    </div>
  );
}

export function FlatTire({
  ride,
  back,
  r,
}: {
  ride: Activity;
  back: Activity;
  r: Report;
}) {
  const { fixed, t, fr, ja } = useReviewText();
  const { data, error } = useActivityTimeline(ride.run_id);
  const route = useMemo(
    () => buildReplay(ride, back, data),
    [ride, back, data]
  );
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [stage, setStage] = useState(reduced ? 3 : 0);
  const [auto, setAuto] = useState(!reduced);
  const [fraction, seek] = useState(reduced ? 1 : 0);
  const [iteration, restart] = useState(0);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    if (data || error || reduced) return;
    const timer = window.setTimeout(() => setFallback(true), 2500);
    return () => window.clearTimeout(timer);
  }, [data, error, reduced]);
  const ready = !!data || error || fallback;
  function go(next: number, play = false) {
    setAuto(play);
    setStage(next);
    seek(reduced ? 1 : 0);
    restart((n) => n + 1);
  }
  useEffect(() => {
    if (reduced || stage === 3 || (stage === 0 && !ready)) return;
    if (stage === 1) {
      if (!auto) return;
      const timer = window.setTimeout(() => setStage(2), durations[1]);
      return () => window.clearTimeout(timer);
    }
    const start = performance.now();
    let id: number;
    function tick(now: number) {
      const progress = Math.min(
        1,
        Math.max(0, (now - start) / durations[stage])
      );
      seek(progress);
      if (progress < 1) id = requestAnimationFrame(tick);
      else if (auto) {
        seek(0);
        setStage(stage + 1);
      }
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [stage, iteration, auto, reduced, ready]);

  const food = snackTotal(r.rides);
  return (
    <div className="yr-trip">
      <div className="yr-trip-header">
        <h2>{t('爆胎那天')}</h2>
        <button type="button" onClick={() => go(0, true)} hidden={reduced}>
          {t('↻ 重播')}
        </button>
      </div>
      <div
        className="yr-trip-steps"
        role="group"
        aria-label={t('回看爆胎那天')}
      >
        {stages.map(([at, label], i) => (
          <button
            type="button"
            key={at}
            aria-pressed={i === stage}
            onClick={() => go(i)}
          >
            <time>{at}</time>
            {t(label)}
          </button>
        ))}
      </div>
      <ReplayMap
        route={route}
        ride={ride}
        back={back}
        stage={stage}
        fraction={fraction}
      />
      <div className="yr-trip-story" aria-live="polite">
        <div key={stage + '-' + iteration}>
          {stage === 0 && (
            <>
              <small>{t('04.18 / 耀骑 TEAM100')}</small>
              <h3>{t('早上七点五十五，出发。')}</h3>
              <p>
                {t('从比赛起点出发，翻过东方红，')}
                <br />
                {t('一路往妙峰山骑。')}
              </p>
            </>
          )}
          {stage === 1 && (
            <>
              <small>{t('11:17 / 骑行记录结束')}</small>
              <h3>{t('坡快爬完了，胎爆了。')}</h3>
              <p>
                {t('我在山上等了一个多小时的货拉拉。')}
                <br />
                {t('看着其他参赛选手，一个个从身边骑过去。')}
              </p>
              <PassingRiders />
            </>
          )}
          {stage === 2 && (
            <>
              <small>{t('12:31 / 货拉拉回程')}</small>
              <h3>{t('下坡，坐车了。')}</h3>
              <p>
                {t('我和自行车一起，坐货拉拉回了比赛终点。')}
                {ja ? (
                  <>
                    <br />
                    この{fixed(back.distance / 1000, 2)}{' '}
                    kmは、一度もペダルを踏まなかった。
                  </>
                ) : fr ? (
                  <>
                    <br />
                    {fixed(back.distance / 1000, 2) + ' km'} sans un coup de
                    pédale.
                  </>
                ) : (
                  <>
                    <br />这 {fixed(back.distance / 1000, 2) + ' km'}
                    ，一脚也没踩。
                  </>
                )}
              </p>
            </>
          )}
          {stage === 3 && (
            <>
              <p>{t('回到终点，在旁边的车店买了条 TPU 内胎换上。')}</p>
              <div className="yr-trip-bill">
                {ja ? (
                  <>
                    <strong>04.18&emsp;パンクの出費</strong>
                  </>
                ) : fr ? (
                  <>
                    <strong>18/04 · La facture</strong>
                  </>
                ) : (
                  <>
                    <strong>04.18&emsp;爆胎消费清单</strong>
                  </>
                )}
                {expenses.map((e) => (
                  <div key={e.clock}>
                    <time>{e.clock}</time>
                    <span>{t(e.name)}</span>
                    <b>¥{fixed(e.cents / 100, 2)}</b>
                  </div>
                ))}
                <div>
                  <span>{t('实付合计')}</span>
                  <b>¥{fixed(cost, 2)}</b>
                </div>
              </div>
              <p>
                {ja ? (
                  <>肉夾饃に払ったのは年間{food}元。</>
                ) : fr ? (
                  <>Mes roujiamos de l’année, {food} ¥.</>
                ) : (
                  <> 全年肉夹馍实付 {food} 元。</>
                )}
                <br />
                {ja ? (
                  <>
                    今回のパンクはそれより<b>{fixed(cost - food, 2)}元</b>
                    高かった。
                  </>
                ) : fr ? (
                  <>
                    La crevaison coûte <b>{fixed(cost - food, 2)} ¥</b> de plus.
                  </>
                ) : (
                  <>
                    这次爆胎，还贵了 <b>{fixed(cost - food, 2)} 元</b>。
                  </>
                )}
              </p>
              <h3>{t('三天后，周二。老北见。')}</h3>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
