import { useMemo } from 'react';
import type { Activity } from '@/utils/utils';
import { trace } from './review';

export function Track({ item }: { item: Activity }) {
  const path = useMemo(() => trace(item), [item]);
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={item.name + '轨迹'}>
      <path
        d={path}
        pathLength="1"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
