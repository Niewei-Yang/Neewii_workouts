import { localize, decimal } from '@/components/Dashboard/i18n';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { exportCard } from '../utils/exportCard';
import { RouteMap } from './RouteMap';
import * as polyline from '@mapbox/polyline';
import type { Activity } from '../types';
import {
  getAvailableYears,
  formatDistance,
  parseMovingTime,
  formatPace,
} from '../hooks/useActivities';
import { useLocale } from '../hooks/useLocale';
import { isRunning } from '../utils/activityTypes';
import {
  isTrackWallActivity,
  TRACK_WALL_COLORS,
  trackWallType,
} from '../utils/trackWall';

type SportType = keyof typeof TRACK_WALL_COLORS;

interface TracksPageProps {
  activities: Activity[];
  filter: string;
  dark?: boolean;
  onBack: () => void;
  onSelectActivity?: (a: Activity | null) => void;
  selectedActivity?: Activity | null;
}

function renderTrackSVG(summaryPolyline: string, size = 80): string {
  try {
    const coords = polyline.decode(summaryPolyline);
    if (coords.length < 2) return '';
    const lats = coords.map((c) => c[0]);
    const lngs = coords.map((c) => c[1]);
    const minLat = Math.min(...lats),
      maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs),
      maxLng = Math.max(...lngs);
    const latRange = maxLat - minLat || 0.001;
    const lngRange = maxLng - minLng || 0.001;
    const scale = Math.min((size - 8) / lngRange, (size - 8) / latRange);
    const offsetX = (size - lngRange * scale) / 2;
    const offsetY = (size - latRange * scale) / 2;
    return coords
      .map(([lat, lng]) => {
        const x = (lng - minLng) * scale + offsetX;
        const y = size - ((lat - minLat) * scale + offsetY);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  } catch {
    return '';
  }
}

const TrackThumb = memo(function TrackThumb({
  activity,
  color,
  selected,
  onClick,
}: {
  activity: Activity;
  color: string;
  selected: boolean;
  onClick: (activity: Activity) => void;
}) {
  const size = 80;
  const { locale } = useLocale();
  const points = useMemo(
    () =>
      activity.summary_polyline
        ? renderTrackSVG(activity.summary_polyline, size)
        : '',
    [activity.summary_polyline]
  );
  if (!points) return null;
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`${activity.start_date_local.slice(0, 16)} · ${activity.name} · ${decimal(locale, activity.distance / 1000)} km`}
      className={`track-thumb group relative cursor-pointer rounded transition-all ${selected ? 'ring-2 ring-[var(--color-accent)] ring-offset-1 ring-offset-[var(--color-bg)]' : ''}`}
      onClick={() => onClick(activity)}
      title={`${activity.name} — ${decimal(locale, activity.distance / 1000)} km`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className={`transition-opacity ${selected ? 'opacity-100' : 'opacity-60 group-hover:opacity-100'}`}
      >
        <polyline
          points={points}
          fill="none"
          stroke={color}
          strokeWidth={selected ? '2' : '1.5'}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
});

function getColor(a: Activity): string {
  return TRACK_WALL_COLORS[trackWallType(a.type)];
}

export function TracksPage({
  activities,
  onBack,
  dark,
  onSelectActivity,
  selectedActivity: initialSelectedActivity = null,
}: TracksPageProps) {
  const { locale } = useLocale();
  const wallActivities = useMemo(
    () => activities.filter(isTrackWallActivity),
    [activities]
  );
  const allYears = useMemo(
    () => getAvailableYears(wallActivities),
    [wallActivities]
  );
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [sportFilter, setSportFilter] = useState<SportType | null>(null);
  const [selectedActivity, setSelectedActivity] = useState<Activity | null>(
    initialSelectedActivity
  );
  useEffect(
    () => setSelectedActivity(initialSelectedActivity),
    [initialSelectedActivity]
  );
  const [sortBy, setSortBy] = useState<'date' | 'distance'>('date');

  // Export
  const captureRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState('');
  const [exportUrl, setExportUrl] = useState('');
  const previewRef = useRef<HTMLDivElement>(null);

  // Year pagination
  const MAX_YEARS = 10;
  const [yearPage, setYearPage] = useState(0);
  const totalYearPages = Math.ceil(allYears.length / MAX_YEARS);
  const visibleYears = allYears.slice(
    yearPage * MAX_YEARS,
    yearPage * MAX_YEARS + MAX_YEARS
  );

  // Determine which sport types exist
  const hasSport = (t: SportType) =>
    wallActivities.some((a) => trackWallType(a.type) === t);

  // Filtered base (year + sport)
  const base = useMemo(
    () =>
      wallActivities.filter((a) => {
        if (
          selectedYear !== null &&
          new Date(a.start_date_local).getFullYear() !== selectedYear
        )
          return false;
        if (sportFilter !== null && trackWallType(a.type) !== sportFilter)
          return false;
        return true;
      }),
    [wallActivities, selectedYear, sportFilter]
  );

  const withPolyline = base;

  const { totalDist, totalTime, avgPace } = useMemo(() => {
    let totalDist = 0,
      totalTime = 0,
      speed = 0,
      runs = 0;
    for (const activity of base) {
      totalDist += activity.distance;
      totalTime += parseMovingTime(activity.moving_time);
      if (isRunning(activity.type) && activity.average_speed > 0) {
        speed += activity.average_speed;
        runs++;
      }
    }
    return { totalDist, totalTime, avgPace: runs ? speed / runs : 0 };
  }, [base]);

  // Match the classic wall: each activity gets its own cell, newest first.
  const sortedTracks = useMemo(
    () =>
      [...withPolyline].sort((a, b) =>
        sortBy === 'distance'
          ? b.distance - a.distance
          : new Date(b.start_date_local).getTime() -
            new Date(a.start_date_local).getTime()
      ),
    [withPolyline, sortBy]
  );

  const handleSelectTrack = useCallback(
    (a: Activity) => {
      const next = selectedActivity?.run_id === a.run_id ? null : a;
      setSelectedActivity(next);
      onSelectActivity?.(next);
      if (next && window.matchMedia('(max-width: 1023px)').matches) {
        requestAnimationFrame(() =>
          previewRef.current?.scrollIntoView({
            block: 'start',
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)')
              .matches
              ? 'instant'
              : 'smooth',
          })
        );
      }
    },
    [selectedActivity, onSelectActivity]
  );

  const selectedSeconds = selectedActivity
    ? parseMovingTime(selectedActivity.moving_time)
    : 0;
  const selectedIsCycling =
    selectedActivity != null && trackWallType(selectedActivity.type) === 'Ride';
  const selectedDurationLabel = `${Math.floor(selectedSeconds / 3600) ? Math.floor(selectedSeconds / 3600) + 'h ' : ''}${Math.floor((selectedSeconds % 3600) / 60)}m`;

  const allSportTabs: { label: string; value: SportType; color: string }[] = [
    {
      label: localize(locale, '跑步', 'Run', 'Course', 'ラン'),
      value: 'Run',
      color: '#f97316',
    },
    {
      label: localize(locale, '骑行', 'Ride', 'Vélo', '自転車'),
      value: 'Ride',
      color: '#3b82f6',
    },
    {
      label: localize(locale, '越野跑', 'Trail Run', 'Trail', 'トレイルラン'),
      value: 'Trail Run',
      color: TRACK_WALL_COLORS['Trail Run'],
    },
    {
      label: localize(locale, '徒步', 'Hike', 'Randonnée', 'ハイキング'),
      value: 'Hike',
      color: '#22c55e',
    },
    {
      label: localize(locale, '其他', 'Other', 'Autres', 'その他'),
      value: 'Other',
      color: TRACK_WALL_COLORS.Other,
    },
  ];

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-5 sm:px-6 sm:py-6">
      {/* Top bar: back + title */}
      <div className="mb-5 flex items-center gap-4">
        <button
          onClick={onBack}
          className="flex shrink-0 items-center gap-1.5 text-sm text-[var(--color-muted)] transition-colors hover:text-[var(--color-text)]"
        >
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M10 19l-7-7m0 0l7-7m-7 7h18"
            />
          </svg>
          {localize(locale, '返回', 'Back', 'Retour', '戻る')}
        </button>
        <h1 className="shrink-0 text-lg font-bold">
          {localize(
            locale,
            '轨迹墙',
            'Track Wall',
            'Galerie de parcours',
            '軌跡一覧'
          )}
        </h1>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[340px_1fr]">
        {/* Left: stats + map */}
        <div
          ref={previewRef}
          className="flex scroll-mt-28 flex-col gap-4 lg:sticky lg:top-24"
        >
          {/* Activity detail — only when a single track is selected */}
          {selectedActivity && (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] px-4 py-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
                  {localize(
                    locale,
                    '已选记录',
                    'Selected',
                    'Sélection',
                    '選択中'
                  )}
                </p>
                <button
                  aria-label={localize(
                    locale,
                    '清除选中轨迹',
                    'Clear selected track',
                    'Effacer la sélection',
                    '選択を解除'
                  )}
                  onClick={() => {
                    setSelectedActivity(null);
                    onSelectActivity?.(null);
                  }}
                  className="text-[var(--color-muted)] transition-colors hover:text-[var(--color-text)]"
                >
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
              <p className="mb-0.5 truncate text-xs font-semibold">
                {selectedActivity.name}
              </p>
              <p className="mb-2 text-[10px] text-[var(--color-muted)]">
                {new Date(selectedActivity.start_date_local).toLocaleDateString(
                  locale === 'zh' ? 'zh-CN' : locale,
                  { year: 'numeric', month: 'short', day: 'numeric' }
                )}{' '}
                {new Date(selectedActivity.start_date_local).toLocaleTimeString(
                  locale === 'zh' ? 'zh-CN' : locale,
                  { hour: '2-digit', minute: '2-digit' }
                )}
              </p>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <p className="text-[9px] uppercase tracking-wider text-[var(--color-muted)]">
                    {localize(locale, '距离', 'Distance', 'Distance', '距離')}
                  </p>
                  <p className="font-mono text-base font-bold leading-tight">
                    {decimal(locale, selectedActivity.distance / 1000, 2)}{' '}
                    <span className="text-[10px] font-normal text-[var(--color-muted)]">
                      km
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-wider text-[var(--color-muted)]">
                    {localize(locale, '时间', 'Time', 'Temps', '時間')}
                  </p>
                  <p className="font-mono text-base font-bold leading-tight">
                    {selectedDurationLabel}
                  </p>
                </div>
                {selectedActivity.average_speed > 0 && (
                  <div>
                    <p className="text-[9px] uppercase tracking-wider text-[var(--color-muted)]">
                      {selectedIsCycling
                        ? localize(
                            locale,
                            '均速',
                            'Avg Speed',
                            'Vit. moy.',
                            '平均速度'
                          )
                        : localize(locale, '配速', 'Pace', 'Allure', 'ペース')}
                    </p>
                    <p className="font-mono text-base font-bold leading-tight">
                      {selectedIsCycling
                        ? decimal(locale, selectedActivity.average_speed * 3.6)
                        : formatPace(selectedActivity.average_speed)}{' '}
                      <span className="text-[10px] font-normal text-[var(--color-muted)]">
                        {selectedIsCycling ? 'km/h' : '/km'}
                      </span>
                    </p>
                  </div>
                )}
                {selectedActivity.elevation_gain != null &&
                  selectedActivity.elevation_gain > 0 && (
                    <div>
                      <p className="text-[9px] uppercase tracking-wider text-[var(--color-muted)]">
                        {localize(locale, '爬升', 'Elev', 'D+', '獲得標高')}
                      </p>
                      <p className="font-mono text-base font-bold leading-tight">
                        {Math.round(selectedActivity.elevation_gain)}{' '}
                        <span className="text-[10px] font-normal text-[var(--color-muted)]">
                          m
                        </span>
                      </p>
                    </div>
                  )}
                {selectedActivity.average_heartrate != null &&
                  selectedActivity.average_heartrate > 0 && (
                    <div>
                      <p className="text-[9px] uppercase tracking-wider text-[var(--color-muted)]">
                        {localize(locale, '心率', 'HR', 'FC', '心拍数')}
                      </p>
                      <p className="font-mono text-base font-bold leading-tight">
                        {Math.round(selectedActivity.average_heartrate)}{' '}
                        <span className="text-[10px] font-normal text-[var(--color-muted)]">
                          bpm
                        </span>
                      </p>
                    </div>
                  )}
              </div>
            </div>
          )}

          <RouteMap
            activities={withPolyline}
            allActivities={activities}
            selectedActivity={selectedActivity}
            dark={dark}
            onClearSelection={() => {
              setSelectedActivity(null);
              onSelectActivity?.(null);
            }}
          />

          {/* Stats card */}
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4">
            <p className="mb-3 text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
              {selectedYear ??
                localize(locale, '全部', 'Total', 'Tout', 'すべて')}
            </p>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
                  {localize(locale, '活动', 'Activities', 'Activités', '活動')}
                </p>
                <p className="font-mono text-2xl font-bold text-[var(--color-accent)]">
                  {base.length}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
                  {localize(locale, '距离', 'Distance', 'Distance', '距離')}
                </p>
                <p className="font-mono text-2xl font-bold">
                  {formatDistance(totalDist)}{' '}
                  <span className="text-sm font-normal text-[var(--color-muted)]">
                    km
                  </span>
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
                  {localize(locale, '时间', 'Time', 'Temps', '時間')}
                </p>
                <p className="font-mono text-lg font-bold">
                  {Math.floor(totalTime / 3600)}h{' '}
                  {Math.floor((totalTime % 3600) / 60)}m
                </p>
              </div>
              {avgPace > 0 && (
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
                    {localize(
                      locale,
                      '均配速',
                      'Avg Pace',
                      'Allure moy.',
                      '平均ペース'
                    )}
                  </p>
                  <p className="font-mono text-lg font-bold">
                    {formatPace(avgPace)}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: track grid with year filter inside */}
        <div className="min-w-0">
          <div
            ref={captureRef}
            className="rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4"
          >
            {/* Year pills + sport filter */}
            <div className="mb-4 flex flex-wrap items-center gap-1.5 border-b border-[var(--color-border)] pb-3">
              {totalYearPages > 1 && (
                <button
                  aria-label={localize(
                    locale,
                    '较新的年份',
                    'Newer years',
                    'Années suivantes',
                    '新しい年'
                  )}
                  onClick={() => setYearPage((p) => Math.max(0, p - 1))}
                  disabled={yearPage === 0}
                  className="px-1 text-base leading-none text-[var(--color-muted)] transition-colors hover:text-[var(--color-text)] disabled:opacity-30"
                >
                  ‹
                </button>
              )}
              <button
                aria-pressed={selectedYear === null}
                onClick={() => {
                  setExportUrl('');
                  setExportMessage('');
                  setSelectedYear(null);
                  setSelectedActivity(null);
                  onSelectActivity?.(null);
                }}
                className={`rounded-full px-3 py-1 text-xs font-medium ${selectedYear === null ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]' : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'}`}
              >
                {localize(locale, '全部', 'All', 'Tout', 'すべて')}
              </button>
              {visibleYears.map((yr) => (
                <button
                  key={yr}
                  aria-pressed={selectedYear === yr}
                  onClick={() => {
                    setExportUrl('');
                    setExportMessage('');
                    setSelectedYear(yr);
                    setSelectedActivity(null);
                    onSelectActivity?.(null);
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${selectedYear === yr ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]' : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'}`}
                >
                  {yr}
                </button>
              ))}
              {totalYearPages > 1 && (
                <button
                  onClick={() =>
                    setYearPage((p) => Math.min(totalYearPages - 1, p + 1))
                  }
                  aria-label={localize(
                    locale,
                    '较早的年份',
                    'Older years',
                    'Années précédentes',
                    '以前の年'
                  )}
                  disabled={yearPage === totalYearPages - 1}
                  className="px-1 text-base leading-none text-[var(--color-muted)] transition-colors hover:text-[var(--color-text)] disabled:opacity-30"
                >
                  ›
                </button>
              )}
              {/* Sport filter — right side */}
              <div className="ml-auto flex items-center gap-1.5">
                <button
                  aria-pressed={sportFilter === null}
                  onClick={() => {
                    setExportUrl('');
                    setExportMessage('');
                    setSportFilter(null);
                    setSelectedActivity(null);
                    onSelectActivity?.(null);
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${sportFilter === null ? 'border-transparent bg-[var(--color-accent)] text-[var(--color-on-accent)]' : 'border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}`}
                >
                  {localize(locale, '全部', 'All', 'Tout', 'すべて')}
                </button>
                {allSportTabs
                  .filter((t) => hasSport(t.value))
                  .map(({ label, value, color }) => (
                    <button
                      key={value}
                      aria-pressed={sportFilter === value}
                      onClick={() => {
                        setExportUrl('');
                        setExportMessage('');
                        setSportFilter(value);
                        setSelectedActivity(null);
                        onSelectActivity?.(null);
                      }}
                      className={`rounded-full border px-3 py-1 text-xs font-medium ${sportFilter === value ? 'border-transparent text-white' : 'border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}`}
                      style={
                        sportFilter === value ? { backgroundColor: color } : {}
                      }
                    >
                      {label}
                    </button>
                  ))}
                <span className="mx-1 h-3 w-px bg-[var(--color-border)]" />
                <button
                  onClick={async () => {
                    if (!captureRef.current || exporting) return;
                    setExporting(true);
                    setExportMessage('');
                    try {
                      setExportUrl(
                        await exportCard(
                          captureRef.current,
                          `tracks-${selectedYear ?? 'all'}.png`
                        )
                      );
                      setExportMessage(
                        localize(
                          locale,
                          '图片已生成',
                          'Image ready',
                          'Image prête',
                          '画像を作成しました'
                        )
                      );
                    } catch (err) {
                      console.error('Export failed:', err);
                      setExportMessage(
                        localize(
                          locale,
                          '导出失败，请重试',
                          'Export failed. Please retry.',
                          'Échec de l’exportation. Réessayez.',
                          '書き出せませんでした。再試行してください。'
                        )
                      );
                    } finally {
                      setExporting(false);
                    }
                  }}
                  data-export-hidden
                  disabled={exporting || !sortedTracks.length}
                  className="flex h-6 w-6 items-center justify-center rounded text-[var(--color-muted)] transition-all hover:text-[var(--color-text)] disabled:opacity-50"
                  title={localize(
                    locale,
                    '导出图片',
                    'Export as image',
                    'Exporter l’image',
                    '画像に書き出す'
                  )}
                >
                  {exporting ? (
                    <svg
                      className="h-3.5 w-3.5 animate-spin"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                      />
                    </svg>
                  ) : (
                    <svg
                      className="h-3.5 w-3.5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                      />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {exportMessage && (
              <p
                role="status"
                data-export-hidden
                className="mb-3 text-xs text-[var(--color-muted)]"
              >
                {exportMessage}
                {exportUrl && (
                  <a
                    href={exportUrl}
                    download={`tracks-${selectedYear ?? 'all'}.png`}
                    className="ml-3 underline"
                  >
                    {localize(
                      locale,
                      '下载图片',
                      'Download image',
                      'Télécharger l’image',
                      '画像を保存'
                    )}
                  </a>
                )}
              </p>
            )}
            {sortedTracks.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--color-muted)]">
                {localize(
                  locale,
                  '暂无轨迹数据',
                  'No tracks found',
                  'Aucun tracé',
                  '軌跡なし'
                )}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1">
                {sortedTracks.map((a) => (
                  <div key={a.run_id} className="track-cell relative">
                    <TrackThumb
                      activity={a}
                      color={getColor(a)}
                      selected={selectedActivity?.run_id === a.run_id}
                      onClick={handleSelectTrack}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Legend + sort */}
            {sortedTracks.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-[var(--color-border)] pt-3 text-xs text-[var(--color-muted)]">
                {allSportTabs
                  .filter(({ value }) =>
                    sortedTracks.some((a) => trackWallType(a.type) === value)
                  )
                  .map(({ value, label, color }) => (
                    <span key={value} className="flex items-center gap-1.5">
                      <span
                        className="inline-block h-0.5 w-3 rounded"
                        style={{ backgroundColor: color }}
                      />
                      {label}
                    </span>
                  ))}
                <div className="ml-auto flex items-center gap-1">
                  <span>
                    {sortedTracks.length}{' '}
                    {localize(locale, '条路线', 'routes', 'parcours', 'ルート')}
                  </span>
                  <span className="mx-1.5 text-[var(--color-border)]">·</span>
                  <button
                    aria-pressed={sortBy === 'date'}
                    onClick={() => setSortBy('date')}
                    className={`transition-colors ${sortBy === 'date' ? 'font-medium text-[var(--color-text)]' : 'hover:text-[var(--color-text)]'}`}
                  >
                    {localize(locale, '时间', 'Date', 'Date', '日付')}
                  </button>
                  <span className="text-[var(--color-border)]">/</span>
                  <button
                    aria-pressed={sortBy === 'distance'}
                    onClick={() => setSortBy('distance')}
                    className={`transition-colors ${sortBy === 'distance' ? 'font-medium text-[var(--color-text)]' : 'hover:text-[var(--color-text)]'}`}
                  >
                    {localize(locale, '距离', 'Dist', 'Distance', '距離')}
                  </button>
                </div>
              </div>
            )}
          </div>
          {/* end track grid card */}
        </div>
        {/* end right column */}
      </div>
    </div>
  );
}
