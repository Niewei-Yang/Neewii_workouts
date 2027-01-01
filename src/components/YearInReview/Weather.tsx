import { useReviewText, monthName } from './language';
import { useState } from 'react';
import type { Activity } from '@/utils/utils';
import { type Report } from './review';
import { Track } from './Track';
import './weather.css';

const memories = [
  '一月最冷的那晚，骑了八分钟，差点碰到零下十度。',
  '玖曜里散步还在零下，翠屏骑车已是二十多度。',
  '京西的山里才 2℃，十天后校园里就有了 24℃。',
  '四月最冷的那趟，还是为了一个肉夹馍。',
  '百里画廊的「小圈」，一趟就跨了 16.9℃。',
  '六月最凉快的一段路，只有六百米。',
  '傍晚去环水库，骑完全程也没等到 30℃ 以下。',
  '午后跑了三公里，气温比月底骑大棒骨还高。',
  '九月最热的那天，骑出了全年最远的 248 公里。',
  '快到晚上十点，3.7℃，出门去找卤力鸭。',
  '骑了 172 公里，最高才 3.7℃。难怪叫「大冻骨」。',
  '十二月最冷的那天，在山里走了十一公里。',
];
const labels = ['最热的五分钟', '又是九点四十一', '热傻了与大冻骨'];
const clock = (i: Activity) => i.start_date_local.slice(11, 16);
const monthOf = (i: Activity) => Number(i.start_date_local.slice(5, 7)) - 1;

function useWeatherText() {
  const language = useReviewText();
  return {
    ...language,
    degrees: (n: number) => language.fixed(n).replace('-', '−') + '℃',
  };
}

function monthlyRange(items: Activity[], month: number) {
  const records = items.filter(
    (i) =>
      monthOf(i) === month &&
      i.temperature_min != null &&
      i.temperature_max != null
  );
  if (!records.length) return null;
  const cold = records.reduce((a, b) =>
    a.temperature_min! <= b.temperature_min! ? a : b
  );
  const hot = records.reduce((a, b) =>
    a.temperature_max! >= b.temperature_max! ? a : b
  );
  return { cold, hot, low: cold.temperature_min!, high: hot.temperature_max! };
}

function MonthWeather({
  r,
  month,
  select,
  low,
  high,
}: {
  r: Report;
  month: number;
  select: (month: number) => void;
  low: number;
  high: number;
}) {
  const { fixed, t, fr, date, degrees, ja } = useWeatherText();
  const ranges = memories.map((_, i) => monthlyRange(r.items, i));
  const current = ranges[month];
  const position = (value: number) =>
    ((value - low) / Math.max(1, high - low)) * 100;
  return (
    <div className="yr-climate">
      <div className="yr-climate-label">
        <strong>{t('每月运动气温')}</strong>
        <span>{t('点选月份 · ℃')}</span>
      </div>
      <div
        className="yr-weather-bars"
        role="group"
        aria-label={t('查看各月运动气温')}
      >
        <div className="yr-zero" style={{ bottom: position(0) + '%' }}>
          0°
        </div>
        {ranges.map((range, i) => (
          <button
            key={i}
            type="button"
            disabled={!range}
            onClick={() => select(i)}
            aria-pressed={i === month}
            aria-label={
              fr
                ? monthName(i) +
                  (range
                    ? ', ' + degrees(range.low) + ' à ' + degrees(range.high)
                    : ', aucune donnée')
                : i +
                  1 +
                  ' 月' +
                  (range
                    ? '，' +
                      degrees(range.low) +
                      (ja ? '〜' : ' 至 ') +
                      degrees(range.high)
                    : ja
                      ? '、データなし'
                      : '，无数据')
            }
          >
            {range && (
              <i
                style={{
                  clipPath:
                    'inset(' +
                    (100 - position(range.high)) +
                    '% 0 ' +
                    position(range.low) +
                    '% round 10px)',
                }}
              />
            )}
            <span>{i + 1}</span>
          </button>
        ))}
      </div>
      {current && (
        <div className="yr-weather-readout" aria-live="polite">
          {[current.cold, current.hot].map((item, i) => (
            <div className="yr-weather-row" key={i}>
              <time>{date(item)}</time>
              <span>{t(item.name)}</span>
              <small>{fixed(item.distance / 1000) + ' km'}</small>
              <b className={i ? 'yr-hot' : 'yr-cold'}>
                {degrees(i ? current.high : current.low)}
              </b>
            </div>
          ))}
          <p key={month}>{t(memories[month])}</p>
        </div>
      )}
    </div>
  );
}

