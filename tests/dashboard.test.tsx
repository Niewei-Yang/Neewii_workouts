import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import './footprints.test';
import { readFileSync } from 'node:fs';
import { previewLine } from '../src/utils/previewLine';
import { separateTracks, splitActivityData } from '../plugins/activityChunks';
import {
  ActivityDownloadError,
  downloadActivities,
  downloadTracks,
} from '../src/utils/downloadActivities';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Activity } from '../src/utils/utils';
import {
  cyclingPowerBests,
  personalBests,
  rolling5kSeconds,
} from '../src/components/Dashboard/utils/personalBests';
import { PersonalBest } from '../src/components/Dashboard/components/PersonalBest';
import { RunningScatter } from '../src/components/Dashboard/components/RunningScatter';
import {
  formatScatterPace,
  INITIAL_ROTATION,
  normalizeScatter,
  projectScatter,
  rotateScatter,
  runningSequenceColor,
  runningPoints,
  scatterDomain,
} from '../src/components/Dashboard/utils/runningScatter';
import {
  isRunning,
  isTrailRunning,
  activityTypeLabel,
  orderActivityTypes,
} from '../src/components/Dashboard/utils/activityTypes';
import { StatsCards } from '../src/components/Dashboard/components/StatsCards';
import {
  ContributionHeatmap,
  buildYearGrid,
} from '../src/components/Dashboard/components/ContributionHeatmap';
import { SummaryPage } from '../src/components/Dashboard/components/SummaryPage';
import { review } from '../src/components/YearInReview/review';
import { AVATAR, HEATMAP_AUTHOR } from '../src/components/Dashboard/config';
import { ActivityLog } from '../src/components/Dashboard/components/ActivityLog';
import { RaceSplits } from '../src/components/Dashboard/components/RaceSplits';
import {
  splitRange,
  TimelineHighlight,
} from '../src/components/Dashboard/components/TimelineHighlight';
import {
  compareActivities,
  type ActivitySortKey,
  type SortDirection,
} from '../src/components/Dashboard/utils/activitySort';
import {
  geoJsonForRuns,
  formatTemperatureRange,
  titleForType,
  typeForRun,
} from '../src/utils/utils';
import { DASHBOARD_TRAIL_RUN_COLOR } from '../src/utils/const';
import { LocaleProvider } from '../src/components/Dashboard/hooks/useLocale';
import {
  bandDurations,
  canShowElevation,
  climbSpans,
  CLIMB_GRADES,
  routePositionAtTime,
  elevationPoints,
  elevationAtTime,
  binAtTime,
  paceBand,
  rollingPowerAt,
  heartRateTimeline,
  type PaceBin,
  type PaceRun,
} from '../src/components/Dashboard/utils/paceTimeline';
import { PaceTimeline } from '../src/components/Dashboard/components/PaceTimeline';
import {
  vdotFrom5k,
  vdotPaceBands,
} from '../src/components/Dashboard/utils/vdot';
import heartRateBounds from '../src/static/strava-heart-rate-zones.json';
import powerBounds from '../src/static/strava-power-zones.json';
import { ElevationTimeline } from '../src/components/Dashboard/components/ElevationTimeline';
import {
  isTrackWallActivity,
  TRACK_WALL_COLORS,
  trackWallType,
} from '../src/components/Dashboard/utils/trackWall';
import {
  summaryKey,
  summaryChart,
  summarize,
} from '../src/components/Dashboard/utils/summary';

const today = new Date();
test('recovery parts preserve every UTF-8 byte, including oversized records', () => {
  for (const records of [
    [],
    [{ name: '骑行🚲'.repeat(8000) }],
    JSON.parse(readFileSync('src/static/activities.json', 'utf8')),
  ]) {
    const bytes = Buffer.from(JSON.stringify(records));
    const parts = splitActivityData(bytes);
    assert.ok(parts.every((part) => part.length <= 48 * 1024));
    assert.deepEqual(JSON.parse(Buffer.concat(parts).toString()), records);
  }
});

test('route files use local years and stable activity IDs without changing summary order', () => {
  const input = [
    { run_id: 21, start_date_local: '2026-01-01', summary_polyline: 'a' },
    { run_id: 17, start_date_local: '2025-12-31', summary_polyline: 'b' },
    { run_id: 11, start_date_local: '2025-02-01', summary_polyline: null },
  ];
  const { summary, tracks } = separateTracks(input);
  assert.deepEqual(
    summary,
    input.map(({ run_id, start_date_local }) => ({ run_id, start_date_local }))
  );
  assert.deepEqual(tracks.get('2026'), { 21: 'a' });
  assert.deepEqual(tracks.get('2025'), { 17: 'b' });
});

test('annual tracks recover from a truncated full response', async (t) => {
  const lines = { 12: 'abc', 34: 'xyz' };
  const bytes = Buffer.from(JSON.stringify(lines));
  const parts = splitActivityData(bytes, 5);
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string) =>
      new Response(
        url === '/full' ? bytes.subarray(0, 2) : parts[Number(url.slice(1))]
      )
  );
  assert.deepEqual(
    await downloadTracks(
      { url: '/full', bytes: bytes.length },
      parts.map((part, i) => ({ url: '/' + i, bytes: part.length }))
    ),
    lines
  );
});

test('mobile preview skips flights and missing routes and wraps the date line', () => {
  const line = (coordinates: number[][], activityType = 'Run') => ({
    type: 'Feature' as const,
    properties: { activityType },
    geometry: { type: 'LineString' as const, coordinates },
  });
  const missing = [
    line([]),
    line([
      [0, 0],
      [0, 0],
    ]),
    line(
      [
        [1, 0],
        [2, 1],
      ],
      'Flight'
    ),
  ];
  assert.equal(
    previewLine({ type: 'FeatureCollection', features: missing }),
    null
  );
  const preview = previewLine({
    type: 'FeatureCollection',
    features: [
      ...missing,
      line([
        [179, 0],
        [-179, 0],
      ]),
    ],
  });
  assert.equal(preview?.points, '10.0,80.0 310.0,80.0');
});

test('a healthy activity download makes one request', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json([])
  );
  assert.deepEqual(
    await downloadActivities({ url: '/full', bytes: 2 }, [
      { url: '/part', bytes: 2 },
    ]),
    []
  );
  assert.equal(fetch.mock.callCount(), 1);
});

test('a truncated download recovers from out-of-order parts with bounded concurrency', async (t) => {
  const records = [{ name: '骑行🚲'.repeat(20) }];
  const chunks = splitActivityData(Buffer.from(JSON.stringify(records)), 17);
  let active = 0;
  let peak = 0;
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url === '/full') return Response.json([]);
    const index = Number(url.slice(1));
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setTimeout(resolve, index % 2 ? 1 : 5));
    active--;
    return new Response(chunks[index]);
  });
  assert.deepEqual(
    await downloadActivities(
      { url: '/full', bytes: Buffer.byteLength(JSON.stringify(records)) },
      chunks.map((chunk, i) => ({ url: '/' + i, bytes: chunk.length }))
    ),
    records
  );
  assert.equal(peak, 4);
});

test('a failed recovery reports the affected file', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(null, { status: 503 })
  );
  await assert.rejects(
    downloadActivities({ url: '/full', bytes: 2 }, [
      { url: '/part', bytes: 2 },
    ]),
    (error: unknown) =>
      error instanceof ActivityDownloadError && error.url === '/part'
  );
});

test('track wall keeps individual qualifying activities and excludes short rides and transport', () => {
  const route = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';
  const activities = [
    { name: '吃个夜市', type: 'Ride', distance: 7174.6 },
    { name: 'Short run', type: 'Run', distance: 4999 },
    { name: '5 km run', type: 'Run', distance: 5000 },
    { name: 'Same route again', type: 'Run', distance: 5000 },
    { name: 'Trail run', type: 'TrailRun', distance: 5000 },
    { name: 'Short ride', type: 'Ride', distance: 19999 },
    { name: '20 km ride', type: 'Ride', distance: 20000 },
    { name: 'Gravel ride', type: 'GravelRide', distance: 20000 },
    { name: 'Short hike', type: 'Hike', distance: 4999 },
    { name: '5 km hike', type: 'Hike', distance: 5000 },
    { name: '10 km hike', type: 'Hike', distance: 10000 },
    ...['Flight', 'Train', 'RoadTrip'].map((type) => ({
      name: type,
      type,
      distance: 100000,
    })),
  ].map((activity) => ({ ...activity, summary_polyline: route }));
  assert.deepEqual(
    activities.filter(isTrackWallActivity).map((activity) => activity.name),
    [
      '5 km run',
      'Same route again',
      'Trail run',
      '20 km ride',
      'Gravel ride',
      '5 km hike',
      '10 km hike',
    ]
  );
  assert.equal(
    isTrackWallActivity({ type: 'Run', distance: 5000, summary_polyline: '' }),
    false
  );
  assert.equal(
    TRACK_WALL_COLORS[trackWallType('TrailRun')],
    DASHBOARD_TRAIL_RUN_COLOR
  );
  assert.equal(TRACK_WALL_COLORS[trackWallType('GravelRide')], '#3b82f6');
  assert.equal(TRACK_WALL_COLORS[trackWallType('Hike')], '#22c55e');
});

