import type { Locale } from '../i18n';
import type { Activity } from '../types';

export function matchesActivityFilter(activity: Activity, filter: string) {
  if (filter === 'Race') return activity.is_race === true;
  return filter === 'all' || activity.type === filter;
}

const normalizedType = (type: string) =>
  type.replace(/[\s_-]/g, '').toLowerCase();

export const isTrailRunning = (type: string): boolean =>
  normalizedType(type) === 'trailrun';

export const isRunning = (type: string): boolean =>
  ['run', 'running', 'trailrun', 'virtualrun'].includes(
    type.replace(/[\s_-]/g, '').toLowerCase()
  );

export const isHiking = (type: string): boolean =>
  ['hike', 'hiking'].includes(type.replace(/[\s_-]/g, '').toLowerCase());

export const isCycling = (type: string): boolean =>
  [
    'ride',
    'virtualride',
    'mountainbikeride',
    'gravelride',
    'ebikeride',
    'emountainbikeride',
  ].includes(type.replace(/[\s_-]/g, '').toLowerCase());

export function orderActivityTypes(types: string[]): string[] {
  const preferred = ['Run', 'Ride', 'Trail Run', 'TrailRun', 'Hike', 'Workout'];
  const unique = [...new Set(types)];
  return [
    ...preferred.filter((type) => unique.includes(type)),
    ...unique.filter((type) => !preferred.includes(type)),
  ];
}

const ACTIVITY_LABELS: Record<string, [string, string, string, string]> = {
  race: ['比赛', 'Race', 'Course officielle', 'レース'],
  run: ['跑步', 'Run', 'Course', 'ラン'],
  running: ['跑步', 'Run', 'Course', 'ラン'],
  trailrun: ['越野跑', 'Trail Run', 'Trail', 'トレイルラン'],
  virtualrun: ['虚拟跑步', 'Virtual Run', 'Course virtuelle', 'バーチャルラン'],
  ride: ['骑行', 'Ride', 'Vélo', '自転車'],
  virtualride: ['虚拟骑行', 'Virtual Ride', 'Vélo virtuel', 'バーチャルライド'],
  indoorride: ['室内骑行', 'Indoor Ride', 'Vélo en salle', '室内自転車'],
  mountainbikeride: [
    '山地骑行',
    'Mountain Bike Ride',
    'VTT',
    'マウンテンバイク',
  ],
  gravelride: ['砾石骑行', 'Gravel Ride', 'Gravel', 'グラベル'],
  ebikeride: ['电助力骑行', 'E-Bike Ride', 'Vélo électrique', '電動自転車'],
  emountainbikeride: [
    '电助力山地骑行',
    'E-Mountain Bike Ride',
    'VTT électrique',
    '電動MTB',
  ],
  hike: ['徒步', 'Hike', 'Randonnée', 'ハイキング'],
  hiking: ['徒步', 'Hike', 'Randonnée', 'ハイキング'],
  walk: ['步行', 'Walk', 'Marche', 'ウォーキング'],
  swim: ['游泳', 'Swim', 'Natation', '水泳'],
  rowing: ['划船', 'Rowing', 'Aviron', 'ボート'],
  kayaking: ['皮划艇', 'Kayaking', 'Kayak', 'カヤック'],
  snowboard: ['单板滑雪', 'Snowboard', 'Snowboard', 'スノーボード'],
  ski: ['双板滑雪', 'Ski', 'Ski', 'スキー'],
  workout: ['训练', 'Workout', 'Entraînement', 'トレーニング'],
  training: ['训练', 'Training', 'Entraînement', 'トレーニング'],
  weighttraining: ['力量训练', 'Weight Training', 'Musculation', '筋トレ'],
  stairstepper: ['楼梯机', 'Stair Stepper', 'Escalier', 'ステッパー'],
  watersport: ['水上运动', 'Water Sport', 'Sport nautique', '水上スポーツ'],
  flight: ['飞行', 'Flight', 'Vol', '飛行機'],
  roadtrip: ['自驾', 'Road Trip', 'Voiture', 'ドライブ'],
  train: ['铁路', 'Train', 'Train', '鉄道'],
};

export function activityTypeLabel(type: string, locale: Locale): string {
  return (
    ACTIVITY_LABELS[normalizedType(type)]?.[
      { zh: 0, en: 1, fr: 2, ja: 3 }[locale]
    ] ?? type
  );
}
