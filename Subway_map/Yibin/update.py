# /// script
# requires-python = ">=3.10"
# dependencies = ["osmium>=4.0", "shapely>=2.0"]
# ///
"""Build Yibin ART lines from OSM relations and platform nodes."""

import json
import sys
from pathlib import Path
from urllib.request import urlopen

from shapely import (
    LineString,
    MultiLineString,
    Point,
    line_merge,
    set_precision,
    union_all,
)

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from subway_osm import feature, write_geojson  # noqa: E402

LINES = {
    "智轨T1线": ("#008D86", [11177092, 11177127, 18392149]),
    "智轨T2线": ("#DA4775", [18411851, 19529154]),
    "智轨T4线": ("#E58918", [18397972, 18397969]),
}


def route(rid):
    with urlopen(
        f"https://api.openstreetmap.org/api/0.6/relation/{rid}/full.json", timeout=45
    ) as response:
        elements = json.load(response)["elements"]
    objects = {(obj["type"], obj["id"]): obj for obj in elements}
    nodes = {
        obj["id"]: (obj["lon"], obj["lat"]) for obj in elements if obj["type"] == "node"
    }
    ways, platforms = {}, []
    for member in objects["relation", rid]["members"]:
        kind, ref, role = member["type"], member["ref"], member["role"]
        if kind == "way" and role in ("", "forward", "backward"):
            ways[ref] = LineString([nodes[n] for n in objects[kind, ref]["nodes"]])
        elif kind == "node" and role.startswith("platform"):
            platforms.append((objects[kind, ref]["tags"]["name"], Point(nodes[ref])))
    track = line_merge(MultiLineString(list(ways.values())))
    if track.geom_type != "LineString" or len(platforms) < 2:
        raise ValueError(f"Check OSM route {rid}")
    stops = {}
    for name, point in platforms:
        if track.distance(point) > 0.001:
            raise ValueError(f"Check platform {name} on {rid}")
        stops[name] = track.interpolate(track.project(point))
    return ways, stops


def main():
    lines, stations = [], {}
    for name, (color, ids) in LINES.items():
        ways = {}
        for rid in ids:
            segments, stops = route(rid)
            ways.update(segments)
            for station, point in stops.items():
                if station in stations:
                    props = stations[station]["properties"]
                    if props["color"] != color:
                        props["transfer"] = True
                else:
                    stations[station] = feature(
                        set_precision(point, 0.000001),
                        name=station,
                        color=color,
                        transfer=False,
                    )
        track = line_merge(union_all(list(ways.values())))
        lines.append(
            feature(
                set_precision(track, 0.000001), name=name, color=color, osm_relation=ids
            )
        )
    write_geojson(
        Path(__file__).with_name("yibin-subway.geojson"), [*lines, *stations.values()]
    )


if __name__ == "__main__":
    main()
