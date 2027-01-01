import wheelSvg from '../../../assets/year_2026.svg?raw';

const svg = wheelSvg
  .replaceAll('fill="#1a1a1a"', 'fill="none"')
  .replaceAll('fill="#e1ed5e"', 'fill="#ceff00"');

export const distanceWheel =
  'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