test('split highlight uses cumulative elapsed time including short final splits', () => {
  const splits = [
    { distance: 1000, elapsed_time: 300 },
    { distance: 1000, elapsed_time: 290 },
    { distance: 40, elapsed_time: 10 },
  ];
  assert.equal(splitRange(splits, null), undefined);
  assert.deepEqual(splitRange(splits, 2), { start: 590, end: 600 });
  const range = splitRange(splits, 1);
  assert.deepEqual(range, { start: 300, end: 590 });
  const html = renderToStaticMarkup(
    <svg>
      <TimelineHighlight range={range} duration={600} />
    </svg>
  );
  assert.match(html, /<rect x="500" width="483\.33/);
});

test('race splits use elapsed pace and label partial kilometres only for runs', () => {
  const render = (type: string, race: boolean, distance = 250) =>
    renderToStaticMarkup(
      <RaceSplits
        columns={9}
        selected={0}
        onSelect={() => {}}
        activity={{
          type,
          is_race: race,
          race_splits: [
            { distance: 1000, elapsed_time: 305, average_heartrate: 156.7 },
            { distance, elapsed_time: 60 },
          ],
        }}
      />
    );
  for (const type of ['Run', 'Trail Run']) {
    const html = render(type, true);
    assert.match(html, />bpm<.*1 km.*5:05.*157.*0\.25 km.*4:00.*—/);
    assert.doesNotMatch(html, /平均心率|末段/);
    assert.match(html, /aria-pressed="true".*aria-pressed="false"/);
  }
  assert.ok(render('Run', true, 9.9).includes('&lt;0.01 km'));
  assert.ok(render('Run', true, 10).includes('>0.01 km'));
  assert.ok(render('Run', true, 500).includes('0.50 km'));
  assert.equal(render('Ride', true), '');
  assert.equal(render('Run', false), '');
});

test('faster pace plots higher and paused intervals break the line', () => {
  const html = renderToStaticMarkup(
    <PaceTimeline
      run={{
        id: 1,
        name: 'Run',
        start_date_local: '',
        distance: 100,
        moving_time: 30,
        elapsed_time: 40,
        bins: [
          [0, 10, 300, 'running'],
          [10, 20, 240, 'running'],
          [20, 30, null, 'paused'],
          [30, 40, 300, 'running'],
        ],
      }}
    />
  );
  assert.ok(html.includes('配速 · min/km'));
  assert.ok(!html.includes('4:00–5:00'));
  const line = html.match(/<path d="([^"]+)" fill="none"/)?.[1];
  assert.ok(line);
  assert.match(line, /H500\.00M750\.00/);
  const heights = [...line.matchAll(/L[\d.]+,([\d.]+)/g)].map((m) =>
    Number(m[1])
  );
  assert.ok(heights[1] < heights[0]);
});

function chartStops(html: string) {
  return [...html.matchAll(/<stop offset="([^"]+)" stop-color="([^"]+)"/g)].map(
    ([, offset, color]) => ({ offset: Number(offset), color })
  );
}

test('running pace layers the fixed zones by speed even across a sudden acceleration', () => {
  const run: PaceRun = {
    id: 1,
    name: 'Run',
    start_date_local: '',
    distance: 100,
    moving_time: 40,
    elapsed_time: 40,
    sport_group: 'run',
    bins: [
      [0, 10, 360, 'running'],
      [10, 40, 239, 'running'],
    ],
  };
  const render = (activity: PaceRun) =>
    renderToStaticMarkup(<PaceTimeline run={activity} />);
  const html = render(run);
  assert.match(html, /stroke="url\(#[^"]+-pace\)"/);
  assert.match(html, /fill="url\(#[^"]+-pace\)" fill-opacity="0.48"/);
  assert.ok(html.includes('x2="0" y1="68" y2="4"'));
  const stops = chartStops(html);
  assert.deepEqual(
    [...new Set(stops.map((s) => s.color))],
    ['#40cb40', '#ffff4e', '#ffbf4e', '#ff804d', '#ff4487', '#a673ff']
  );
  assert.equal(stops[2].offset, (1 / 330 - 1 / 360) / (1 / 239 - 1 / 360));
  assert.equal(stops[2].offset, stops[3].offset);
  const flat = render({ ...run, bins: [[0, 40, 300, 'running']] });
  assert.deepEqual(chartStops(flat), [{ offset: 0, color: '#ffbf4e' }]);
  assert.doesNotMatch(render({ ...run, sport_group: 'hike' }), /-pace\)"/);
  assert.doesNotMatch(html, /慢|快|title="[^"]+ min\/km"/);
});

test('running heart rate is conditional, uses BPM and shares the time readout', () => {
  const run = {
    id: 1,
    name: 'Run',
    start_date_local: '',
    distance: 100,
    moving_time: 30,
    elapsed_time: 30,
    sport_group: 'run' as const,
    bins: [[0, 30, 300, 'running']] as PaceBin[],
  };
  assert.equal(heartRateTimeline(run), null);
  assert.equal(
    heartRateTimeline({ ...run, heartrate_bins: [[0, 30, 0, 'running']] }),
    null
  );
  assert.equal(
    heartRateTimeline({ ...run, heartrate_bins: [[0, 30, null, 'unknown']] }),
    null
  );
  const heartrate_bins: PaceBin[] = [
    [0, 10, heartRateBounds[1] - 1, 'running'],
    [10, 20, heartRateBounds[2], 'running'],
    [20, 30, null, 'unknown'],
  ];
  assert.equal(
    heartRateTimeline({ ...run, sport_group: 'hike', heartrate_bins }),
    null
  );
  const heart = heartRateTimeline({ ...run, heartrate_bins })!;
  const html = renderToStaticMarkup(
    <PaceTimeline run={heart} cursor={15} showReadout={false} />
  );
  assert.ok(html.includes('心率 · bpm'));
  assert.match(html, /stroke="url\(#[^"]+-heartrate\)"/);
  assert.match(html, /stop-color="#e8a6b4".*stop-color="#ff5148"/);
  assert.ok(html.includes(`0:15 · ${heartRateBounds[2]} bpm (Z3)`));
  assert.ok(html.includes('stroke-linejoin="round"'));
  assert.ok(html.includes('fill="url(#'));
  assert.ok(!html.includes('aria-live'));
  assert.equal(heartRateBounds.length, 5);
  heartRateBounds.slice(1).forEach((min, i) => {
    assert.equal(paceBand([0, 10, min - 0.6, 'running'], 'heartrate'), i);
    assert.equal(paceBand([0, 10, min - 0.5, 'running'], 'heartrate'), i + 1);
    assert.equal(paceBand([0, 10, min, 'running'], 'heartrate'), i + 1);
  });
  assert.equal(paceBand([0, 10, 0, 'running'], 'heartrate'), 8);
  assert.equal(paceBand([0, 10, NaN, 'running'], 'heartrate'), 8);
  const readout = renderToStaticMarkup(
    <PaceTimeline run={run} cursor={15} heartRateValue={155} />
  );
  assert.ok(readout.includes('0:15 · 5:00 /km · 155 bpm'));
  const missing = renderToStaticMarkup(
    <PaceTimeline run={heart} cursor={25} />
  );
  assert.ok(missing.includes('0:25 · —'));
});

