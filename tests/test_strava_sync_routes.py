import datetime
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import polyline

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "run_page"))

from generator import Generator  # noqa: E402
from generator.db import Activity, normalize_activity_type  # noqa: E402


def line_polyline(point_count, spacing_m):
    degrees_per_meter = 1 / 111320
    return polyline.encode(
        [(0.0, index * spacing_m * degrees_per_meter) for index in range(point_count)]
    )


def incoming_activity(summary_polyline):
    return SimpleNamespace(
        id=123,
        name="Long track run",
        sport_type="Run",
        type="Run",
        distance=15000.0,
        moving_time=datetime.timedelta(hours=1),
        elapsed_time=datetime.timedelta(hours=1),
        start_date="2026-07-20 11:00:00+00:00",
        start_date_local="2026-07-20 19:00:00",
        start_latlng=None,
        map=SimpleNamespace(summary_polyline=summary_polyline),
        average_heartrate=150.0,
        average_speed=3.5,
        total_elevation_gain=10.0,
    )


class StravaSyncRouteTest(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.generator = Generator(str(Path(self.temp_dir.name) / "activities.db"))
        self.generator.check_access = lambda: None

    def tearDown(self):
        engine = self.generator.session.get_bind()
        self.generator.session.close()
        engine.dispose()
        self.temp_dir.cleanup()

    def add_existing_activity(self, summary_polyline):
        self.generator.session.add(
            Activity(
                run_id=123,
                name="Long track run",
                distance=15000.0,
                moving_time=datetime.timedelta(hours=1),
                elapsed_time=datetime.timedelta(hours=1),
                type="Run",
                start_date="2026-07-20 11:00:00+00:00",
                start_date_local="2026-07-20 19:00:00",
                summary_polyline=summary_polyline,
                average_heartrate=150.0,
                average_speed=3.5,
                elevation_gain=10.0,
                source="strava",
            )
        )
        self.generator.session.commit()

    def stored_polyline(self):
        return self.generator.session.get(Activity, 123).summary_polyline

    @patch("generator.should_use_streams", return_value=False)
    def test_race_tags_preserve_sport_and_can_be_removed(self, _streams):
        for sport, workout, race in [
            ("Run", 1, True),
            ("Run", None, False),
            ("Ride", 11, True),
            ("Ride", 12, False),
        ]:
            incoming = incoming_activity("")
            incoming.type = incoming.sport_type = sport
            incoming.workout_type = workout
            self.generator.client = SimpleNamespace(
                get_activities=lambda **_kwargs: [incoming]
            )
            self.generator.sync(force=False)
            data = self.generator.session.query(Activity).one().to_dict()
            self.assertEqual(data["type"], sport)
            self.assertEqual(data.get("is_race", False), race)

    def test_reuses_existing_detailed_route_without_an_api_call(self):
        detailed = line_polyline(1250, 12.0)
        incoming = line_polyline(282, 50.0)
        self.add_existing_activity(detailed)
        self.generator.client = SimpleNamespace(
            get_activities=lambda **_kwargs: [incoming_activity(incoming)]
        )

        with patch("generator.enhanced_polyline_for_activity") as enhance:
            self.generator.sync(force=False)

        enhance.assert_not_called()
        self.assertEqual(self.stored_polyline(), detailed)

    def test_stream_failure_preserves_a_denser_existing_route(self):
        existing = line_polyline(800, 18.0)
        incoming = line_polyline(282, 50.0)
        self.add_existing_activity(existing)
        self.generator.client = SimpleNamespace(
            get_activities=lambda **_kwargs: [incoming_activity(incoming)]
        )

        with patch(
            "generator.enhanced_polyline_for_activity",
            side_effect=RuntimeError("temporary stream error"),
        ) as enhance:
            self.generator.sync(force=False)

        enhance.assert_called_once()
        self.assertEqual(self.stored_polyline(), existing)

    def test_sync_uses_strava_trail_sport_type_and_exports_it(self):
        for only_run in (False, True):
            with self.subTest(only_run=only_run):
                incoming = incoming_activity("")
                incoming.sport_type = "TrailRun"
                self.generator.only_run = only_run
                self.generator.client = SimpleNamespace(
                    get_activities=lambda **_kwargs: [incoming]
                )
                with patch("generator.should_use_streams", return_value=False):
                    self.generator.sync(force=False)
                stored = self.generator.session.get(Activity, 123)
                self.assertEqual(stored.type, "Trail Run")
                self.assertEqual(
                    self.generator.loadForMapping()[0]["type"], "Trail Run"
                )
        for kind in ("TrailRun", "Trail Run", "trail_running"):
            self.assertEqual(normalize_activity_type(kind), "Trail Run")

    def test_sync_decodes_sport_type_from_strava_activity_list(self):
        self.add_existing_activity("")
        summary = {
            "id": 123,
            "name": "Morning activity",
            "type": "Run",
            "sport_type": "TrailRun",
            "distance": 5000,
            "moving_time": 1800,
            "elapsed_time": 1800,
            "start_date": "2026-07-20T11:00:00Z",
            "start_date_local": "2026-07-20T19:00:00Z",
        }
        legacy_run = {k: v for k, v in summary.items() if k != "sport_type"}
        activities = [
            summary,
            {**legacy_run, "id": 124},
            {**summary, "id": 125, "type": "Ride", "sport_type": "GravelRide"},
        ]
        with patch.object(
            self.generator.client.protocol, "get", return_value=activities
        ):
            self.generator.sync(force=False)

        exported = {a["run_id"]: a["type"] for a in self.generator.loadForMapping()}
        self.assertEqual(exported, {123: "Trail Run", 124: "Run", 125: "Ride"})


if __name__ == "__main__":
    unittest.main()
