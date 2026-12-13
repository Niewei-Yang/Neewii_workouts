# /// script
# requires-python = ">=3.10"
# dependencies = ["osmium>=4.0", "shapely>=2.0"]
# ///
"""Run with uv run Subway_map/Tianjin/update.py tianjin-latest.osm.pbf.

Download the Tianjin extract from https://download.geofabrik.de/asia/china/tianjin/
Data © OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from subway_osm import export  # noqa: E402

# One direction per service avoids rendering parallel tracks twice.
ROUTES = {
    5456344: "1号线",
    5456345: "2号线",
    5456346: "3号线",
    13652089: "4号线",  # 南段
    19361076: "4号线",  # 北段
    7001836: "5号线",
    7001837: "6号线",
    19442544: "7号线",
    13711699: "8号线",
    444014: "9号线",
    14903886: "10号线",
    16914085: "11号线",
    17868751: "津静线",
    19966314: "Z4线",
}


if __name__ == "__main__":
    export(
        sys.argv[1],
        Path(__file__).with_name("tianjin-subway.geojson"),
        ROUTES,
        branches={"4号线"},
        # Both areas say 顺驰桥, but their stops and entrances belong to 靖江路.
        stop_area_names={8489962: "靖江路", 8513069: "靖江路"},
    )