test('running and cycling heart rate share five red layers at rounded BPM thresholds', () => {
  const run: PaceRun = {
    id: 1,
    name: 'Workout',
    start_date_local: '',
    distance: 100,
    moving_time: 20,
    elapsed_time: 20,
    bins: [],
    heartrate_bins: [
      [0, 10, 100, 'running'],
      [10, 20, 200, 'running'],
    ],
  };
  for (const sport_group of ['run', 'ride'] as const) {
    const heart = heartRateTimeline({ ...run, sport_group })!;
    const html = renderToStaticMarkup(<PaceTimeline run={heart} cursor={15} />);
    assert.match(html, /fill="url\(#[^"]+-heartrate\)" fill-opacity="0.48"/);
    assert.ok(html.includes('x2="0" y1="68" y2="4"'));
    assert.ok(html.includes('200 bpm (Z5)'));
    const stops = chartStops(html);
    assert.deepEqual(
      [...new Set(stops.map((s) => s.color))],
      ['#e8a6b4', '#ff8080', '#ff5148', '#f51d38', '#cc0046']
    );
    assert.deepEqual(
      stops.slice(1).map((s) => s.offset),
      heartRateBounds
        .slice(1)
        .flatMap((min) => Array(2).fill((min - 0.5 - 100) / 100))
    );
    const steady = renderToStaticMarkup(
      <PaceTimeline run={{ ...heart, bins: [[0, 20, 160, 'running']] }} />
    );
    assert.deepEqual(chartStops(steady), [{ offset: 0, color: '#ff5148' }]);
  }
});

test('hiking elevation has its own readout and time axis without pace', () => {
  const html = renderToStaticMarkup(
    <ElevationTimeline
      run={{
        id: 1,
        name: 'Hike',
        start_date_local: '',
        distance: 100,
        moving_time: 60,
        elapsed_time: 60,
        sport_group: 'hike',
        bins: [],
        elevation_bins: [[0, 60, 120, 'running']],
      }}
      cursor={30}
      showReadout
      showAxis
    />
  );
  assert.ok(html.includes('0:30 · 120 m'));
  assert.ok(html.includes('aria-live'));
  assert.ok(html.includes('1:00'));
  assert.ok(!html.includes('min/km'));
});

test('cycling power and speed share one readout in W and km/h', () => {
  const run = {
    id: 1,
    name: 'Ride',
    start_date_local: '',
    distance: 100,
    moving_time: 30,
    elapsed_time: 30,
    metric: 'power' as const,
    sport_group: 'ride' as const,
    bins: [[0, 30, powerBounds[1], 'running']] as PaceBin[],
  };
  const html = renderToStaticMarkup(
    <PaceTimeline
      run={run}
      cursor={15}
      speedValue={32.5}
      heartRateValue={heartRateBounds[2]}
      elevationValue={100}
      showAxis={false}
    />
  );
  assert.ok(
    html.includes(
      `0:15 · ${powerBounds[1]} W (Z2) · 32.5 km/h · ${heartRateBounds[2]} bpm (Z3) · 100 m`
    )
  );
  const heart = heartRateTimeline({
    ...run,
    heartrate_bins: [[0, 30, heartRateBounds[2], 'running']],
  });
  assert.ok(heart);
  const strip = renderToStaticMarkup(
    <PaceTimeline run={heart} cursor={15} showReadout={false} />
  );
  assert.match(strip, /stroke="url\(#[^"]+-heartrate\)"/);
  assert.ok(strip.includes('stop-color="#ff5148"'));
  assert.ok(strip.includes(`${heartRateBounds[2]} bpm (Z3)`));
  assert.ok(!strip.includes('aria-live'));
  assert.equal(heartRateTimeline({ ...run, heartrate_bins: [] }), null);
  const speed = renderToStaticMarkup(
    <PaceTimeline
      run={{ ...run, metric: 'pace', bins: [[0, 30, 120, 'running']] }}
      cursor={15}
      heartRateValue={heartRateBounds[1]}
      showReadout={false}
    />
  );
  assert.ok(speed.includes('速度 · km/h'));
  assert.ok(
    speed.includes(`0:15 · 30.0 km/h · ${heartRateBounds[1]} bpm (Z2)`)
  );
  assert.ok(!speed.includes('aria-live'));
});
test('map cursor uses timestamped coordinates and does not cross GPS gaps', () => {
  assert.deepEqual(
    routePositionAtTime(
      [
        [0, 116, 40],
        [10, 118, 42],
      ],
      5
    ),
    [117, 41]
  );
  assert.deepEqual(
    routePositionAtTime(
      [
        [0, 116, 40],
        [60, 118, 42],
      ],
      30
    ),
    [116, 40]
  );
  assert.deepEqual(
    routePositionAtTime(
      [
        [0, 116, 40],
        [10, null, null],
      ],
      5
    ),
    [116, 40]
  );
  assert.equal(routePositionAtTime([[10, 116, 40]], 0), null);
  assert.deepEqual(routePositionAtTime([[10, 116, 40]], 10), [116, 40]);
  assert.equal(routePositionAtTime([], 10), null);
  assert.deepEqual(
    routePositionAtTime(
      [
        [0, 116, 40],
        [10, null, null],
        [20, null, null],
        [30, 118, 42],
      ],
      20
    ),
    [116, 40]
  );
  assert.deepEqual(
    routePositionAtTime(
      [
        [0, 116, 40],
        [10, null, null],
      ],
      100
    ),
    [116, 40]
  );
  assert.equal(
    routePositionAtTime(
      [
        [0, null, null],
        [10, 118, 42],
      ],
      5
    ),
    null
  );
  assert.deepEqual(
    routePositionAtTime(
      [
        [0, 179, 40],
        [10, -179, 40],
      ],
      5
    ),
    [-180, 40]
  );
});
test('official climb classes colour the elevation contour with harder overlaps on top', () => {
  const climbs = [
    { segment_id: 1, name: 'Cat 2 climb', category: 3, start: 10, end: 20 },
    { segment_id: 2, name: 'Cat 4 climb', category: 1, start: -10, end: 40 },
    { segment_id: 3, name: 'Not classified', category: 0, start: 0, end: 30 },
  ];
  const spans = climbSpans(climbs, 30);
  assert.deepEqual(
    spans.map((c) => [c.category, c.start, c.end]),
    [
      [1, 0, 30],
      [3, 10, 20],
    ]
  );
  assert.equal(CLIMB_GRADES.find((c) => c.category === 5)?.label, 'HC');
  const html = renderToStaticMarkup(
    <ElevationTimeline
      run={{
        id: 1,
        name: 'Ride',
        start_date_local: '',
        distance: 100,
        moving_time: 30,
        elapsed_time: 30,
        bins: [],
        elevation_bins: [[0, 30, 100, 'running']],
        climbs,
      }}
    />
  );
  assert.ok(html.includes('<clipPath'));
  assert.ok(
    html.indexOf('data-climb-category="1"') <
      html.indexOf('data-climb-category="3"')
  );
  assert.ok(html.includes('2级 · Cat 2 climb'));
  assert.ok(!html.includes('data-climb-category="0"'));
});
test('altitude gaps connect linearly and the upper strip includes the shared altitude value', () => {
  const bins: PaceBin[] = [
    [0, 10, 0, 'running'],
    [10, 20, null, 'unknown'],
    [20, 30, 200, 'running'],
  ];
  const points = elevationPoints(bins, 30);
  assert.equal(elevationAtTime(points, 15), 100);
  assert.equal(elevationAtTime(points, 0), 0);
  assert.equal(elevationAtTime(points, 30), 200);
  assert.equal(elevationAtTime([], 5), null);
  const run = {
    id: 1,
    name: 'Ride',
    start_date_local: '',
    distance: 100,
    moving_time: 30,
    elapsed_time: 30,
    metric: 'power' as const,
    bins: [[0, 30, 150, 'running']] as PaceBin[],
    elevation_bins: bins,
  };
  const upper = renderToStaticMarkup(
    <PaceTimeline run={run} cursor={15} elevationValue={100} />
  );
  assert.match(upper, /0:15 · 150 W \(Z[1-7]\) · 100 m/);
  const lower = renderToStaticMarkup(
    <ElevationTimeline run={run} points={points} cursor={15} />
  );
  assert.ok(lower.includes('aria-valuenow="15"'));
  assert.ok(lower.includes('<path'));
  assert.ok(!lower.includes('<pattern'));
  assert.ok(!lower.includes('aria-live'));
});
test('elevation preview requires run/ride/hike and strictly more than 200m gain', () => {
  assert.equal(canShowElevation('Ride', 200), false);
  assert.equal(canShowElevation('Ride', 200.1), true);
  assert.equal(canShowElevation('Trail Run', 201), true);
  assert.equal(canShowElevation('Run', null), false);
  assert.equal(canShowElevation('Hike', 201), true);
  assert.equal(canShowElevation('Hiking', 200), false);
  assert.equal(canShowElevation('Workout', 1000), false);
  const html = renderToStaticMarkup(
    <ElevationTimeline
      run={{
        id: 1,
        name: 'Ride',
        start_date_local: '',
        distance: 100,
        moving_time: 60,
        elapsed_time: 60,
        bins: [],
        elevation_bins: [
          [0, 30, 0, 'running'],
          [30, 60, 100, 'running'],
        ],
      }}
    />
  );
  assert.ok(html.includes('海拔 · m'));
  assert.ok(html.includes('随时间变化的海拔'));
  assert.ok(html.includes('aria-valuemax="60"'));
});
test('pace bands use exact boundaries, preserve pauses and account for every elapsed second', () => {
  const bins: PaceBin[] = [
    [0, 20, 420, 'running'],
    [20, 30, 360, 'running'],
    [30, 35, 239.9, 'running'],
    [35, 45, null, 'paused'],
    [45, 60, null, 'unknown'],
  ];
  assert.deepEqual(
    bins.map((bin) => paceBand(bin)),
    [0, 1, 6, 7, 8]
  );
  assert.deepEqual(bandDurations(bins), [20, 10, 0, 0, 0, 0, 5, 10, 15]);
  assert.equal(binAtTime(bins, 20), bins[1]);
  assert.equal(binAtTime(bins, 60), bins[4]);
  assert.equal(binAtTime(bins, -1), undefined);
  const html = renderToStaticMarkup(
    <PaceTimeline
      run={{
        id: 1,
        name: 'Run',
        start_date_local: '',
        distance: 100,
        moving_time: 35,
        elapsed_time: 60,
        bins,
      }}
    />
  );
  assert.ok(html.includes('role="slider"'));
  assert.ok(html.includes('aria-valuemax="60"'));
  assert.ok(html.includes('暂停／静止'));
  assert.ok(html.includes('数据缺失'));
});
test('30s power uses elapsed time and restarts after gaps and pauses', () => {
  const bins: PaceBin[] = [
    [0, 10, 300, 'running'],
    [10, 20, 0, 'running'],
    [20, 30, 150, 'running'],
    [30, 35, 600, 'running'],
    [35, 40, null, 'unknown'],
    [40, 45, 200, 'running'],
    [45, 50, null, 'paused'],
    [50, 60, 0, 'running'],
    [65, 70, 400, 'running'],
  ];
  assert.equal(rollingPowerAt(bins, 0, 0), 300);
  assert.equal(rollingPowerAt(bins, 1, 15), 200);
  assert.equal(rollingPowerAt(bins, 2, 30), 150);
  assert.equal(rollingPowerAt(bins, 3, 35), 200);
  assert.equal(rollingPowerAt(bins, 4, 38), null);
  assert.equal(rollingPowerAt(bins, 5, 40), 200);
  assert.equal(rollingPowerAt(bins, 5, 45), 200);
  assert.equal(rollingPowerAt(bins, 6, 50), null);
  assert.equal(rollingPowerAt(bins, 7, 60), 0);
  assert.equal(rollingPowerAt(bins, 8, 70), 400);
});

