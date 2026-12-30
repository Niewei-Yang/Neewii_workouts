# /// script
# requires-python = ">=3.10"
# dependencies = ["osmium>=4.0", "shapely>=2.0"]
# ///
"""Run with uv run Subway_map/Beijing/update.py beijing-latest.osm.pbf.

Download the Beijing extract from https://download.geofabrik.de/asia/china/beijing/
Data © OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from subway_osm import export  # noqa: E402
from station_details import STATION_BUILDINGS, changping_details  # noqa: E402

# One direction per service avoids rendering parallel tracks twice.
ROUTES = {
    1667140: "1号线八通线",
    1667236: "2号线",
    18420549: "3号线",
    2083780: "4号线大兴线",
    1721064: "5号线",
    4625140: "6号线",
    4623396: "7号线",
    1721067: "8号线",
    2063278: "9号线",
    1721075: "10号线",
    13623625: "11号线",
    18441518: "12号线",
    1667375: "13号线",
    4611276: "14号线",
    1350597: "15号线",
    7800400: "16号线",
    13625142: "17号线",
    20010805: "18号线",
    13625325: "19号线",
    23161100: "22号线",
    2111424: "昌平线",
    10136948: "大兴机场线",
    1721084: "房山线",
    2062998: "首都机场线",
    8008876: "西郊线",
    8469053: "燕房线",
    2201486: "亦庄线",
    8008812: "S1线",
}
FALLBACK_COLORS = {
    "大兴机场线": "#2249A3",
    "西郊线": "#FC0601",
    "燕房线": "#EE782E",
    "S1线": "#B35A1F",
}


# Station nodes omitted from the December 2026 route relations.
EXTRA_STOPS = {
    1667140: [339091811],
    20010805: [13354529561, 13410014896, 13410014897, 13410014898, 13410014899],
}


if __name__ == "__main__":
    export(
        sys.argv[1],
        Path(__file__).with_name("beijing-subway.geojson"),
        ROUTES,
        fallback_colors=FALLBACK_COLORS,
        # The December extract duplicates Line 14's color. Approximate Pantone 1767 C.
        color_overrides={"22号线": "#FFB0C0"},
        extra_stops=EXTRA_STOPS,
        rings={"2号线", "10号线"},
        branches={"首都机场线"},
        station_buildings=STATION_BUILDINGS,
        supplement_station=changping_details,
        station_names={
            "2号航站楼": "首都机场2号航站楼",
            "T3航站楼": "首都机场3号航站楼",
        },
    )
