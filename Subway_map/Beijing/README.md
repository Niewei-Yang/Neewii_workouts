# 北京地铁

此目录导出线路、出入口和车站结构的资源地址，由上级目录的 `index.ts` 统一注册。开启地铁图层后，地图根据缩放级别加载数据。

`beijing-subway.geojson` 包含 27 条线路和 411 个站点。线路使用 LineString 或 MultiLineString，站点使用 Point。两者都有 `name` 和 `color`，线路另有 `osm_relation`，站点另有换乘标记 `transfer`。坐标为 WGS84，经度在前。

## 出入口和车站结构

放大至 14 级时加载 `entrances.geojson`。通过 OSM 站区关系匹配到 275 个站的 1,110 个出入口。900 个有编号，其余只显示圆点。编号取自原始 `ref` 或名称，不表示实时开放状态。

放大至 16 级时加载 `structures.geojson`。当前快照覆盖 240 个车站，记录可以通过 `osm_way` 或 `osm_relation` 追溯到原始几何。

| 类型 | 数量 | 含义 |
| --- | ---: | --- |
| station | 58 个面 | 车站外轮廓，可能包括地面建筑，不能据此确定站厅边界 |
| platform | 50 个面、426 条线 | 站台范围或原始线形，未闭合的线保持原状 |
| passage | 185 条线 | 32 个站的地下步行通道，线宽仅用于显示 |

未单独标注地铁的站台须与地铁停靠点属于同一站区。对明确标注为地铁但缺少站名的几何，仅在附近匹配到唯一车站时收录。通道须沿原始节点与出入口、车站或站台相连。数据不含推算的通道和站厅，不能用于站内导航。

## 更新数据

从 [Geofabrik](https://download.geofabrik.de/asia/china/beijing/) 下载北京区域的 PBF 文件，在仓库根目录运行以下命令。日常开发和构建无需运行此脚本。

```sh
uv run Subway_map/Beijing/update.py beijing-latest.osm.pbf
```

脚本会覆盖同目录的 GeoJSON。更新前请核对脚本中的线路关系、补充站点和暂未开放的站点。当前快照取自 2026-12-12 的北京数据。

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 许可提供。