test('power chart and cursor use trailing watts at the same time', () => {
  const run: PaceRun = {
    id: 2,
    name: 'Ride',
    start_date_local: '',
    distance: 100,
    moving_time: 40,
    elapsed_time: 40,
    metric: 'power',
    sport_group: 'ride',
    bins: [
      [0, 10, 300, 'running'],
      [10, 20, 0, 'running'],
      [20, 30, 150, 'running'],
      [30, 40, 600, 'running'],
    ],
  };
  const html = renderToStaticMarkup(<PaceTimeline run={run} cursor={30} />);
  assert.ok(html.includes('30s 平均功率 · W'));
  assert.ok(html.includes('150–300'));
  assert.ok(html.includes('0:30 · 150 W (Z2)'));
  assert.ok(html.includes('L750.00,36.00L1000.00,14.67V68'));
  assert.ok(!html.includes('#a673ff'));
  assert.equal(run.bins[3][2], 600);
});

test('cycling power gradient and readout follow Strava watt boundaries', () => {
  assert.equal(powerBounds.length, 7);
  const bins: PaceBin[] = powerBounds.map((watts, i) => [
    i * 30,
    (i + 1) * 30,
    watts,
    'running',
  ]);
  bins.push(
    [210, 220, 500, 'running'],
    [220, 230, 0, 'paused'],
    [230, 240, null, 'unknown']
  );
  const run: PaceRun = {
    id: 2,
    name: 'Ride',
    start_date_local: '',
    distance: 100,
    moving_time: 220,
    elapsed_time: 240,
    metric: 'power',
    sport_group: 'ride',
    device_watts: false,
    bins,
  };
  const render = (cursor: number) =>
    renderToStaticMarkup(<PaceTimeline run={run} cursor={cursor} />);
  const html = render(0);
  assert.ok(html.includes('30s 平均估算功率 · W'));
  assert.ok(html.includes('x2="0" y1="68" y2="4"'));
  assert.match(html, /fill="url\(#[^"]+-power\)" fill-opacity="0.48"/);
  assert.match(html, /stroke="url\(#[^"]+-power\)"/);
  assert.match(html, /stop-color="#39c5a8".*stop-color="#a673ff"/);
  const stops = chartStops(html);
  const max = (powerBounds[6] * 20 + 500 * 10) / 30;
  powerBounds.forEach((min, i) => {
    assert.ok(render((i + 1) * 30).includes(`${min} W (Z${i + 1})`));
    if (i > 0) {
      assert.equal(stops[2 * i].offset, (min - 0.5) / max);
      assert.equal(stops[2 * i - 1].offset, stops[2 * i].offset);
      assert.equal(
        paceBand([0, 1, min - 0.6, 'running'], 'power', 'ride'),
        i - 1
      );
      assert.equal(paceBand([0, 1, min - 0.5, 'running'], 'power', 'ride'), i);
    }
  });
  assert.doesNotMatch(render(220), /W \(Z/);
  assert.doesNotMatch(render(230), /W \(Z/);
});

test('cycling timelines use watts including zero and distinct cycling pace bands', () => {
  assert.equal(paceBand([0, 10, 0, 'running'], 'power', 'ride'), 0);
  assert.equal(paceBand([0, 10, null, 'unknown'], 'power', 'ride'), 8);
  assert.equal(paceBand([0, 10, 120, 'running'], 'pace', 'ride'), 3);
  const html = renderToStaticMarkup(
    <PaceTimeline
      run={{
        id: 2,
        name: 'Ride',
        start_date_local: '',
        distance: 100,
        moving_time: 10,
        elapsed_time: 10,
        metric: 'power',
        sport_group: 'ride',
        device_watts: true,
        bins: [[0, 10, 0, 'running']],
      }}
    />
  );
  assert.ok(html.includes('功率 · W'));
  assert.ok(html.includes('功率 · W随时间变化的折线图'));
  assert.ok(html.includes('M0.00,68.00L1000.00,68.00'));
  assert.ok(!html.includes('配速 · min/km'));
});
const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')} 08:00:00`;
const activity = (extra: Partial<Activity> = {}): Activity => ({
  run_id: 1,
  name: 'Run',
  source: 'strava',
  type: 'Run',
  distance: 7000,
  moving_time: '0:30:00',
  start_date: date,
  start_date_local: date,
  average_speed: 3,
  elevation_gain: 0,
  streak: 1,
  ...extra,
});

test('year in review assigns each 1,000 km to the ride that reached it in local date order', () => {
  const ride = (run_id: number, day: string, distance: number) =>
    activity({
      run_id,
      type: 'Ride',
      start_date_local: day + ' 08:00:00',
      distance,
    });
  const result = review(
    [
      ride(5, '2026-10-22', 40000),
      ride(2, '2026-03-01', 999999.9),
      ride(1, '2025-12-31', 150000),
      activity({ start_date_local: '2026-03-02 12:00:00', distance: 5000 }),
      ride(3, '2026-03-03', 0.1),
      ride(4, '2026-10-21', 970000),
    ],
    2026
  );
  assert.deepEqual(
    result?.rideMilestones.map(({ km, ride }) => [km, ride.run_id]),
    [
      [1000, 3],
      [2000, 5],
    ]
  );
});

