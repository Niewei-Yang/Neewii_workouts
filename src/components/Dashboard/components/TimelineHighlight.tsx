import type { Activity } from '../types';

export interface TimeRange {
  start: number;
  end: number;
}

export function splitRange(
  splits: Activity['race_splits'],
  index: number | null
): TimeRange | undefined {
  if (index == null || !splits?.[index]) return;
  const start = splits
    .slice(0, index)
    .reduce((sum, split) => sum + split.elapsed_time, 0);
  return { start, end: start + splits[index].elapsed_time };
}

export function TimelineHighlight({
  range,
  duration,
}: {
  range?: TimeRange;
  duration: number;
}) {
  if (!range || duration <= 0 || range.start >= duration) return null;
  const left = (range.start * 1000) / duration;
  const right = Math.min(1000, (range.end * 1000) / duration);
  return (
    <g pointerEvents="none" aria-hidden="true" color="var(--color-accent)">
      <rect
        x={left}
        width={right - left}
        height="100%"
        fill="currentColor"
        fillOpacity="0.16"
      />
      {[left, right].map((x, index) => (
        <line
          key={index}
          x1={x}
          x2={x}
          y2="100%"
          stroke="currentColor"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </g>
  );
}
