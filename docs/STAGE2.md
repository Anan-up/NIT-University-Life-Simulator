# 阶段 2：校区地图与通勤系统

> 版本：v0.3.0 · phase2
> 范围：只做「三校区 2D 地图 + 带 cost 的道路 + 初始宿舍出生 + 点击移动/时间消耗 + 到达活动面板 + 早八迟到率 + 换宿舍更新出生点」。
> 不做：时间槽循环（阶段3）、活动结算（阶段3）、剧情事件（阶段4/5）、正式存档（阶段5/6）。

## 1. 理解确认

阶段 2 把阶段 1 的「分配结果」接到地图上，让「住哪儿」真正变成「走多远、来不来得及、能去哪儿」：

1. **依据图2 抽象，不做测绘**：你发的《南阳理工学院校园平面示意图》（手绘鸟瞰图）只用来确定三个片区的相对方位与功能分布，不按比例尺还原，也不引入任何真实坐标。
2. **保留图2 的空间关系**：左 → 西北校区，中 → 东南校区，右 → 东校区；每个片区北侧是教学 / 图书馆，南侧是宿舍组团，食堂贴近生活区，操场是独立色块。
3. **每个校区都要有「五件套」**：宿舍、教学楼、图书馆、食堂、操场。阶段 0/1 的地图缺西北图书馆、东区图书馆、东区操场，阶段 2 已补齐（新增 `nw_lib`、`e_lib`、`e_field`）。
4. **编号歧义提醒**：图2 的 1-50 是示意图建筑编号，和宿舍楼号 1#-25# 不是同一套编号。本阶段新增的「14号教学楼」节点 id 是 `se_teach14`，和宿舍 14#（`d14`）**不是同一个对象**；代码里请用 id 或全名检索（`getNode('se_teach14')` / `findNode('14号教学楼')`，`findNode('14#')` 会命中宿舍 d14）。
5. **不写阶段 3 的东西**：到达面板里的活动只做「能不能做 / 消耗 / 收益」的只读预览，执行按钮统一禁用并标注「阶段3 开放」；时钟是阶段 2 的极简分钟累加器，不接 448 时间槽。

## 2. 方案

### 2.1 图2 → 2D 地图的抽象规则

| 图2 片区 | 游戏校区 | 抽象出的核心节点 |
| --- | --- | --- |
| 左侧（北大门、超市、教学楼群、西北宿舍群、运动场） | 西北校区 `nw`（1#-10#） | 第一教学楼、大学生活动中心、西北图书馆*、西北食堂、西北运动场、1#-10# 宿舍 |
| 中部（图书馆、教学楼群、宿舍群、田径场、南门） | 东南校区 `se`（11#-21#） | 第三/第四/14号教学楼*、图书馆·中心馆、计算中心、学生事务大厅、东运动场、东南食堂、南门、11#-21# 宿舍 |
| 右侧（东区大门、东门、高层公寓） | 东校区 `e`（22#-25#） | 东区教学楼、东区图书馆*、东区实训楼、东区食堂、东区运动场*、22#-25# 宿舍 |
| 片区之间的连接道路 | 校区通道 `link_nw_se` / `link_se_e` | 两个无校区归属的通道节点，只通过 `type: 'road'` 的边连接相邻校区 |

`*` 为阶段 2 新增节点。三个片区的方位、宿舍相对位置保持与阶段 0/1 的 1000×700 虚拟画布一致，46 个节点全部人工核对过间距（校验器会报「节点过近」）。

### 2.2 节点（46 个）

| 类型 | 数量 | 说明 |
| --- | --- | --- |
| `dorm` 宿舍 | 25 | `d1`-`d25` 与 `dorms.list` 一一对应，出生点就是宿舍节点 |
| `teach` 教学楼 | 6 | 一教、三教、四教、14号教学楼、东区教学楼（西北 1 / 东南 3 / 东 1） |
| `lib` 图书馆 | 3 | 西北图书馆、图书馆·中心馆、东区图书馆 |
| `canteen` 食堂 | 3 | 西北 / 东南 / 东区 |
| `field` 操场 | 3 | 西北 / 东 / 东区 |
| 其它 | 6 | 活动中心、计算中心、事务大厅、南门、两个校区通道 |

