# 天津地铁

天津与北京、成都共用地图上的地铁开关。数据来自 [Geofabrik 天津区域](https://download.geofabrik.de/asia/china/tianjin.html) 的 2026-12-12 快照，坐标为 WGS84，经度在前。

- `tianjin-subway.geojson` 包含 1 至 11 号线、津静线和 Z4 线北段，共 13 条线路、253 个去重站点，其中 38 个换乘站。每段取一个方向的轨道几何。4 号线南北段保留为同一个 MultiLineString 的两部分，西站和东南角之间不补线。
- `entrances.geojson` 在 14 级加载，覆盖 112 个站的 325 个出入口，其中 283 个有编号。站区关系 8489962 和 8513069 的名称与停靠点不一致，按两条线的停靠点归入靖江路站。
- `structures.geojson` 在 16 级加载，覆盖 87 个站，含 102 个车站轮廓、73 个站台要素和 95 段地下通道。车站轮廓可能包含地面建筑。仅展示已有数据，不能据此判断出入口开放情况或规划站内步行。

## 更新

下载天津 PBF 后，在仓库根目录执行以下命令。脚本会重新生成三个 GeoJSON，日常构建无需运行。

```sh
uv run Subway_map/Tianjin/update.py tianjin-latest.osm.pbf
```

更新时核对运营区段、线路关系 ID 和靖江路站的站区名称修正。

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 许可提供。
