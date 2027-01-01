import { useEffect, useMemo, useState } from 'react';
import { useActivityTimeline } from '../hooks/useActivityTimeline';
import { useLocale } from '../hooks/useLocale';
import { PaceTimeline } from './PaceTimeline';
import { RaceSplits } from './RaceSplits';
import { splitRange, type TimeRange } from './TimelineHighlight';
import { ElevationTimeline } from './ElevationTimeline';
import {
  canShowElevation,
  elevationAtTime,
  elevationPoints,
  routePositionAtTime,
  binAtTime,
  heartRateTimeline,
  paceBand,
} from '../utils/paceTimeline';
import type { Activity } from '../types';
import { useUpdateTimelineRoutePosition } from '../hooks/useTimelineRoutePosition';

interface ActivityRowProps {
  fiveKSeconds?: number;
  activity: Activity;
  columns: number;
}

export function ActivityPaceRow({
  activity,
  columns,
  fiveKSeconds,
}: ActivityRowProps) {
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <>
      <ActivityCharts
        fiveKSeconds={fiveKSeconds}
        activity={activity}
        columns={columns}
        highlight={splitRange(activity.race_splits, selected)}
      />
      <RaceSplits
        activity={activity}
        columns={columns}
        selected={selected}
        onSelect={(index) =>
          setSelected((current) => (current === index ? null : index))
        }
      />
    </>
  );
}

function ActivityCharts({
  fiveKSeconds,
  activity,
  columns,
  highlight,
}: ActivityRowProps & { highlight?: TimeRange }) {
  const { data: run } = useActivityTimeline(activity.run_id);
  const { locale } = useLocale();
  const [cursor, setCursor] = useState<number | null>(null);
  const updatePosition = useUpdateTimelineRoutePosition();
  useEffect(() => () => updatePosition(null), [updatePosition]);
  const updateCursor = (time: number) => {
    setCursor(time);
    const coordinate = routePositionAtTime(run?.route_points || [], time);
    updatePosition(
      coordinate ? { activityId: activity.run_id, time, coordinate } : null
    );
  };
  const profile = useMemo(
    () => elevationPoints(run?.elevation_bins || [], run?.elapsed_time || 0),
    [run]
  );
  const showElevation =
    canShowElevation(activity.type, activity.elevation_gain) &&
    profile.length > 0;
  const speedRun = useMemo(
    () =>
      run?.metric === 'power' &&
      run.sport_group === 'ride' &&
      run.speed_bins?.length
        ? { ...run, metric: 'pace' as const, bins: run.speed_bins }
        : null,
    [run]
  );
  const speedBin =
    speedRun && cursor != null ? binAtTime(speedRun.bins, cursor) : null;
  const selectedSpeed = speedBin?.[3] === 'running' ? speedBin[2] : null;
  const heartRateRun = useMemo(
    () => (run ? heartRateTimeline(run) : null),
    [run]
  );
  const selectedHeartRate =
    heartRateRun && cursor != null
      ? binAtTime(heartRateRun.bins, cursor)
      : undefined;
  if (!run || (!run.bins.length && !showElevation && !heartRateRun))
    return null;
  return (
    <tr
      className="border-b border-[var(--color-border)]"
      aria-label={
        locale === 'fr'
          ? 'Courbes · ' + run.name
          : locale === 'ja'
            ? run.name + 'のグラフ'
            : locale === 'zh'
              ? `${run.name}的活动折线图`
              : `Activity timelines for ${run.name}`
      }
    >
      <td colSpan={columns} className="py-3">
        <div className="pace-inline-strip">
          {!!run.bins.length && (
            <PaceTimeline
              key={run.id}
              fiveKSeconds={fiveKSeconds}
              highlight={highlight}
              run={run}
              cursor={cursor}
              onCursorChange={updateCursor}
              speedValue={
                speedRun
                  ? selectedSpeed != null && selectedSpeed > 0
                    ? 3600 / selectedSpeed
                    : null
                  : undefined
              }
              heartRateValue={
                heartRateRun
                  ? selectedHeartRate &&
                    paceBand(selectedHeartRate, 'heartrate') !== 8
                    ? selectedHeartRate[2]
                    : null
                  : undefined
              }
              showAxis={!speedRun && !heartRateRun && !showElevation}
              elevationValue={
                showElevation ? elevationAtTime(profile, cursor) : undefined
              }
            />
          )}
          {speedRun && (
            <div className="mt-3">
              <PaceTimeline
                run={speedRun}
                highlight={highlight}
                showAxis={!heartRateRun && !showElevation}
                cursor={cursor}
                onCursorChange={updateCursor}
                showReadout={false}
              />
            </div>
          )}
          {heartRateRun && (
            <div className="mt-3">
              <PaceTimeline
                run={heartRateRun}
                highlight={highlight}
                showAxis={!showElevation}
                cursor={cursor}
                onCursorChange={updateCursor}
                showReadout={!run.bins.length}
                elevationValue={
                  !run.bins.length && showElevation
                    ? elevationAtTime(profile, cursor)
                    : undefined
                }
              />
            </div>
          )}
          {showElevation && (
            <ElevationTimeline
              key={`elevation-${run.id}`}
              run={run}
              points={profile}
              highlight={highlight}
              cursor={cursor}
              onCursorChange={updateCursor}
              showReadout={!run.bins.length && !heartRateRun}
              showAxis
            />
          )}
        </div>
      </td>
    </tr>
  );
}