每个节点带 `name / short / type / campus / x / y / open / desc / tags`，与阶段 0 字段一致；没有新增字段，避免破坏 `events` / `npcs` / `activities` 的既有引用。

### 2.3 道路与 cost（77 条，全部带 `cost`）

```js
// mapData.js 片段
{ a: 'd19', b: 'se_teach14', cost: 3 },                 // 同校区步道：19# → 14号教学楼
{ a: 'se_teach14', b: 'se_canteen2', cost: 2 },
{ a: 'link_nw_se', b: 'se_teach3', cost: 12, type: 'road' },   // 跨校区：12 分钟
{ a: 'se_teach4',  b: 'link_se_e', cost: 10, type: 'road' },
{ a: 'se_canteen2', b: 'link_se_e', cost: 10, type: 'road' }
```

| 类型 | 范围 | 说明 |
| --- | --- | --- |
| `walk` 同校区步道（默认，可省略 type） | cost 2~4 分钟 | 相邻宿舍 2；同校区跨组团（宿舍→教学/食堂/操场）3~4 |
| `road` 跨校区道路 | cost 10~12 分钟 | 从通道节点进入另一校区，含绕行、红绿灯、人流拥堵 |
| 校区通道换乘 | cost 3~5 分钟 | 从通道节点走到校区内节点（如 `link_se_e → e_teach5` 5 分钟） |
| 宿舍 `commuteBias` | 0~1 分钟 | 不写进边：只在实际「从宿舍出发」时由 MoveSystem 另加，表示下楼、绕路、等电梯 |

**跨校区为什么明显更久**：每个校区只有 1~2 个通道节点，通道通往另一校区的边都是 `road` 且 cost ≥ 10；同校区任意两点最短路不超过 11 分钟（含下楼），而东校区 → 东南校区最少 19 分钟、东校区 → 西北校区最少 43 分钟。

**校验器硬约束**：`walk.cost ≤ 6`、`road.cost ≥ 10`、跨校区连接必须标 `road`、地图必须存在 `road` 边、三个校区五类核心地点齐全。

### 2.4 通勤 / 时钟 / 早八 / 换宿舍

**通勤耗时（MoveSystem.travelCost）**

```
cost = 最短路各边 cost 之和 + (出发是宿舍 ? 该楼 commuteBias : 0)
返回 { path, base, bias, cost, crossCampus, fromCampus, toCampus }
```

**极简时钟（MoveSystem.describeClock）**

- 起点 `mapData.clock.startMinute = 480`（周一 08:00），`state.clock` 只记累计分钟；
- `label` 输出 `周一 08:08 · 上午`；跨 24:00 自动顺延到周二 / 下周（阶段 2 只做校园日循环，阶段 3 由 TimeSystem 的 448 槽接管）；
- 时段由小时推导：06:00-11:59 上午、12:00-17:59 下午、其余晚上；到达面板用它给活动做时段过滤（如 08:43 到达仍显示「去上课 此时可做」）。

**早八迟到率（DormSystem.morningLateRisk，阶段 2 重新标定）**

```
risk = 0.02 + max(0, 通勤分钟 - 4) × 0.02 + 宿舍 morningBias
clamp 到 [0.02, 0.55]
```

- 「最近教学楼」由 MoveSystem.nearestTeach 按实际通勤分钟选出（不是直线距离）；
- 支持指定教学楼：`morningLateRisk(dormId, teachNodeId)`；
- `MoveSystem.rollLate({ dormId, teachNodeId?, seed })` 用 `mulberry32` 掷骰，同 seed 结果可复现，界面上有「模拟明早」按钮；
- 25 栋宿舍实测：最近教学楼 3~14 分钟，迟到率 **2%~24%**（1# 最低 2%，10# 最高 24%）。

