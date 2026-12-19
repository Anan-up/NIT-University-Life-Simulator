# 《NIT 四年：大学生活模拟器》阶段 0 设计文档

> 版本：v0.1.0 · 阶段 0（骨架与数据契约）
> 范围：只做「目录结构 + 数据字段 + 系统接口 + MVP 拆解 + 验收标准」，**不实现完整游戏循环**。
> 交付物里附带的 `index.html` 是一个可运行骨架：能选学院、跑宿舍分配、看地图、跑数据自检，用来证明契约成立。
>
> **阶段 1 更新（v0.2.0）**：`colleges.js` 已扩为 15 学院 / 52 专业，`dorms.js` 的楼栋性别与 `allocation` 已按 2026 级两张图重写（新增 `campusRanges`、`compat` 兼容池，移除 `overflow` / `moveAtGrade2`），新增 `AssignSystem`（`js/systems/assignSystem.js`）与阶段 1 界面（`index.html` + `js/game/assignUI.js` + `css/game.css`），阶段 0 调试台移到 `dev.html`。**最新字段、图源冲突处理与验收以 [STAGE1.md](./STAGE1.md) 为准**；本文件保留阶段 0 的契约与全阶段 MVP 拆解。

---

## 0. 技术约束与关键取舍

| 约束 | 做法 | 原因 |
| --- | --- | --- |
| 纯前端、双击可跑 | 经典 `<script>` 顺序加载 + 全局命名空间 `NLGG`，不用 ES Module | 浏览器在 `file://` 下会拦截 `type="module"` 的跨文件加载（CORS） |
| 无后端 | 配置全部是 JS 文件里的对象字面量，挂到 `NLGG.data.*` | 不需要 `fetch`，不受本地服务器限制 |
| 数据与逻辑分离 | `js/config/*.js` 只写数据；`js/systems/*.js` 只写逻辑 | 改数值不用碰代码，便于后续换内容 |
| 地图简化 | Canvas 2D 手绘：校区色块 + 道路连线 + 节点图形，虚拟坐标 1000×700 | 不引入 3D / CAD / 瓦片图，保证首屏加载与开发成本 |
| 地图脱敏 | 只有楼号、功能区名、相对位置；无姓名、无门牌、无监控/门禁点位 | 避免把真实安防信息搬进游戏 |
| 中文注释 | 每个文件头写明职责、字段、接口、阶段状态 | 这是「可交接」的最低要求 |

**数据来源与声明**：学院名、专业名、学位门类、学制、公寓楼栋区间（1#-10# / 11#-21# / 22#-25#）、四人间或六人间、上床下桌或上下铺、是否有独立卫浴，均参考学校公开信息；**哪栋楼住男生女生、住哪些学院、哪年回迁，以及所有数值（难度、加成、概率）都是玩法设定，不是学校真实安排**。

---

## 1. 网页项目目录结构

```
nanligong-four-years/
├── index.html                  # 唯一入口：阶段0 调试台（双击即可运行）
├── README.md                   # 运行方式 + 阶段0 已做/未做 + 数据声明
├── css/
│   └── main.css                # 全部样式（纸感底色 + 卡片 + 响应式），无外部依赖
├── docs/
│   └── DESIGN.md               # 本文件
└── js/
    ├── core/
    │   └── ns.js               # 命名空间 NLGG、属性白名单、工具函数（rng / clamp / 深拷贝）
    ├── config/                 # ——— 纯数据层（7 个文件，见 §2）———
    │   ├── colleges.js         # 学院与专业
    │   ├── dorms.js            # 25 栋宿舍 + 分配表 + 活动圈 + 室友性格
    │   ├── mapData.js          # 地图节点 / 道路 / 校区区块 / 节点类型
    │   ├── activities.js       # 活动（时间槽可执行的一次行动）
    │   ├── events.js           # 关键事件 / 随机事件 / 选项
    │   ├── npcs.js             # 常驻 NPC 与阶段 NPC
    │   └── timeline.js         # 8 学期 × 3~4 代表周 + 学年节点 + 结局表
    ├── systems/                # ——— 逻辑层（6 个文件，见 §3）———
    │   ├── timeSystem.js       # 时间推进
    │   ├── dormSystem.js       # 分配 / 通勤 / 迟到率 / 室友 / 活动圈
    │   ├── mapSystem.js        # 渲染 / 命中 / 最短路 / 路线
    │   ├── activitySystem.js   # 活动过滤与预览
    │   ├── eventSystem.js      # 事件筛选与选项预计算
    │   └── saveSystem.js       # 存档读写与版本迁移
    └── dev/                    # ——— 阶段0 专用，后续可删 ———
        ├── validator.js        # 7 个配置的引用自检（错误 / 提示 / 统计）
        └── console.js          # 调试台交互（分配演示、地图点击、存档测试）
```

**加载顺序**（写在 `index.html` 底部，靠顺序保证依赖）：
`ns.js` → `config/*`（7 个）→ `systems/*`（6 个）→ `dev/*`（2 个）。

