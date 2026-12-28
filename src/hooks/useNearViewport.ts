import { useEffect, useRef, useState } from 'react';

// Once mounted, keep the chart and its interaction state when scrolling away.
export function useNearViewport() {
  const container = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!container.current || !('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  return { container, visible };
}