test('running scatter converts units and skips invalid or non-running records', () => {
  const run = activity({ average_speed: 1000 / 305, average_heartrate: 152 });
  const trail = activity({ ...run, run_id: 2, type: 'Trail Run' });
  const virtual = activity({ ...run, run_id: 3, type: 'VirtualRun' });
  const points = runningPoints([
    run,
    trail,
    virtual,
    activity({ ...run, type: 'Ride' }),
    activity({ ...run, average_heartrate: null }),
    activity({ ...run, average_heartrate: 0 }),
    activity({ ...run, average_heartrate: NaN }),
    activity({ ...run, average_speed: 0 }),
    activity({ ...run, average_speed: Infinity }),
    activity({ ...run, average_speed: -3 }),
    activity({ ...run, distance: 0 }),
    activity({ ...run, distance: Infinity }),
    activity({ ...run, start_date_local: 'invalid' }),
  ]);
  assert.equal(points.length, 3);
  assert.equal(points[0].pace, 305);
  assert.equal(points[0].distance, 7);
  assert.equal(points[0].heartRate, 152);
  assert.equal(formatScatterPace(points[0].pace), '5:05');
  assert.equal(formatScatterPace(299.9), '5:00');
});

test('running scatter handles a single value and rotates all three dimensions', () => {
  for (const values of [[], [150], [150, 150], [120, 180]]) {
    const domain = scatterDomain(values);
    assert.ok(domain[1] > domain[0]);
    values.forEach((value) => {
      const normalized = normalizeScatter(value, domain);
      assert.ok(normalized > -1 && normalized < 1);
    });
  }
  const point: [number, number, number] = [0.5, -0.4, 0.8];
  const front = projectScatter(point, { yaw: 0, pitch: 0 });
  const side = projectScatter(point, { yaw: Math.PI / 2, pitch: 0 });
  const tilted = projectScatter(point, { yaw: -0.65, pitch: 0.35 });
  assert.equal(front.x, 290);
  assert.equal(front.y, 115);
  assert.equal(side.x, 200);
  assert.notEqual(tilted.y, front.y);
  // Rotation preserves distance in the camera's three-dimensional space.
  const squaredRadius =
    ((tilted.x - 240) / 100) ** 2 +
    ((tilted.y - 195) / 100) ** 2 +
    tilted.depth ** 2;
  assert.ok(
    Math.abs(
      squaredRadius - point.reduce((sum, value) => sum + value ** 2, 0)
    ) < 1e-10
  );
  assert.equal(runningSequenceColor(0, 3), 'oklch(70% 0.17 260.00)');
  assert.equal(runningSequenceColor(1, 3), 'oklch(70% 0.17 150.00)');
  assert.equal(runningSequenceColor(2, 3), 'oklch(70% 0.17 40.00)');
  assert.equal(runningSequenceColor(0, 1), 'oklch(70% 0.17 40.00)');
  const inverted = rotateScatter({ yaw: 0, pitch: 0 }, 0, Math.PI);
  assert.ok(Math.abs(inverted.pitch) > 3);
  const upsideDown = projectScatter(point, inverted);
  assert.ok(upsideDown.y > 195);
  const fullTurn = rotateScatter(INITIAL_ROTATION, Math.PI * 2, Math.PI * 2);
  assert.ok(Math.abs(fullTurn.yaw - INITIAL_ROTATION.yaw) < 1e-10);
  assert.ok(Math.abs(fullTurn.pitch - INITIAL_ROTATION.pitch) < 1e-10);
});

test('running scatter renders dates, labelled axes and a missing-data state', () => {
  const run = activity({ average_heartrate: 152, average_speed: 1000 / 305 });
  const html = renderToStaticMarkup(
    <RunningScatter
      activities={[run, activity({ run_id: 2 })]}
      selectedActivity={run}
    />
  );
  assert.ok(html.includes('平均配速 /km'));
  assert.ok(html.includes('平均心率 bpm'));
  assert.ok(!html.includes('距离 km'));
  assert.ok(html.includes('5:05 /km'));
  assert.ok(html.includes('152 bpm'));
  assert.ok(html.includes('7.00 km'));
  assert.ok(html.includes(run.start_date_local.slice(0, 10)));
  assert.ok(html.includes('全屏查看'));
  assert.ok(html.includes('跑步次数颜色图例'));
  assert.ok(!html.includes('向左旋转'));
  assert.ok(!html.includes('向右旋转'));
  assert.ok(!html.includes('向上旋转'));
  assert.ok(!html.includes('向下旋转'));
  assert.ok(!html.includes('已跳过'));
  assert.ok(!html.includes('Home 重置'));
  assert.ok(!html.includes('每个点代表一次跑步'));
  assert.ok(!html.includes('NaN'));
  const empty = renderToStaticMarkup(
    <RunningScatter activities={[activity()]} />
  );
  assert.ok(empty.includes('暂无配速、心率和距离完整的跑步数据'));
  assert.ok(!empty.includes('viewBox="0 0 480 400"'));
});

test('running scatter puts heart rate vertically and colours by run count despite unequal date gaps', () => {
  const runs = [
    activity({
      run_id: 1,
      start_date_local: '2016-01-01 08:00:00',
      average_heartrate: 100,
    }),
    activity({
      run_id: 2,
      start_date_local: '2026-01-01 08:00:00',
      average_heartrate: 140,
    }),
    activity({
      run_id: 3,
      start_date_local: '2026-01-02 08:00:00',
      average_heartrate: 180,
    }),
  ];
  const html = renderToStaticMarkup(
    <RunningScatter activities={[runs[2], runs[0], runs[1]]} />
  );
  const dots = [...html.matchAll(/<circle\b[^>]+>/g)].map(([tag]) => ({
    x: Number(tag.match(/cx="([^"]+)"/)![1]),
    y: Number(tag.match(/cy="([^"]+)"/)![1]),
    color: tag.match(/fill="([^"]+)"/)![1],
    label: tag.match(/aria-label="([^"]+)"/)![1],
  }));
  const ordered = runs.map(
    (run) =>
      dots.find((dot) => dot.label.includes(run.start_date_local.slice(0, 10)))!
  );
  assert.equal(ordered[0].x, ordered[2].x);
  assert.ok(ordered[2].y < ordered[0].y);
  assert.deepEqual(
    ordered.map((dot) => dot.color),
    [
      'oklch(70% 0.17 260.00)',
      'oklch(70% 0.17 150.00)',
      'oklch(70% 0.17 40.00)',
    ]
  );
});

test('rolling 5K includes the current effort and excludes future, expired and cycling records', () => {
  const effort = (start_date: string, elapsed_time: number, type = 'Run') =>
    activity({
      type,
      start_date,
      best_efforts: [{ name: '5K', distance: 5000, elapsed_time }],
    });
  const selected = effort('2026-01-01 12:00:00+00:00', 1500);
  const history = [
    effort('2026-01-01 12:00:01+00:00', 1000),
    effort('2025-10-03 12:00:00+00:00', 1100),
    effort('2025-12-25 12:00:00+00:00', 900, 'Ride'),
  ];
  assert.equal(rolling5kSeconds(history, selected), undefined);
  history.push(selected);
  assert.equal(rolling5kSeconds(history, selected), 1500);
  history.push(effort('2025-10-03 12:00:01+00:00', 1300, 'Trail Run'));
  assert.equal(rolling5kSeconds(history, selected), 1300);
  assert.equal(rolling5kSeconds(history, history[2]), undefined);
});

test('a new 5K PB changes zones from that run onward, even on the same day', () => {
  const morning = activity({
    run_id: 1,
    start_date: '2026-12-05 07:00:00+08:00',
    best_efforts: [{ name: '5K', distance: 5000, elapsed_time: 1500 }],
  });
  const race = activity({
    run_id: 2,
    start_date: '2026-12-05 15:00:00+08:00',
    best_efforts: [{ name: '5K', distance: 5000, elapsed_time: 1139 }],
  });
  const next = activity({
    run_id: 3,
    start_date: '2026-12-06 08:00:00+08:00',
  });
  const history = [next, race, morning];
  const zoneAtFiveMinutes = (run: Activity) => {
    const seconds = rolling5kSeconds(history, run);
    assert.ok(seconds);
    return vdotPaceBands(seconds).findIndex(({ min }) => 300 >= min) + 1;
  };
  assert.deepEqual([morning, race, next].map(zoneAtFiveMinutes), [5, 2, 2]);
});