function WeatherStories({
  r,
  story,
  choose,
}: {
  r: Report;
  story: number;
  choose: (index: number) => void;
}) {
  const { fixed, t, fr, date, degrees, ja } = useWeatherText();
  const summer = r.rides.find((i) => i.name.includes('热傻了'));
  const winter = r.rides.find((i) => i.name.includes('大冻骨'));
  const snow = r.hikes.find((i) => i.name.includes('雪中香山'));
  const pair = story === 1 ? [snow, r.cold[0]] : [summer, winter];
  const hot = [...r.hot].sort((a, b) =>
    a.start_date_local.localeCompare(b.start_date_local)
  );
  return (
    <div className="yr-weather-stories">
      <div className="yr-weather-tabs" role="group" aria-label={t('冷暖故事')}>
        {labels.map((label, i) => (
          <button
            type="button"
            key={t(label)}
            aria-pressed={story === i}
            onClick={() => choose(i)}
          >
            {t(label)}
          </button>
        ))}
      </div>
      <div key={story} className="yr-weather-story" aria-live="polite">
        {story === 0 ? (
          <>
            <div className="yr-heat-day">
              {hot.map((item, i) => (
                <div
                  className="yr-weather-row"
                  key={item.run_id}
                  style={{ animationDelay: i * 0.28 + 's' }}
                >
                  <time>{clock(item)}</time>
                  <span>{t(item.name)}</span>
                  <small>{fixed(item.distance / 1000) + ' km'}</small>
                  <b className={item === r.hot[0] ? 'yr-hot' : ''}>
                    {degrees(item.temperature_max!)}
                  </b>
                </div>
              ))}
            </div>
            <p>
              {t('6 月 27 日，全年高温前三都在这一天。')}
              <br />
              {t('骑了 134 公里的「热傻了」，只排第三。')}
              <br />
              {ja ? (
                <>
                  1位は地下鉄の駅までの<b>5分間</b>。
                </>
              ) : fr ? (
                <>
                  En tête, <b>cinq minutes</b> jusqu’au métro.
                </>
              ) : (
                <>
                  第一名，是去地铁站的<b>五分钟</b>。
                </>
              )}
            </p>
          </>
        ) : (
          <>
            <div className="yr-weather-pair">
              {pair.map(
                (item, i) =>
                  item && (
                    <div
                      key={item.run_id}
                      className={story === 2 && !i ? 'yr-hot' : 'yr-cold'}
                    >
                      <div>
                        {date(item)} ·{' '}
                        {story === 1
                          ? item.start_date_local.slice(11, 19)
                          : clock(item)}
                      </div>
                      <Track item={item} />
                      <strong>{t(item.name)}</strong>
                      <div>
                        {fixed(item.distance / 1000) + ' km'} ·{' '}
                        {degrees(
                          story === 2 && !i
                            ? item.temperature_max!
                            : item.temperature_min!
                        )}
                      </div>
                    </div>
                  )
              )}
            </div>
            {story === 1 ? (
              <p>
                {t('一月走进香山的雪里，十二月又进了山。')}
                <br />
                {ja ? (
                  <>
                    どちらも土曜日。出発時刻の差は<b>32秒</b>。
                  </>
                ) : fr ? (
                  <>
                    Deux samedis, à <b>32 secondes</b> près.
                  </>
                ) : (
                  <>
                    两个周六，出发时刻只差<b> 32 秒</b>。
                  </>
                )}
              </p>
            ) : (
              <p>
                {t('六月「热傻了」，十一月「大冻骨」。')}
                <br />
                {ja ? (
                  <>
                    出発時刻は7分違い。寒い日のほうが<b>38 km</b>長く走った。
                  </>
                ) : fr ? (
                  <>
                    Départs à 7 min près. <b>38 km</b> de plus dans le froid.
                  </>
                ) : (
                  <>
                    出发时间只差七分钟，冷的那趟多骑了<b> 38 公里</b>。
                  </>
                )}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function Weather({ r }: { r: Report }) {
  const { t, fr, date, degrees, ja } = useWeatherText();
  const hot = r.hot[0],
    cold = r.cold[0];
  const high = hot.temperature_max!,
    low = cold.temperature_min!;
  const [month, select] = useState(monthOf(hot));
  const [story, choose] = useState(0);
  const weeks =
    Math.abs(
      r.dates.indexOf(hot.start_date_local.slice(0, 10)) -
        r.dates.indexOf(cold.start_date_local.slice(0, 10))
    ) / 7;
  return (
    <>
      <div className="yr-weather-title">
        <h2>{t('冷暖之间')}</h2>
        <p>
          {ja ? (
            <>
              <b>{weeks}週間</b>離れた二つの土曜日。
            </>
          ) : fr ? (
            <>
              Deux samedis à <b>{weeks} semaines</b> d’écart.
            </>
          ) : (
            <>
              两个星期六，相隔 <b>{weeks} 个星期</b>。
            </>
          )}
        </p>
      </div>
      <div
        className="yr-thermometer"
        style={{
          transformOrigin: (-low / (high - low || 1)) * 100 + '% center',
        }}
      >
        <button
          type="button"
          className="yr-cold"
          onClick={() => {
            select(monthOf(cold));
            choose(1);
          }}
        >
          {degrees(low)}
          <span>
            {date(cold)} · {fr ? 'Min.' : ja ? '最低気温' : '最低温'}
          </span>
        </button>
        <div>
          <strong>{degrees(high - low)}</strong>
          <span>{t('全年运动温差')}</span>
        </div>
        <button
          type="button"
          className="yr-hot"
          onClick={() => {
            select(monthOf(hot));
            choose(0);
          }}
        >
          {degrees(high)}
          <span>
            {date(hot)} · {fr ? 'Max.' : ja ? '最高気温' : '最高温'}
          </span>
        </button>
      </div>
      <MonthWeather r={r} month={month} select={select} low={low} high={high} />
      <WeatherStories r={r} story={story} choose={choose} />
    </>
  );
}
