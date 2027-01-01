import { useReviewText } from './language';
import { useState, type CSSProperties } from 'react';
import { isTrailRunning } from '../Dashboard/utils/activityTypes';
import { climb, type Report } from './review';
import peaks from './peaks.json';
import './elevation.css';

function outline(profile: number[], height: number) {
  const low = Math.min(...profile);
  const range = Math.max(1, Math.max(...profile) - low);
  return profile
    .map((value, i) => {
      const x = (100 * i) / (profile.length - 1);
      const y = 98 - (height * (value - low)) / range;
      return x.toFixed(2) + ',' + y.toFixed(2);
    })
    .join(' ');
}

export function Elevation({ r }: { r: Report }) {
  const { fixed, t, fr, date, fmt, ja } = useReviewText();
  const [choice, choose] = useState<number>();
  const groups = [
    { name: t('骑行'), color: '#74b3ff', items: r.rides },
    { name: t('徒步'), color: '#66e9b7', items: r.hikes },
    { name: t('跑步'), color: '#ff9857', items: r.road },
    {
      name: t('越野跑'),
      color: '#c09aff',
      items: r.runs.filter((i) => isTrailRunning(i.type)),
    },
  ];
  const outings = peaks.flatMap(({ id, profile }) => {
    const item = r.items.find((i) => i.run_id === id);
    if (!item) return [];
    const group = groups.find((g) => g.items.includes(item));
    if (!group) return [];
    return [{ item, profile, group, gain: item.elevation_gain || 0 }];
  });
  const max = Math.max(1, ...outings.map((o) => o.gain));
  const selected =
    outings.find((o) => o.item.run_id === choice) ??
    outings.find((o) => o.gain === max) ??
    outings[0];

  return (
    <>
      <div className="yr-ascent">
        <div>
          <h2>{t('一路向上')}</h2>
          <div className="yr-big">
            {fmt(r.climb)} <i>m</i>
          </div>
          <p>{t('全年累计爬升')}</p>
        </div>
        <div className="yr-ascent-summary">
          {groups.map(({ name, color, items }) => (
            <div key={t(name)}>
              <span>
                <i style={{ background: color }} />
                {name}
              </span>
              <b style={{ color }}>{fmt(climb(items))} m</b>
            </div>
          ))}
        </div>
      </div>
      {selected && (
        <>
          <div className="yr-range">
            <div className="yr-range-caption">
              <span>{t('每月一座山 · 峰高代表单次爬升')}</span>
              <span>{t('点选山峰查看海拔')}</span>
            </div>
            <div className="yr-ridges">
              {outings.map(({ item, profile, group, gain }, index) => {
                const active = selected.item === item;
                const height = (86 * gain) / max;
                const id = 'ridge-' + item.run_id;
                const points = outline(profile, height);
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    aria-label={
                      date(item) +
                      ' ' +
                      t(item.name) +
                      (fr ? ', D+ ' : ja ? '、獲得標高 ' : '，爬升 ') +
                      fmt(gain) +
                      (fr || ja ? ' m' : ' 米')
                    }
                    onClick={() => choose(item.run_id)}
                    style={
                      {
                        '--ridge': group.color,
                        '--delay': index * 55 + 'ms',
                      } as CSSProperties
                    }
                  >
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                          <stop stopColor="currentColor" stopOpacity=".8" />
                          <stop
                            offset="1"
                            stopColor="currentColor"
                            stopOpacity=".09"
                          />
                        </linearGradient>
                      </defs>
                      <polygon
                        points={'0,100 ' + points + ' 100,100'}
                        fill={'url(#' + id + ')'}
                      />
                      <polyline
                        points={points}
                        stroke="currentColor"
                        fill="none"
                        vectorEffect="non-scaling-stroke"
                        strokeWidth="1.5"
                      />
                    </svg>
                    <span>{item.start_date_local.slice(5, 7)}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div
            className="yr-peak"
            aria-live="polite"
            style={{ '--accent': selected.group.color } as CSSProperties}
          >
            <div>
              <small>
                {date(selected.item)} / {t(selected.group.name)}
              </small>
              <h3>{t(selected.item.name)}</h3>
              <p>
                {fixed(selected.item.distance / 1000)} km&emsp;
                {t('累计爬升')} <b>{fmt(selected.gain)} m</b>
              </p>
            </div>
            <div className="yr-section-profile">
              <svg
                key={selected.item.run_id}
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <polygon
                  points={'0,100 ' + outline(selected.profile, 91) + ' 100,100'}
                  fill="currentColor"
                  opacity=".13"
                />
                <polyline
                  points={outline(selected.profile, 91)}
                  fill="none"
                  stroke="currentColor"
                  vectorEffect="non-scaling-stroke"
                  strokeWidth="1.6"
                />
              </svg>
              <div>
                {t('海拔')}
                <br />
                {fmt(Math.min(...selected.profile))} –{' '}
                {fmt(Math.max(...selected.profile))} m
              </div>
            </div>
          </div>
        </>
      )}
      <p className="yr-ascent-line">
        {t('有些山，骑上去。')}
        <br />
        {t('有些山，跑上去。')}
        <br />
        {t('还有一些，慢慢走上去。')}
      </p>
    </>
  );
}
