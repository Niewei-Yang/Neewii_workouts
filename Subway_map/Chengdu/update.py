# /// script
# requires-python = ">=3.10"
# dependencies = ["osmium>=4.0", "shapely>=2.0"]
# ///
"""Run with uv run Subway_map/Chengdu/update.py sichuan-latest.osm.pbf."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from subway_osm import export  # noqa: E402

ROUTES = {
    8297247: "1号线",  # 科学城
    7913598: "1号线",  # 五根松
    2474349: "2号线",
    6517083: "3号线",
    6385133: "4号线",
    9627905: "5号线",
    9627850: "6号线",
    7913593: "7号线",
    9761272: "8号线",
    9627519: "9号线",
    7913594: "10号线",
    11528274: "13号线",
    9851799: "17号线",
    9869750: "18号线",
    16764492: "19号线",
    12123402: "27号线",
    19970753: "30号线",
    11516374: "S3资阳线",
    9321938: "蓉2号线",
    10490761: "蓉2号线",
}

# OSM station nodes missing from the December 2026 route relations.
EXTRA_STOPS = {
    7913594: [13146678252],  # 高升桥
    11516374: [13953405383],  # 芦葭
    19970753: [
        13380485925,  # 大同
        13380485924,  # 石羊东
        13380485923,  # 新园大道
        13380485921,  # 益州大道
        13380485918,  # 金融城北
        13380485910,  # 府城桥
    ],
}

STATION_NAMES = {
    "九眼桥站": "九眼桥",
    "兴业北街": "交大兴业北街",
    "建设北路": "电子科大建设北路",
}


# Only fill missing labels. https://ditietong.cn/cities/chengdu/stations/tongzilin/guide
ENTRANCE_REFS = {
    ("桐梓林", 6257575032): "B",  # 西侧，桐梓林中路方向
    ("桐梓林", 6257575033): "C",  # 东南侧，中苑巷、长寿路方向
}


if __name__ == "__main__":
    export(
        sys.argv[1],
        Path(__file__).with_name("chengdu-subway.geojson"),
        ROUTES,
        extra_stops=EXTRA_STOPS,
        rings={"7号线"},
        branches={"1号线", "蓉2号线"},
        excluded_stops={"玉虹路", "分水"},
        station_names=STATION_NAMES,
        entrance_refs=ENTRANCE_REFS,
    )
