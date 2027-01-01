import { useLocale } from '@/components/Dashboard/hooks/useLocale';
import styles from './style.module.css';

interface ILightsProps {
  setLights: (_lights: boolean) => void;
  lights: boolean;
}

const LightsControl = ({ setLights, lights }: ILightsProps) => {
  const { locale } = useLocale();
  const label = lights
    ? {
        zh: '隐藏底图',
        en: 'Hide basemap',
        fr: 'Masquer la carte',
        ja: '地図を隠す',
      }[locale]
    : {
        zh: '显示底图',
        en: 'Show basemap',
        fr: 'Afficher la carte',
        ja: '地図を表示',
      }[locale];
  return (
    <div className={'mapboxgl-ctrl mapboxgl-ctrl-group  ' + styles.lights}>
      <button
        type="button"
        className={`${lights ? styles.lightsOn : styles.lightsOff}`}
        onClick={() => setLights(!lights)}
        title={label}
        aria-label={label}
      >
        <span className="mapboxgl-ctrl-icon" aria-hidden="true" />
      </button>
    </div>
  );
};

export default LightsControl;