test('rolling 5K maps to VDOT and six pace colors, including slow efforts', () => {
  assert.equal(vdotFrom5k(1139).toFixed(2), '52.93');
  assert.deepEqual(
    vdotPaceBands(1139).map(({ min }) => min),
    [331, 276, 252, 235, 218, 0]
  );
  assert.ok(vdotPaceBands(2660)[0].min > vdotPaceBands(1840)[0].min);
  const bin: PaceBin = [0, 10, 300, 'running'];
  const run: PaceRun = {
    id: 1,
    name: 'Run',
    start_date_local: '',
    distance: 33,
    moving_time: 10,
    elapsed_time: 10,
    bins: [bin],
  };
  const render = (seconds: number) =>
    renderToStaticMarkup(<PaceTimeline run={run} fiveKSeconds={seconds} />);
  assert.match(render(1500), /stop-color="#ff4487"/);
  assert.match(render(1139), /stop-color="#40cb40"/);
  run.bins = [331, 330, 275, 251, 234, 217].map(
    (pace, i) => [i, i + 1, pace, 'running'] as PaceBin
  );
  const colors = [
    ...render(1139).matchAll(/stop-color="(#[a-f0-9]+)"(?! stop-opacity)/g),
  ];
  assert.deepEqual(
    [...new Set(colors.map((m) => m[1]))],
    ['#39c5a8', '#40cb40', '#ffff4e', '#ff804d', '#ff4487', '#a673ff']
  );
});

