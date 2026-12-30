import type { Activity } from '../types';
import { parseMovingTime } from '../hooks/useActivities';
import {
  isCycling,
  isHiking,
  isRunning,
  isTrailRunning,
} from './activityTypes';
type DisplayType = 'Run' | 'Ride' | 'Trail Run' | 'Hike' | 'Training';

export function toDisplayType(type: string): DisplayType {
  if (isTrailRunning(type)) return 'Trail Run';
  if (isRunning(type)) return 'Run';
  if (isCycling(type)) return 'Ride';
  if (isHiking(type)) return 'Hike';
  return 'Training';
}

export const TYPE_PALETTES: Record<string, string[]> = {
  Run: ['#fed7aa', '#fb923c', '#f97316', '#ea580c'],
  Ride: ['#bfdbfe', '#60a5fa', '#3b82f6', '#2563eb'],
  'Trail Run': ['#fef08a', '#facc15', '#eab308', '#ca8a04'],
  Hike: ['#bbf7d0', '#4ade80', '#22c55e', '#16a34a'],
  Training: ['#fce7f3', '#f9a8d4', '#ec4899', '#db2777'],
};

// Color for "all" mode: ratio is per-type (dayDist / typeMax)
export function getColorAll(
  typeRatio: number,
  displayType: string,
  empty = 'var(--color-border)'
): string {
  if (typeRatio === 0) return empty;
  const level = Math.ceil(Math.min(typeRatio, 1) * 4);
  const palette = TYPE_PALETTES[displayType] ?? TYPE_PALETTES.Training;
  return palette[level - 1] ?? palette[0];
}

// Dominant display type for a day (by distance; Training is fallback)
function dominantDisplayType(acts: Activity[]): DisplayType {
  if (acts.length === 0) return 'Training';
  const sorted = [...acts].sort((a, b) => b.distance - a.distance);
  return toDisplayType(sorted[0].type);
}

export function buildYearGrid(
  yr: number,
  acts: Activity[],
  isGym: boolean,
  isAll: boolean
) {
  const yearActivities = acts.filter(
    (a) => new Date(a.start_date_local).getFullYear() === yr
  );

  const totalDist = yearActivities.reduce((s, a) => s + a.distance, 0);
  const totalTime = yearActivities.reduce(
    (s, a) => s + parseMovingTime(a.moving_time),
    0
  );
  const distanceByType: Record<string, number> = {};
  let trainingTime = 0;
  for (const activity of yearActivities) {
    if (['Workout', 'Training', 'WeightTraining'].includes(activity.type)) {
      trainingTime += parseMovingTime(activity.moving_time);
    }
    if (activity.distance <= 0) continue;
    const displayType = toDisplayType(activity.type);
    const type = displayType === 'Training' ? activity.type : displayType;
    distanceByType[type] = (distanceByType[type] ?? 0) + activity.distance;
  }
  const runs = yearActivities.filter((a) => isRunning(a.type));
  // Average pace as distance-weighted mean speed (totalDistance / totalTime),
  // not an arithmetic mean of per-run speeds. M5 fix.
  const runDistance = runs.reduce((s, a) => s + a.distance, 0);
  const runTime = runs.reduce((s, a) => s + parseMovingTime(a.moving_time), 0);
  const avgPace = runTime > 0 && runDistance > 0 ? runDistance / runTime : 0;

  // Per-day totals
  const dayMap = new Map<string, number>();
  const dayTimeMap = new Map<string, number>(); // date → total seconds (for Training)
  const dayActivitiesMap = new Map<string, Activity[]>();
  for (const a of yearActivities) {
    const day = a.start_date_local.slice(0, 10);
    dayMap.set(
      day,
      (dayMap.get(day) || 0) + (isGym ? 1 : a.distance > 0 ? a.distance : 1)
    );
    dayTimeMap.set(
      day,
      (dayTimeMap.get(day) || 0) + parseMovingTime(a.moving_time)
    );
    const arr = dayActivitiesMap.get(day) || [];
    arr.push(a);
    dayActivitiesMap.set(day, arr);
  }

  // Per-type max (for "all" mode per-type intensity)
  // Training uses time (seconds), others use distance
  const typeMaxMap: Record<string, number> = {
    Run: 1,
    Ride: 1,
    'Trail Run': 1,
    Hike: 1,
    Training: 1,
  };
  if (isAll) {
    dayActivitiesMap.forEach((dayActs, day) => {
      const domType = dominantDisplayType(dayActs);
      const value =
        domType === 'Training'
          ? dayTimeMap.get(day) || 0
          : dayActs.reduce((s, a) => s + (a.distance > 0 ? a.distance : 0), 0);
      if (value > typeMaxMap[domType]) typeMaxMap[domType] = value;
    });
  }

  const maxVal = Math.max(...dayMap.values(), 1);

  const startDate = new Date(yr, 0, 1);
  const startDay = (startDate.getDay() + 6) % 7;
  const grid: {
    date: string;
    distance: number;
    timeSecs: number;
    activities: Activity[];
    domType: string;
    typeRatio: number;
  }[][] = [];
  const monthPositions: { label: string; weekIdx: number }[] = [];
  let currentMonth = -1;
  const totalDays =
    Math.round(
      (new Date(yr, 11, 31).getTime() - startDate.getTime()) / 86400000
    ) + 1;

  for (let d = 0; d < totalDays; d++) {
    const date = new Date(yr, 0, 1 + d);
    const weekIdx = Math.floor((d + startDay) / 7);
    while (grid.length <= weekIdx) grid.push([]);
    const key = `${yr}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const dayActs = dayActivitiesMap.get(key) || [];
    const dist = dayMap.get(key) || 0;
    const domType = dominantDisplayType(dayActs);
    const typeValue =
      domType === 'Training'
        ? dayTimeMap.get(key) || 0
        : dayActs.reduce((s, a) => s + (a.distance > 0 ? a.distance : 0), 0);
    const typeRatio = typeValue / (typeMaxMap[domType] ?? 1);
    grid[weekIdx].push({
      date: key,
      distance: dist,
      timeSecs: dayTimeMap.get(key) || 0,
      activities: dayActs,
      domType,
      typeRatio,
    });
    if (date.getMonth() !== currentMonth) {
      currentMonth = date.getMonth();
      monthPositions.push({ label: `${currentMonth + 1}`, weekIdx });
    }
  }

  return {
    grid,
    max: maxVal,
    monthPositions,
    stats: {
      count: yearActivities.length,
      distance: totalDist,
      time: totalTime,
      trainingTime,
      pace: avgPace,
      distanceByType,
    },
  };
}
