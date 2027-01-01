import { useReviewText } from './language';
import { useEffect, useMemo, useState } from 'react';
import { personalBests } from '../Dashboard/utils/personalBests';
import type { Activity } from '@/utils/utils';
import { time, type Report } from './review';
import { Track } from './Track';
import './best.css';

type RecordPoint = { item: Activity; seconds: number; step: number };
const distances = ['5K', '10K'] as const;

export function progression(r: Report) {
  const series: Record<string, RecordPoint[]> = { '5K': [], '10K': [] };
  const events: Activity[] = [];
  function add(activities: Activity[], baseline: boolean) {
    const efforts = personalBests(activities);
    for (const key of distances) {
      const best = efforts.find((e) => e.key === key);
      if (!best?.activity) continue;
      const previous = series[key].at(-1);
      if (previous && best.time >= previous.seconds) continue;
      if (!baseline && events.at(-1) !== best.activity)
        events.push(best.activity);
      series[key].push({
        item: best.activity,
        seconds: best.time,
        step: events.length,
      });
    }
  }
  add(
    r.history.filter((i) => i.start_date_local.slice(0, 4) < String(r.year)),
    true
  );
  for (const run of r.runs) add([run], false);
  return { series, events };
}

function RecordStairs({
  distance,
  points,
  step,
  select,
}: {
  distance: string;
  points: RecordPoint[];
  step: number;
  select: (step: number) => void;
}) {
  const { t, fr, date, ja } = useReviewText();
  const index = points.findLastIndex((p) => p.step <= step);
  const current = points[index];
  const first = points[0];
  if (!first) return null;
  const range = Math.max(1, first.seconds - points[points.length - 1].seconds);
  const y = (p: RecordPoint) => 82 - (54 * (first.seconds - p.seconds)) / range;
  const previous = points[index - 1];
  const lastGain = previous && previous.seconds - current.seconds;
  return (
    <div className="yr-pb">
      <div className="yr-pb-heading">
        <div>
          <small>
            {distance} /{' '}
            {fr ? 'Meilleur segment' : ja ? 'ベスト区間' : '最佳分段'}
          </small>
          <div key={current?.seconds} className="yr-big yr-pb-time">
            {current ? time(current.seconds) : '−−:−−'}
          </div>
        </div>
        {current?.item.summary_polyline && <Track item={current.item} />}
      </div>
      <div className="yr-pb-stats">
        <span>
          {current && time(Math.round(current.seconds / parseInt(distance)))}{' '}
          /km
        </span>
        <span>
          {fr ? 'Records ' : ja ? '更新 ' : '刷新 '}
          <b>{points.filter((p) => p.step > 0 && p.step <= step).length}</b>
          {!fr && t(' 次')}
        </span>
        <span>
          {fr ? 'Gain ' : ja ? '年初比 −' : '较年初快 '}
          <b>
            {current && first.step === 0
              ? time(first.seconds - current.seconds)
              : '—'}
          </b>
        </span>
      </div>
      <div
        className="yr-stairs"
        role="group"
        aria-label={
          distance +
          (fr ? ' · Progression' : ja ? ' 自己ベストの推移' : ' 个人最佳历程')
        }
      >
        <svg
          viewBox={'0 0 ' + points.length * 100 + ' 100'}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {points.slice(1).map((p, i) => (
            <path
              key={p.step}
              d={
                'M' +
                (i * 100 + 50) +
                ' ' +
                y(points[i]) +
                ' H' +
                (i * 100 + 100) +
                ' V' +
                y(p) +
                ' h50'
              }
              data-active={p.step <= step}
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {points.map((p, i) => (
          <button
            key={p.step}
            type="button"
            aria-label={
              distance +
              ' ' +
              (p.step ? date(p.item) : t('年初')) +
              ' ' +
              time(p.seconds)
            }
            aria-pressed={index === i}
            data-future={p.step > step}
            onClick={() => select(p.step)}
          >
            <span
              className="yr-pb-dot"
              data-medal={i === points.length - 1 && p.step <= step}
              style={{ top: y(p) + '%' }}
            >
              {time(p.seconds)}
              {i === points.length - 1 && p.step <= step && (
                <span className="yr-pb-medal" aria-hidden="true">
                  🥇
                </span>
              )}
            </span>
            <span className="yr-pb-date">
              {p.step ? date(p.item) : t('年初')}
            </span>
          </button>
        ))}
      </div>
      <div className="yr-pb-run">
        <span>
          {current && date(current.item) + ' · ' + t(current.item.name)}
        </span>
        <b>
          {lastGain
            ? (fr ? 'Gain ' : ja ? '前回比 −' : '比上次快 ') + time(lastGain)
            : t('原 PB')}
        </b>
      </div>
    </div>
  );
}

export function Best({ r }: { r: Report }) {
  const { t, fr, date, ja } = useReviewText();
  const { series, events } = useMemo(() => progression(r), [r]);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [step, setStep] = useState(reduced ? events.length : 0);
  const [playing, setPlaying] = useState(!reduced);
  useEffect(() => {
    if (!playing || step >= events.length) return;
    const wait = events[step - 1]?.name.includes('万米联合测速')
      ? 1650
      : step === 0
        ? 900
        : 620;
    const timer = window.setTimeout(() => setStep(step + 1), wait);
    return () => window.clearTimeout(timer);
  }, [playing, step, events]);
  const done = step === events.length;
  function select(next: number) {
    setPlaying(false);
    setStep(next);
  }
  const event = events[step - 1];
  const double =
    step > 0 && distances.every((d) => series[d].some((p) => p.step === step));
  const november = double && event?.name.includes('万米联合测速');
  const changed = distances.find((d) => series[d].some((p) => p.step === step));
  return (
    <>
      <div className="yr-pb-title">
        <h2>{t('一秒的事')}</h2>
        {(!done || !reduced) && (
          <button
            type="button"
            onClick={() => {
              if (!done) select(events.length);
              else {
                setStep(0);
                setPlaying(true);
              }
            }}
          >
            {done ? t('↻ 重播') : t('查看年终成绩')}
          </button>
        )}
      </div>
      {distances.map((d) => (
        <RecordStairs
          key={d}
          distance={d}
          points={series[d]}
          step={step}
          select={select}
        />
      ))}
      <div className="yr-pb-quote" aria-live={playing ? 'off' : 'polite'}>
        <p key={step}>
          {done ? (
            <>
              {t('快了一秒，跑进十九分。')}
              <br />
              {t('差了一秒，进步五分钟。')}
            </>
          ) : november ? (
            <>
              {t('11 月 14 日，本来是去测万米的。')}
              <br />
              {t('5K 破二十，10K 破四十。')}
            </>
          ) : double ? (
            <>{t('同一趟节奏跑，刷新了两项 PB。')}</>
          ) : event && changed ? (
            <>
              {ja ? (
                <>
                  {date(event)} · {changed}で今年
                  {
                    series[changed].filter((p) => p.step > 0 && p.step <= step)
                      .length
                  }
                  回目の記録更新。
                </>
              ) : fr ? (
                <>
                  {date(event)} · Record sur {changed}, amélioration n°{' '}
                  {
                    series[changed].filter((p) => p.step > 0 && p.step <= step)
                      .length
                  }
                  .
                </>
              ) : (
                <>
                  {date(event)} · 今年第{' '}
                  {
                    series[changed].filter((p) => p.step > 0 && p.step <= step)
                      .length
                  }{' '}
                  次刷新 {changed} 纪录。
                </>
              )}
            </>
          ) : (
            t('这一年，从去年的最好成绩出发。')
          )}
        </p>
      </div>
    </>
  );
}
