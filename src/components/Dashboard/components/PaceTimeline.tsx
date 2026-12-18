import { TimelineHighlight, type TimeRange } from './TimelineHighlight';
import { useId, useMemo } from 'react';
import {
  useTimelineCursor,
  type TimelineCursorProps,
} from '../hooks/useTimelineCursor';
import { useLocale } from '../hooks/useLocale';
import { vdotPaceBands } from '../utils/vdot';
import {
  HEART_RATE_BANDS,
  PACE_BANDS,
  PAUSED_BAND,
  POWER_COLORS,
  UNKNOWN_BAND,
  type PaceBin,
  binAtTime,
  elapsedLabel,
  heartRateZone,
  paceBand,
  powerZoneIndex,
  type PaceRun,
} from '../utils/paceTimeline';

function heartRateLabel(bpm: number | null) {
  const zone = bpm == null ? null : heartRateZone(bpm);
  return zone == null ? '—' : `${Math.round(bpm!)} bpm (Z${zone})`;
}

function metricValue(bin: PaceBin, run: PaceRun) {
  if (
    bin[2] == null ||
    paceBand(bin, run.metric, run.sport_group) >= PAUSED_BAND
  )
    return null;
  return run.sport_group === 'ride' && (!run.metric || run.metric === 'pace')
    ? 3600 / bin[2]
    : bin[2];
}

// Connect interval midpoints, extending each continuous segment to its edges.
function buildChart(run: PaceRun, inverted: boolean, fiveKSeconds?: number) {
  const running = (run.sport_group ?? 'run') === 'run';
  const zones =
    running && inverted && fiveKSeconds && fiveKSeconds > 0
      ? vdotPaceBands(fiveKSeconds)
      : null;
  const paceBands = zones ?? PACE_BANDS;
  const paceIndex = (seconds: number) =>
    paceBands.findIndex(({ min }) => seconds >= min);
  const values = run.bins.map((bin) => metricValue(bin, run));
  const valid = values.filter((value) => value != null);
  const min = valid.length ? Math.min(...valid) : 0;
  const max = valid.length ? Math.max(...valid) : 0;
  const x = (time: number) => ((time * 1000) / run.elapsed_time).toFixed(2);
  const segments: string[] = [];
  const stops: { offset: number; color: string }[] = [];
  const areas: string[] = [];
  const gaps: { bin: PaceBin; missing: boolean }[] = [];
  let path = '';
  let start = '';
  run.bins.forEach((bin, i) => {
    const [from, to] = bin;
    const value = values[i];
    if (value == null) {
      gaps.push({
        bin,
        missing: paceBand(bin, run.metric, run.sport_group) === UNKNOWN_BAND,
      });
      return;
    }
    if (running || run.metric === 'power' || run.metric === 'heartrate') {
      const color =
        run.metric === 'power'
          ? POWER_COLORS[powerZoneIndex(value)]
          : run.metric === 'heartrate'
            ? HEART_RATE_BANDS[paceBand(bin, run.metric)].color
            : paceBands[paceIndex(value)].color;
      const previous = stops.at(-1)?.color;
      if (color !== previous) {
        // Two stops at the same time keep each interval in its own band.
        const offset = from / run.elapsed_time;
        if (previous) stops.push({ offset, color: previous });
        stops.push({ offset, color });
      }
    }
    const ratio = max === min ? 0.5 : (value - min) / (max - min);
    const y = (4 + 64 * (inverted ? ratio : 1 - ratio)).toFixed(2);
    if (!path) {
      start = x(from);
      path = `M${start},${y}`;
    }
    path += `L${x((from + to) / 2)},${y}`;
    if (values[i + 1] == null || run.bins[i + 1][0] !== to) {
      path += `H${x(to)}`;
      segments.push(path);
      areas.push(`${path}V72H${start}Z`);
      path = '';
    }
  });
  return {
    line: segments.join(''),
    area: areas.join(''),
    gaps,
    min,
    max,
    stops,
    zoneIndex:
      run.metric === 'power' ? powerZoneIndex : zones ? paceIndex : null,
  };
}

