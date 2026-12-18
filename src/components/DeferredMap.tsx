import {
  Component,
  lazy,
  Suspense,
  useState,
  useEffect,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { MAP_HEIGHT } from '@/utils/const';

const RunMap = lazy(() => import('./RunMap'));
class MapBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <MapMessage failed /> : this.props.children;
  }
}
function MapMessage({ failed = false }: { failed?: boolean }) {
  return (
    <div role="status" className="p-4 text-center text-sm">
      {failed ? (
        <>
          地图暂不可用，仍可浏览运动记录。
          <button className="underline" onClick={() => location.reload()}>
            重新加载页面
          </button>
        </>
      ) : (
        '正在加载地图…'
      )}
    </div>
  );
}
export default function DeferredMap(props: ComponentProps<typeof RunMap>) {
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (ready) return;
    const timeout = setTimeout(() => setSlow(true), 15000);
    return () => clearTimeout(timeout);
  }, [ready]);
  return (
    <div style={{ minHeight: props.height ?? MAP_HEIGHT }}>
      {slow && !ready && <MapMessage failed />}
      <MapBoundary>
        <Suspense fallback={slow ? null : <MapMessage />}>
          <RunMap {...props} onReady={() => setReady(true)} />
        </Suspense>
      </MapBoundary>
    </div>
  );
}