**为什么没有 `js/game/`**：阶段 1 才建。规划放在 `js/game/state.js`（角色属性与标记的唯一写入口）、`js/game/game.js`（主循环，把 6 个系统串起来）、`js/ui/*.js`（面板渲染）。阶段 0 不写，避免半成品。

---

## 2. 配置文件字段设计

> 通用约定：`id` 全局唯一、短横线或小写下划线命名；`effects` 的键只能取 `NLGG.ATTR_KEYS`；`@dorm` 是占位符，运行时解析成玩家当前宿舍节点。

### 2.1 colleges.js —— 学院与专业

顶层字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `version` | number | 配置版本，配合 SaveSystem 迁移 |
| `baseAttributes` | object | 新生 6 项属性基线：`gpa 2.2 / energy 80 / mood 70 / money 1500 / social 40 / fitness 60` |
| `attributeBounds` | object | 每项属性的 `{min,max}`，UI 与结算统一取这里，不写魔法数字 |
| `colleges[]` | array | 13 个学院 |
| `majors[]` | array | 40 个专业（平铺，便于校验与引用） |

`colleges[]`：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `id` | string | ✓ | 如 `cs`、`ime`，被 `dorms.allocation`、`events.require.colleges` 引用 |
| `name` / `short` | string | ✓ | 全称 / 简称（UI 卡片与地图标签用） |
| `campuses` | string[] | ✓ | 主要活动校区 `nw`/`se`/`e`，只做提示 |
| `tags` | string[] | ✓ | 玩法标签：`工科`、`通宵画图`、`早八多`…… 供事件权重与台词匹配 |
| `intro` | string | ✓ | 一句话介绍 |
| `majorIds` | string[] | ✓ | 专业下拉框的顺序 |
| `startBonus` | object | | 开局属性修正，如 `{ fitness: 4, gpa: 0.05 }` |

`majors[]`：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` / `collegeId` | string | 所属学院 |
| `name` / `degree` | string | 专业名 / 学位门类（工学、艺术学、管理学……） |
| `durationYears` | number | 4 或 5。**五年制专业（建筑学、城乡规划、中医学）只在展示上体现，主线统一按 4 年 8 学期结算**，要靠后续扩展 |
| `difficulty` | 1~5 | 课程难度：影响专业课事件强度与挂科阈值 |
| `gpaWeight` | 0.8~1.2 | 绩点收获系数：同样的自习，课难的涨得慢 |
| `courseLoad` | `light`/`normal`/`heavy` | 课业负担：影响每周可用行动点数（阶段3 用） |
| `examStyle` | string | 考试形式（文案 + 事件匹配） |
| `gradPaths` | object | 毕业去向倾向 `{ kaoyan, job, civil }`，阶段5 权重用 |
| `tags` / `desc` | string[] / string | 标签 / 一句话简介 |

### 2.2 dorms.js —— 宿舍楼、分配表、活动圈

顶层字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `campuses` | object | 三个校区：`{ id, name, short, range, color, soft }`，地图与 UI 共用同一套配色 |
| `circles` | object | 活动圈字典：`study / social / sport / gamer / mixed`，每个含 `name`、`motto`、`weights`（键必须落在活动 `category` 枚举内） |
| `roommateProfiles` | object | 室友性格模板：`{ name, desc, weight, bonus }`，`bonus` 是室友带来的被动加成 |
| `roommateNames` | object | 室友姓名池（虚构），按 `男`/`女` 分开 |
| `list[]` | array | 25 栋楼，见下表 |
| `allocation[]` | array | 学院 → 宿舍分配表 |
| `capacityPerDorm` | number | 单楼容量上限（overflow 判定，阶段2 起生效） |

`list[]`（`id` 与地图节点 `id` 完全相同，`d1` ↔ 1#）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` / `no` / `name` | string/number/string | `d1` / `1` / `1号学生公寓` |
| `campus` | `nw`/`se`/`e` | 决定出生点所在校区 |
| `gender` | `男`/`女` | 游戏设定，用于分配表校验与室友姓名池 |
| `capacity` | 4/6 | 四人间 / 六人间 |
| `bedType` | `上床下桌`/`上下铺` | 影响"床帘/桌子"类文案与部分事件 |
| `bathroom` | `独立卫浴`/`公共卫浴` | 影响生活类活动收益与随机事件 |
| `floors` / `elevator` | number / bool | 影响 `commuteBias`（等电梯、下楼） |
| `commuteBias` | number | 通勤修正分钟，叠加到地图最短路结果上 |
| `morningBias` | number | 早八迟到率修正（0.02 = 2 个百分点） |
| `circle` | string | 活动圈 id → `circles`，决定随机事件池与活动推荐权重 |
| `profile` | string | 室友性格倾向 → `roommateProfiles`，决定第 1 个室友的类型 |
| `facilities` | string[] | 楼内设施，只写生活化信息（洗衣、饮水、打印、自习室、空调、电梯） |
| `tags` | string[] | 玩法标签：`四人间`、`离教学楼近`、`可洗澡`…… |
| `npcAnchors` | string[] | 该楼容易遇到的 NPC id → `npcs.list` |

