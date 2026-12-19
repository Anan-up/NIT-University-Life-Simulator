> **历史版本资料**　下文的坐标、比例、东区扩展和验收数值仅适用于原阶段 7。请按[手绘地图说明](MAP.md)校准当前版本。

# 阶段 7 · 官方底图 2D 校园地图（表现层升级）

> 目标：把阶段 2 的「抽象节点图」换成 **1:1 官方校园平面图 + 建筑热区 + 像素路网**，只改地图表现层与移动表现，时间、属性、事件、宿舍分配、通勤耗时计算全部沿用原逻辑。
>
> 版本：`0.8.0 / phase7` ｜ 新增 3 个文件：`assets/map/campus-handdrawn.png`、`js/config/campusMap.js`、`js/systems/campusMapSystem.js` ｜ 改造 2 个：`js/systems/mapSystem.js`、`js/config/mapData.js`（仅显示名/学院注释）

---

## 1. 地图数据结构设计

数据全部放在 `js/config/campusMap.js` 的 `NLGG.data.campusMap` 里，系统侧只读写 `js/systems/campusMapSystem.js`，不碰任何游戏逻辑字段。

### 1.1 顶层结构

```js
NLGG.data.campusMap = {
  base: { ... },        // 底图：图片地址、底图尺寸、世界尺寸、东校区扩展区
  source: { ... },      // 底图出处（官方后勤服务中心 2016 版中文平面图）
  calibration: { ... }, // 卫星图校准参数（见 §4）
  hotspots: [ ... ],    // 46 个建筑热区（= mapData.nodes 46 个节点，一一对应）
  waypoints: [ ... ],   // 34 个像素路网点
  roadEdges: [ ... ],   // 36 条无向道路边（两端 waypoint id）
  links: { ... },       // 节点 ↔ 路网入口映射（跨校区通道用）
  dormSpots: [ ... ]    // 25 个宿舍出生点（由 hotspots 中 type:'dorm' 派生，只读）
}
```

### 1.2 底图 `base`

```js
base: {
  src: 'assets/map/campus-handdrawn.png',
  width: 1070, height: 720,               // 底图原始像素（Canvas 按此 1:1 绘制，不缩放）
  world: { width: 1330, height: 720 },    // 世界坐标 = 底图 + 右侧 260px 东校区扩展区
  eastExt: { x: 1070, y: 150, w: 260, h: 570, title: '东校区（新公寓区）' },
  fallback: true                           // 图片加载失败时画程序生成的兜底底图
}
```

- 世界坐标 = 底图像素坐标，**1 世界单位 = 1 底图像素**。热点、路点、出生点全部用同一坐标系，不需要任何换算。
- Canvas 逻辑尺寸固定 1330×720，CSS 用 `aspect-ratio: 1330 / 720` 自适应缩放，绘制时 `ctx.setTransform(scale, 0, 0, scale, 0, 0)` 由 `MapSystem.toWorld()` 统一换算鼠标坐标。
- 官方 2016 版平面图（1070×720）没有 22#~25# 与东区食堂/训练馆/操场，因此在右侧追加 260px 宽的扩展区，用同风格的程序绘制（草地、点纹、道路、操场椭圆、虚线边框 + 标题条「东校区（新公寓区）」），保证 25 栋宿舍与 46 个节点都有落脚位置。

### 1.3 建筑热区 `hotspots`（46 个）

```js
{
  buildingId: 'd19',              // 唯一建筑编号（= 宿舍/楼栋编号；非楼栋用节点 id）
  nodeId: 'd19',                  // 对应 mapData.nodes[].id，逻辑层唯一认这个
  name: '19号学生公寓',            // 显示名
  short: '19#',                   // 地图短标签
  campus: 'se',                   // 所属校区：'se' 东南 / 'nw' 西北 / 'e' 东
  type: 'dorm',                   // dorm | teach | lib | canteen | sports | gate | life | link
  rect: [26, 198, 64, 44],        // 像素包围盒 [x, y, w, h]（命中与绘制都用它）
  shape: 'rect',                  // rect | ellipse | poly
  poly: null,                     // shape='poly' 时的顶点数组 [[x,y], ...]（操场为 18 边形椭圆）
  anchor: [58, 220],              // 锚点：出生点 / 寻路起终点 / 标签位置（必在热区内）
  college: null,                  // 所属学院（教学楼用，如 '计算机与软件学院'）
  alias: '十九号公寓'              // 官方图上的旧称/别称（可选）
}
```

