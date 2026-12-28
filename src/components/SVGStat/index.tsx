import { useNearViewport } from '@/hooks/useNearViewport';
import { lazy, Suspense, useEffect } from 'react';
import { totalStat } from '@assets/index';
import { loadSvgComponent } from '@/utils/svgUtils';
import { initSvgColorAdjustments } from '@/utils/colorUtils';

// Lazy load both github.svg and grid.svg
const GithubSvg = lazy(() => loadSvgComponent(totalStat, './github.svg'));

const GridSvg = lazy(() => loadSvgComponent(totalStat, './grid.svg'));

function Charts() {
  useEffect(initSvgColorAdjustments, []);
  return (
    <>
      <GithubSvg className="github-svg mt-4 h-auto w-full" />
      <GridSvg className="grid-svg mt-4 h-auto w-full" />
    </>
  );
}

export default function SVGStat() {
  const { container, visible } = useNearViewport();
  return (
    <div id="svgStat" ref={container}>
      {visible && (
        <Suspense fallback={<div className="text-center">Loading...</div>}>
          <Charts />
        </Suspense>
      )}
    </div>
  );
}