`allocation[]`：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `collegeId` | string | 学院 id，**必须覆盖全部学院**（校验器强制） |
| `campus` | string | 大一所在校区 |
| `male` / `female` | `{ primary[], overflow[] }` | 按性别分的楼栋池；`primary` 里随机挑，满了进 `overflow` |
| `moveAtGrade2` | `{ male[], female[] }` | 大二回迁目标（只有数媒、商院、外院，因为大一住东校区新公寓） |
| `note` | string | 给玩家看的一句话解释 |

**分配算法**（`DormSystem.assign`，已实现）：
`学院 + 性别` 查 `allocation` → 取 `primary` 池 → 用 `seed` 做确定性抽取 → 命中楼栋即返回；同时返回 `reason`（可读的分配依据）、`overflowPool`、`ruleNote`，方便 UI 解释"为什么你住这栋"。

### 2.3 mapData.js —— 地图

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `canvas` | object | `{ width:1000, height:700, padding:12, speed:50 }`；`speed` = 每分钟走的虚拟单位，用来把坐标距离换成分钟 |
| `campusRects[]` | array | 三个校区色块 `{ id, x, y, w, h }` |
| `spawn` | object | 无宿舍时的兜底出生点 `{ defaultNode: 'se_gate' }` |
| `nodeTypes` | object | 10 种节点类型：`dorm/teach/lib/canteen/field/club/lab/service/gate/link`，每个有 `glyph`、`label`、`radius` |
| `nodes[]` | array | 42 个节点，见下表 |
| `edges[]` | array | 69 条无向边 `{ a, b, type? }`，`type` 省略即 `walk`，跨校区写 `road` |

`nodes[]`：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` / `name` / `short` | string | 宿舍节点 `id` = 宿舍 `id`（`d11`），`short` 用于图形内文字（`11#`） |
| `type` | string | → `nodeTypes` |
| `campus` | `nw`/`se`/`e`/null | 通道节点为 null |
| `x` / `y` | number | 虚拟坐标，**不代表真实地理位置与实测距离** |
| `open` | string[] | 开放时段（阶段3 活动可用性用） |
| `desc` | string | 一句话描述（脱敏） |
| `tags` | string[] | 玩法标签 |

**路网换算**：`边权分钟 = max(1, round(两点距离 / canvas.speed))`。所以**改坐标就等于改通勤时间**，不存在"图和数据两套账"。

### 2.4 activities.js —— 活动

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `categories` | object | 6 类：`study/life/sport/social/parttime/rest`，带中文名与配色 |
| `slots` | object | 时段字典：`morning/afternoon/evening/weekend` |
| `list[]` | array | 22 条活动 |

`list[]`：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` / `name` / `icon` | string | `icon` 是单字图形（不依赖 emoji 字体） |
| `category` | string | 决定活动圈权重匹配与卡片配色 |
| `locationIds` | string[] | 可执行节点；`@dorm` 解析为玩家宿舍节点 |
| `slots` | string[] | 可执行时段，含 `weekend` 表示周末专属 |
| `grades` | `[min,max]` | 可执行年级闭区间 |
| `cost` | object | `{ energy, money }`；时间固定占 1 个槽，不写在数据里 |
| `effects` | object | 属性变化，键受 `NLGG.ATTR_KEYS` 白名单约束 |
| `require` | object | `{ minAttrs, colleges, flags }`，全部可省略 |
| `weight` / `repeatable` | number / bool | 随机推荐权重 / 是否可重复 |
| `desc` / `tags` | string / string[] | 文案 / 标签 |

### 2.5 events.js —— 事件

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `types` | object | `key` 关键 / `random` 随机 / `chain` 链式 |
| `list[]` | array | 23 个事件（关键 16、随机 7） |
| `chains[]` | array | 事件链（阶段4 启用）：`{ fromFlag, eventId, note }` |

`list[]`：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` / `title` / `type` | string | 类型见上 |
| `grade` / `term` | 1~4 / 1~8 | 触发年级、学期（`term` 可省略） |
| `weekRange` | `[min,max]` | 学期内代表周区间（1-based） |
| `slots` | string[] | 可触发时段 |
| `locationIds` | string[] | 可触发地点，含 `@dorm` |
| `npc` | string? | 关联 NPC id |
| `require` | object | `{ colleges, minAttrs, maxAttrs, flags, notFlags, gender }` |
| `once` / `weight` | bool / number | 是否只触发一次 / 随机权重 |
| `desc` | string | 场景描述（事件面板正文） |
| `choices[]` | array | 每个：`{ text, require?, effects, result, flags? }` |
| `tags` | string[] | 结局/成就/调试筛选用 |

**每学年关键事件分布**：大一 3、大二 4（含"回迁"）、大三 3、大四 6。都 ≥ 2，大四因为要收尾（开题、秋招、终面、答辩、退宿、去向）所以更密。