**换宿舍（MoveSystem.changeDorm / game.state.changeDorm）**

- 更新 `dorm / dormNo / dormName / spawnNode / campus`（以及展示用 campusName / 颜色）；
- 追加一条 `dormHistory`：`{ grade, termIndex, termLabel, dormId, dormNo, campus, campusName, reason, reasonLabel, seed, at, clockLabel }`；
- 玩家正站在旧宿舍节点 → 一起搬到新宿舍；人在外面（如图书馆）→ 位置不变，只更新宿舍与出生点；
- 阶段 5 的剧情换宿舍直接调用同一个入口即可。

### 2.5 页面流程

```
打开 index.html
  → 解析档案：URL 参数（来自 assign.html）→ #demo 样例 → 默认计软男 seed 2026
  → 玩家出生在宿舍节点（红点「你」），左栏显示 当前宿舍 / 当前校区 / 当前时间
  → 悬停节点：预览路线虚线 + 路线条「全程 N 分钟 · 同校区/跨校区」（不消耗时间）
  → 点击节点 / 下拉选目的地 + 点「前往」：路线高亮 → 红点沿路径匀速移动 → 到达
      · 期间禁用重复点击；状态在移动时结算，界面在到达时统一刷新
      · 到达后自动打开右侧「到达面板」
  → 到达面板：地点信息 + 到达耗时 + 当前时间 + 宿舍档案（宿舍）/ 早八预警（教学楼）
              + 「这里能做什么」活动列表（ActivitySystem 只读评估）
  → 换宿舍（测试）：选楼 → 换宿舍 → 出生点/通勤/早八/历史同步刷新
```

## 3. 文件清单

### 新增（6 个）

| 文件 | 作用 |
| --- | --- |
| `js/systems/moveSystem.js` | 通勤耗时、移动结算、时钟描述、早八详情/掷骰、换宿舍 |
| `js/game/state.js` | 玩家运行档案（阶段1 结果 + 位置 / 时钟 / 属性 / dormHistory）与 `activityContext` |
| `js/game/mapUI.js` | 阶段 2 界面：渲染、悬停预览、点击移动、到达面板、换宿舍、验收表 |
| `css/map.css` | 三栏布局、通勤卡、路线条、验收表、到达面板、响应式 |
| `assign.html` | 阶段 1 新生报到页存档（从原 index.html 迁出，新增「进入校园（阶段2）」） |
| `docs/STAGE2.md` | 本文档 |

### 修改（既有文件）

| 文件 | 变更 |
| --- | --- |
| `js/config/mapData.js` | v2：46 节点 / 77 边全带 cost；新增 `nw_lib / se_teach14 / e_lib / e_field`；新增 `costRules / clock / coreTypes / sourceNotes`；跨校区 3 条 road 边（10~12 分钟） |
| `js/systems/mapSystem.js` | 边权改用 `cost`；最短路返回 `segments / crossCampus / crossCount`；road 边画耗时标签；`findNode / streetCost / movePlayerAlong / stopAnimation / getPlayerNode` |
| `js/systems/dormSystem.js` | `morningLateRisk(dormId, teachNodeId?)` 新公式（4 分钟阈值、2%/分钟、55% 上限）；头注释更新 |
| `js/game/assignUI.js` | 结果卡增加「带此档案进入校园（阶段 2）→」链接（带 college/major/gender/seed/mode/fixed 参数） |
| `js/config/activities.js` | 新地点补活动覆盖：`se_teach14`→去上课，`nw_lib/e_lib`→图书馆自习，`e_field`→跑步/打球/晨跑 |
| `js/dev/validator.js` | 校验每条边 cost、walk/road 阈值、跨校区连接、三校区五件套、4 条验收路线（`summary.mapChecks`） |
| `index.html` | 重写为阶段 2 主界面（三栏：档案/通勤/换宿舍 · 地图/验收 · 到达面板） |
| `js/core/ns.js` / `css/game.css` | 版本 0.3.0 / phase2；阶段 1 页面按钮样式 |
| `README.md` / `docs/STAGE1.md` | 阶段 2 运行说明与入口变更（STAGE1 顶部加存档页说明） |

