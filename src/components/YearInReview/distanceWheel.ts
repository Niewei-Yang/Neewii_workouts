import wheelSvg from '../../../assets/year_2026.svg?raw';
import { monthName } from './language';

function wheelUrl(fr: boolean) {
  let svg = wheelSvg
    .replaceAll('fill="#1a1a1a"', 'fill="none"')
    .replaceAll('fill="#e1ed5e"', 'fill="#ceff00"');
  if (fr) {
    const months = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    months.forEach((name, i) => {
      svg = svg.replace('>' + name + '<', '>' + monthName(i) + '<');
    });
  }
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
const wheels = [wheelUrl(false), wheelUrl(true)];
export const distanceWheel = (fr: boolean) => wheels[Number(fr)];
