# /// script
# requires-python = ">=3.10"
# dependencies = ["osmium>=4.0", "shapely>=2.0"]
# ///
"""Run with uv run Subway_map/Beijing/update.py beijing-latest.osm.pbf.

Download the Beijing extract from https://download.geofabrik.de/asia/china/beijing/
Data © OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright
"""

import json
import sys
from pathlib import Path

import osmium
from shapely import MultiLineString, Point, line_merge, set_precision
from shapely.geometry import mapping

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


def read_routes(path):
    routes = {}
    for rel in osmium.FileProcessor(path, osmium.osm.RELATION):
        if rel.id not in ROUTES:
            continue
        ways = [
            m.ref
            for m in rel.members
            if m.type == "w" and m.role in ("", "forward", "backward")
        ]
        stops = [
            m.ref for m in rel.members if m.type == "n" and m.role.startswith("stop")
        ]
        color = rel.tags.get("colour") or FALLBACK_COLORS[ROUTES[rel.id]]
        routes[rel.id] = (ways, stops + EXTRA_STOPS.get(rel.id, []), color)
    return routes


def feature(geometry, **properties):
    return {"type": "Feature", "properties": properties, "geometry": mapping(geometry)}


def generate(path):
    routes = read_routes(path)
    way_ids = {way for ways, _, _ in routes.values() for way in ways}
    stop_ids = {node for _, stops, _ in routes.values() for node in stops}
    tracks, stations = {}, {}
    objects = osmium.FileProcessor(
        path, osmium.osm.NODE | osmium.osm.WAY
    ).with_locations()
    for obj in objects.with_filter(osmium.filter.IdFilter(way_ids | stop_ids)):
        if obj.is_way() and obj.id in way_ids:
            tracks[obj.id] = [(n.lon, n.lat) for n in obj.nodes]
        elif obj.is_node() and obj.id in stop_ids:
            name = obj.tags["name"].split("（")[0]
            stations[obj.id] = (name, Point(obj.location.lon, obj.location.lat))

    lines, points = [], {}
    for rid, name in ROUTES.items():
        ways, stops, color = routes[rid]
        # The airport service retraces part of its path at Terminal 3.
        segments = MultiLineString([tracks[i] for i in dict.fromkeys(ways)])
        line = line_merge(segments)
        if (
            line.is_empty
            or not stops
            or (name != "首都机场线" and line.geom_type != "LineString")
        ):
            raise ValueError(f"Check route continuity for {name}")
        if name in ("2号线", "10号线") and not line.is_closed:
            raise ValueError(f"Open loop on {name}")
        line = set_precision(line.simplify(0.000018), 0.000001)
        lines.append(feature(line, name=name, color=color, osm_relation=rid))
        seen = set()
        for sid in stops:
            station, point = stations[sid]
            if station in seen or station == "红庙":  # OSM station marked construction
                continue
            seen.add(station)
            if line.distance(point) > 0.0005:
                raise ValueError(f"{name} / {station} is off the track")
            if sid in EXTRA_STOPS.get(rid, []):
                point = line.interpolate(line.project(point))
            if station in points:
                points[station]["properties"]["transfer"] = True
            else:
                points[station] = feature(
                    set_precision(point, 0.000001),
                    name=station,
                    transfer=False,
                    color=color,
                )
    return {
        "type": "FeatureCollection",
        "attribution": "© OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright",
        "features": [*lines, *points.values()],
    }


if __name__ == "__main__":
    result = generate(sys.argv[1])
    target = Path(__file__).with_name("beijing-subway.geojson")
    target.write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