## 4. 代码 / 配置

### 4.1 关键接口

```js
// 通勤与移动
NLGG.systems.move.init();
NLGG.systems.move.edgeCost(a, b);                    // 单边 cost
NLGG.systems.move.travelCost('d19', 'se_teach14');   // { base:3, bias:1, cost:4, crossCampus:false, path }
NLGG.systems.move.describeClock(12);                 // { weekday:'周一', hhmm:'08:12', slot:'morning', label:'周一 08:12 · 上午' }
NLGG.systems.move.nearestTeach('d19');               // { nodeId:'se_teach14', name:'14号教学楼', minutes:4 }
NLGG.systems.move.lateRiskDetail('d19');             // { risk:0.06, minutes:4, teachId:'se_teach14', ... }
NLGG.systems.move.rollLate({ dormId:'d19', seed:'2026' });   // { late:false, roll:0.xxx, risk:0.06 }
NLGG.systems.move.move(state, 'se_teach14');         // 结算一次移动，修改 state.clock / nodeId / lastMove
NLGG.systems.move.changeDorm(state, 'd22', { reasonLabel:'测试：更换宿舍' });  // 更新出生点 + push dormHistory

// 地图增量
NLGG.systems.map.path('d19', 'se_teach14');          // { nodes:[...], minutes:3, cost:3, segments:[...], crossCampus:false }
NLGG.systems.map.findNode('14号教学楼');              // se_teach14（'14#' 会命中宿舍 d14）
NLGG.systems.map.movePlayerAlong(path.nodes, 800, onDone);   // 红点沿折线匀速移动
NLGG.systems.map.stats();                            // { nodes:46, edges:77, roadEdges:3, components:1 }

// 会话状态
NLGG.game.state.create({ collegeId:'cs', majorId:'m_cs', gender:'男', seed:'2026' });
NLGG.game.state.clock();                             // 周一 08:00 · 上午
NLGG.game.state.moveTo('se_teach14');                // 返回 MoveSystem.move 的结果
NLGG.game.state.changeDorm('d22');
NLGG.game.state.activityContext();                   // 给 ActivitySystem 的 ctx
```

### 4.2 关键路线实测（含宿舍下楼修正）

| 路线 | 耗时 | 类型 | 路径 |
| --- | --- | --- | --- |
| 19# 宿舍 → 14号教学楼 | **4 分钟**（3 + 下楼 1） | 同校区 | `d19 → se_teach14` |
| 19# 宿舍 → 东南食堂 | 5 分钟 | 同校区 | `d19 → d16 → se_canteen2` |
| 19# 宿舍 → 图书馆（东南） | 12 分钟 | 同校区 | `d19 → d16 → d13 → 事务大厅 → 四教 → 图书馆` |
| 22# 宿舍 → 东区教学楼 | **4 分钟** | 同校区 | `d22 → e_teach5` |
| 22# 宿舍 → 东区图书馆 | 6 分钟 | 同校区 | `d22 → e_lab → e_lib` |
| 22# 宿舍 → 图书馆（东南） | **19 分钟** | 跨校区 | `d22 → e_lab → 通道 → 四教 → 图书馆` |
| 22# 宿舍 → 1号教学楼（西北） | **43 分钟** | 跨校区 | `d22 → e_lab → 通道 → 四教 → 图书馆 → 三教 → 通道 → 西北食堂 → 活动中心 → 一教` |
| 1# 宿舍 → 第一教学楼 | 3 分钟 | 同校区 | `d1 → nw_teach1` |
| 17# 宿舍 → 14号教学楼（默认档案） | 8 分钟 | 同校区 | `d17 → d18 → d19 → se_teach14` |

## 5. 验收标准

### 5.1 自动化实测（已全部通过）

