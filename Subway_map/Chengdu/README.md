# 成都轨道交通

此目录默认导出数据源的 `id` 和 `data`。上级目录的 `index.ts` 将各城市注册到同一个地铁开关，开启时加载 GeoJSON。

`chengdu-subway.geojson` 收录 16 条地铁线路、市域铁路 S3 资阳线和有轨电车蓉 2 号线，共 18 条线路、397 个去重站点。1 号线和蓉 2 号线的支线分别计入所属线路。7 号线按环线处理。30 号线不标注暂缓开放的玉虹路、分水两站。

线路使用 LineString 或 MultiLineString，站点使用 Point。两者都有 `name` 和 `color`。线路的 `osm_relation` 是单个关系编号或分支编号数组，站点的 `transfer` 标记多条线路共用的站名。坐标为 WGS84，经度在前。仅选择一个行车方向，部分共轨区段的线路颜色会重叠。

## 地面出入口

地铁开关开启且缩放达到 14 级时，地图加载 `entrances.geojson`。这份快照含 195 个站的 826 个出入口，其中 677 个带编号。青绿色圆点表示地面位置，空编号只画点。相邻编号可能因避让而隐藏，放大后可查看更多。

脚本通过 OSM 的 `public_transport=stop_area` 关系匹配 `railway=subway_entrance` 节点。每个点的 `station` 为站名，`ref` 优先使用原始编号，其次从名称末尾提取编号。数据不代表实时开放状态，也不包含站内通道。

原始编号和名称都无法提供编号时，脚本按站名和 OSM 节点编号查询 `ENTRANCE_REFS`。桐梓林西侧 B 口、东南侧 C 口依据[车站指南](https://ditietong.cn/cities/chengdu/stations/tongzilin/guide)和周边道路方位补充。

## 车站结构

开启地铁图层并放大到 16 级后，地图加载 `structures.geojson`。每条记录的 `osm_way` 可追溯到 OSM 原始路径。当前快照覆盖 35 个车站，共 69 条记录。

| `kind` | 几何 | 含义 |
| --- | --- | --- |
| station | 14 个面 | 车站外轮廓，可能包括地面建筑，不代表站厅边界 |
| platform | 28 个面、14 条线 | 站台范围或原始线形，未闭合的线保持原状 |
| passage | 13 条线 | 韦家碾、张家寺、中医大·省医院的地下步行通道，线宽仅用于显示 |

车站和站台限于明确标注为地铁的几何。优先用站区关系和站名归属，无名称时只在约百米范围内有唯一匹配站时收录。地下通道必须沿原始节点与出入口、车站或站台连接。未绘制推算路径、楼层或站厅，不能用来判断站内实际通行路线。

## 更新数据

从 [Geofabrik](https://download.geofabrik.de/asia/china/sichuan/) 下载四川区域的 PBF 文件，在仓库根目录运行以下命令。日常开发和构建无需运行此脚本。

```sh
uv run Subway_map/Chengdu/update.py sichuan-latest.osm.pbf
```

脚本调用上级目录的 `subway_osm.py`，覆盖同目录的 GeoJSON。更新前请核对线路关系、补充站点、站名和暂缓开放的站点。当前快照取自 2026-12-12 的四川数据。

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 许可提供。
