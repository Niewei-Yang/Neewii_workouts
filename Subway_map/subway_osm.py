"""Generate city GeoJSON from OSM route relations (© OpenStreetMap contributors, ODbL)."""

import json
import re
from collections import defaultdict

import osmium
from shapely import MultiLineString, Point, build_area, line_merge, set_precision
from shapely.geometry import mapping, LineString, Polygon, MultiPoint


def read_routes(path, names, fallback_colors, extra_stops):
    routes = {}
    for rel in osmium.FileProcessor(path, osmium.osm.RELATION):
        if rel.id not in names:
            continue
        ways = [
            m.ref
            for m in rel.members
            if m.type == "w" and m.role in ("", "forward", "backward")
        ]
        stops = [
            m.ref for m in rel.members if m.type == "n" and m.role.startswith("stop")
        ]
        color = rel.tags.get("colour") or fallback_colors[names[rel.id]]
        routes[rel.id] = (ways, stops + extra_stops.get(rel.id, []), color)
    return routes


def read_geometry(path, routes):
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
    return tracks, stations


def feature(geometry, **properties):
    return {"type": "Feature", "properties": properties, "geometry": mapping(geometry)}


def export(
    path,
    target,
    names,
    *,
    fallback_colors=None,
    color_overrides=None,
    extra_stops=None,
    rings=(),
    branches=(),
    excluded_stops=(),
    separate_stops=(),
    station_names=None,
    stop_area_names=None,
    entrance_refs=None,
    station_buildings=None,
    supplement_station=None,
):
    extra_stops = extra_stops or {}
    station_names = station_names or {}
    routes = read_routes(path, names, fallback_colors or {}, extra_stops)
    tracks, stations = read_geometry(path, routes)
    lines, points = [], {}
    stop_positions = defaultdict(list)
    # Combine branches before drawing so a shared trunk is rendered only once.
    by_line = defaultdict(list)
    for rid, name in names.items():
        by_line[name].append(rid)
    for name, ids in by_line.items():
        ways = [way for rid in ids for way in routes[rid][0]]
        stops = [stop for rid in ids for stop in routes[rid][1]]
        color = (color_overrides or {}).get(name, routes[ids[0]][2])
        segments = MultiLineString([tracks[i] for i in dict.fromkeys(ways)])
        line = line_merge(segments)
        if (
            line.is_empty
            or not stops
            or (name not in branches and line.geom_type != "LineString")
        ):
            raise ValueError(f"Check route continuity for {name}")
        if name in rings and not line.is_closed:
            raise ValueError(f"Open loop on {name}")
        line = set_precision(line.simplify(0.000018), 0.000001)
        relation = ids[0] if len(ids) == 1 else ids
        lines.append(feature(line, name=name, color=color, osm_relation=relation))
        seen = set()
        for sid in stops:
            station, point = stations[sid]
            station = station_names.get(station, station)
            if station in seen or station in excluded_stops:
                continue
            seen.add(station)
            if line.distance(point) > 0.0005:
                raise ValueError(f"{name} / {station} is off the track")
            if any(sid in extra_stops.get(rid, []) for rid in ids):
                point = line.interpolate(line.project(point))
            # Keep each line's boarding position for matching interchange platforms.
            stop_positions[station].append(point)
            # Some lines use the same name for geographically separate stops.
            key = (station, name) if station in separate_stops else station
            if key in points:
                points[key]["properties"]["transfer"] = True
            else:
                points[key] = feature(
                    set_precision(point, 0.000001),
                    name=station,
                    transfer=False,
                    color=color,
                )
    members = station_members(
        path, stop_positions, station_names, set(stations), stop_area_names or {}
    )
    gates = dict(entrances(path, members, entrance_refs or {}))
    write_geojson(target, [*lines, *points.values()])
    shapes = list(structures(path, stop_positions, members, gates, station_buildings))
    gate_features = list(gates.values())
    if supplement_station:
        mapped = {
            (g["properties"]["station"], g["properties"]["ref"]) for g in gate_features
        }
        for item in supplement_station(shapes):
            if item["geometry"]["type"] != "Point":
                shapes.append(item)
                continue
            props = item["properties"]
            if (props["station"], props["ref"]) not in mapped:
                gate_features.append(item)
    write_geojson(target.with_name("entrances.geojson"), gate_features)
    write_geojson(target.with_name("structures.geojson"), shapes)


def write_geojson(target, features):
    result = {
        "type": "FeatureCollection",
        "attribution": "© OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright",
        "features": features,
    }
    target.write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )


def station_members(path, stations, station_names, stop_ids, stop_area_names):
    # Use stop_area membership, since a distant exit may be closer to another station.
    members = {}
    areas = osmium.FileProcessor(path, osmium.osm.RELATION).with_filter(
        osmium.filter.TagFilter(("public_transport", "stop_area"))
    )
    for area in areas:
        name = stop_area_names.get(area.id, area.tags.get("name", ""))
        name = re.sub(r"[(（]\d+号线[)）]$", "", name)
        name = station_names.get(name, name)
        if name not in stations:
            name = name.removesuffix("站")
        if name in stations:
            # A station name can be shared with a bus or mainline rail stop.
            metro = any(m.type == "n" and m.ref in stop_ids for m in area.members)
            for member in area.members:
                if member.type == "w" and not metro:
                    continue
                members[member.type, member.ref] = name
    return members


