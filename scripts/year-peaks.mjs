// One representative outing per month. Keep the reader independent of the
// full GPS, power and heart-rate streams. Run with node scripts/year-peaks.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { format } from 'prettier';

const outings = [
  17083077410, 17480942738, 17726702089, 18247226666, 18619730352, 19081316815,
  19357063286, 19944210251, 20045338250, 20536849090, 21150199635, 21469247202,
];

const peaks = outings.map((id) => {
  const file = new URL(
    `../public/data/activity-timelines/${id}.json`,
    import.meta.url
  );
  const { elevation_bins } = JSON.parse(readFileSync(file, 'utf8'));
  const values = elevation_bins.map((bin) => bin[2]).filter(Number.isFinite);
  if (!values.length) throw new Error(`Missing elevation for ${id}`);
  // Preserve local summits and valleys in chronological order.
  const profile = [];
  const step = Math.ceil(values.length / 100);
  for (let i = 0; i < values.length; i += step) {
    const bin = values.slice(i, i + step);
    const low = Math.min(...bin);
    const high = Math.max(...bin);
    profile.push(
      ...(bin.indexOf(low) < bin.indexOf(high) ? [low, high] : [high, low])
    );
  }
  return { id, profile: profile.map(Math.round) };
});
writeFileSync(
  new URL('../src/components/YearInReview/peaks.json', import.meta.url),
  await format(JSON.stringify(peaks), { parser: 'json' })
);
