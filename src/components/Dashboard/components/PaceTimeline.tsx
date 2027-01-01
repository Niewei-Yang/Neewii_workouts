import { localize } from '@/components/Dashboard/i18n';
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
  POWER_BANDS,
  UNKNOWN_BAND,
  type PaceBin,
  binIndexAtTime,
  elapsedLabel,
  heartRateZone,
  paceBand,
  zoneGradientStops,
  powerZoneIndex,
  rollingPowerAt,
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

// Trailing averages belong at interval ends. Other metrics use midpoints.
function buildChart(run: PaceRun, inverted: boolean, fiveKSeconds?: number) {
  const power = run.metric === 'power';
  const runningPace = inverted && (run.sport_group ?? 'run') === 'run';
  const zones =
    runningPace && fiveKSeconds && fiveKSeconds > 0
      ? vdotPaceBands(fiveKSeconds)
      : null;
  const paceBands = zones ?? PACE_BANDS;
  const paceIndex = (seconds: number) =>
    paceBands.findIndex(({ min }) => seconds >= min);
  const values = run.bins.map((bin, i) =>
    power ? rollingPowerAt(run.bins, i, bin[1]) : metricValue(bin, run)
  );
  const valid = values.filter((value) => value != null);
  const min = valid.length ? Math.min(...valid) : 0;
  const max = valid.length ? Math.max(...valid) : 0;
  const heightAt = (value: number) => {
    if (power) return value / (max || 1);
    if (max === min) return 0.5;
    // Plot speed so a slow walking interval cannot flatten the running
    // sections. Zone thresholds and cursor values stay in seconds per km.
    if (runningPace) return (1 / value - 1 / max) / (1 / min - 1 / max);
    return inverted ? (max - value) / (max - min) : (value - min) / (max - min);
  };
  const stops = [];
  if (valid.length) {
    if (power) {
      stops.push(
        ...zoneGradientStops(POWER_BANDS, 0, powerZoneIndex(max), heightAt)
      );
    } else if (run.metric === 'heartrate') {
      stops.push(
        ...zoneGradientStops(
          HEART_RATE_BANDS,
          heartRateZone(min)! - 1,
          heartRateZone(max)! - 1,
          heightAt
        )
      );
    } else if (runningPace) {
      stops.push(
        ...zoneGradientStops(
          paceBands,
          paceIndex(max),
          paceIndex(min),
          heightAt,
          true
        )
      );
    }
  }
  const x = (time: number) => ((time * 1000) / run.elapsed_time).toFixed(2);
  const segments: string[] = [];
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
    const y = (68 - 64 * heightAt(value)).toFixed(2);
    if (!path) {
      start = x(from);
      path = `M${start},${y}`;
    }
    path += `L${x(power ? to : (from + to) / 2)},${y}`;
    if (values[i + 1] == null || run.bins[i + 1][0] !== to) {
      if (!power) path += `H${x(to)}`;
      segments.push(path);
      areas.push(`${path}V${stops.length ? 68 : 72}H${start}Z`);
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
    zoneIndex: power ? powerZoneIndex : zones ? paceIndex : null,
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
  const selectedIndex = cursor == null ? -1 : binIndexAtTime(run.bins, cursor);
  const selected = run.bins[selectedIndex];
  const power = run.metric === 'power';
  const heartRate = run.metric === 'heartrate';
  const speed = run.sport_group === 'ride' && !power && !heartRate;
  const pace = !heartRate && !power && !speed;
  const chart = useMemo(
    () => buildChart(run, pace, fiveKSeconds),
    [run, pace, fiveKSeconds]
  );
  const zoned = chart.stops.length > 0;
  const color = heartRate ? '#e85570' : speed ? '#0ca995' : '#438df5';
  const format = (value: number) =>
    pace
      ? elapsedLabel(value)
      : speed
        ? value.toFixed(1)
        : String(Math.round(value));
  const metricLabel = heartRate
    ? localize(
        locale,
        '心率 · bpm',
        'Heart rate · bpm',
        'Fréquence cardiaque · bpm',
        '心拍数 · bpm'
      )
    : power
      ? run.device_watts === false
        ? localize(
            locale,
            '30s 平均估算功率 · W',
            '30s average estimated power · W',
            'Puissance estimée sur 30 s · W',
            '30秒平均推定パワー · W'
          )
        : localize(
            locale,
            '30s 平均功率 · W',
            '30s average power · W',
            'Puissance moyenne sur 30 s · W',
            '30秒平均パワー · W'
          )
      : speed
        ? localize(
            locale,
            '速度 · km/h',
            'Speed · km/h',
            'Vitesse · km/h',
            '速度 · km/h'
          )
        : localize(
            locale,
            '配速 · min/km',
            'Pace · min/km',
            'Allure · min/km',
            'ペース · 分/km'
          );
  const value =
    selected &&
    (power
      ? rollingPowerAt(run.bins, selectedIndex, cursor!)
      : metricValue(selected, run));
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
        {localize(
          locale,
          '这次活动没有可用的时间序列。',
          'No stream is available for this activity.',
          'Pas de données temporelles pour cette activité.',
          '時系列データがありません。'
        )}
      </p>
    );

  return (
    <div className="min-w-0" data-pace-activity={run.id}>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px] text-[var(--color-muted)]">
        <span className="inline-flex items-center gap-2">
          {!zoned && (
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
          locale === 'fr'
            ? metricLabel + ' au fil du temps'
            : locale === 'ja'
              ? metricLabel + 'の推移'
              : zh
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
          {zoned ? (
            <linearGradient
              id={lineGradient}
              gradientUnits="userSpaceOnUse"
              x2="0"
              y1="68"
              y2="4"
            >
              {chart.stops.map(({ offset, color }) => (
                <stop
                  key={`${offset}-${color}`}
                  offset={offset}
                  stopColor={color}
                />
              ))}
            </linearGradient>
          ) : (
            <linearGradient id={pattern} x2="0" y2="1">
              <stop stopColor={color} stopOpacity="0.23" />
              <stop offset="1" stopColor={color} stopOpacity="0.02" />
            </linearGradient>
          )}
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
          strokeOpacity={zoned ? 0.06 : 0.12}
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
                ? localize(
                    locale,
                    '数据缺失',
                    'Missing data',
                    'Données manquantes',
                    '欠損値'
                  )
                : localize(
                    locale,
                    '暂停／静止',
                    'Paused / stationary',
                    'Pause / arrêt',
                    '停止中'
                  )}
            </title>
          </rect>
        ))}
        <path
          d={chart.area}
          fill={`url(#${zoned ? lineGradient : pattern})`}
          fillOpacity={zoned ? 0.48 : 1}
        />
        <path
          d={chart.line}
          fill="none"
          stroke={zoned ? `url(#${lineGradient})` : color}
          className={zoned ? 'zone-line' : undefined}
          strokeWidth={zoned ? 1.2 : 1.6}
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
