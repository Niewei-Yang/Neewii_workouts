import { localize } from '@/components/Dashboard/i18n';
import useActivities from '@/hooks/useActivities';
import { useLocale } from '@/components/Dashboard/hooks/useLocale';
import styles from './style.module.css';

const RunMapButtons = ({
  changeYear,
  thisYear,
}: {
  changeYear: (_year: string) => void;
  thisYear: string;
}) => {
  const { locale } = useLocale();
  const { years } = useActivities();

  return (
    <div
      className={styles.buttons}
      role="group"
      aria-label={localize(
        locale,
        '累计轨迹',
        'Cumulative routes',
        'Parcours cumulés',
        '累積ルート'
      )}
    >
      <span className={styles.cutoff}>
        {localize(locale, '截至', 'Through', 'Jusqu’en', '累積')}
      </span>
      {years.map((year) => (
        <button
          type="button"
          aria-pressed={year === thisYear}
          key={`${year}button`}
          className={
            styles.button + ` ${year === thisYear ? styles.selected : ''}`
          }
          onClick={() => {
            changeYear(year);
          }}
        >
          {year}
        </button>
      ))}
    </div>
  );
};

export default RunMapButtons;
