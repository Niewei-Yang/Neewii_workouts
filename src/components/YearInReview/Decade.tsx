import { useEffect, useMemo, useRef, useState } from 'react';
import { trace, type Report } from './review';
import type { Activity } from '@/utils/utils';
import './decade.css';

const numbers = ['1', '636', '800', '1,000'];
const durations = [5000, 5700, 6700, 5100];
const ids = [17012250779, 18848612691, 20045338250, 21294558175];
export function hasDecade(r: Report) {
  return (
    r.year === 2026 && r.decade.every((a, i) => Number(a?.run_id) === ids[i])
  );
}

function Route({
  item,
  number,
  animate,
  compare = false,
}: {
  item: Activity;
  number: string;
  animate: boolean;
  compare?: boolean;
}) {
  const path = useMemo(() => trace(item), [item]);
  const line = useRef<SVGPathElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  useEffect(() => {
    const route = line.current!,
      marker = dot.current!;
    const length = route.getTotalLength();
    let frame = 0;
    const start = performance.now();
    function paint(now: number) {
      const t = animate ? Math.min(1, Math.max(0, (now - start) / 3100)) : 1;
      const point = route.getPointAtLength(t * length);
      route.style.strokeDashoffset = String(1 - t);
      marker.setAttribute('cx', String(point.x));
      marker.setAttribute('cy', String(point.y));
      if (t < 1) frame = requestAnimationFrame(paint);
    }
    paint(start);
    return () => cancelAnimationFrame(frame);
  }, [path, animate]);
  return (
    <figure>
      <svg viewBox="0 0 100 100" role="img" aria-label={item.name + '轨迹'}>
        <path d={path} opacity=".14" />
        <path
          d={path}
          ref={line}
          pathLength="1"
          strokeDasharray="1"
          strokeDashoffset="1"
        />
        <circle
          ref={dot}
          r="2"
          fill="white"
          stroke="currentColor"
          strokeWidth=".7"
        />
      </svg>
      <figcaption>
        第 {number} 条 · {item.name}
        {compare && (
          <span>
            {item.distance < 1000
              ? item.distance + ' m'
              : (item.distance / 1000).toFixed(3) + ' km'}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

function Distance({
  item,
  index,
  reduced,
}: {
  item: Activity;
  index: number;
  reduced: boolean;
}) {
  const [phase, setPhase] = useState(reduced ? 2 : 0);
  const [meters, setMeters] = useState(0);
  const extra = item.distance - 247500;
  useEffect(() => {
    if (index !== 2 || reduced) return;
    const unit = window.setTimeout(() => setPhase(1), 1200);
    let frame = 0;
    const last = window.setTimeout(() => {
      setPhase(2);
      const start = performance.now();
      function count(now: number) {
        const t = Math.min(1, Math.max(0, (now - start) / 1300));
        setMeters(Math.round(extra * (1 - (1 - t) ** 2)));
        if (t < 1) frame = requestAnimationFrame(count);
      }
      frame = requestAnimationFrame(count);
    }, 2450);
    return () => {
      clearTimeout(unit);
      clearTimeout(last);
      cancelAnimationFrame(frame);
    };
  }, [index, extra, reduced]);
  const value =
    index === 0
      ? item.distance
      : index === 2
        ? phase < 2
          ? '247.5'
          : ((247500 + (reduced ? extra : meters)) / 1000).toFixed(3)
        : (item.distance / 1000).toFixed(2);
  return (
    <div className="yr-ten-distance">
      {value}{' '}
      <span key={phase === 0 ? 'm' : 'km'}>
        {index === 0 || (index === 2 && !phase) ? '米' : '公里'}
      </span>
    </div>
  );
}

export function Decade({ r }: { r: Report }) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [index, setIndex] = useState(reduced ? 3 : 0);
  const [playing, setPlaying] = useState(!reduced);
  const [replay, setReplay] = useState(0);
  const item = r.decade[index];
  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => {
      if (index === 3) setPlaying(false);
      else setIndex(index + 1);
    }, durations[index]);
    return () => clearTimeout(id);
  }, [playing, index, replay]);
  function select(i: number, auto = false) {
    setIndex(i);
    setReplay((v) => v + 1);
    setPlaying(auto);
  }
  return (
    <div className="yr-ten">
      <div className="yr-ten-top">
        <h2>后来，又是一个午后。</h2>
        {!reduced && (
          <button
            type="button"
            onClick={() => (playing ? setPlaying(false) : select(0, true))}
          >
            {playing ? '停止连播' : '↻ 重播'}
          </button>
        )}
      </div>
      <div className="yr-ten-line" role="group" aria-label="十年时间轴">
        {r.decade.map((a, i) => (
          <button
            type="button"
            key={a.run_id}
            aria-pressed={index === i}
            onClick={() => select(i)}
          >
            <time>{a.start_date_local.slice(0, 10).replaceAll('-', '.')}</time>
            <span>第 {numbers[i]} 条</span>
          </button>
        ))}
      </div>
      <div
        className="yr-ten-scene"
        key={index + '-' + replay}
        data-last={index === 3}
      >
        <div className="yr-ten-routes">
          {index === 3 && (
            <Route item={r.first} number="1" animate={false} compare />
          )}
          <Route
            item={item}
            number={numbers[index]}
            animate={!reduced}
            compare={index === 3}
          />
        </div>
        <div className="yr-ten-copy">
          <div className="yr-ten-place">
            {index === 0 ? '四川 · 宜宾' : '北京 · 沙河'}&emsp;
            {item.start_date_local.slice(11, 19)}
          </div>
          {index !== 3 && (
            <Distance item={item} index={index} reduced={reduced} />
          )}
          {index === 0 && (
            <p>
              那天下午，我只跑了 <b>100 秒</b>。<br />
              还不知道，这件事会记上十年。
            </p>
          )}
          {index === 1 && (
            <p>
              整整十年后的同一天。
              <br />
              比当年早出门了 <b>16 分钟</b>。<br />
              这一次，骑向长陵。
            </p>
          )}
          {index === 2 && (
            <p>
              当年那段路，跑上 <b>1,000 遍</b>。<br />
              离这一次的终点，还差 <b className="yr-ten-extra">97 米</b>。
            </p>
          )}
          {index === 3 && (
            <strong>
              第一条，午后跑步。
              <br />
              <span>第一千条，也是。</span>
            </strong>
          )}
        </div>
      </div>
    </div>
  );
}