- 热区按类型着色（`MapSystem.HOTSPOT_STYLE`）：宿舍蓝、教学橙、图书馆紫、食堂黄、运动绿、校门灰、通道青、生活棕。
- `hitTest(x, y)` 按「命中且面积最小」返回，避免重叠时点到大热区；命中返回 `nodeId`，`MapSystem.hitTest` 直接用这个 id 去调用原有移动逻辑。

### 1.4 道路路径点 `waypoints` + `roadEdges`

```js
waypoints: [ { id: 'wp_se_nw', x: 98, y: 250 }, { id: 'wp_link_nw', x: 545, y: 316, kind: 'link' }, ... ]
roadEdges: [ ['wp_se_nw', 'wp_se_mid'], ['wp_se_e', 'wp_link_nw'], ... ]   // 无向边
links:     { link_nw_se: 'wp_link_nw', link_se_e: 'wp_link_e' }            // 节点 id → 路网入口
```

- 路网点布在底图真实道路上（如未来大道、知春路、书香路、中央大道）；`kind: 'link'` 标记跨校区通道的入口点。
- 跨校区通道节点 `link_nw_se`（东南↔西北）、`link_se_e`（东南↔东）本身是 hotspot，同时通过 `links` 映射到 `wp_link_nw` / `wp_link_e`，所以**任何跨校区路径在像素层都必须经过这两个路点**。
- 连通性自检：34 个点、36 条边，1 个连通分量（`node tests/stage7-map-check.cjs` B1 组验证）。

### 1.5 宿舍出生点 `dormSpots`（25 个）

```js
dormSpots: [ { dormId: 'd19', buildingId: 'd19', name: '19号学生公寓', campus: 'se',
               x: 58, y: 220, rect: [26, 198, 64, 44], alias: '十九号公寓' }, ... ]
```

- 由 `hotspots.filter(h => h.type === 'dorm')` 派生，**不重复录入坐标**，改一处两边同步。
- `dormSpawn(key)` 接受 `'d19' | '19#' | '19' | 楼名或别名`（如 `'十九号公寓'`），返回出生点；`x / y` 即该宿舍热区的 `anchor`，玩家红点直接画在 `state.nodeId` 对应热区的 anchor 上。

---

## 2. 最小实现代码（核心片段）

完整代码见 `js/systems/campusMapSystem.js`（数据与寻路）与 `js/systems/mapSystem.js`（渲染与交互）。

### 2.1 Canvas 加载底图并缩放适配

```js
// campusMapSystem.js —— 只加载一次，失败标记 failed 走兜底
loadImage(cb) {
  if (this.imageState() === 'ok' || this.imageState() === 'failed') return cb && cb();
  var img = new Image();
  img.onload  = () => { this._img = img; this._state = 'ok'; cb && cb(); };
  img.onerror = () => { this._img = null; this._state = 'failed'; cb && cb(); };
  img.src = CAMPUS_MAP.base.src;
  this._state = 'loading';
}

// mapSystem.js —— 逻辑尺寸固定，CSS 负责缩放；鼠标坐标反算回世界坐标
initCampus() {
  this.campus = NLGG.systems.campusMap;
  var ws = this.campus.worldSize();          // { width: 1330, height: 720 }
  this.W = ws.width; this.H = ws.height;
  this.canvas.width = this.W; this.canvas.height = this.H;
  this.canvas.style.aspectRatio = this.W + ' / ' + this.H;
  this.campus.loadImage(() => this.render());
}

toWorld(clientX, clientY) {
  var r = this.canvas.getBoundingClientRect();
  return { x: (clientX - r.left) * (this.W / r.width),
           y: (clientY - r.top)  * (this.H / r.height) };
}

// 绘制：底图 1:1 铺满 1070×720，再补 260px 扩展区
drawBackdrop(ctx) {
  if (this.imageState() === 'ok' && this._img) ctx.drawImage(this._img, 0, 0, 1070, 720);
  else this.drawFallbackBase(ctx);
  this.drawEastExt(ctx);                     // 东校区扩展区（草地/路/操场/标题条）
}
```

缩放适配不用重绘位图：Canvas 内部始终按 1330×720 绘制，浏览器按 CSS 宽度等比缩小（`ctx.imageSmoothingQuality = 'high'`），所以窗口从 900px 拉到 1920px 都不会糊坐标。

### 2.2 点击建筑热区触发交互