**剧情标记（flags）约定**：全部小写下划线，如 `mil_star`（军训标兵）、`club_joined`、`plan_kaoyan`、`plan_job`、`plan_civil`、`moved_dorm`、`job_offer`、`defense_pass`。阶段5 的结局判定与阶段4 的事件链都读它。

### 2.6 npcs.js —— NPC

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `favorTiers` | object | 好感分档：`low 0 / mid 40 / high 75` |
| `list[]` | array | 8 个 NPC，其中 5 个 `permanent: true`（林知夏、周野、苏晴、陈老师、马大姐） |

`list[]`：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` / `name` / `role` | string | 身份：考研搭子 / 球搭子 / 社团学姐 / 辅导员 / 食堂阿姨 / 同届室友型 / 竞赛搭子 / 兼职达人 |
| `gender` / `grade` | string / number | 性别、年级（`grade: 0` 表示非学生） |
| `collegeId` / `campus` | string / string | 所属学院（可为 null）、活动校区 |
| `homeNodeId` | string | 常驻地点（地图锚点） |
| `permanent` / `unlockGrade` | bool / 1~4 | 是否四年常驻 / 几年级开始遇到 |
| `avatar` | `{color, glyph}` | 单字头像，不依赖图片资源 |
| `intro` | string | 一句话介绍 |
| `favor` | `{initial, max}` | 好感初始值 / 上限 |
| `schedule[]` | array | `{ days:'weekday'|'weekend'|'any', slot, nodeId }`，决定在哪能碰到 |
| `dialogue` | object | `{ low[], mid[], high[] }` 三档台词 |
| `passive` | object | `{ scope:'dorm'|'campus'|'any', effects }` 被动加成（同宿舍/同校区生效） |
| `relatedEvents` | string[] | 关联事件 id |
| `tags` | string[] | 标签 |

**NPC 与宿舍的关联是单向的**：`dorms.list[].npcAnchors → npcs.list[].id`。这样"住哪栋楼容易遇到谁"是宿舍属性，NPC 自己不需要知道楼栋，避免双向维护。

### 2.7 timeline.js —— 时间轴与结局

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `meta` | object | `totalTerms:8`、`weekdays[5]`、`slots[3]`、`slotNames`、`weekendSettlement:true`、`slotsPerWeek:16`、`defaultWeatherPool` |
| `gradeNodes[]` | array | 4 个学年节点：`{ id, grade, title, subtitle, desc, highlight[] }` |
| `terms[]` | array | 8 个学期，见下表 |
| `endings[]` | array | 9 个结局，按 `priority` 从高到低匹配 |

`terms[]`：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` / `index` | string / 1~8 | `t1`…`t8`，`index` 必须连续 |
| `grade` / `gradeTerm` | 1~4 / 1~2 | 年级与该年级的第几学期 |
| `label` / `short` | string | `大一上` / `大一 上` |
| `theme` / `focus` | string | 学期主题 / 本年度玩法重点（UI 提示） |
| `unlock` | string[] | 本学期解锁内容（社团、四六级、竞赛、实习、毕设……） |
| `weeks[]` | array | 代表周：`{ id, index, theme, tag, weather, note }`，**每学期 3~4 个** |
| `examWeek` | number | 期末周在 `weeks` 中的 index（阶段3 考试结算用） |
| `keyEventIds` | string[] | 本学期必触发的关键事件 → `events.list[].id`，校验器会核对年级一致 |

