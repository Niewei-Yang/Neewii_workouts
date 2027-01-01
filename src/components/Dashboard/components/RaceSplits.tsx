import { localize } from '@/components/Dashboard/i18n';
import { useLocale } from '../hooks/useLocale';
import type { Activity } from '../types';
import { isRunning } from '../utils/activityTypes';
import { elapsedLabel } from '../utils/paceTimeline';

const splitGrid =
  'grid max-w-[34rem] grid-cols-[5rem_minmax(0,1fr)_3.5rem_5rem] items-center gap-2 px-2';

export function RaceSplits({
  activity,
  columns,
  selected,
  onSelect,
}: {
  activity: Pick<Activity, 'type' | 'is_race' | 'race_splits'>;
  columns: number;
  selected: number | null;
  onSelect: (index: number) => void;
}) {
  const { locale } = useLocale();

  const splits = activity.race_splits;
  if (!activity.is_race || !isRunning(activity.type) || !splits?.length)
    return null;

  const paces = splits.map(({ distance, elapsed_time }) =>
    distance > 0 && elapsed_time > 0 ? (elapsed_time * 1000) / distance : null
  );
  const fastest = Math.min(...paces.filter((pace) => pace != null));
  return (
    <tr className="border-b border-[var(--color-border)]">
      <td colSpan={columns} className="py-3">
        <section className="pace-inline-strip">
          <div
            className={`${splitGrid} mb-2 text-right text-[11px] text-[var(--color-muted)]`}
          >
            <h3 className="col-span-2 text-left text-xs font-medium text-[var(--color-text)]">
              {localize(
                locale,
                '每公里配速',
                'Kilometre splits',
                'Allure par kilomètre',
                '1 kmごとのペース'
              )}
            </h3>
            <span
              title={localize(
                locale,
                '按经过时间计算，含停留',
                'Elapsed time including stops',
                'Temps écoulé, pauses comprises',
                '停止時間を含む経過時間'
              )}
            >
              min/km
            </span>
            <span>bpm</span>
          </div>
          <ol className="space-y-1">
            {splits.map(({ distance, average_heartrate }, index) => {
              const pace = paces[index];
              const partial = index === splits.length - 1 && distance < 1000;
              return (
                <li key={index}>
                  <button
                    type="button"
                    aria-pressed={selected === index}
                    onClick={() => onSelect(index)}
                    className={`${splitGrid} hover:bg-[var(--color-border)]/30 aria-pressed:bg-[var(--color-accent)]/15 aria-pressed:ring-[var(--color-accent)]/60 w-full cursor-pointer rounded-sm py-1 text-left transition-colors aria-pressed:ring-1`}
                  >
                    <span className="text-xs tabular-nums text-[var(--color-muted)]">
                      {partial
                        ? distance < 10
                          ? '<0.01'
                          : (distance / 1000).toFixed(2)
                        : index + 1}{' '}
                      km
                    </span>
                    <span className="bg-[var(--color-border)]/40 h-2 overflow-hidden rounded-sm">
                      {pace != null && (
                        <span
                          className="block h-full rounded-sm bg-[#438df5]"
                          style={{ width: `${(fastest / pace) * 100}%` }}
                        />
                      )}
                    </span>
                    <span className="text-right font-mono text-sm font-medium">
                      {pace == null ? '—' : elapsedLabel(pace)}
                    </span>
                    <span className="text-right font-mono text-sm">
                      {average_heartrate ? Math.round(average_heartrate) : '—'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      </td>
    </tr>
  );
}