def entrances(path, members, entrance_refs):
    nodes = osmium.FileProcessor(path, osmium.osm.NODE).with_filter(
        osmium.filter.TagFilter(("railway", "subway_entrance"))
    )
    for node in nodes:
        station = members.get(("n", node.id))
        if not station:
            continue
        code = node.tags.get("ref", "")
        if not code:
            name = node.tags.get("name", "")
            match = re.search(
                r"(?<![A-Za-z])([A-Z]\d*)\s*(?:出入|出)?口?[）)]?(?:垂直电梯)?$", name
            ) or re.search(r"\b(?:Exit|Entrance) ([A-Z]\d*)\b", name)
            code = match[1] if match else entrance_refs.get((station, node.id), "")
        point = Point(round(node.location.lon, 6), round(node.location.lat, 6))
        yield node.id, feature(point, station=station, ref=code)


def platform_relations(path, members):
    # Preserve holes in platforms assembled from multiple OSM ways.
    relations = {}
    for rel in osmium.FileProcessor(path, osmium.osm.RELATION).with_filter(
        osmium.filter.TagFilter(("type", "multipolygon"))
    ):
        if (
            ("r", rel.id) in members
            and rel.tags.get("railway") == "platform"
            and rel.tags.get("subway") == "yes"
        ):
            relations[rel.id] = [m.ref for m in rel.members if m.type == "w"]
    if not relations:
        return
    ids = {i for group in relations.values() for i in group}
    ways = osmium.FileProcessor(path, osmium.osm.NODE | osmium.osm.WAY).with_locations()
    parts = {
        w.id: [(n.lon, n.lat) for n in w.nodes]
        for w in ways.with_filter(osmium.filter.IdFilter(ids))
        if w.is_way()
    }
    for rid, group in relations.items():
        area = build_area(MultiLineString([parts[i] for i in group]))
        if not area.is_empty and area.is_valid:
            yield feature(
                area, station=members["r", rid], kind="platform", osm_relation=rid
            )


def structures(path, stations, members, gates, station_buildings):
    # Only OSM ways supply vertices. Never close a platform line or connect
    # an entrance to a station centroid.
    centers = {name: MultiPoint(points) for name, points in stations.items()}
    yield from platform_relations(path, members)
    links = {node: gate["properties"]["station"] for node, gate in gates.items()}
    tunnels = {}
    ways = osmium.FileProcessor(path, osmium.osm.NODE | osmium.osm.WAY).with_locations()
    for way in ways.with_filter(osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(
        osmium.filter.TagFilter(
            ("subway", "yes"),
            ("railway", "platform"),
            ("building", "train_station"),
            ("public_transport", "station"),
            ("tunnel", "yes"),
            ("highway", "corridor"),
            ("indoor", "corridor"),
        )
    ):
        kind = way.tags.get("railway")
        if (
            not kind
            and way.tags.get("subway") == "yes"
            and (
                way.tags.get("station") == "subway"
                or way.tags.get("public_transport") == "station"
                or way.tags.get("building") == "train_station"
                or way.tags.get("name:en", "").endswith("subway station")
            )
        ):
            kind = "station"
        corridor = (
            way.tags.get("indoor") == "corridor"
            or way.tags.get("highway") == "corridor"
        )
        below = (
            way.tags.get("level", "").startswith("-")
            or way.tags.get("layer", "").startswith("-")
            or way.tags.get("location") == "underground"
        )
        if (corridor and below) or (
            way.tags.get("tunnel") == "yes"
            and way.tags.get("highway")
            in (
                "footway",
                "path",
                "steps",
            )
        ):
            tunnels[way.id] = [(n.ref, n.lon, n.lat) for n in way.nodes]
            continue
        # Some station buildings lack subway=yes but belong to a metro stop area.
        reviewed = station_buildings.get(way.id) if station_buildings else None
        building = way.tags.get("building") == "train_station"
        station_area = way.tags.get("public_transport") == "station"
        linked_station = (
            station_buildings is not None
            and way.tags.get("train") != "yes"
            and way.tags.get("subway") != "no"
            and way.tags.get("bus") != "yes"
            and (
                (("w", way.id) in members and building and station_area)
                or (reviewed and (building or station_area))
            )
        )
        if linked_station:
            kind = "station"
        linked_platform = (
            kind == "platform"
            and ("w", way.id) in members
            and way.tags.get("train") != "yes"
            and way.tags.get("tram") != "yes"
            and way.tags.get("subway") != "no"
        )
        if (
            not linked_station
            and not linked_platform
            and (way.tags.get("subway") != "yes" or kind not in ("station", "platform"))
        ):
            continue
        coords = [(n.lon, n.lat) for n in way.nodes]
        if kind == "station" and not way.is_closed():
            continue
        shape = Polygon(coords) if way.is_closed() else LineString(coords)
        name = (
            members.get(("w", way.id))
            or reviewed
            or way.tags.get("name", way.tags.get("name:zh", ""))
        )
        if name and name not in centers:
            name = name.removesuffix("地铁站")
        if name and name not in centers:
            name = name.removesuffix("站")
        if not name:
            # Only associate explicitly tagged subway geometry with a single
            # nearby station. Proximity alone never qualifies a passage.
            nearby = [s for s, p in centers.items() if shape.distance(p) < 0.0012]
            if len(nearby) != 1:
                continue
            name = nearby[0]
        if name not in centers or not shape.is_valid:
            continue
        if linked_station and shape.distance(centers[name]) > 0.0016:
            continue
        for n in way.nodes:
            links[n.ref] = name
        yield feature(shape, station=name, kind=kind, osm_way=way.id)

    # Follow shared OSM node IDs, including intermediate tunnel segments.
    while tunnels:
        found = []
        for way_id, nodes in tunnels.items():
            names = {links[n] for n, _, _ in nodes if n in links}
            if len(names) != 1:
                continue
            name = names.pop()
            for n, _, _ in nodes:
                links[n] = name
            line = LineString([(x, y) for _, x, y in nodes])
            yield feature(line, station=name, kind="passage", osm_way=way_id)
            found.append(way_id)
        if not found:
            break
        for way_id in found:
            del tunnels[way_id]