```js
// mapSystem.js —— 点击：屏幕坐标 → 世界坐标 → 热区命中 → 原 moveTo 入口
canvas.addEventListener('click', function (ev) {
  var id = api.hitTest(ev.clientX, ev.clientY);   // 内部 toWorld + campus.hitTest
  if (id) handlers.click.forEach(function (fn) { fn(id, nodeIndex[id]); });
});

hitTest: function (clientX, clientY) {
  const p = this.toWorld(clientX, clientY);
  if (campus && campus.isReady()) {
    const hs = campus.hitTest(p.x, p.y);           // 返回 hotspot（面积最小优先）
    if (hs) return hs.nodeId || hs.buildingId;     // 转成逻辑节点 id
  }
  // 兜底：阶段 2 的节点距离命中（类型半径 + 6）
  ...
}
```

命中测试（支持矩形 / 椭圆 / 多边形）：

```js
// campusMapSystem.js —— 多个热区重叠时取面积最小，返回 hotspot | null
function contains(h, x, y) {
  if (h.poly && h.poly.length >= 3) return inPoly(h.poly, x, y);
  const r = h.rect;
  if (h.shape === 'ellipse') {
    const cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2;
    const nx = (x - cx) / (r[2] / 2 || 1), ny = (y - cy) / (r[3] / 2 || 1);
    return nx * nx + ny * ny <= 1;
  }
  return x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3];
}

function hitTest(x, y) {
  let best = null, bestArea = Infinity;
  for (let i = 0; i < hotspots.length; i++) {
    const h = hotspots[i];
    if (!contains(h, x, y)) continue;
    const area = Math.max(1, h.rect[2] * h.rect[3]);
    if (area < bestArea) { bestArea = area; best = h; }
  }
  return best;
}
```

### 2.3 玩家移动逻辑（沿路径点到目标建筑）

```js
// campusMapSystem.js —— anchor(from) → 最近路点 → Dijkstra 路网最短路 → 最近路点 → anchor(to)
function pixelPath(fromNodeId, toNodeId) {
  const a = anchorOf(fromNodeId), b = anchorOf(toNodeId);
  const s = nearestWaypoint(a[0], a[1]), t = nearestWaypoint(b[0], b[1]);
  const spine = dijkstraWp(s.id, t.id);             // 34 点 / 36 边，O(n²) 毫秒级
  ...
  return { points: points, wpIds: wpIds, length: Math.round(total),
           crossCampus: crossCampus, viaLinks: viaLinks };   // points: [[x,y], ...]
}
// routeForNodes(nodeIds) 把多段 pixelPath 拼成一条折线（去重相邻重复点）

// mapSystem.js —— 按「累计里程」匀速插值，时长仍由 MoveSystem 按 cost 算出后传入
movePlayerAlong: function (nodeIds, durationMs, onDone) {
  let pts = (campus && campus.isReady())
    ? campus.routeForNodes(nodeIds).map(function (p) { return { x: p[0], y: p[1] }; })
    : nodeIds.map(function (id) { return nodeIndex[id]; });
  // 预计算每段长度 lens[]；frame() 里 remain = total * t，定位所在段后线性插值
  // finish(): playerNodeId = 终点、playerPos = null、重新 render、触发 onDone
}
```

- **跨校区**：Dijkstra 只在 `roadEdges` 上走，而两个校区之间只有 `wp_link_nw`（经 `link_nw_se`）与 `wp_link_e`（经 `link_se_e`）两条接缝，因此路径必然经过通道节点；`routeForNodes()` 会把 `viaLinks` 标出来用于绘制通道高亮。
- **通勤耗时不变**：从 `A` 到 `B` 仍调 `MoveSystem` 的 `cost` 计算（阶段 2 的 77 条边权重），像素折线只决定「红点怎么画过去」，不参与任何数值。

---

## 3. 示例：根据「19# 宿舍」在底图上定位出生点

```js
var c = NLGG.systems.campusMap;
var spawn = c.dormSpawn('19#');       // '19#' / '19' / 'd19' / 楼名或别名（'十九号公寓'）都可以
// → {
//   dormId: 'd19', buildingId: 'd19',
//   name: '19号学生公寓', campus: 'se',
//   x: 58, y: 220, rect: [26, 198, 64, 44], alias: '十九号公寓'
// }
```

定位过程（三步，全部数据驱动）：

1. **查表**：`dormSpots` 里 `dormId === 'd19'` 的那条记录就是 19# 公寓 —— 它在官方底图左侧（东南校区西缘）顶部第一排宿舍，rect `[26,198,64,44]`，anchor `(58,220)`。
2. **设出生点**：新生报到 / 读档时 `GameState` 写入 `state.dorm = 'd19'` 与 `state.nodeId = 'd19'`（阶段 1 的宿舍分配结果不变，只是多了像素坐标）。
3. **画红点**：`MapSystem.drawRealPlayer()` 用 `c.anchorOf(state.nodeId)` 取 `(58,220)`，在 canvas 上画红点 + 「你」+ 白描边；若该宿舍被分配到东区（如 `d24`），同样的查表得到 `(1119,435)`，红点自动落到扩展区。

