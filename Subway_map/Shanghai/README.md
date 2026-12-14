# 上海地铁

上海与其他城市共用地铁开关。坐标为 WGS84，经度在前。主体数据取自 [Geofabrik 上海区域](https://download.geofabrik.de/asia/china/shanghai.html) 2026-12-13 快照，11 号线跨界段补自 OpenStreetMap 昆山区域。

| 文件 | 内容 |
| --- | --- |
| `shanghai-subway.geojson` | 1 至 18 号线、浦江线、磁浮线、市域机场线，共 21 条线路、418 个站点 |
| `entrances.geojson` | 371 个站名下的 1,491 个出入口，其中 1,463 个有标识。14 级起显示 |
| `structures.geojson` | 260 个站名下的 282 个车站轮廓、128 个站台面、12 条站台线、164 段地下通道。16 级起显示 |

4 号线闭环。5、10、11 号线分别合并共线段，保留分支。11 号线延伸到昆山花桥。国家会展中心和浦东南路各保留两个位置，站名相同的出入口及结构按原坐标显示。9 号线补入金吉路站，14 号线暂不显示[龙居路站](https://www.thepaper.cn/newsDetail_forward_34271478)。市域机场线使用自定义蓝色。数据不反映实时运营情况，建筑轮廓和出入口只展示已匹配的部分。

## 更新

下载上海 PBF 和[昆山段 OSM XML](https://api.openstreetmap.org/api/0.6/map?bbox=121.094,31.282,121.164,31.306)，在项目根目录运行以下命令。日常构建直接使用仓库内的 GeoJSON。

```sh
uv run Subway_map/Shanghai/update.py shanghai-latest.osm.pbf kunshan.osm
```

脚本会覆盖本目录的三个 GeoJSON 文件。更新时核对线路关系、跨界站区、补充站点和暂未开放站点，确认分支连接及环线闭合。

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 许可提供。
