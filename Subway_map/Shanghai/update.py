# /// script
# requires-python = ">=3.10"
# dependencies = ["osmium>=4.0", "shapely>=2.0"]
# ///
"""Build Shanghai Metro data from Shanghai and the Kunshan end of Line 11."""

import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import osmium

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from subway_osm import export  # noqa: E402

# Use the same direction on both branches to share the trunk's OSM ways.
ROUTES = {
    199200: "1号线",
    5611325: "2号线",
    196738: "3号线",
    196854: "4号线",
    6806163: "5号线",
    9170632: "5号线",
    214736: "6号线",
    6819599: "7号线",
    196737: "8号线",
    214629: "9号线",
    7452116: "10号线",
    7452118: "10号线",
    5611108: "11号线",
    5611110: "11号线",
    5498699: "12号线",
    214631: "13号线",
    10557250: "14号线",
    12231216: "15号线",
    5178631: "16号线",
    6325787: "17号线",
    10095916: "18号线",
    8167020: "浦江线",
    443258: "磁浮线",
    16404066: "市域机场线",
}


def merge_extracts(shanghai, kunshan, target):
    # The provincial extract cuts off the final two stops. Prefer Shanghai
    # on overlap and import only Shanghai Line 11 stop areas from Kunshan.
    with osmium.SimpleWriter(str(target)) as out:
        for local, extra in osmium.zip_processors(
            osmium.FileProcessor(shanghai), osmium.FileProcessor(kunshan)
        ):
            if local is not None:
                out.add(local)
            elif not extra.is_relation() or extra.id in (7848395, 7848396, 7848397):
                out.add(extra)


if __name__ == "__main__":
    with TemporaryDirectory() as directory:
        merged = Path(directory) / "network.osm.pbf"
        merge_extracts(sys.argv[1], sys.argv[2], merged)
        export(
            str(merged),
            Path(__file__).with_name("shanghai-subway.geojson"),
            ROUTES,
            rings={"4号线"},
            branches={"5号线", "10号线", "11号线"},
            extra_stops={214629: [5308162425]},  # 金吉路
            excluded_stops={"龙居路"},
            separate_stops={"国家会展中心", "浦东南路"},
            fallback_colors={"市域机场线": "#008AC1"},
            station_names={"蟠祥路・国家会计学院": "蟠祥路·国家会计学院"},
            stop_area_names={
                6819608: "长清路",
                9169826: "长清路",
                7846213: "东明路",
                9170035: "东明路",
                7849307: "成山路",
                9169825: "成山路",
                17818367: "虹桥2号航站楼",
                17818482: "浦东1号2号航站楼",
                16025192: "",  # Suzhou Line 11 also has a 花桥 stop area.
            },
            # These nodes carry a number in name but no ref.
            entrance_refs={
                ("华夏中路", 3279675361): "2",
                ("世纪大道", 5874691889): "8",
                ("龙阳路", 9455756701): "17",
                ("龙阳路", 9455756702): "13",
            },
            station_buildings={
                92221559: "莘庄",
                390166094: "秀沿路",
                449054625: "虹桥2号航站楼",
                551394593: "龙阳路",
                575156171: "汇臻路",
                575156172: "东城一路",
                575156173: "浦航路",
                575156174: "闵瑞路",
                575156175: "三鲁公路",
                575156176: "沈杜公路",
                1088978079: "上海国际旅游度假区",
                1088978080: "康桥东",
                1088979317: "三林南",
                1350842398: "东方绿舟",
                1350842399: "西岑",
                1350842400: "西岑",
            },
        )