**数据自检（`NLGG.dev.validator.run()`）**
- `ok: true`，**0 错误 / 2 条预期提示**（中医学、建筑学 5 年制按 4 年结算）。
- 统计：15 学院 / 52 专业 / 25 栋宿舍 / **46 节点 / 77 道路（其中跨校区 road 3 条）** / 22 活动 / 23 事件 / 8 NPC / 8 学期 / 448 时间槽。
- 77 条边全部有合法 `cost`；无 walk > 6、无 road < 10；跨校区边均标 `road`。
- 三个校区均具备 5 类核心地点；25 栋宿舍均有同名地图节点；地图连通分量 = 1；无「节点过近」告警。
- 验收断言：`19#→14号教学楼 4 分钟 ≤ 5` ✓；`22#→东区教学楼 4 ≤ 5` ✓；`22#→西北一教 43 ≥ 25` ✓（是同校区 4 分钟的 10.75 倍）；`22#→东南图书馆 19 ≥ 12` ✓。
- 全 25 栋宿舍的最近教学楼与迟到率：3~14 分钟 → **2%~24%**（1# 2%，10# 24%），随通勤距离单调上升。

**交互（Playwright，file:// 直开）**
- 默认档案（计软男 seed 2026）：出生在 17#，显示「东南校区 · 周一 08:00 · 上午」，到达面板打开 17# 宿舍档案（室友 3 人 + 宿舍类活动）。
- 下拉前往 14号教学楼：8 分钟后到达（08:08），路线条显示「路径 7 + 下楼 1」，到达面板显示早八预警 8 分钟 / 14% 与「去上课 此时可做」。
- 点击画布上的 19#：3 分钟后到达（08:11），面板切到 19号学生公寓并说明「这不是你的宿舍」。
- 悬停一教：路线条进入预览态「19# → 第一教学楼 35 分钟（含下楼 1）· 跨校区」，不扣时间。
- 换宿舍 17#→22#：当前宿舍/宿舍校区/通勤速查/早八概率（14%→5%）同步更新，`dormHistory` 由 1 条变 2 条；玩家当时在 19#，位置保持不变。
- `#demo=comm_male&to=nw_teach1&instant=1`：传媒男 22# 自动跨校区到一教，耗时 43 分钟（08:43），左栏当前校区变为西北校区。
- 从 `assign.html` 分配后点「带此档案进入校园」：index 识别 URL 参数，来源显示「报到档案」，宿舍 17# / 东南校区一致。
- 1440 / 1180 / 900 / 430 四种宽度无横向溢出；无 JS 报错；`dev.html#demo=cs` 调试台与 `assign.html#demo=cs_male` 回归正常。

### 5.2 需要你手动确认

1. 双击 `index.html`，看红点沿虚线滑到目标节点的动画节奏（太快/太慢可调 `mapUI.js` 里的 `duration`）。
2. 点几个不同地点，确认「到达面板」的活动与时段过滤符合直觉（比如下午去食堂看不到「吃早饭」）。
3. 在「换宿舍」里选 1#/22# 看通勤速查与早八概率是否随楼栋变化；选回自己宿舍会被拒绝。
4. 核对图2 的抽象是否合你的预期：14号教学楼放在 19# 旁边、东区图书馆/操场位置、两个校区通道的位置。
5. 若觉得某些边的 `cost` 偏大/偏小，直接改 `mapData.js` 对应边的 `cost`，校验器会守住上下限，页面通勤与验收表会自动跟着变。

## 6. 下一步（阶段 3 建议）

阶段 3 只做「时间推进 + 行动结算」：用 `timeline.js` 的 448 个时间槽替换 `state.clock` 的极简分钟累计；到达面板里被禁用的「阶段3 开放」按钮接上 `ActivitySystem.execute`，按 `effects / cost` 改 `state.attrs` 并推进一个时段；宿舍/早八风险开始按「时段 + 迟到」真正结算。地图与通勤（阶段 2）不需要再改。
