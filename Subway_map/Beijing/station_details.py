"""Reviewed Beijing station footprints and approximate Shahe details."""

from shapely.geometry import LineString, Polygon, shape

from subway_osm import feature

# OSM buildings outside the usual subway tagging/stop-area rules. Key by way
# to avoid importing co-located mainline terminals and bus interchanges.
STATION_BUILDINGS = {
    25197196: "回龙观",
    72591068: "五道口",
    72656579: "立水桥",
    72657191: "柳芳",
    93689234: "西二旗",
    115334053: "高碑店",
    115494685: "传媒大学",
    115494686: "双桥",
    115499709: "八里桥",
    115505268: "土桥",
    115505270: "通州北苑",
    120654589: "孙河",
    120772604: "经海路",
    120772606: "荣昌东街",
    121231323: "大屯路东",
    121231324: "天通苑",
    121231325: "天通苑北",
    121375732: "惠新西街南口",
    121375735: "刘家窑",
    121375736: "宋家庄",
    121375738: "西土城",
    121375742: "张自忠路",
    121703418: "安河桥北",
    121777668: "西苑",
    121777669: "北宫门",
    126858726: "科怡路",
    136979564: "火器营",
    136979649: "西局",
    136988139: "白石桥南",
    152589302: "慈寿寺",
    152589303: "大红门",
    152589308: "宋家庄",
    156346950: "花园桥",
    157868590: "生命科学园",
    164946933: "小红门",
    164946934: "成寿寺",
    165274258: "万源街",
    165274745: "亦庄文化园",
    169078153: "十里堡",
    188456530: "南锣鼓巷",
    200325772: "平安里",
    200325773: "南锣鼓巷",
    301638281: "平西府",
    330888079: "大屯路东",
    584628895: "北新桥",
    595098576: "六道口",
    653846450: "德茂",
    653858329: "金安桥",
    740165135: "环球度假区",
    874627989: "香山",
    905140607: "灵境胡同",
    983216917: "十八里店",
    983216918: "周家庄",
    988860256: "太平桥",
    993311560: "榆树庄",
    1027279344: "安立路",
    1027334355: "清华东路西口",
    1036311046: "北辛安",
    1036311047: "新首钢",
    1036311303: "模式口",
}


def changping_details(features):
    # Esri World Imagery z19, registered to each station's own walls.
    # Each side lists the inner and outer offsets (in station widths) of
    # the north and south canopy ends, with lengths along the wall.
    yield from _island_station(
        features,
        "沙河",
        157879199,
        [157879211, 157879216],
        ends=(0.24, 0.43),
        bridge=(0.30, 0.345),
        offsets={"A": (0.75, 0.95, 0.75, 0.95), "B": (0.75, 0.95, 0.75, 0.95)},
    )
    yield from _island_station(
        features,
        "沙河高教园",
        157879198,
        [157879212, 157879214],
        ends=(0.115, 0.437),
        bridge=(0.30, 0.344),
        offsets={"A": (0.655, 0.90, 0.697, 0.944), "B": (0.842, 1.089, 0.794, 1.041)},
    )


def _island_station(features, station, roof_id, edges, *, ends, bridge, offsets):
    """Retain OSM edges and mark inferred areas and entrance points."""
    ways = {
        f["properties"].get("osm_way"): shape(f["geometry"])
        for f in features
        if f["properties"]["station"] == station
    }
    roof = ways.get(roof_id)
    if not isinstance(roof, Polygon) or len(roof.exterior.coords) != 5:
        return
    # An island platform between the two tracks. Only the ends are inferred.
    if all(i in ways and ways[i].geom_type == "LineString" for i in edges):
        a, b = [sorted(ways[i].coords) for i in edges]
        island = Polygon(a + b[::-1])
        if island.is_valid and roof.covers(island):
            yield feature(
                island,
                station=station,
                kind="platform",
                approximate=True,
                source_ways=edges,
            )

    north, south = ends
    left, right = bridge
    nw, ne, sw, se = sorted(roof.exterior.coords[:-1])
    if not (ne[1] > nw[1] > se[1] > sw[1]):
        return
    for side, start, end, opposite in [("A", nw, sw, ne), ("B", ne, se, nw)]:
        inner_n, outer_n, inner_s, outer_s = offsets[side]

        # Intersect the bridge with the sloping inner edge of the canopy.
        def inner(t):
            return inner_n + (inner_s - inner_n) * (t - north) / (south - north)

        outline = [
            (left, 0),
            (left, inner(left)),
            (north, inner_n),
            (north, outer_n),
            (south, outer_s),
            (south, inner_s),
            (right, inner(right)),
            (right, 0),
        ]
        points = [
            tuple(
                round(s + t * (e - s) + u * (s - o), 7)
                for s, e, o in zip(start, end, opposite)
            )
            for t, u in outline
        ]
        yield feature(
            Polygon(points),
            station=station,
            kind="canopy",
            side=side,
            approximate=True,
            source="Esri World Imagery",
            source_ways=[roof_id],
        )
        # Midpoints of the NW and SE canopy ends, not surveyed door locations.
        # https://ditie.mapbar.com/beijing/station_6oP6op7hP/
        # https://ditie.mapbar.com/beijing/station_6oP6op9hO6LP5Rj7hP/
        refs = ("A2", "A1") if side == "A" else ("B1", "B2")
        for ref, edge in zip(refs, (points[2:4], points[4:6])):
            yield feature(
                LineString(edge).centroid,
                station=station,
                ref=ref,
                approximate=True,
                source="canopy",
            )