`endings[]`：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` / `name` / `tone` | string | `tone`：`gold` 高光 / `blue` 稳定 / `gray` 平淡 / `red` 遗憾 |
| `priority` | number | 越大越先判；`95` 摆烂之王 → `10` 均衡发展（兜底） |
| `when[]` | array | 条件：`{ attr, op, value }`（`op` 支持 `>= > <= < == !=`），或 `{ flag }`、`{ plan }`；空数组 = 永远命中 |
| `desc` / `epilogue` | string | 结局短评 / 后日谈 |

**判定顺序**：`摆烂(95) → 学术新星(92) → 考研上岸(88) → 社牛(86) → 体制(84) → 折腾王(83) → 大厂(82) → 就业(78) → 均衡(10，兜底)`。第一条满足即停。

---

## 3. 系统接口设计

> 统一约定：所有系统挂在 `NLGG.systems.*`，方法不返回值时返回 `null`/`undefined`；不直接操作 DOM（除 `MapSystem`）；状态写入只发生在阶段 1 的 `Game` 里。

### 3.1 TimeSystem（`NLGG.systems.time`）— 已实现

| 方法 | 参数 | 返回 | 说明 |
| --- | --- | --- | --- |
| `init` | `timeline` | `boolean` | 把 8 学期摊平成时间槽数组，重置游标 |
| `reset` | — | — | 回到第 1 槽 |
| `now` | — | `Slot` | 当前槽，含 `termIndex/grade/weekIndex/dayLabel/slot/kind` 与 `progress` |
| `peek` | `offset` | `Slot\|null` | 向后看，不移动 |
| `next` | — | `Slot\|null` | 推进 1 槽；到末尾返回 null 并触发 `finish` |
| `seek` | `index` | `Slot` | 跳到指定槽（调试 / 读档） |
| `isFinished` | — | `boolean` | 是否毕业 |
| `total` / `progress` | — | `number` | 总槽数 / 0~1 进度 |
| `describe` | `slot` | `string` | `大一上 · 第1周 周一 · 上午` |
| `stats` | — | `{terms,weeks,actions,weekends,total,perWeek}` | 结构统计，调试台显示用 |
| `on` | `event, handler` | `unsubscribe` | 监听 `change` / `finish` |
| `toSnapshot` / `fromSnapshot` | — / `snap` | `{index}` / `boolean` | 存档用 |

`Slot` 结构：`{ index, kind:'action'|'weekend', termIndex, termId, termLabel, grade, weekIndex, weekId, weekTheme, weekTag, dayIndex, dayLabel, slot }`。

**规模**：8 学期 × (4+4+3+3+4+3+4+3)=28 周 × 16 槽 = **448 槽**（420 行动 + 28 周末结算）。

### 3.2 DormSystem（`NLGG.systems.dorm`）— 核心已实现

| 方法 | 参数 | 返回 | 说明 |
| --- | --- | --- | --- |
| `init` | `dorms` | `boolean` | 挂配置 |
| `get` / `list` | `dormId` / `{campus?,gender?}` | `Dorm\|null` / `Dorm[]` | 查询 |
| `allocationOf` | `collegeId` | `Allocation\|null` | 取分配行 |
| `assign` | `{collegeId, gender, seed}` | `{ok, dormId, dorm, campus, campusName, reason, primaryPool, overflowPool, ruleNote}` | **开局分配**，确定性随机 |
| `nodeIdOf` | `dormId` | `string` | 宿舍 → 地图出生节点（当前同 id，留函数便于以后改） |
| `commuteMinutes` | `dormId, nodeId` | `number\|null` | 地图最短路 + `commuteBias` |
| `commuteSummary` | `dormId` | `{teach,lib,canteen,field}` 各 `{nodeId,name,minutes}` | 四类核心地点的最近通勤 |
| `morningLateRisk` | `dormId` | `0~1` | `0.03 + max(0, 到最近教学楼分钟 - 3) × 0.025 + morningBias`，clamp 到 `[0.02, 0.65]` |
| `roommates` | `dormId, seed, count` | `Roommate[]` | 确定性生成，第 1 个室友按楼栋 `profile` |
| `activityCircle` | `dormId` | `{id,name,motto,weights}` | 活动圈 |
| `moveTargetOf` | `dormId, grade, collegeId?` | `dormId\|null` | 大二回迁目标楼栋（阶段5 事件触发） |

**依赖**：`commute*` 与 `morningLateRisk` 需要 `MapSystem.isReady()`，未初始化时返回 `null`（不抛错）。

### 3.3 MapSystem（`NLGG.systems.map`）— 渲染与最短路已实现

| 方法 | 参数 | 返回 | 说明 |
| --- | --- | --- | --- |
| `init` | `canvas, mapData` | `boolean` | 绑定画布、构图（节点索引 + 邻接表 + 边权分钟），注册点击/悬停 |
| `isReady` / `resize` / `render` | — | — | 状态 / 尺寸变化重绘 / 重绘一帧 |
| `getNode` / `getNodes` / `getNodesByTypes` | `id` / — / `types[]` | `Node` / `Node[]` | 查询 |
| `neighbors` | `id` | `Edge[]` | 邻接点 |
| `path` | `fromId, toId` | `{from,to,nodes[],minutes,distance}\|null` | Dijkstra，按分钟最短路 |
| `pathMinutes` | `fromId, toId` | `number\|null` | 只要分钟 |
| `setRoute` / `clearRoute` | `fromId, toId` | `Path\|null` | 高亮路线（蓝色虚线动效留到阶段2） |
| `setHighlight` / `setPlayerNode` / `setHover` | `ids[]` / `id` / `id` | — | 高亮环 / 红点「你」/ 悬停放大 |
| `hitTest` | `clientX, clientY` | `nodeId\|null` | 屏幕坐标 → 世界坐标 → 最近节点（阈值 = 半径+6） |
| `on` | `'click'\|'hover', fn` | — | 回调 `(nodeId, node)` |
| `stats` | — | `{nodes,edges,components}` | 连通分量，校验孤岛 |

**坐标映射**：世界 `1000×700`，`beginFrame()` 用 `setTransform(bitmapW/1000, 0, 0, bitmapH/700, 0, 0)` 统一缩放，DPR 自适应。

### 3.4 ActivitySystem（`NLGG.systems.activity`）— 过滤已实现，结算留到阶段3

| 方法 | 参数 | 返回 | 说明 |
| --- | --- | --- | --- |
| `init` / `list` / `get` / `categories` | — | — | 配置访问 |
| `locationsOf` | `activityId, ctx` | `string[]` | 解析 `@dorm` → `ctx.dormNodeId` |
| `evaluate` | `activity, ctx` | `{ok, reasons[]}` | 逐条检查年级/时段/地点/属性/学院/flag，返回**可读的不可用原因** |
| `available` | `ctx, {explain?}` | `{activity, ok, reasons[]}[]` | 可用列表；`explain:true` 时返回全部（调试台用） |
| `preview` | `activityId, ctx` | `{ok, reasons, cost, effects}` | 只读预览，不落账 |
| `execute` | `activityId, ctx` | `null` | **阶段3 实现**：返回 `{log, effects, deltas}` 并交给 `Game` 写属性 |

`ctx`：`{ grade, slot, nodeId, dormNodeId, attrs, collegeId, flags }`（阶段3 由 `Game` 组装）。

### 3.5 EventSystem（`NLGG.systems.event`）— 筛选已实现，落账留到阶段4

| 方法 | 参数 | 返回 | 说明 |
| --- | --- | --- | --- |
| `init` / `list` / `get` / `types` | — | — | 配置访问 |
| `matches` | `ev, ctx` | `boolean` | 年级/学期/周/时段/地点/属性上下限/学院/性别/flags 全条件 |
| `candidates` | `ctx` | `Event[]` | 满足且未触发过（`ctx.firedIds`） |
| `keyEventsFor` | `ctx` | `Event[]` | 与 `timeline.terms[].keyEventIds` 求交集，当前周必触发 |
| `randomPool` | `ctx` | `Event[]` | 随机事件池 |
| `rollRandom` | `ctx, seed` | `Event\|null` | 按 `weight` 加权抽一个，**同种子同结果** |
| `previewChoice` | `eventId, index` | `{text, effects, flags, result}` | 纯函数，UI 可直接显示 |
| `resolve` | `eventId, index, ctx` | `null` | **阶段4 实现**：写属性、写 flags、记 `firedIds` |

### 3.6 SaveSystem（`NLGG.systems.save`）— 已实现

| 方法 | 参数 | 返回 | 说明 |
| --- | --- | --- | --- |
| `init` | `{prefix, version}` | `true` | 默认 `nlgg_v1_slot_` / `v1` |
| `available` | — | `boolean` | localStorage 是否可用（探测写入） |
| `save` | `slotId, state, meta` | `{ok, key, bytes, savedAt, persisted}` | 结构 `{version, savedAt, meta, state}`；失败返回 `{ok:false, error}` |
| `load` | `slotId` | `{ok, state, meta, savedAt, version}` | 读档并走 `migrate` |
| `remove` / `has` | `slotId` | — / `boolean` | 删档 / 是否存在 |
| `list` | — | `SaveSummary[]` | 按时间倒序 |
| `latest` | — | 同 `load` | 最近一次存档 |
| `exportText` / `importText` | `state` / `text` | `string` / `{ok, state, error}` | 手动备份用 |
| `migrate` | `record` | `record` | 版本迁移入口（v1 直通，以后按 `version` 补字段） |

**降级策略**：`localStorage` 不可用（隐私模式/被禁用）时自动退到内存对象，并在返回值里 `persisted:false`，UI 可据此提示"本次存档不会保留"。

### 3.7 预留：Game / State（阶段1 才写，不在本次交付）

| 模块 | 职责 | 为什么阶段0 不写 |
| --- | --- | --- |
| `js/game/state.js` | `Character` 属性、`flags`、`firedIds`、`dormId`、`time` 的唯一写入口；`applyEffects()` / `checkEnding()` | 一写就要绑定 UI，会超出"骨架"边界 |
| `js/game/game.js` | 主循环：`start()` → `advanceSlot()` → 抽事件 → 结算 → 渲染；`save()` / `load()` 调 SaveSystem | 同上 |
| `js/ui/*.js` | 顶栏属性条、行动面板、事件面板、结算页 | 阶段1-4 逐步替换 `dev/console.js` |

---

## 4. 全阶段 MVP 任务拆解

> 原则：每个阶段结束都必须**能双击跑、能玩到一个新的完整闭环**，不允许"改了三层但一次都跑不起来"。

| 阶段 | 目标（一句话） | 主要任务 | 产出文件 | 依赖 | 预估 |
| --- | --- | --- | --- | --- | --- |
| **0 骨架**（本次） | 数据契约冻结，接口落位 | 7 个配置文件 + 6 个系统接口 + 校验器 + 调试台 | 见 §1（已交付） | — | 已完成 |
| **1 内核** | 能开局、能推进时间、能存读档 | ① `state.js`：属性/标记/宿舍/时间；② `game.js`：`start → advanceSlot → 结算`；③ 开局流程（学院→专业→性别→分配→出生）；④ 顶栏 6 属性条；⑤ SaveSystem 接真 state，自动存档；⑥ 事件/活动钩子先留空实现 | `js/game/state.js`、`js/game/game.js`、`js/ui/hud.js`、`js/ui/start.js`、`css/game.css` | 阶段0 | 6~8 h |
| **2 地图与通勤** | 能在地图上跑，通勤影响迟到 | ① 角色移动（节点间逐段行走 + 耗时）；② `TimeSystem` 与通勤耗时联动（迟到判定用 `morningLateRisk`）；③ 上课必须"先到教学楼"；④ 路线动画；⑤ 宿舍搬迁（`moveTargetOf`）接口先跑通 | `js/ui/mapView.js`、`js/systems/mapSystem.js`（扩展） | 阶段1 | 8~10 h |
| **3 每日循环** | 每天 3 个行动点能真的花掉 | ① 行动面板（`ActivitySystem.available`）；② `execute` 落账；③ 周末结算（精力恢复、心情衰减、随机事件位）；④ 考试周（`examWeek` → 绩点结算）；⑤ 活动圈权重影响推荐 | `js/ui/actions.js`、`js/ui/settlement.js`、`js/systems/activitySystem.js`（补 execute） | 阶段2 | 10~12 h |
| **4 事件与 NPC** | 事件能弹、选项能改命、NPC 能刷好感 | ① 事件面板 + 选项结算（`EventSystem.resolve`）；② 关键事件按 `keyEventIds` 强制触发；③ 随机事件每周末 1 次；④ NPC 好感、三档台词、`schedule` 出现地点；⑤ 事件链 `chains` | `js/ui/eventPanel.js`、`js/ui/npcPanel.js`、`js/systems/eventSystem.js`（补 resolve） | 阶段3 | 10~12 h |
| **5 学年节点与结局** | 四年能走到头，结局按属性判定 | ① 学年节点过渡页（`gradeNodes`）；② 大三分流（`plan_*` flags 影响 `kaoyan/job/civil` 成长）；③ 换宿舍/回迁事件触发 `DormSystem.moveTargetOf`；④ 结局判定（`endings` 按 priority）；⑤ 结局页 + 四年回顾 | `js/ui/yearGate.js`、`js/ui/ending.js`、`js/game/ending.js` | 阶段4 | 10~12 h |
| **6 打磨** | 好玩、耐看、不崩 | ① 平衡调参（4 年 8 学期跑通 9 个结局）；② 空状态/报错兜底；③ 键盘操作与移动端适配；④ 音效占位（可关）；⑤ 首屏加载 < 1s；⑥ 去掉 `js/dev/` 或收进 `?debug=1` | `js/ui/*`、`css/*` | 阶段5 | 12~16 h |

**关键路径**：`0 → 1 → 2 → 3 → 4 → 5 → 6`，其中阶段 1 是硬门槛（没有 `state.js`，后面全是空中楼阁）；阶段 2 与阶段 3 之间可以做一次"无事件版试玩"，提前发现数值问题。

**可以砍的（如果工期紧）**：阶段 2 的行走动画、阶段 4 的事件链、阶段 6 的音效。**不能砍的**：阶段 1 的存档、阶段 5 的结局判定、阶段 3 的周末结算。

---

## 5. 验收标准

### 5.1 阶段 0 验收（本次交付，逐条可勾）

**A. 运行与结构**

- [ ] 双击 `index.html` 能在 Chrome / Edge / Firefox 打开，控制台无报错（`file://` 下也可用）。
- [ ] 目录结构与 §1 一致，7 个配置文件、6 个系统文件、2 个 dev 文件、1 个 CSS、1 个设计文档齐全。
- [ ] `index.html` 底部脚本顺序为 ns → config → systems → dev，缺一不可（顺序错会报 `NLGG is not defined`）。
- [ ] 页面在 1366×768 与 1440×900 下不出现横向滚动条；窄屏（< 1040px）地图优先、单列堆叠。

**B. 数据自检**（点「重新自检」或看首屏）

- [ ] 自检结果 `ok: true`，errors 为空。
- [ ] 统计与预期一致：学院 13、专业 40、宿舍 25、地图节点 42、道路 69、活动 22、事件 23、NPC 8（常驻 5）、学期 8、代表周 28、时间槽 448。
- [ ] 宿舍分布：西北 10 栋（1#-10#）、东南 11 栋（11#-21#）、东 4 栋（22#-25#），无缺号重号。
- [ ] 13 个学院全部有分配规则，且**性别与楼栋性别不冲突**（校验器会报"性别冲突"）。
- [ ] 地图 1 个连通分量；42 个节点坐标都在 1000×700 内；无节点间距 < 30 的告警。
- [ ] 每学年关键事件 ≥ 2（实际：大一 3 / 大二 4 / 大三 3 / 大四 6），且 `timeline.keyEventIds` 引用的 id 都存在、年级一致。
- [ ] 结局 ≥ 5 且有兜底（`when: []` 的"均衡发展"）；优先级不重复。
- [ ] 3 条"五年制专业"提示属于预期告警，不视为错误。

**C. 分配演示**（选学院 → 点「按宿舍分配表分配」）

- [ ] 任一学院 + 性别组合都能分配到楼栋，并显示：楼栋号、校区、几人间、床型、卫浴、通勤（教学/图书馆/食堂/操场）、早八迟到率、活动圈、3 个室友。
- [ ] 分配结果符合分配表：如计算机男 → 11#/12#/13#，数媒女 → 24#，智造男 → 1#/2#/3#。
- [ ] 同一 `seed` 重复分配结果一致（点数只变"分配种子 #N"）。
- [ ] 早八迟到率落在 2%~65% 之间，且与通勤分钟正相关（1# 约 2%，最远的 21# 约 32%）。
- [ ] 数媒/商院/外院分配后出现"大二回迁"提示行。

**D. 地图**

- [ ] 三个校区色块、校区名与楼号区间、道路、42 个节点、标签都正确绘制，**校区标题不与节点重叠**。
- [ ] 宿舍节点显示楼号（1#…25#），功能节点用单字图形（教/书/食/实/社/办/门），运动场为跑道椭圆，通道为菱形。
- [ ] 分配后：地图出现红点「你」、蓝色虚线路线（宿舍 → 图书馆），底部显示"步行 N 分钟（路径 M 段）"。
- [ ] 点击任意节点：高亮光圈 + 底部信息卡（名称、类型、校区、描述、从宿舍步行分钟、标签）。
- [ ] 悬停节点：指针变手型、节点轻微放大。
- [ ] 窗口缩放后地图等比重绘，不变形、不模糊（DPR 自适应）。

**E. 时间结构**

- [ ] 面板显示：8 学期 · 28 代表周 · 448 槽（420 行动 + 28 周末结算）· 每学期 3~4 周 · 每槽结构"5 天 × 3 时段 + 周末结算"。
- [ ] 当前槽显示为「大一上 · 第1周 周一 · 上午」。
- [ ] 控制台执行 `NLGG.systems.time.next()` 后 `now()` 前进一槽，连续 `next()` 到第 16 槽为周末结算，`describe()` 输出「大一上 · 第1周 · 周末结算」。

**F. 存档**

- [ ] 点「存档读写测试」提示写入字节数与读回宿舍号；`localStorage` 里能看到 `nlgg_v1_slot_demo`。
- [ ] `NLGG.systems.save.list()` 返回 1 条；`latest()` 能读回。
- [ ] 隐私模式下不报错，提示"内存降级"。

**G. 边界与健壮性**

- [ ] `NLGG.systems.map.path('d1','not_exist')` 返回 `null`，不抛异常。
- [ ] `NLGG.systems.dorm.assign({collegeId:'unknown'})` 返回 `{ok:false, error}`。
- [ ] `NLGG.systems.activity.execute('act_class', ctx)` 只打印一次阶段3 提示并返回 `null`。
- [ ] 页面在无 `?debug` 参数时不出现任何 `alert`。

### 5.2 全阶段 DoD（Definition of Done）

| 阶段 | 完成定义（必须全部满足） |
| --- | --- |
| 1 | 从开局到第 1 学期结束能完整走一遍（纯文字面板即可）；刷新页面能从存档恢复同一进度；属性变化在顶栏实时反映 |
| 2 | 上课必须走到教学楼；迟到按 `morningLateRisk` 结算；跨校区通勤耗时可感知；地图移动无卡顿 |
| 3 | 每天 3 个行动点能被真实消耗；周末结算产出可读的"本周变化"；期末周有成绩结算 |
| 4 | 每学年至少 3 个关键事件必触发；随机事件不重复刷屏；NPC 好感变化有反馈；事件链至少 1 条跑通 |
| 5 | 9 个结局在合理玩法下**全部可达**（每个结局至少一条可复现路径）；分流选择会影响结局判定；回迁事件能改 `dormId` |
| 6 | 四种主流浏览器可运行；无控制台错误；首屏 < 1s；连续玩 4 年不出现数值溢出/NaN；调试面板默认隐藏 |

### 5.3 平衡性红线（阶段6 复核）

- 任何属性不能出现 `NaN` 或越界（`attributeBounds` 兜底）。
- 四年总时长控制在 60~90 分钟（单周 3~4 个决策点）。
- 单个结局的达成率不超过 40%，"均衡发展"不超过 30%。
- 早八迟到率最高不超过 40%（否则玩家会放弃早八路线）。

---

## 6. 下一步

1. **先看骨架**：双击 `index.html` → 点「按宿舍分配表分配」→ 点地图节点 → 看左下自检结果。
2. **确认契约**：如果字段命名、宿舍分配表、地图布局有想改的地方，现在改成本最低（改完点「重新自检」即可验证）。
3. **进入阶段 1**：新建 `js/game/state.js` 与 `js/game/game.js`，实现"开局 → 推进时间 → 存档读档"的最小闭环，把 `dev/console.js` 换成正式 UI。
