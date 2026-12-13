import { Layer, Source } from 'react-map-gl';
import { IS_CHINESE } from '@/utils/const';
import { subway } from '../../../Subway_map/Beijing';
import styles from './style.module.css';

export function SubwayControl({
  enabled,
  onToggle,
}: {
  enabled: boolean;
  onToggle: () => void;
}) {
  const label = subway.label[IS_CHINESE ? 'zh' : 'en'];
  return (
    <div className={'mapboxgl-ctrl mapboxgl-ctrl-group ' + styles.subwayCtrl}>
      <button
        type="button"
        aria-label={label}
        title={label}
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
          <rect x="5" y="3" width="14" height="15" rx="4" />
          <path d="M5 11h14M12 4v7M8 14.5h1m6 0h1M9 18l-3 3m9-3 3 3" />
        </svg>
      </button>
    </div>
  );
}

export function SubwayOverlay() {
  return (
    <Source {...subway.source}>
      <Layer
        id="subway-lines"
        beforeId="runs2-casing"
        type="line"
        filter={['==', ['geometry-type'], 'LineString']}
        layout={{ 'line-join': 'round', 'line-cap': 'round' }}
        paint={{
          'line-color': ['get', 'color'],
          'line-opacity': 0.8,
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            6,
            0.6,
            10,
            2,
            14,
            5,
          ],
        }}
      />
      <Layer
        id="subway-stations"
        beforeId="runs2-casing"
        type="circle"
        minzoom={10}
        filter={['==', ['geometry-type'], 'Point']}
        paint={{
          'circle-color': '#fff',
          'circle-radius': ['case', ['get', 'transfer'], 3.5, 2],
          'circle-stroke-width': 1.5,
          'circle-stroke-color': [
            'case',
            ['get', 'transfer'],
            '#334155',
            ['get', 'color'],
          ],
        }}
      />
      <Layer
        id="subway-routes"
        beforeId="runs2-casing"
        type="symbol"
        minzoom={9}
        filter={['==', ['geometry-type'], 'LineString']}
        layout={{
          'symbol-placement': 'line',
          'symbol-spacing': 320,
          'text-field': ['get', 'name'],
          'text-size': 12,
        }}
        paint={{
          'text-color': '#172033',
          'text-halo-color': '#fff',
          'text-halo-width': 2,
        }}
      />
      <Layer
        id="subway-names"
        beforeId="runs2-casing"
        type="symbol"
        minzoom={11}
        filter={['==', ['geometry-type'], 'Point']}
        layout={{
          'text-field': ['get', 'name'],
          'text-anchor': 'top',
          'text-offset': [0, 0.6],
          'text-size': 12,
          'symbol-sort-key': ['case', ['get', 'transfer'], 0, 1],
        }}
        paint={{
          'text-color': '#172033',
          'text-halo-color': '#fff',
          'text-halo-width': 1.5,
        }}
      />
    </Source>
  );
}
