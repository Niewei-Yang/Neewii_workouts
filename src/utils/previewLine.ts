import type { FeatureCollection } from 'geojson';
import type { RPGeometry } from '@/static/run_countries';

// Project only the latest usable route. Keep the aspect ratio and avoid
// spreading long GPS arrays onto a mobile browser's call stack.
export function previewLine(data: FeatureCollection<RPGeometry>) {
  for (const { geometry, properties } of data.features) {
    if (geometry.type !== 'LineString' || properties?.activityType === 'Flight')
      continue;
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    const points: [number, number][] = [];
    for (const [lng, lat] of geometry.coordinates) {
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
      const y =
        (-Math.asinh(
          Math.tan((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180)
        ) *
          180) /
        Math.PI;
      const prev = points[points.length - 1]?.[0] ?? lng;
      const x = lng + 360 * Math.round((prev - lng) / 360);
      points.push([x, y]);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    if ((left === right && top === bottom) || points.length < 2) continue;
    const scale = Math.min(300 / (right - left), 140 / (bottom - top));
    const projected = points.map(
      ([x, y]) =>
        (160 + (x - (left + right) / 2) * scale).toFixed(1) +
        ',' +
        (80 + (y - (top + bottom) / 2) * scale).toFixed(1)
    );
    return {
      points: projected.join(' '),
      color: properties?.color || '#0d9488',
    };
  }
  return null;
}
