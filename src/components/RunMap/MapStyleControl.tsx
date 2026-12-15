import { useLocale } from '@/components/Dashboard/hooks/useLocale';
import styles from './style.module.css';

interface IMapStyleControlProps {
  mapStyleVariant: 'original' | 'satellite';
  setMapStyleVariant: (_variant: 'original' | 'satellite') => void;
}

const labels = {
  original: { zh: '切换到标准地图', en: 'Switch to standard map' },
  satellite: { zh: '切换到卫星地图', en: 'Switch to satellite map' },
};

const MapStyleControl = ({
  mapStyleVariant,
  setMapStyleVariant,
}: IMapStyleControlProps) => {
  const { locale } = useLocale();
  const nextVariant = mapStyleVariant === 'original' ? 'satellite' : 'original';
  const label = labels[nextVariant][locale];

  return (
    <div className={'mapboxgl-ctrl mapboxgl-ctrl-group ' + styles.mapStyleCtrl}>
      <button
        type="button"
        onClick={() => setMapStyleVariant(nextVariant)}
        title={label}
        aria-label={label}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {nextVariant === 'satellite' ? (
            <>
              <g transform="rotate(45 12 12)">
                <rect x="9" y="8" width="6" height="8" rx="1" />
                <path d="M1 9h5v6H1zM18 9h5v6h-5zM6 12h3m6 0h3M12 8V5" />
                <path d="M9 3a3 3 0 0 0 6 0Z" fill="currentColor" />
              </g>
              <path d="M3 14a7 7 0 0 1 7 7m-7-3a3 3 0 0 1 3 3" />
            </>
          ) : (
            <path d="m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17" />
          )}
        </svg>
      </button>
    </div>
  );
};

export default MapStyleControl;
