# 北京地铁

此目录导出线路、出入口和车站结构的资源地址，由上级目录的 `index.ts` 统一注册。开启地铁图层后，地图根据缩放级别加载数据。

`beijing-subway.geojson` 包含 28 条线路和 428 个站点。线路使用 LineString 或 MultiLineString，站点使用 Point。两者都有 `name` 和 `color`，线路另有 `osm_relation`，站点另有换乘标记 `transfer`。坐标为 WGS84，经度在前。

[2026 年 12 月 26 日开通的 22 号线](https://www.beijing.gov.cn/fuwu/bmfw/sy/jrts/202612/t20261225_5016693.html)（红庙至平谷）全线 20 站，含河北段 5 站。红庙换乘 14 号线，管庄换乘 1 号线八通线，运河商务区（原通州北关）和北运河东换乘 6 号线。换乘站只计一次。当前 OSM 关系与 14 号线同色，图层采用 [Pantone 1767 C 的近似色](https://www.pmscolorguide.com/coated/pms-1767-c) `#FFB0C0`。

## 出入口和车站结构

放大至 14 级时加载 `entrances.geojson`。通过 OSM 站区关系匹配到 279 个站的 1,121 个出入口。908 个有编号，其余只显示圆点。编号取自原始 `ref` 或名称，不表示实时开放状态。

另有 [沙河](https://ditie.mapbar.com/beijing/station_6oP6op7hP/) 和 [沙河高教园](https://ditie.mapbar.com/beijing/station_6oP6op9hO6LP5Rj7hP/) 各 4 个估绘点。从北到南，西侧依次为 A2、A1，东侧依次为 B1、B2。编号在 14 级起独立显示。坐标取顶棚端边中点，标有 `approximate: true`。更新时优先使用同站同编号的 OSM 节点。

放大至 16 级时加载 `structures.geojson`。当前快照覆盖 269 个车站。原始几何通过 `osm_way` 或 `osm_relation` 追溯。缺少 `subway=yes` 的站房按地铁站区成员关系或 [核对过的建筑编号](station_details.py) 匹配，并检查与停靠点的距离。

| 类型 | 数量 | 含义 |
| --- | ---: | --- |
| station | 170 个面 | 157 站的外轮廓，可能包括地面建筑，不能据此确定站厅边界 |
| platform | 52 个面、426 条线 | 含沙河、沙河高教园的示意面，原始边线保留 |
| canopy | 4 个面 | 沙河、沙河高教园两侧连廊及出入口顶棚示意 |
| passage | 188 条线 | 32 个站的地下步行通道，线宽仅用于显示 |

沙河站的三个示意面标有 `approximate: true`。根据[岛式站台布局](https://zh.wikipedia.org/wiki/沙河站_(北京地铁))，在 [站房](https://www.openstreetmap.org/way/157879199) 内用 [边线一](https://www.openstreetmap.org/way/157879211) 和 [边线二](https://www.openstreetmap.org/way/157879216) 的端点连接成面。屋顶遮挡站台，端部形状无法从上方确认。两侧顶棚参考 [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) 的相对比例绘制，以站房外墙为基准。顶棚不代表步行路线或具体门位。更新时如有更准确的测绘数据，应替换对应示意面。

[沙河高教园站](https://zh.wikipedia.org/wiki/沙河高教园站) 同样采用岛式站台。站台示意面连接 OSM 边线 157879212、157879214 的端点。以 [站房 157879198](https://www.openstreetmap.org/way/157879198) 为基准，按该站影像分别估绘东西两侧连廊和顶棚。三个面均标有 `approximate: true`。

未单独标注地铁的站台须与地铁停靠点属于同一站区。对明确标注为地铁但缺少站名的几何，仅在附近匹配到唯一车站时收录。地下通道须沿原始节点与出入口、车站或站台相连。数据不能用于站内导航。

## 更新数据

从 [Geofabrik](https://download.geofabrik.de/asia/china/beijing/) 下载北京区域的 PBF 文件，在仓库根目录运行以下命令。日常开发和构建无需运行此脚本。

```sh
uv run Subway_map/Beijing/update.py beijing-latest.osm.pbf
```

脚本会覆盖同目录的 GeoJSON。更新前请核对脚本中的线路关系、补充站点和暂未开放的站点。当前快照取自 2026-12-29 的北京数据。

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 许可提供。
