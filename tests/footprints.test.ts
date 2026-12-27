import assert from 'node:assert/strict';
import test from 'node:test';
import polyline from '@mapbox/polyline';
import {
  buildFeed,
  screenTrack,
  curves,
  offlinePack,
} from '../plugins/footprints';
import type { Activity } from '../src/utils/utils';
import type { PaceRun } from '../src/components/Dashboard/utils/paceTimeline';

const at = Date.parse('2026-12-27T16:00:00Z'); // Monday midnight in Beijing.
const row = (id: number, type: string, start: string, distance = 1000) =>
  ({
    run_id: id,
    type,
    start_date_local: start,
    distance,
    name: '山路',
    summary_polyline: polyline.encode([
      [10, 20],
      [10, 20.01],
    ]),
    location_country: 'omitted',
    weather_code: 0,
    temperature_min: -4.3,
    temperature_max: 0.5,
  }) as Activity;
const read = (feed: Map<string, string>, key = 'index') =>
  JSON.parse(feed.get(key + '.json')!);

test('Footprints separates rolling days, calendar totals and route albums', () => {
  const records = [
    row(1, 'Ride', '2026-12-27 22:00:00'),
    row(2, 'Trail Run', '2026-12-28 10:00:00', 12123.4),
    { ...row(3, 'Hike', '2026-12-28 15:00:00'), summary_polyline: null },
    row(4, 'RoadTrip', '2026-12-28 16:00:00'),
    row(5, 'Train', '2026-12-28 16:00:00'),
    row(6, 'Flight', '2026-12-28 16:00:00'),
    { ...row(21480735075, 'Run', '2025-12-31 10:00:00'), is_race: true },
    row(8, 'Run', '2026-12-29 00:00:00'),
  ];
  const feed = buildFeed(records, () => undefined, at);
  const index = read(feed);
  assert.equal(index.latest, '3');
  assert.equal(index.days[0].date, '2026-12-22');
  assert.deepEqual(index.days[6], {
    date: '2026-12-28',
    ids: ['3', '2'],
    longest: '2',
  });
  assert.deepEqual(index.totals_dm, [
    [121234, 0, 10000],
    [121234, 10000, 10000],
    [121234, 10000, 10000],
    [131234, 10000, 10000],
  ]);
  assert.deepEqual(read(feed, 'tracks/0').ids, ['2', '1', '21480735075']);
  assert.deepEqual(read(feed, 'races/0').ids, ['21480735075']);
  assert.equal(read(feed, 'activity/3').track, null);
  assert.deepEqual(read(feed, 'activity/2').weather, [0, -4.3, 0.5]);
  assert.ok(!feed.get('activity/2.json')!.includes('omitted'));
  assert.equal(
    index.revision,
    read(buildFeed([...records].reverse(), () => undefined, at)).revision
  );
  assert.equal(
    read(buildFeed(records, () => undefined, at - 1)).asOf,
    '2026-12-27'
  );
  assert.equal(read(buildFeed([], () => undefined, at)).latest, null);
});

test('Footprints keeps endpoints, bounded coordinates and a common time axis with gaps', () => {
  const pts: [number, number][] = Array.from({ length: 1200 }, (_, i) => [
    (i % 2) * 0.01,
    170 + i * 0.0001,
  ]);
  const path = Buffer.from(screenTrack(polyline.encode(pts))!, 'base64');
  assert.ok(path.length <= 384 * 4);
  assert.equal(path.readUInt16LE(0), 0);
  assert.equal(path.readUInt16LE(path.length - 4), 1023);
  for (let i = 0; i < path.length; i += 2)
    assert.ok(path.readUInt16LE(i) <= 1023);
  assert.equal(screenTrack(''), null);
  const data = curves({
    elapsed_time: 40,
    metric: 'power',
    device_watts: true,
    bins: [
      [0, 2, 100, 'running'],
      [2, 10, 200, 'running'],
      [10, 20, null, 'unknown'],
      [20, 30, 0, 'running'],
      [30, 40, 100, 'running'],
    ],
  } as PaceRun);
  const watts = Buffer.from(data.watts, 'base64');
  assert.deepEqual(
    [0, 2, 4, 6].map((i) => watts.readInt16LE(i)),
    [180, -32768, 0, 100]
  );
  assert.deepEqual(curves(), {});
});

test('Footprints paginates older routes and detects timeline-only updates', () => {
  const records = Array.from({ length: 49 }, (_, i) =>
    row(i + 1, 'Run', '2025-01-01 00:00:00')
  );
  const plain = buildFeed(records, () => undefined, at);
  const enriched = buildFeed(
    records,
    (id) =>
      id === '1'
        ? ({
            id: 1,
            elapsed_time: 7200,
            metric: 'pace',
            bins: [[0, 7200, 280, 'running']],
          } as PaceRun)
        : undefined,
    at
  );
  assert.equal(read(plain).albums.tracks.pages, 2);
  const packs = offlinePack(plain, '123');
  const manifest = read(packs, 'offline');
  assert.equal(manifest.syncRun, '123');
  assert.equal(manifest.parts.length, 2);
  const [hash, len, count] = manifest.parts[0];
  const batch = packs.get('packs/' + hash + '.txt')!;
  assert.equal(Buffer.byteLength(batch), len);
  assert.equal(count, 32);
  assert.equal(JSON.parse(batch.split('\n')[0]).id, '1');
  const more = buildFeed(
    [...records, row(50, 'Ride', '2026-01-01 01:02:03')],
    () => undefined,
    at
  );
  assert.equal(read(offlinePack(more), 'offline').parts[0][0], hash);
  assert.deepEqual(read(plain, 'tracks/1').ids, ['1']);
  assert.notEqual(read(plain).revision, read(enriched).revision);
  assert.equal(
    Buffer.from(read(enriched, 'activity/1').curves.pace_s, 'base64').length,
    336
  );
});