底图上对应位置：`19#` 方块热区位于世界坐标 x 26~90、y 198~242（1070×720 底图的左上区域），标签 `19#` 居中显示在热区上方。

---

## 4. 用卫星图校准底图比例

官方平面图是美术示意图，比例尺不等于真实距离。用 Bigemap 卫星图读到的两个真实经纬度点做「相似变换」拟合，把底图像素坐标和真实米制坐标对上：

| 项 | 值 |
| --- | --- |
| 参考原点（校园中心附近） | 经度 **112.552877**，纬度 **32.967697**（Bigemap 卫星图坐标） |
| 锚点 1 | 10 号教学楼：lon `112.552758`, lat `32.966533` → 底图像素 `[536, 450]` |
| 锚点 2 | 14 号教学楼：lon `112.554953`, lat `32.966761` → 底图像素 `[358, 471]` |
| 拟合结果 | `metersPerPixel = 1.152`，`rotationDeg = 166.21`（≈ -180°，即底图「上南下北」），残差 `0 px` |
| 参考点落图 | 经纬度参考点 → 底图像素 `(500, 343)`（校园中心） |

### 校准步骤（已实现为 `calibrationReport()`）

1. **选锚点**：在底图和卫星图上各挑 2 个能唯一定位的点（校门、教学楼角、操场圆心），记录经纬度与像素坐标，写入 `calibration.anchors`。
2. **投影**：`lonLatToLocalMeters(lon, lat)` 以参考点为原点做局部等距圆柱投影 —— 东向 `(lon - ref.lon) * cos(ref.lat) * 111320`，北向 `(lat - ref.lat) * 110540`，得到米制平面坐标（小范围误差 < 0.1%）。
3. **相似变换（Procrustes）**：求 `scale / rotation / tx / ty` 四个参数，使 `像素 → 米` 的残差平方和最小。
4. **验算**：`calibrationReport()` 把两个锚点用拟合参数反算回像素，返回 `maxErrorPx`；当前两个锚点误差都是 **0**（两个点恰好可以完全拟合，第三点可用于交叉验证），参考点落图 `(500, 343)` 位于校园中心，说明方向和比例都对。
5. **读图**：`metersPerPixel ≈ 1.152` 表示底图 **1 像素 ≈ 1.15 米**；`rotationDeg ≈ 166°` 说明底图相对正北旋转了约 166°（即我们看到的图面「上南下北、左东右西」，所以东南校区画在左边、西北校区画在右边）。
6. **页面里看校准结果**：打开 `index.html?calibrate=1`（或 `map.html?calibrate=1`），地图上叠加 25/50 px 网格、刻度、46 个 anchor 的红十字与 `nodeId (x,y)` 文本，用于人工核对热区是否压在建筑上。

> 如需重新校准：改 `calibration.anchors` 的经纬度或像素，调用 `campusMap.fitCalibration()` 得到新的 `scale / rotation`，写回 `calibration` 即可，无需改任何其他代码。

---

## 5. 与旧逻辑的兼容边界

| 保持不变 | 说明 |
| --- | --- |
| `mapData.nodes[]` 的 id / campus / x / y / type | 逻辑层（移动、通勤、早八、活动、事件地点）全部继续用节点 id 与 cost；`x/y` 仅是旧的抽象坐标，不再用于画面 |
| `MoveSystem` 最短路口径 | 仍是 46 节点 / 77 边加权图，像素路网只服务表现层 |
| 宿舍分配 `DormSystem` | 楼号池、性别、回迁不变；只是出生点改为读 `dormSpawn()` |
| 事件 / 活动 / 结算 / 存档格式 | 存档仍是 v2，未新增字段；`state.nodeId` 语义不变 |

**退回机制**：`MapSystem.initCampus()` 检测到 `NLGG.systems.campusMap` 不存在时，`render()` 自动回到阶段 2 的抽象节点图（1000×700），旧页面不受影响。

**显示名调整（`mapData.js`，仅改显示，不改 id）**：

