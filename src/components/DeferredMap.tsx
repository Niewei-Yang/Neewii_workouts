import { localize } from '@/components/Dashboard/i18n';
import {
  Component,
  lazy,
  Suspense,
  useState,
  useEffect,
  useMemo,
  useCallback,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { MAP_HEIGHT } from '@/utils/const';
import { useLocale } from './Dashboard/hooks/useLocale';
import { previewLine } from '@/utils/previewLine';

const createMap = () => lazy(() => import('./RunMap'));
type Props = ComponentProps<ReturnType<typeof createMap>>;
class MapBoundary extends Component<{
  children: ReactNode;
  onFailure: () => void;
}> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailure();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Preview({
  geoData,
  slow,
  failed,
  retry,
}: {
  geoData: Props['geoData'];
  slow: boolean;
  failed: boolean;
  retry: () => void;
}) {
  const { locale } = useLocale();
  const preview = useMemo(() => previewLine(geoData), [geoData]);
  const label =
    geoData.features.length === 1
      ? localize(
          locale,
          '轨迹预览',
          'Route preview',
          'Aperçu du parcours',
          '軌跡プレビュー'
        )
      : localize(
          locale,
          '最近一条轨迹',
          'Latest route',
          'Dernier parcours',
          '最新の軌跡'
        );
  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-lg p-3"
      style={{ background: 'var(--color-card, #f1f5f9)' }}
      data-route-preview=""
    >
      {preview && (
        <svg
          viewBox="0 0 320 160"
          role="img"
          aria-label={label}
          className="min-h-0 w-full flex-1"
        >
          <polyline
            fill="none"
            stroke={preview.color}
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={preview.points}
          />
        </svg>
      )}
      <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
        <span role="status">
          {preview ? label + ' · ' : ''}
          {failed
            ? localize(
                locale,
                '互动地图未能启动',
                'Interactive map failed to start',
                'Impossible de lancer la carte',
                '地図を開けませんでした'
              )
            : slow
              ? localize(
                  locale,
                  '地图仍在加载',
                  'Map is taking longer than usual',
                  'Chargement de la carte en cours',
                  '地図を読み込んでいます'
                )
              : localize(
                  locale,
                  '正在加载地图…',
                  'Loading map…',
                  'Chargement de la carte…',
                  '地図を読み込み中…'
                )}
        </span>
        {(failed || slow) && (
          <button
            type="button"
            className="rounded border px-3 py-2"
            onClick={retry}
          >
            {localize(
              locale,
              '重试地图',
              'Retry map',
              'Réessayer',
              '地図を再読み込み'
            )}
          </button>
        )}
      </div>
    </div>
  );
}

export default function DeferredMap(props: Props) {
  const [attempt, setAttempt] = useState(0);
  // React.lazy retains rejected imports. Reset that state on a manual retry.
  const [RunMap, setRunMap] = useState(createMap);
  const [status, setStatus] = useState<'loading' | 'slow' | 'failed' | 'ready'>(
    'loading'
  );
  const ready = useCallback(() => setStatus('ready'), []);
  const fail = useCallback(() => setStatus('failed'), []);
  const retry = useCallback(() => {
    setRunMap(createMap);
    setAttempt((n) => n + 1);
    setStatus('loading');
  }, []);
  useEffect(() => {
    if (status !== 'loading') return;
    const timer = setTimeout(() => setStatus('slow'), 8000);
    return () => clearTimeout(timer);
  }, [attempt, status]);
  return (
    <div className="relative" style={{ minHeight: props.height ?? MAP_HEIGHT }}>
      <div style={{ visibility: status === 'ready' ? 'visible' : 'hidden' }}>
        <MapBoundary key={attempt} onFailure={fail}>
          <Suspense fallback={null}>
            <RunMap {...props} onReady={ready} onFailure={fail} />
          </Suspense>
        </MapBoundary>
      </div>
      {status !== 'ready' && (
        <Preview
          geoData={props.geoData}
          slow={status === 'slow'}
          failed={status === 'failed'}
          retry={retry}
        />
      )}
    </div>
  );
}
