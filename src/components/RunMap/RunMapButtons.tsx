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
      aria-label={locale === 'zh' ? '累计轨迹' : 'Cumulative routes'}
    >
      <span className={styles.cutoff}>
        {locale === 'zh' ? '截至' : 'Through'}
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
