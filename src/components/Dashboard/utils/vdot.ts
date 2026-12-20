import { INTENSITY_COLORS } from './paceTimeline';

// Daniels–Gilbert equations, using minutes and metres per minute.
export function vdotFrom5k(seconds: number) {
  const minutes = seconds / 60;
  const speed = 5000 / minutes;
  const oxygen = -4.6 + 0.182258 * speed + 0.000104 * speed ** 2;
  const fraction =
    0.8 +
    0.1894393 * Math.exp(-0.012778 * minutes) +
    0.2989558 * Math.exp(-0.1932605 * minutes);
  return oxygen / fraction;
}

// Daniels table anchors: VDOT, 5K seconds, then E/M/T/I/R in seconds/km.
// https://treningbiegacza.pl/wp-content/uploads/2024/11/bieganie-metoda-danielsa-treningbiegacza.pdf
const targets = [
  [30, 1840, 457, 411, 384, 355, 340],
  [40, 1448, 367, 327, 306, 282, 265],
  [45, 1310, 334, 296, 278, 256, 240],
  [50, 1197, 307, 272, 255, 235, 217.5],
  [53, 1138, 293, 258, 244, 224, 210],
  [55, 1102, 285, 250, 236, 217, 202.5],
  [60, 1023, 265, 232, 220, 203, 187.5],
  [65, 954, 249, 217, 206, 190, 175],
  [70, 895, 234, 205, 194, 179, 162.5],
  [75, 843, 221, 193, 184, 169, 152.5],
  [80, 798, 210, 182, 174, 161, 145],
  [85, 757, 200, 172, 166, 153, 137.5],
];

function trainingPaces(seconds: number) {
  const score = Math.round(vdotFrom5k(seconds));
  const upper = targets.findIndex(([vdot]) => vdot >= score);
  if (upper < 0 || score < targets[0][0]) {
    // Outside the table, scale the nearest row by the ratio of 5K times.
    const row = upper < 0 ? targets[targets.length - 1] : targets[0];
    return row.slice(2).map((pace) => (pace * seconds) / row[1]);
  }
  const high = targets[upper];
  if (score === high[0]) return high.slice(2);
  const low = targets[upper - 1];
  const weight = (score - low[0]) / (high[0] - low[0]);
  return low.slice(2).map((pace, i) => pace + weight * (high[i + 2] - pace));
}

// Chart-specific lower bounds. Midpoint ties go to the faster zone.
export function vdotPaceBands(seconds: number) {
  const [easy, marathon, threshold, interval, repetition] =
    trainingPaces(seconds);
  const boundary = (a: number, b: number) => Math.floor((a + b) / 2) + 1;
  return [
    { min: Math.round(easy * 1.13), color: INTENSITY_COLORS[0] },
    { min: boundary(easy, marathon), color: INTENSITY_COLORS[1] },
    { min: boundary(marathon, threshold), color: INTENSITY_COLORS[2] },
    { min: boundary(threshold, interval), color: INTENSITY_COLORS[4] },
    { min: boundary(interval, repetition), color: INTENSITY_COLORS[5] },
    { min: 0, color: INTENSITY_COLORS[6] },
  ];
}
