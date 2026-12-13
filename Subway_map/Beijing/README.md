# 北京地铁

在项目中导入此目录，使用 `subway.label` 获取中英文名称，将 `subway.source` 传给 react-map-gl 的 `Source`。Vite 只在构建时生成资源地址，开启图层时由地图加载 GeoJSON。

`beijing-subway.geojson` 包含 27 条线路和 411 个站点。线路使用 LineString 或 MultiLineString，站点使用 Point。两者都有 `name` 和 `color`，线路另有 `osm_relation`，站点另有换乘标记 `transfer`。坐标为 WGS84，经度在前。

## 更新数据

从 [Geofabrik](https://download.geofabrik.de/asia/china/beijing/) 下载北京区域的 PBF 文件，在仓库根目录运行以下命令。日常开发和构建无需运行此脚本。

```sh
uv run Subway_map/Beijing/update.py beijing-latest.osm.pbf
```

脚本会覆盖同目录的 GeoJSON。更新前请核对脚本中的线路关系、补充站点和暂未开放的站点。当前快照取自 2026-12-12 的北京数据。

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 许可提供。
