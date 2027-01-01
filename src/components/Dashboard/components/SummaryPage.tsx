import { localize } from '@/components/Dashboard/i18n';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Activity } from '../types';
import { useLocale } from '../hooks/useLocale';
import { formatPace } from '../hooks/useActivities';
import {
  colorForRun,
  formatSpeed,
  isActivityExcludedFromTotals,
} from '@/utils/utils';
import {
  activityTypeLabel,
  isRunning,
  orderActivityTypes,
} from '../utils/activityTypes';
import {
  groupSummary,
  summaryKey,
  summarize,
  summaryChart,
  type SummaryChartPoint,
  type SummaryPeriod,
} from '../utils/summary';

const control =
  'rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm text-[var(--color-text)]';
const panel =
  'rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] p-5 sm:p-6';

function SummaryCard({
  activities,
  period,
  label,
  locale,
  showSportDistances,
  onSelectActivity,
}: {
  activities: Activity[];
  period: SummaryPeriod;
  label: string;
  locale: import('../i18n').Locale;
  showSportDistances: boolean;
  onSelectActivity: (a: Activity) => void;
}) {
  const number = (value: number) =>
    value.toLocaleString(locale, { maximumFractionDigits: 2 });
  const stats = summarize(activities);
  const runningOnly = activities.every((a) => isRunning(a.type));
  const speedLabel = (speed: number) =>
    speed > 0
      ? runningOnly
        ? `${formatPace(speed)} /km`
        : formatSpeed(speed)
      : '—';
  const chart = summaryChart(activities, period, label);
  const sportDistances = new Map<string, number>();
  for (const activity of activities) {
    if (activity.distance > 0)
      sportDistances.set(
        activity.type,
        (sportDistances.get(activity.type) ?? 0) + activity.distance
      );
  }
  const sports = orderActivityTypes([...sportDistances.keys()]);
  const sportLabel = (type: string) => activityTypeLabel(type, locale);
  const sportColor = (type: string) => colorForRun({ type });
  const metrics = [
    [
      localize(locale, '活动次数', 'Activities', 'Activités', '活動回数'),
      String(stats.count),
    ],
    [
      localize(
        locale,
        '运动时间',
        'Moving time',
        'Temps en mouvement',
        '運動時間'
      ),
      `${Math.floor(stats.seconds / 3600)}h ${Math.floor((stats.seconds % 3600) / 60)}m`,
    ],
    [
      runningOnly
        ? localize(
            locale,
            '平均配速',
            'Average pace',
            'Allure moyenne',
            '平均ペース'
          )
        : localize(
            locale,
            '平均速度',
            'Average speed',
            'Vitesse moyenne',
            '平均速度'
          ),
      speedLabel(stats.speed),
    ],
    [
      localize(
        locale,
        '平均心率',
        'Average heart rate',
        'FC moyenne',
        '平均心拍数'
      ),
      stats.heartRate ? `${Math.round(stats.heartRate)} bpm` : '—',
    ],
    [
      localize(
        locale,
        '最远距离',
        'Longest activity',
        'Distance maximale',
        '最長距離'
      ),
      `${number(stats.maxDistance / 1000)} km`,
    ],
    [
      runningOnly
        ? localize(
            locale,
            '最快配速',
            'Fastest pace',
            'Meilleure allure',
            '最速ペース'
          )
        : localize(
            locale,
            '最快速度',
            'Fastest speed',
            'Vitesse maximale',
            '最高速度'
          ),
      speedLabel(stats.maxSpeed),
    ],
    [
      localize(
        locale,
        '平均距离',
        'Average distance',
        'Distance moyenne',
        '平均距離'
      ),
      `${number(stats.distance / stats.count / 1000)} km`,
    ],
    [
      localize(
        locale,
        '累计爬升',
        'Elevation gain',
        'Dénivelé positif',
        '累積標高'
      ),
      `${number(stats.elevation)} m`,
    ],
  ];
  const chartUnit =
    period === 'life'
      ? localize(locale, '年', 'Year', 'Année', '年')
      : period === 'year'
        ? localize(locale, '月', 'Month', 'Mois', '月')
        : period === 'week'
          ? localize(
              locale,
              '周一至周日',
              'Mon–Sun',
              'Du lundi au dimanche',
              '月曜〜日曜'
            )
          : period === 'day'
            ? localize(locale, '开始时间', 'Start time', 'Début', '開始時刻')
            : localize(locale, '日', 'Day', 'Jour', '日');
  return (
    <article className={panel}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-lg font-semibold">
          {label === 'Life'
            ? localize(
                locale,
                '全部历程 · Life',
                'All time · Life',
                'Tout le parcours',
                '全期間'
              )
            : label}
        </h2>
        <p className="text-2xl font-semibold tabular-nums text-[var(--color-accent)]">
          {number(stats.distance / 1000)}{' '}
          <span className="text-sm font-normal text-[var(--color-muted)]">
            km
          </span>
        </p>
      </div>
      <dl className="my-5 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
        {metrics.map(([name, value]) => (
          <div key={name}>
            <dt className="text-xs text-[var(--color-muted)]">{name}</dt>
            <dd className="mt-1 text-sm font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div
        role="img"
        aria-label={`${label}: ${chart
          .map(
            (d) =>
              `${d.label}: ${d.km} km (${sports
                .filter((type) => d.kmByType[type] > 0)
                .map(
                  (type) =>
                    `${sportLabel(type)}: ${number(d.kmByType[type])} km`
                )
                .join(', ')})`
          )
          .join(', ')}`}
      >
        <div className="h-40 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chart}
              margin={{ top: 8, right: 0, bottom: 0, left: -20 }}
            >
              <CartesianGrid
                vertical={false}
                stroke="var(--color-border)"
                strokeDasharray="3 3"
              />
              <XAxis
                dataKey="label"
                tick={{ fill: 'var(--color-muted)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                minTickGap={12}
              />
              <YAxis
                tick={{ fill: 'var(--color-muted)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'var(--color-border)', opacity: 0.3 }}
                content={({ active, payload }) => {
                  const point = payload?.[0]?.payload as
                    | SummaryChartPoint
                    | undefined;
                  if (!active || !point) return null;
                  return (
                    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-3 text-xs text-[var(--color-text)] shadow-sm">
                      <p className="mb-2 font-medium">{point.label}</p>
                      {sports
                        .filter((type) => point.kmByType[type] > 0)
                        .map((type) => (
                          <p
                            key={type}
                            className="flex items-center gap-2 py-0.5"
                          >
                            <span
                              className="h-2 w-2 rounded-sm"
                              style={{ backgroundColor: sportColor(type) }}
                            />
                            <span>{sportLabel(type)}</span>
                            <span className="ml-auto pl-3 tabular-nums">
                              {number(point.kmByType[type])} km
                            </span>
                          </p>
                        ))}
                      <p className="mt-2 border-t border-[var(--color-border)] pt-2 font-medium">
                        {localize(locale, '合计', 'Total', 'Total', '合計')}:{' '}
                        {number(point.km)} km
                      </p>
                    </div>
                  );
                }}
              />
              {sports.map((type) => (
                <Bar
                  key={type}
                  dataKey={(point: SummaryChartPoint) =>
                    point.kmByType[type] ?? 0
                  }
                  name={sportLabel(type)}
                  stackId="distance"
                  fill={sportColor(type)}
                  maxBarSize={32}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-1 text-right text-xs text-[var(--color-muted)]">
          {chartUnit} · km
        </p>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-muted)]">
        {sports.map((type) => (
          <li
            key={type}
            className="flex items-center gap-1.5 whitespace-nowrap"
          >
            <span
              className="h-2 w-2 rounded-sm"
              style={{ backgroundColor: sportColor(type) }}
            />
            {sportLabel(type)}
            {showSportDistances && (
              <span className="tabular-nums">
                {number((sportDistances.get(type) ?? 0) / 1000)} km
              </span>
            )}
          </li>
        ))}
      </ul>
      {period === 'day' && (
        <div className="mt-4 space-y-2 border-t border-[var(--color-border)] pt-4">
          {activities.map((a) => (
            <button
              key={a.run_id}
              className="flex w-full items-center justify-between gap-3 rounded-lg p-2 text-left text-sm hover:bg-[var(--color-bg)]"
              onClick={() => onSelectActivity(a)}
            >
              <span>
                {a.start_date_local.slice(11, 16)} · {a.name}
              </span>
              <span className="shrink-0 text-[var(--color-accent)]">
                {number(a.distance / 1000)} km ↗
              </span>
            </button>
          ))}
        </div>
      )}
    </article>
  );
}

export function SummaryPage({
  activities: inputActivities,
  onSelectActivity,
}: {
  activities: Activity[];
  onSelectActivity: (a: Activity) => void;
}) {
  const { locale, t } = useLocale();
  const activities = useMemo(
    () => inputActivities.filter((a) => !isActivityExcludedFromTotals(a.type)),
    [inputActivities]
  );

  const [period, setPeriod] = useState<SummaryPeriod>('month');
  const [sport, setSport] = useState('all');
  const [year, setYear] = useState('all');
  const [limit, setLimit] = useState(12);
  const sports = useMemo(
    () => orderActivityTypes(activities.map((a) => a.type)),
    [activities]
  );
  const years = useMemo(
    () =>
      [...new Set(activities.map((a) => a.start_date_local.slice(0, 4)))]
        .sort()
        .reverse(),
    [activities]
  );
  const groups = useMemo(
    () =>
      groupSummary(
        activities.filter(
          (a) =>
            (sport === 'all' || a.type === sport) &&
            (year === 'all' || summaryKeyYear(a, period) === year)
        ),
        period
      ),
    [activities, sport, year, period]
  );
  const periods: [SummaryPeriod, string][] = [
    ['year', localize(locale, '年', 'Year', 'Année', '年')],
    ['month', localize(locale, '月', 'Month', 'Mois', '月')],
    ['week', localize(locale, '周', 'Week', 'Semaine', '週')],
    ['day', localize(locale, '日', 'Day', 'Jour', '日')],
    ['life', localize(locale, 'Life', 'Life', 'Tout', '全期間')],
  ];
  return (
    <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t('summary')}</h1>
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            {localize(
              locale,
              '按时间回看每一段运动历程。',
              'Your activity history, one period at a time.',
              'Retrouvez vos activités par période.',
              '期間ごとに活動を振り返る。'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="text-xs text-[var(--color-muted)]">
            {localize(locale, '运动类型', 'Sport', 'Sport', '種目')}
            <select
              aria-label={localize(
                locale,
                '运动类型',
                'Sport',
                'Sport',
                '種目'
              )}
              className={`${control} ml-2`}
              value={sport}
              onChange={(e) => {
                setSport(e.target.value);
                setLimit(12);
              }}
            >
              <option value="all">
                {localize(
                  locale,
                  '全部运动',
                  'All sports',
                  'Tous les sports',
                  'すべての種目'
                )}
              </option>
              {sports.map((s) => (
                <option key={s} value={s}>
                  {activityTypeLabel(s, locale)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-[var(--color-muted)]">
            {localize(locale, '年份', 'Year', 'Année', '年')}
            <select
              aria-label={localize(
                locale,
                '汇总年份',
                'Summary year',
                'Année du bilan',
                '集計年'
              )}
              className={`${control} ml-2`}
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                setLimit(12);
              }}
            >
              <option value="all">
                {localize(
                  locale,
                  '全部年份',
                  'All years',
                  'Toutes les années',
                  'すべての年'
                )}
              </option>
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label={localize(
            locale,
            '汇总周期',
            'Summary period',
            'Période',
            '集計期間'
          )}
          className="flex gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-1"
        >
          {periods.map(([value, label]) => (
            <button
              key={value}
              aria-pressed={period === value}
              onClick={() => {
                setPeriod(value);
                setLimit(12);
              }}
              className={`rounded-lg px-4 py-2 text-sm ${period === value ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]' : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-sm text-[var(--color-muted)]">
          {groups.length}{' '}
          {localize(locale, '个周期', 'periods', 'périodes', '期間')}
        </span>
      </div>
      {!groups.length ? (
        <p
          role="status"
          className={`${panel} py-16 text-center text-[var(--color-muted)]`}
        >
          {localize(
            locale,
            '这个筛选条件下暂无活动。',
            'No activities match these filters.',
            'Aucune activité pour ces critères.',
            '該当する活動はありません。'
          )}
        </p>
      ) : (
        <div
          className={`grid min-w-0 gap-5 ${period === 'life' ? '' : 'xl:grid-cols-2'}`}
        >
          {groups.slice(0, limit).map(([key, items]) => (
            <SummaryCard
              key={key}
              label={key}
              activities={items}
              period={period}
              locale={locale}
              showSportDistances={sport === 'all'}
              onSelectActivity={onSelectActivity}
            />
          ))}
        </div>
      )}
      {groups.length > limit && (
        <div className="mt-6 text-center">
          <button className={control} onClick={() => setLimit((n) => n + 12)}>
            {localize(
              locale,
              '加载更多',
              'Load more',
              'Afficher plus',
              'さらに表示'
            )}{' '}
            ({limit}/{groups.length})
          </button>
        </div>
      )}
    </main>
  );
}

function summaryKeyYear(activity: Activity, period: SummaryPeriod) {
  // Weekly filters use the ISO week-year, including dates across New Year.
  return summaryKey(
    activity.start_date_local,
    period === 'week' ? 'week' : 'year'
  ).slice(0, 4);
}