export function PaceTimeline({
  run,
  fiveKSeconds,
  elevationValue,
  speedValue,
  heartRateValue,
  showReadout = true,
  showAxis = true,
  highlight,
  ...controlled
}: {
  run: PaceRun;
  fiveKSeconds?: number;
  highlight?: TimeRange;
  elevationValue?: number | null;
  speedValue?: number | null;
  heartRateValue?: number | null;
  showReadout?: boolean;
  showAxis?: boolean;
} & TimelineCursorProps) {
  const { locale } = useLocale();
  const zh = locale === 'zh';
  const pattern = useId().replace(/:/g, '');
  const lineGradient = `${pattern}-${run.metric ?? 'pace'}`;
  const { cursor, ...interaction } = useTimelineCursor(
    run.elapsed_time,
    controlled
  );
  const selected = cursor == null ? undefined : binAtTime(run.bins, cursor);
  const power = run.metric === 'power';
  const heartRate = run.metric === 'heartrate';
  const speed = run.sport_group === 'ride' && !power && !heartRate;
  const pace = !heartRate && !power && !speed;
  const chart = useMemo(
    () => buildChart(run, pace, fiveKSeconds),
    [run, pace, fiveKSeconds]
  );
  const color = heartRate
    ? '#e85570'
    : power
      ? '#a178eb'
      : speed
        ? '#0ca995'
        : '#438df5';
  const format = (value: number) =>
    pace
      ? elapsedLabel(value)
      : speed
        ? value.toFixed(1)
        : String(Math.round(value));
  const metricLabel = heartRate
    ? zh
      ? '心率 · bpm'
      : 'Heart rate · bpm'
    : power
      ? run.device_watts === false
        ? zh
          ? '估算功率 · W'
          : 'Estimated power · W'
        : zh
          ? '功率 · W'
          : 'Power · W'
      : speed
        ? zh
          ? '速度 · km/h'
          : 'Speed · km/h'
        : zh
          ? '配速 · min/km'
          : 'Pace · min/km';
  const value = selected && metricValue(selected, run);
  const zone =
    value != null && chart.zoneIndex ? ` (Z${chart.zoneIndex(value) + 1})` : '';
  const unit = power ? 'W' : speed ? 'km/h' : '/km';
  const selectedText = selected
    ? [
        elapsedLabel(cursor!),
        value == null
          ? '—'
          : heartRate
            ? heartRateLabel(value)
            : `${format(value)} ${unit}${zone}`,
        speedValue === undefined
          ? null
          : `${speedValue == null ? '—' : speedValue.toFixed(1)} km/h`,
        heartRateValue === undefined ? null : heartRateLabel(heartRateValue),
        elevationValue === undefined
          ? null
          : elevationValue == null
            ? '—'
            : `${Math.round(elevationValue)} m`,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  if (!run.bins.length || run.elapsed_time <= 0)
    return (
      <p className="py-3 text-sm text-[var(--color-muted)]">
        {zh
          ? '这次活动没有可用的时间序列。'
          : 'No stream is available for this activity.'}
      </p>
    );

  return (
    <div className="min-w-0" data-pace-activity={run.id}>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px] text-[var(--color-muted)]">
        <span className="inline-flex items-center gap-2">
          {!chart.stops.length && (
            <span
              className="h-0.5 w-3 rounded"
              style={{ backgroundColor: color }}
            />
          )}
          {metricLabel}
          {!pace && chart.line && (
            <span className="font-mono">
              {format(chart.min)}
              {chart.min !== chart.max && `–${format(chart.max)}`}
            </span>
          )}
        </span>
        {showReadout && <span aria-live="polite">{selectedText}</span>}
      </div>
      <svg
        viewBox="0 0 1000 72"
        preserveAspectRatio="none"
        className="block h-[72px] w-full cursor-crosshair rounded-sm"
        style={{ touchAction: 'pan-y' }}
        role="slider"
        aria-label={
          zh
            ? `${metricLabel}随时间变化的折线图`
            : `${metricLabel} over elapsed time`
        }
        aria-valuemin={0}
        aria-valuemax={run.elapsed_time}
        aria-valuenow={Math.round(cursor ?? 0)}
        aria-valuetext={selected ? selectedText : elapsedLabel(0)}
        tabIndex={0}
        {...interaction}
      >
        <defs>
          {chart.stops.length > 0 && (
            <linearGradient
              id={lineGradient}
              gradientUnits="userSpaceOnUse"
              x2="1000"
            >
              {chart.stops.map(({ offset, color }) => (
                <stop
                  key={`${offset}-${color}`}
                  offset={offset}
                  stopColor={color}
                />
              ))}
            </linearGradient>
          )}
          <linearGradient id={pattern} x2="0" y2="1">
            <stop stopColor={color} stopOpacity="0.23" />
            <stop offset="1" stopColor={color} stopOpacity="0.02" />
          </linearGradient>
          <pattern
            id={`${pattern}-gap`}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
          >
            <path d="M0 8L8 0" stroke="currentColor" strokeOpacity="0.15" />
          </pattern>
        </defs>
        <path
          d="M0 4H1000 M0 36H1000 M0 68H1000"
          stroke="currentColor"
          strokeOpacity="0.12"
          strokeDasharray="4 4"
        />
        {chart.gaps.map(({ bin, missing }) => (
          <rect
            key={bin[0]}
            x={(bin[0] * 1000) / run.elapsed_time}
            width={((bin[1] - bin[0]) * 1000) / run.elapsed_time}
            height="72"
            fill={missing ? `url(#${pattern}-gap)` : '#8882'}
          >
            <title>
              {missing
                ? zh
                  ? '数据缺失'
                  : 'Missing data'
                : zh
                  ? '暂停／静止'
                  : 'Paused / stationary'}
            </title>
          </rect>
        ))}
        <path d={chart.area} fill={`url(#${pattern})`} />
        <path
          d={chart.line}
          fill="none"
          stroke={chart.stops.length ? `url(#${lineGradient})` : color}
          strokeWidth="1.6"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        <TimelineHighlight range={highlight} duration={run.elapsed_time} />
        {cursor != null && (
          <line
            x1={(cursor / run.elapsed_time) * 1000}
            x2={(cursor / run.elapsed_time) * 1000}
            y1="0"
            y2="72"
            stroke="var(--color-text)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      {showAxis && (
        <div className="mt-1 flex justify-between font-mono text-[10px] text-[var(--color-muted)]">
          {[0, 0.25, 0.5, 0.75, 1].map((fraction) => (
            <span key={fraction}>
              {elapsedLabel(run.elapsed_time * fraction)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
