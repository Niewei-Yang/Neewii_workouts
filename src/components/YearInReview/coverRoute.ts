import polyline from '@mapbox/polyline';
import { trace, type Report } from './review';
import relief from './songshan.webp';

// SRTM relief in Web Mercator, a 1.06° square centred on the Songshan loop.
const mercator = (lat: number) =>
  (180 / Math.PI) * Math.asinh(Math.tan((lat * Math.PI) / 180));

export function coverRoute(r: Report) {
  const item = r.longest?.summary_polyline
    ? r.longest
    : r.items
        .filter((i) => i.summary_polyline)
        .sort((a, b) => b.distance - a.distance)[0];
  if (!item) return null;
  const points = polyline
    .decode(item.summary_polyline || '')
    .map(([lat, lon]) => [
      50 + ((lon - 116.02) * 100) / 1.06,
      50 + ((mercator(40.44) - mercator(lat)) * 100) / 1.06,
    ]);
  const mapped =
    points.length > 1 &&
    points.every(([x, y]) => x > 4 && x < 96 && y > 4 && y < 96) &&
    Math.max(...points.map((p) => p[1])) -
      Math.min(...points.map((p) => p[1])) >
      35;
  const path = mapped
    ? 'M' + points.map((p) => p.map((n) => n.toFixed(2)).join(',')).join(' ')
    : trace(item);
  if (!path) return null;
  const [x, y] = path.slice(1).split(' ')[0].split(',').map(Number);
  return { item, path, x, y, relief: mapped ? relief : undefined };
}