| 节点 | 阶段 6 名称 | 阶段 7 显示 | 依据 |
| --- | --- | --- | --- |
| `se_teach3` | 10 号教学楼 | 第十教学楼（10教）· 范蠡商学院 | 用户提供的标注：10# = 范蠡商学院 |
| `se_teach4` | 12 号教学楼 | 第十二教学楼（12教）· 信息工程学院 | 新生标注图 |
| `se_teach14` | 14 号教学楼 | 14号教学楼（14教）· 计算机与软件学院 | 新生标注图 |
| `e_teach5` | 22 号教学楼 | 第二十二教学楼（22教）· 教师教育学院 | 新生标注图（东区） |

> 备注：官网 2025-03 的一条新闻提到范蠡商学院曾在 14 号教学楼办活动，与「10# 范蠡商学院」存在冲突；本阶段按用户指定的映射落库，如后续确认有变，只改 `campusMap.js` 的 `college` 与 `mapData.js` 的显示名即可（两处均为数据，不动逻辑）。

---

## 6. 验收对照

| 验收点 | 怎么验 | 结果 |
| --- | --- | --- |
| 底图作为 Canvas 背景且 1:1 | 打开 `index.html`，`imgState === 'ok'`，canvas 674×365（CSS）对应 1330×720 逻辑 | 通过 |
| 建筑热区 46 个，含 buildingId / 名称 / 像素范围 / 校区 | `campus.getHotspots().length === 46`，逐条字段校验 + 与 `mapData.nodes` 一一对应 | 通过（stage7-map-check A1：缺 0 / 多 0 / 名称 0 不一致 / 类型 0 不一致 / 校区 0 不一致） |
| 热区不重叠 | 全部矩形两两相交检测 | 通过（0 处重叠） |
| 点击热区触发交互 | 鼠标命中 → `nodeId` → 原 `onNodeClick` → 移动动画 → 到达触发活动 | 通过（`map.html` / `index.html` 截图与点击回归） |
| 跨校区必经道路路径点 | `pixelPath` 的 `viaLinks` 标记 + 最短路径检查 | 通过（`d17→nw_teach1` 经 `wp_link_nw`，`d22→e_canteen3` 不跨区） |
| 19# 宿舍出生点定位 | `campus.dormSpawn('19#')` → `x:58, y:220, rect:[26,198,64,44], campus:'se'` | 通过 |
| 25 个宿舍点齐全 | `dormSpots()` 25 条，`d19` / `d22`~`d25` 都可用 | 通过 |
| 卫星图校准 | `calibrationReport()`：`metersPerPixel 1.152 / rotationDeg 166.21 / maxErrorPx 0 / refPx [500,343]` | 通过 |
| 回归：流程 / 审计 / 平衡 | `node tests/flow-test.cjs`、`node tests/stage6-audit.cjs`、`node tests/balance-report.cjs 8` | 全部 PASS（149 条 / 71 条 / 10 条结局） |
| 浏览器 0 报错 | `index.html`、`map.html`、`dev.html` | 0 控制台错误；`NLGG.dev.validator.run().ok === true` |

**已知小项（不影响玩法）**

- `d7 × d8` 两个宿舍 anchor 相距 29.8 px（阈值 30），`d4` 距最近路点 102 px（阈值 100），均为启发式提示，非错误，寻路可正常走通。
- 东校区扩展区为程序绘制的同风格示意区（官方 2016 版平面图未收录 22#~25#），已在图上标注「新建区（示意）」。
- `viaLinks` 在个别跨区路径里同时含通道节点与路点 id（如 `['link_nw_se','wp_link_nw']`），语义略混用，仅用于提示不影响寻路。

---

## 7. 文件改动清单

| 文件 | 变更 |
| --- | --- |
| `assets/map/campus-handdrawn.png` | 新增：官方校园平面图（1070×720，中文标注，后勤服务中心官网） |
| `js/config/campusMap.js` | 新增：底图 / 46 热区 / 34 路点 / 36 道路边 / 25 宿舍点 / 校准参数 |
| `js/systems/campusMapSystem.js` | 新增：图片加载、命中测试、Dijkstra 像素寻路、宿舍出生点、校准拟合、绘制底图/扩展区/校准网格 |
| `js/systems/mapSystem.js` | 改造：双渲染（真实底图 / 抽象图回退）、热区命中、像素折线动画、标签与悬停气泡、`?calibrate=1` |
| `js/config/mapData.js` | 显示名与学院名校正（id 与拓扑不动） |
| `css/main.css` | 地图 `aspect-ratio` 改为 1330 / 720 |
| `index.html` / `map.html` / `dev.html` | 接入两个新脚本；地图标题、图例、校准提示与阶段文案 |
| `js/core/ns.js` | 版本 `0.8.0`、阶段 `phase7` |
| `docs/STAGE7.md` | 本文档 |
