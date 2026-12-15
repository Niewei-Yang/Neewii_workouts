import { useLocale } from '@/components/Dashboard/hooks/useLocale';
import styles from './style.module.css';

const labels = {
  workouts: { zh: '运动轨迹', en: 'Workout routes' },
  flights: { zh: '飞行轨迹', en: 'Flight routes' },
  subway: { zh: '地铁线路图', en: 'Subway maps' },
};

export default function LayerControl({
  layer,
  enabled,
  onToggle,
}: {
  layer: keyof typeof labels;
  enabled: boolean;
  onToggle: () => void;
}) {
  const { locale } = useLocale();
  const label = labels[layer][locale];
  const tooltip =
    locale === 'zh'
      ? `${enabled ? '隐藏' : '显示'}${label}`
      : `${enabled ? 'Hide' : 'Show'} ${label.toLowerCase()}`;
  return (
    <div className={'mapboxgl-ctrl mapboxgl-ctrl-group ' + styles.layerCtrl}>
      <button
        type="button"
        aria-label={label}
        title={tooltip}
        aria-pressed={enabled}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          {layer === 'workouts' ? (
            <>
              <circle cx="5" cy="18" r="2.5" />
              <circle cx="19" cy="6" r="2.5" />
              <path d="M7.5 18H17a3 3 0 0 0 0-6H7a3 3 0 0 1 0-6h9.5" />
            </>
          ) : layer === 'flights' ? (
            <path
              fill="currentColor"
              stroke="none"
              transform="translate(0.5 0)"
              d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"
            />
          ) : (
            <>
              <rect x="5" y="3" width="14" height="15" rx="4" />
              <path d="M5 11h14M12 4v7M8 14.5h1m6 0h1M9 18l-3 3m9-3 3 3" />
            </>
          )}
        </svg>
      </button>
    </div>
  );
}
