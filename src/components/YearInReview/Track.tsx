import { useReviewText } from './language';
import { useMemo } from 'react';
import type { Activity } from '@/utils/utils';
import { trace } from './review';

export function Track({ item, delay }: { item: Activity; delay?: number }) {
  const { t } = useReviewText();
  const path = useMemo(() => trace(item), [item]);
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={t(item.name) + t('轨迹')}>
      <path
        d={path}
        style={
          delay === undefined ? undefined : { animationDelay: delay + 'ms' }
        }
        pathLength="1"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