test('pace readout follows the VDOT color and omits zones for gaps and fixed colors', () => {
  const run: PaceRun = {
    id: 1,
    name: 'Run',
    start_date_local: '',
    distance: 100,
    moving_time: 20,
    elapsed_time: 40,
    sport_group: 'run',
    bins: [
      [0, 10, 300, 'running'],
      [10, 20, 217, 'running'],
      [20, 30, null, 'paused'],
      [30, 40, null, 'unknown'],
    ],
  };
  const render = (cursor: number, fiveKSeconds?: number) =>
    renderToStaticMarkup(
      <PaceTimeline
        run={run}
        cursor={cursor}
        fiveKSeconds={fiveKSeconds}
        heartRateValue={155}
      />
    );
  assert.match(
    render(5, 1139),
    /aria-live="polite">0:05 · 5:00 \/km \(Z2\) · 155 bpm \(Z[1-5]\)/
  );
  assert.match(
    render(10, 1139),
    /aria-valuetext="0:10 · 3:37 \/km \(Z6\) · 155 bpm \(Z[1-5]\)"/
  );
  for (const html of [render(25, 1139), render(35, 1139), render(5)]) {
    assert.doesNotMatch(html, /\/km \(Z\d/);
  }
});

test('PB uses official elapsed-time efforts inside longer runs, not total moving time or short runs', () => {
  const short = activity({ run_id: 2, distance: 4800, moving_time: '0:01:00' });
  const long = activity({
    distance: 15000,
    best_efforts: [{ name: '5K', distance: 5000, elapsed_time: 1250 }],
  });
  const slowHalf = activity({
    run_id: 3,
    type: 'Trail Run',
    distance: 23000,
    best_efforts: [
      { name: 'Half-Marathon', distance: 21097, elapsed_time: 11670 },
    ],
  });
  const bests = personalBests([short, long, slowHalf]);
  assert.equal(bests.find((b) => b.key === '5K')?.activity?.run_id, 1);
  assert.equal(bests.find((b) => b.key === '5K')?.time, 1250);
  assert.equal(bests.find((b) => b.key === 'Half Marathon')?.time, 11670);
  assert.equal(bests.find((b) => b.key === '10K')?.activity, null);
});

test('short running records and both page controls render', () => {
  const run = activity({
    distance: 1100,
    best_efforts_version: 2,
    best_efforts: [
      { name: '400m', distance: 400, elapsed_time: 85 },
      { name: '1K', distance: 1000, elapsed_time: 245 },
    ],
  });
  const markup = renderToStaticMarkup(<PersonalBest activities={[run]} />);
  for (const value of [
    '400米',
    '1公里',
    '1:25',
    '4:05',
    '上一页最佳成绩',
    '下一页最佳成绩',
  ])
    assert.ok(markup.includes(value), value);
  assert.ok(!markup.includes('待同步'));
});

test('power records use measured cycling intervals and select highest watts independently', () => {
  const effort = (duration: number, watts: number) => ({
    duration,
    watts,
    start_time: 0,
    end_time: duration,
  });
  const ride = activity({
    type: 'Ride',
    device_watts: true,
    power_efforts: [effort(5, 900), effort(60, 350)],
  });
  const indoor = activity({
    run_id: 2,
    type: 'VirtualRide',
    device_watts: true,
    power_efforts: [effort(60, 400), effort(3600, 200)],
  });
  const bests = cyclingPowerBests([
    ride,
    indoor,
    activity({
      type: 'RoadTrip',
      device_watts: true,
      power_efforts: [effort(5, 9999)],
    }),
    activity({
      type: 'Ride',
      device_watts: false,
      power_efforts: [effort(5, 9999)],
    }),
    activity({
      type: 'Ride',
      device_watts: true,
      power_efforts: [effort(300, NaN)],
    }),
  ]);
  assert.deepEqual(
    bests.map((b) => b.duration),
    [5, 60, 300, 1200, 2400, 3600]
  );
  assert.equal(bests[0].watts, 900);
  assert.equal(bests[1].activity?.run_id, 2);
  assert.equal(bests[2].activity, null);
  assert.equal(bests[5].watts, 200);
});

test('running categories include trail and virtual runs', () => {
  for (const type of ['Run', 'Trail Run', 'VirtualRun'])
    assert.equal(isRunning(type), true);
  for (const type of ['Ride', 'Workout', 'RoadTrip', 'Flight', 'Train'])
    assert.equal(isRunning(type), false);
});

test('year/month/week running goals remain identical when transport, rides and workouts are added', () => {
  const run = activity();
  const extra = ['Ride', 'Workout', 'RoadTrip', 'Flight', 'Train'].map(
    (type, index) => activity({ run_id: 10 + index, type, distance: 999999 })
  );
  const render = (items: Activity[]) =>
    renderToStaticMarkup(
      <StatsCards
        activities={items}
        allActivities={items}
        year={null}
        filter="Run"
        onSelectActivity={() => {}}
      />
    );
  const goalValues = (markup: string) =>
    [...markup.matchAll(/<p[^>]*class="[^"]*text-3xl[^"]*"[^>]*>(.*?)<\/p>/gs)]
      .slice(0, 3)
      .map((match) => match[1]);
  assert.deepEqual(
    goalValues(render([run])),
    goalValues(render([run, ...extra]))
  );
  assert.equal(render([run, ...extra]).match(/1 次跑步/g)?.length, 3);
});

test('heatmap shows counts only on days with multiple activities', () => {
  for (const count of [1, 2, 10]) {
    const items = Array.from({ length: count }, (_, i) =>
      activity({ run_id: i + 1 })
    );
    const markup = renderToStaticMarkup(
      <ContributionHeatmap
        activities={items}
        year={today.getFullYear()}
        filter="all"
      />
    );
    const labels = [
      ...markup.matchAll(/class="heatmap-day[^>]*><span[^>]*>(\d+)<\/span>/g),
    ];
    assert.deepEqual(
      labels.map((match) => Number(match[1])),
      count > 1 ? [count] : []
    );
  }
});

test('heatmap removes transport from its dates, totals, tooltips and training colours', () => {
  const run = activity();
  const transports = ['RoadTrip', 'Flight', 'Train'].map((type, index) =>
    activity({ run_id: 2 + index, type, distance: 999999 })
  );
  const render = (items: Activity[]) =>
    renderToStaticMarkup(
      <ContributionHeatmap
        activities={items}
        year={today.getFullYear()}
        filter="all"
      />
    );
  assert.equal(render([run]), render([run, ...transports]));
});

test('heatmap groups sport distances for the selected year without zero-distance training', () => {
  const items = [
    { type: 'Run', distance: 3000 },
    { type: 'VirtualRun', distance: 2000 },
    { type: 'Ride', distance: 6000 },
    { type: 'GravelRide', distance: 4000 },
    { type: 'TrailRun', distance: 1000 },
    { type: 'Trail Run', distance: 2000 },
    { type: 'Hike', distance: 1500 },
    { type: 'Workout', distance: 0 },
  ].map((extra) =>
    activity({ ...extra, start_date_local: '2026-03-01 08:00:00' })
  );
  const result = buildYearGrid(
    2026,
    [
      ...items,
      activity({
        type: 'Run',
        distance: 999000,
        start_date_local: '2025-03-01 08:00:00',
      }),
    ],
    false,
    true
  );
  assert.deepEqual(result.stats.distanceByType, {
    Run: 5000,
    Ride: 10000,
    'Trail Run': 3000,
    Hike: 1500,
  });
  assert.equal(result.stats.count, 8);
  assert.equal(
    Object.values(result.stats.distanceByType).reduce(
      (sum, meters) => sum + meters,
      0
    ),
    result.stats.distance
  );
  assert.deepEqual(
    buildYearGrid(2024, items, false, true).stats.distanceByType,
    {}
  );
});

test('heatmap footer filters sport distances and training time by year and sport', () => {
  const items = [
    activity({
      type: 'Run',
      distance: 5250,
      start_date_local: '2026-03-01 08:00:00',
    }),
    activity({
      type: 'Ride',
      distance: 10000,
      start_date_local: '2026-03-02 08:00:00',
    }),
    activity({
      type: 'Workout',
      distance: 0,
      moving_time: '00:45:00',
      start_date_local: '2026-03-02 09:00:00',
    }),
    activity({
      type: 'WeightTraining',
      distance: 0,
      moving_time: '00:30:00',
      start_date_local: '2026-03-03 09:00:00',
    }),
    activity({
      type: 'Workout',
      distance: 0,
      moving_time: '01:00:00',
      start_date_local: '2025-03-02 09:00:00',
    }),
  ];
  const render = (filter: string) =>
    renderToStaticMarkup(
      <ContributionHeatmap activities={items} year={2026} filter={filter} />
    );
  const breakdown = (html: string) =>
    html.match(/<ul aria-label="分运动统计"[^>]*>([\s\S]*?)<\/ul>/)![1];
  const all = render('all');
  assert.ok(all.includes(`href="${HEATMAP_AUTHOR.url}"`));
  assert.ok(all.includes(`src="${AVATAR}"`));
  assert.ok(all.includes(`${HEATMAP_AUTHOR.name} 的主页`));
  assert.ok(breakdown(all).includes('跑步'));
  assert.ok(breakdown(all).includes('5.3'));
  assert.ok(breakdown(all).includes('骑行'));
  assert.ok(breakdown(all).includes('🏋️'));
  assert.ok(breakdown(all).includes('1.3h'));
  assert.ok(!breakdown(render('Ride')).includes('训练总时长'));
  assert.ok(breakdown(render('Ride')).includes('骑行'));
  assert.ok(!breakdown(render('Ride')).includes('跑步'));
  assert.ok(breakdown(render('Workout')).includes('0.8h'));
});

test('transport filters show only matching dates, distance, totals and labels', () => {
  const transports = ['RoadTrip', 'Flight', 'Train'];
  const labels = ['自驾', '飞行', '铁路'];
  const dates = ['2026-01-02', '2026-02-03', '2026-03-04'];
  const items = transports.map((type, index) =>
    activity({
      run_id: 20 + index,
      type,
      distance: 123400,
      start_date_local: `${dates[index]} 10:00:00`,
    })
  );
  transports.forEach((filter, index) => {
    const markup = renderToStaticMarkup(
      <ContributionHeatmap activities={items} year={2026} filter={filter} />
    );
    assert.ok(markup.includes(`${labels[index]}热力图`));
    assert.ok(markup.includes(`${dates[index]}: 123.4 km`));
    assert.equal(
      markup.match(/class="heatmap-day[^>]*title="[^"]* km"/g)?.length,
      1
    );
    dates
      .filter((_, i) => i !== index)
      .forEach((date) => {
        assert.ok(!markup.includes(`${date}:`));
      });
    assert.match(markup, /1 次/);
    assert.match(markup, /123 km/);
  });
});

test('activity type labels place trail running between riding and hiking', () => {
  assert.deepEqual(
    orderActivityTypes([
      'Flight',
      'Train',
      'Workout',
      'Ride',
      'RoadTrip',
      'Hike',
      'Trail Run',
      'Run',
      'Run',
    ]),
    [
      'Run',
      'Ride',
      'Trail Run',
      'Hike',
      'Workout',
      'Flight',
      'Train',
      'RoadTrip',
    ]
  );
});

test('trail running keeps its category, pace, heatmap and route colors', () => {
  const trail = activity({ type: 'Trail Run', distance: 42000 });
  assert.equal(typeForRun(trail), 'Trail Run');
  for (const type of ['Trail Run', 'TrailRun', 'trail_run']) {
    assert.equal(isTrailRunning(type), true);
    assert.equal(activityTypeLabel(type, 'zh'), '越野跑');
    assert.equal(activityTypeLabel(type, 'en'), 'Trail Run');
  }
  for (const type of ['Trail Run', 'TrailRun']) {
    assert.equal(titleForType(type), '越野跑');
    const geo = geoJsonForRuns([
      { ...trail, type, summary_polyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@' },
    ]);
    assert.equal(geo.features[0].properties?.color, DASHBOARD_TRAIL_RUN_COLOR);
  }
  const heatmap = renderToStaticMarkup(
    <ContributionHeatmap
      activities={[trail]}
      year={today.getFullYear()}
      filter="Trail Run"
    />
  );
  assert.ok(heatmap.includes('越野跑热力图'));
  assert.ok(heatmap.includes('#ca8a04'));
  const all = buildYearGrid(today.getFullYear(), [trail], false, true);
  assert.equal(
    all.grid.flat().find((day) => day.activities.length)?.domType,
    'Trail Run'
  );
});

test('activity tables and summary selectors use the current language', () => {
  const activities = [
    'Run',
    'Ride',
    'Trail Run',
    'Hike',
    'Workout',
    'Flight',
    'RoadTrip',
    'Train',
  ].map((type, run_id) =>
    activity({ type, run_id, name: `Activity ${run_id}` })
  );
  const props = {
    activities,
    years: [today.getFullYear()],
    year: null,
    setYear: () => {},
  };
  const zh = renderToStaticMarkup(<ActivityLog {...props} />);
  for (const a of activities)
    assert.ok(zh.includes(activityTypeLabel(a.type, 'zh')));
  assert.ok(!zh.includes('>🏃 Run</span>'));
  const summary = renderToStaticMarkup(
    <SummaryPage activities={activities} onSelectActivity={() => {}} />
  );
  assert.ok(summary.includes('<option value="Trail Run">越野跑</option>'));
  const oldStorage = Object.getOwnPropertyDescriptor(
    globalThis,
    'localStorage'
  );
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => 'en' },
  });
  try {
    const en = renderToStaticMarkup(
      <LocaleProvider>
        <ActivityLog {...props} />
      </LocaleProvider>
    );
    assert.ok(en.includes('Trail Run'));
    assert.ok(en.includes('Road Trip'));
    assert.ok(!en.includes('越野跑'));
  } finally {
    if (oldStorage)
      Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('new Summary excludes transport and handles ISO weeks across New Year', () => {
  const render = (items: Activity[]) =>
    renderToStaticMarkup(
      <SummaryPage activities={items} onSelectActivity={() => {}} />
    );
  assert.equal(
    render([activity()]),
    render([
      activity(),
      activity({ run_id: 2, type: 'Train', distance: 999999 }),
    ])
  );
  assert.equal(summaryKey('2021-01-01 08:00:00', 'week'), '2020-W53');
  assert.equal(
    summaryChart(
      [activity({ start_date_local: '2024-02-29 08:00:00' })],
      'month',
      '2024-02'
    ).length,
    29
  );
  assert.equal(summarize([activity({ distance: 0 })]).speed, 0);
});

test('Summary stacks distance by sport in every period and preserves small contributions', () => {
  const items = [
    activity({ type: 'Ride', distance: 6000 }),
    activity({ type: 'Ride', distance: 4000 }),
    activity({ type: 'Run', distance: 5000 }),
  ].map((a) => ({ ...a, start_date_local: '2024-02-29 08:00:00' }));
  for (const period of ['year', 'month', 'week', 'day', 'life'] as const) {
    const chart = summaryChart(
      items,
      period,
      summaryKey(items[0].start_date_local, period)
    );
    const point = chart.find((d) => d.km > 0)!;
    assert.equal(point.km, 15);
    assert.deepEqual(point.kmByType, { Ride: 10, Run: 5 });
    assert.equal(point.kmByType.Ride / point.km, 2 / 3);
    assert.equal(point.kmByType.Run / point.km, 1 / 3);
    for (const empty of chart.filter((d) => d.km === 0))
      assert.deepEqual(empty.kmByType, {});
  }
  const tiny = summaryChart(
    [
      { ...items[0], distance: 1 },
      { ...items[2], distance: 2 },
    ],
    'day',
    '2024-02-29'
  )[0];
  assert.deepEqual(tiny.kmByType, { Ride: 0.001, Run: 0.002 });
  const single = summaryChart([items[2]], 'month', '2024-02');
  assert.deepEqual(single[28].kmByType, { Run: 5 });
  assert.equal(single[28].km, 5);
});

test('Summary labels sport contributions and uses the map route colors in its legend', () => {
  const items = [
    activity({ type: 'Ride', distance: 10000 }),
    activity({ type: 'Run', distance: 5000 }),
    activity({ type: 'Trail Run', distance: 2000 }),
    activity({ type: 'Hike', distance: 3000 }),
  ].map((a) => ({ ...a, start_date_local: '2024-02-29 08:00:00' }));
  const html = renderToStaticMarkup(
    <SummaryPage activities={items} onSelectActivity={() => {}} />
  );
  assert.ok(
    html.includes(
      '29: 20 km (跑步: 5 km, 骑行: 10 km, 越野跑: 2 km, 徒步: 3 km)'
    )
  );
  const legend = html.match(/<ul\b[^>]*>([\s\S]*?)<\/ul>/)![1];
  for (const [type, km] of [
    ['跑步', 5],
    ['骑行', 10],
    ['越野跑', 2],
    ['徒步', 3],
  ]) {
    const item = (legend.match(/<li\b[^>]*>[\s\S]*?<\/li>/g) ?? []).find(
      (entry) => entry.includes(String(type))
    );
    assert.ok(item?.includes(`${km} km`));
  }
  for (const a of items) {
    const geo = geoJsonForRuns([
      { ...a, summary_polyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@' },
    ]);
    const color = geo.features[0].properties?.color;
    assert.ok(html.includes(`background-color:${color}`));
  }
});

test('Summary omits zero-distance sports from legends while retaining their activity totals', () => {
  const items = [
    activity({ type: 'Run', distance: 5000 }),
    activity({ type: 'Workout', distance: 0 }),
  ];
  const html = renderToStaticMarkup(
    <SummaryPage activities={items} onSelectActivity={() => {}} />
  );
  const legends = html.match(/<ul\b[^>]*>[\s\S]*?<\/ul>/g) ?? [];
  assert.equal(legends.length, 1);
  assert.ok(legends[0].includes('跑步'));
  assert.ok(!legends[0].includes('训练'));
  assert.ok(html.includes('<option value="Workout">训练</option>'));
  assert.equal(summarize(items).count, 2);
  assert.equal(summarize(items).distance, 5000);
});

test('heatmap columns are Monday–Sunday for Sunday/Monday year starts and leap days', () => {
  const sundayYear = buildYearGrid(2023, [], false, true).grid;
  assert.deepEqual(
    sundayYear[0].map((day) => day.date),
    ['2023-01-01']
  );
  assert.equal(sundayYear[1][0].date, '2023-01-02');
  assert.equal(sundayYear[1][6].date, '2023-01-08');
  const leapYear = buildYearGrid(2024, [], false, true).grid;
  assert.equal(leapYear[0][0].date, '2024-01-01');
  assert.equal(leapYear[0][6].date, '2024-01-07');
  assert.equal(leapYear.flat().length, 366);
  assert.equal(
    leapYear.find((week) => week.some((day) => day.date === '2024-02-29'))?.[3]
      .date,
    '2024-02-29'
  );
});

test('activity log uses legacy weather and elevation data and exposes sortable headers', () => {
  const run = activity({
    elevation_gain: 358.9,
    temperature_min: -3.2,
    temperature_max: 4.7,
    weather_code: 71,
  });
  const render = (items: Activity[]) =>
    renderToStaticMarkup(
      <ActivityLog
        activities={items}
        years={[]}
        year={null}
        setYear={() => {}}
      />
    );
  const markup = render([run]);
  assert.ok(markup.includes('海拔爬升'));
  assert.ok(markup.includes('天气'));
  assert.ok(markup.includes(formatTemperatureRange(-3.2, 4.7, 71)));
  assert.match(markup, /359<span class="ml-1 text-xs">m<\/span>/);
  assert.equal(markup.match(/scope="col"/g)?.length, 9);
  assert.match(markup, /aria-sort="descending"/);
  assert.equal(markup.match(/aria-sort="none"/g)?.length, 8);
  assert.match(render([]), /colSpan="9"/i);
  const transport = render([activity({ ...run, type: 'Flight' })]);
  assert.ok(!transport.includes(formatTemperatureRange(-3.2, 4.7, 71)));
  assert.ok(!transport.includes('359<span'));
  assert.ok(!render([activity()]).includes('undefined'));
});

test('activity sorting compares numbers, full durations, speed, dates and text in both directions', () => {
  const low = activity({
    name: 'Alpha',
    type: 'Hike',
    distance: 2000,
    elevation_gain: 2,
    moving_time: '23:59:59',
    average_speed: 2,
    average_heartrate: 90,
    start_date_local: '2025-01-01 08:00:00',
    temperature_min: -5,
    temperature_max: 1,
  });
  const high = activity({
    run_id: 2,
    name: 'Zulu',
    type: 'Run',
    distance: 10000,
    elevation_gain: 100,
    moving_time: '1 day, 0:00:00',
    average_speed: 5,
    average_heartrate: 150,
    start_date_local: '2026-01-01T08:00:00',
    temperature_min: 0,
    temperature_max: 10,
  });
  const keys: ActivitySortKey[] = [
    'date',
    'type',
    'name',
    'distance',
    'elevation',
    'duration',
    'pace',
    'hr',
    'weather',
  ];
  for (const key of keys) {
    assert.ok(compareActivities(low, high, key, 'ascending', 'en') < 0, key);
    assert.ok(compareActivities(low, high, key, 'descending', 'en') > 0, key);
    assert.equal(compareActivities(low, low, key, 'ascending', 'en'), 0, key);
  }
});

test('activity sorting keeps missing temperatures last, accepts zero and places transport last for metrics', () => {
  const measured = activity({ temperature_min: 0, temperature_max: 0 });
  const missing = activity({ run_id: 2, temperature_min: 10 });
  const transport = activity({ run_id: 3, type: 'RoadTrip', distance: 999999 });
  const directions: SortDirection[] = ['ascending', 'descending'];
  for (const direction of directions) {
    assert.ok(
      compareActivities(measured, missing, 'weather', direction, 'zh') < 0
    );
    assert.ok(
      compareActivities(measured, transport, 'distance', direction, 'zh') < 0
    );
    assert.ok(
      compareActivities(
        measured,
        activity({ type: 'Workout' }),
        'elevation',
        direction,
        'zh'
      ) < 0
    );
  }
  assert.equal(
    compareActivities(missing, missing, 'weather', 'descending', 'zh'),
    0
  );
  const dated = [
    activity({ run_id: 4, start_date_local: '2026-01-01 00:00:00' }),
    activity({
      run_id: 5,
      type: 'Flight',
      start_date_local: '2026-01-02 00:00:00',
    }),
  ];
  assert.equal(
    [...dated].sort((a, b) =>
      compareActivities(a, b, 'date', 'descending', 'zh')
    )[0].run_id,
    5
  );
  assert.deepEqual(
    dated.map((a) => a.run_id),
    [4, 5]
  );
});
