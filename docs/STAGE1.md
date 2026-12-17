# 阶段 1 设计文档：专业选择与初始宿舍分配

> 版本：v0.2.0 · 阶段 1（2026-12-17）
> 范围：只做「选学院 → 选专业 → 选性别 → 从楼号池随机/固定分配初始宿舍 → 自动映射校区」。
> **不做**地图移动、不做通勤路线、不写事件、不推进时间。
> 入口：`assign.html`（阶段 1 页面存档）；`index.html` 在阶段 2 起改为校区地图与通勤主界面；`dev.html` 保留阶段 0 调试台。
> 阶段 2 交付后，`mapData.js` 已升级为 46 节点 / 77 条带 cost 的路（见 `docs/STAGE2.md`），本文件的楼号池与分配规则不受影响。

---

## 0. 结论速览

| 项目 | 结果 |
| --- | --- |
| 学院 / 专业 | **15 个学院 / 52 个专业**（按两张图重新整理） |
| 宿舍 | 25 栋：西北 10（1#-10#）、东南 11（11#-21#）、东 4（22#-25#） |
| 楼栋性别 | 男 13 栋（1,2,3,4,6,11,12,13,14,17,20,21,22）· 女 12 栋（5,7,8,9,10,15,16,18,19,23,24,25） |
| 两图冲突 | **16 组**学院·性别有差异，共 **21 个**兼容楼号；以主表为准，兼容池默认不启用 |
| 数据自检 | **0 错误 / 2 提示**（中医学、建筑学为五年制，属预期） |
| 三个样例 | 计软男 → 17#（东南）· 范蠡商女 → 16#（东南）· 传媒男 → 22#（东校区），全部通过 |
| 输出结构 | `{college, major, gender, dorm, campus, spawnNode}` + `seed` + `dormHistory` |

---

## 1. 图源读取与整理

两张图的称呼容易混：按**内容**对应如下（上传顺序与描述相反，不影响整理）：

- **主表**：白底《南阳理工学院 2026 级新生住宿分配一览表》—— 15 个学院名与顺序、男生/女生楼号。
- **辅表**：黑底《校园平面示意图 · 各学院学生住宿分布》—— 学院包含专业、另一版住宿分布。

### 1.1 学院 + 专业 + 楼号池总表（15 个学院 / 52 个专业）

| # | 学院（id / 简称） | 专业（辅表整理） | 男寝主池 | 女寝主池 | 男兼容 | 女兼容 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 计算机与软件学院（cs / 计软） | 计算机科学与技术、软件工程、数据科学与大数据技术、网络空间安全、物联网工程（5） | 11# 12# 17# | 19# | 13# 20# | — |
| 2 | 人工智能学院（ai / AI） | 人工智能、机器人工程（2，拆分假设） | 17# | 19# | — | — |
| 3 | 电气工程及自动化学院（eea / 电气） | 电气工程及其自动化、自动化（2） | 3# 4# | 10# | 2# 6# | 9# |
| 4 | 范蠡商学院（biz / 商院） | 工商管理、财务管理、大数据管理与应用、市场营销、国际经济与贸易（5） | 21# | 16# | — | 15# |
| 5 | 张仲景国医国药学院（med / 国医） | 中医学、中药学、护理学、食品科学与工程、食品营养与健康（5） | 13# | 18# | 14# | 15# |
| 6 | 智能制造学院（ime / 智造） | 机械设计制造及其自动化、材料成型及控制工程、智能制造工程（3） | 6# | 10# | 2# 3# 4# | 9# |
| 7 | 信息工程学院（ie / 信工） | 光电信息科学与工程、精密仪器工程、通信工程、电子信息工程（4） | 20# | 10# | — | — |
| 8 | 生物与化学工程学院（chem / 生化） | 化学工程与工艺、化学工程与工艺（中外合作办学）、应用化学（中外合作）（3） | 13# 14# | 9# | 21# | 5# 10# |
| 9 | 建筑学院（arch / 建筑） | 历史建筑保护工程、环境设计、建筑学（3） | 17# | 8# | — | — |
| 10 | 土木工程学院（civil / 土木） | 土木工程、道路桥梁与渡河工程、给排水科学与工程（3） | 1# 21# ⚠跨校区 | 8# | 6#（5# 丢弃） | — |
| 11 | 数字媒体与艺术设计学院（dma / 数媒） | 数字媒体技术、视觉传达设计、动画、虚拟现实技术、数字媒体艺术（中外合作）（5） | 14# | 7# 10# | — | 8# |
| 12 | 数理学院（sci / 数理） | 数学与应用数学、应用统计学、新能源材料与器件（3） | 22# | 23# 25# | — | 24# |
| 13 | 外国语学院（lang / 外院） | 英语、日语（2） | 22# | 23# 25# | — | 24# |
| 14 | 传媒学院（comm / 传媒） | 汉语言文学、广播电视编导、网络与新媒体、播音与主持艺术、法学（5） | 22# | 23# 25# | — | 24# |
| 15 | 教师教育学院（edu / 教院） | 小学教育、音乐学（2） | 22# | 23# 25# | — | 24# |

> ⚠ **土木男生主池跨校区**：主表写「01#、21#」，1# 在西北、21# 在东南（见辅表与主表两列校区标注），所以土木男生的校区不是常量，必须由命中的楼栋映射（`d1 → nw` / `d21 → se`）。界面会显示「当前池跨校区」提示。

### 1.2 图源清洗说明（都已写入 `colleges.sourceNotes`）

1. 辅表把「电气 + 智造」合并为「智能」大类，主表拆为「电气工程及自动化学院」「智能制造学院」，并新增「人工智能学院」→ 本作按主表 15 个学院拆分，专业归入对应学院。
2. 辅表「智能」专业列里「电气工程及自动化」与「电气工程及其自动化」重复 → 去重，只保留规范名「电气工程及其自动化」。
3. 辅表「信息」专业行首项字迹重叠 → 按重复项合并，保留 4 个专业。
4. 主表「播音与主持」→ 规范名「播音与主持艺术」。
5. 人工智能学院在主/辅表里都没有专业清单 → 暂列「人工智能」「机器人工程」（由计软 / 智造相关专业拆入），在文档与界面都标注为拆分假设，可改。

### 1.3 楼号 → 校区映射与楼栋性别

写在 `dorms.campusRanges`（区间表）与 `dorms.list[].campus`（单栋字段），校验器要求两者完全一致、不重不漏。

| 校区 | 楼号区间 | 栋数 | 男生楼 | 女生楼 |
| --- | --- | --- | --- | --- |
| 西北校区 nw | 1#-10# | 10 | 1# 2# 3# 4# 6# | 5# 7# 8# 9# 10# |
| 东南校区 se | 11#-21# | 11 | 11# 12# 13# 14# 17# 20# 21# | 15# 16# 18# 19# |
| 东校区 e | 22#-25# | 4 | 22# | 23# 24# 25# |

- 21 栋直接由主表楼号池反推；
- 主表没出现的 4 栋按辅表补：**2# 男**（辅表智能男池）、**5# 女**（辅表生化女池）、**15# 女**（范蠡 / 国医女池）、**24# 女**（数理 / 外语 / 传媒 / 教师教育女池）。
- 辅表土木男生也写了 5#，与生化女生冲突 → 5# 按女生楼处理，土木男生这条兼容被丢弃（`dorms.allocation.civil.male.dropped` 有记录）。

---

## 2. 两图冲突与兼容策略

**规则（需求第 4 条）**：以主表《2026 级新生住宿分配一览表》为准；辅表多出来的楼号放进 `compat` 兼容池；**默认只从 `primary` 随机**；把分配模式切到 `mode: 'union'` 时才把 `compat` 并入（去重），且不引入主池之外的校区。

```js
// dorms.allocation 单行结构
{
  collegeId: 'cs',
  male:   { primary: ['d11', 'd12', 'd17'], compat: ['d13', 'd20'] },
  female: { primary: ['d19'], compat: [] },
  note: '主表：男 11#/12#/17#，女 19#；辅表计软男生另有 13#/20#，放入兼容池。'
}
```

| 学院·性别 | 主池（主表，默认） | 兼容池（辅表差异） |
| --- | --- | --- |
| 计软·男 | 11# 12# 17# | 13# 20# |
| 电气·男 | 3# 4# | 2# 6# |
| 电气·女 | 10# | 9# |
| 商院·女 | 16# | 15# |
| 国医·男 | 13# | 14# |
| 国医·女 | 18# | 15# |
| 智造·男 | 6# | 2# 3# 4# |
| 智造·女 | 10# | 9# |
| 生化·男 | 13# 14# | 21# |
| 生化·女 | 9# | 5# 10# |
| 土木·男 | 1# 21# | 6# |
| 数媒·女 | 7# 10# | 8# |
| 数理·女 | 23# 25# | 24# |
| 外院·女 | 23# 25# | 24# |
| 传媒·女 | 23# 25# | 24# |
| 教院·女 | 23# 25# | 24# |

> 共 16 组、21 个兼容楼号；其余学院·性别组（计软女、人工智能男女、范蠡男、智造以外的信工男女、建筑男女、土木女、数媒男、数理/外语/传媒/教师教育男等）两表一致，`compat: []`。

不变量（校验器已检查）：

1. `primary` 非空，`compat` 与 `primary` 不重复；
2. 池内每栋楼存在，且楼栋性别 = 该组性别（无「分到异性楼」）；
3. `compat` 的校区必须在 `primary` 已出现的校区集合内；
4. 21 个兼容楼号与 primary 的并集仍覆盖原楼栋，不新增楼栋；
5. 每栋楼至少被一个学院的池引用（25 栋全部被引用）。

---

## 3. 数据结构变更

### 3.1 `js/config/colleges.js`（version 2）

| 字段 | 变化 | 说明 |
| --- | --- | --- |
| `version` | 1 → 2 | |
| `sourceNotes[]` | 新增 | 图源与数据清洗说明（界面「数据说明」直接读） |
| `colleges[]` | 13 → **15** | 新增 `ai` 人工智能学院、`eea` 电气工程及自动化学院；**删除 `campuses` 字段**（住宿校区由 allocation 决定，同学院男女可能不同校区） |
| `majors[]` | 40 → **52** | 按辅表重排：补数据科学与大数据技术、工商管理、大数据管理与应用、护理学、食品营养与健康、材料成型及控制工程、智能制造工程、光电信息科学与工程、精密仪器工程、化学工程与工艺（中外合作办学）、应用化学（中外合作）、历史建筑保护工程、数字媒体艺术（中外合作）、新能源材料与器件、汉语言文学、法学、音乐学；旧专业 `m_iot` 移到计软、`m_ai`/`m_robot` 移到 AI、`m_elec`/`m_auto` 移到电气、`m_food` 移到国医；删除辅表没有的 `m_pm`（工程管理）、`m_log`（物流管理）、`m_plan`（城乡规划）、`m_presch`（学前教育）、`m_appchem`（普通应用化学，辅表只有中外合作） |

专业字段保持阶段 0 结构：`id / collegeId / name / degree / durationYears / difficulty / gpaWeight / courseLoad / examStyle / gradPaths{kaoyan,job,civil} / tags / desc`。

> 阶段 0 的 13 个学院 id 全部保留，`npcs.js` / `events.js` 里的 `collegeId` 引用不受影响（仍 0 错误）。

### 3.2 `js/config/dorms.js`（version 2）

| 字段 | 变化 | 说明 |
| --- | --- | --- |
| `version` | 1 → 2 | |
| `sources` | 新增 | 主表 / 兼容表的名字与启用规则 |
| `sourceNotes[]` | 新增 | 楼号→校区、冲突处理、性别推导、dormHistory 说明（界面直接读） |
| `campusRanges[]` | 新增 | `{campus, from, to, label}`，楼号→校区的唯一权威来源 |
| `list[].gender` | **重设 12 栋** | 按图反推：5,7,8,17,18,20,21,23 由男改女 / 6 由女改男 等（最终男 13 / 女 12） |
| `list[].npcAnchors` | 调整 | 按新楼栋性别把常驻 NPC 锚点移到同性楼（d6 周野、d9 林知夏、d14 何满、d17 顾南等） |
| `allocation[].male/female` | 结构变化 | `{ primary:[], compat:[], dropped?:[{dormId, reason}] }`，**移除 `overflow`**；`moveAtGrade2` 不再配置（主表无回迁依据，换宿舍统一走 `dormHistory`） |

### 3.3 `js/systems/assignSystem.js`（新增，约 330 行）

见 §4。`js/game/assignUI.js` 只负责 DOM 与事件，不写任何分配规则。

---

## 4. 接口设计

### 4.1 流程

```
collegeId ─┐
majorId ───┼─► AssignSystem.validateSelection ─► AssignSystem.assign
gender ────┤                                        │
seed / mode / fixedDormId ─┘                        ▼
                                      DormSystem.assign（楼号池随机 / 固定）
                                                     │
                                                     ▼
   {college, major, gender, dorm, campus, spawnNode} + seed + dormHistory
                                                     │
                                                     ▼
                                地图 setPlayerNode(dorm)（只标出生点）
```

### 4.2 `NLGG.systems.assign` 接口

| 方法 | 返回 | 说明 |
| --- | --- | --- |
| `init(deps?)` | boolean | 绑定 `NLGG.data.colleges` / `dorms`，并兜底初始化 DormSystem |
| `getColleges()` / `getCollege(id)` | 学院数组 / 对象 | 15 个，按主表顺序 |
| `getMajors(collegeId)` / `getMajor(id)` | 专业数组 / 对象 | 按 `major.collegeId` 过滤，保证专业属于当前学院 |
| `getPools(collegeId)` | `{male:{primary,compat,union}, female:{...}}` | 该学院男女楼号池 |
| `getCampusMap()` | `[{campus,name,range,count,dorms:[{id,no,gender,...}]}]` | 楼号→校区映射（含性别） |
| `getConflicts()` | `[{collegeId, collegeShort, gender, primary[], compat[], crossCampus}]` | 两图差异清单（16 组） |
| `validateSelection({collegeId,majorId,gender})` | `{ok, errors[], college, major, gender}` | 校验学院存在、专业属于学院、性别合法、分配表有该性别池 |
| `poolOf({collegeId,gender,mode})` | `{primary,compat,used,source}` | 当前可用池；`mode='union'` 时 `used = primary ∪ compat` |
| `assign({collegeId,majorId,gender,seed,mode,fixedDormId})` | 结果对象（见 4.4）；失败 `{ok:false,error,errors?}` | 核心流程 |
| `toOutput(result)` | `{college,major,gender,dorm,campus,spawnNode,seed,dormHistory}` | 对外输出（界面 JSON 用这个） |
| `samples()` | 3 个样例定义（含 `expect`） | 计软男 / 范蠡商女 / 传媒男 |
| `runSample(key)` / `runAllSamples()` | `{input, expect, result, pass}` / 数组 | 样例自动校验 |

### 4.3 `NLGG.systems.dorm.assign` 变更

```js
dorm.assign({
  collegeId, gender,
  seed,          // 任意字符串/数字，默认 '0'；同 seed + 学院 + 性别 → 同结果
  mode,          // 'primary'（默认）| 'union'
  fixedDormId    // 可选；必须是当前楼号池内的宿舍 id，否则报错
})
// → { ok, dormId, dorm, campus, campusName, spawnNode, mode,
//     pool, primaryPool, compatPool, poolSource:'random'|'fixed', reason, ruleNote }
```

新增工具方法：`parseRoomNo('11#') → 11`、`campusOfRoomNo(roomNo) → 'se'`、`campusOfDorm(dormId) → 'se'`；`moveTargetOf` 保留但当前恒返回 `null`。

### 4.4 输出结构

`assign()` 返回的完整对象（`toOutput()` 只保留前 6 个 + `seed` + `dormHistory`）：

| 字段 | 类型 | 示例 | 说明 |
| --- | --- | --- | --- |
| `college` | string | `'cs'` | 学院 id |
| `major` | string | `'m_cs'` | 专业 id |
| `gender` | `'男'\|'女'` | `'男'` | |
| `dorm` | string | `'d17'` | 宿舍 id（= 地图节点 id） |
| `campus` | `'nw'\|'se'\|'e'` | `'se'` | 由命中的楼栋自动映射 |
| `spawnNode` | string | `'d17'` | 出生点（当前等于 `dorm`） |
| `seed` | string | `'2026'` | 归一化后的种子 |
| `dormHistory` | array | 见 4.6 | 预留：换宿舍历史 |

另附展示用名称字段：`collegeName / majorName / dormNo / dormName / dormCapacity / dormBedType / dormBathroom / dormElevator / campusName / campusColor / campusSoft / reason / ruleNote`，以及 `poolMode / poolSource / primaryPool / compatPool / usedPool`。

### 4.5 seed 规则

```js
rng = NLGG.util.mulberry32(String(seed) + '|' + collegeId + '|' + gender);
index = Math.floor(rng() * pool.length) % pool.length;
dormId = pool[index];
```

- 默认 seed = `'2026'`；空字符串回落到默认；
- 只由「seed + 学院 + 性别」决定，**不含专业**——选专业不会改变宿舍楼，符合「宿舍按学院·性别分配」的设定；
- 同一输入重复调用结果一致；读档后重算也不变。

### 4.6 `dormHistory`（需求第 8 条，预留）

```json
{
  "grade": 1,
  "termIndex": 1,
  "termLabel": "大一上",
  "dormId": "d17",
  "dormNo": 17,
  "campus": "se",
  "campusName": "东南校区",
  "reason": "freshman_assign",
  "reasonLabel": "新生报到随机分配",
  "seed": "2026"
}
```

- 本阶段只有大一第 1 条；固定楼号时 `reason='fixed_assign'`；
- 后续学年换宿舍（事件 / 回迁）只需 push 同结构记录（如 `grade:2, termIndex:3, reason:'move_campus'`），当前没有实现任何换宿舍事件。

---

## 5. 三个测试样例（seed 固定 = 2026）

| 样例 | 输入（college / major / gender） | 楼号池 | 输出 dorm | campus | spawnNode | 结果 |
| --- | --- | --- | --- | --- | --- | --- |
| 计软男 | `cs` / `m_cs` 计算机科学与技术 / 男 | 11# 12# 17#（随机） | `d17`（17#） | `se` 东南校区 | `d17` | ✅ |
| 范蠡商女 | `biz` / `m_fin` 财务管理 / 女 | 16#（单栋） | `d16`（16#） | `se` 东南校区 | `d16` | ✅ |
| 传媒男 | `comm` / `m_bd` 广播电视编导 / 男 | 22#（单栋） | `d22`（22#） | `e` 东校区 | `d22` | ✅ |

计软男完整输出：

```json
{
  "college": "cs",
  "major": "m_cs",
  "gender": "男",
  "dorm": "d17",
  "campus": "se",
  "spawnNode": "d17",
  "seed": "2026",
  "dormHistory": [
    {
      "grade": 1,
      "termIndex": 1,
      "termLabel": "大一上",
      "dormId": "d17",
      "dormNo": 17,
      "campus": "se",
      "campusName": "东南校区",
      "reason": "freshman_assign",
      "reasonLabel": "新生报到随机分配",
      "seed": "2026"
    }
  ]
}
```

范蠡商女：`{"college":"biz","major":"m_fin","gender":"女","dorm":"d16","campus":"se","spawnNode":"d16","seed":"2026","dormHistory":[{"grade":1,"termIndex":1,"termLabel":"大一上","dormId":"d16","dormNo":16,"campus":"se","campusName":"东南校区","reason":"freshman_assign","reasonLabel":"新生报到随机分配","seed":"2026"}]}`

传媒男：`{"college":"comm","major":"m_bd","gender":"男","dorm":"d22","campus":"e","spawnNode":"d22","seed":"2026","dormHistory":[{"grade":1,"termIndex":1,"termLabel":"大一上","dormId":"d22","dormNo":22,"campus":"e","campusName":"东校区","reason":"freshman_assign","reasonLabel":"新生报到随机分配","seed":"2026"}]}`

> 说明：计软男 11#/12#/17# 三栋的 200 个种子分布为 73 / 65 / 62，无固定偏好；范蠡商女与传媒男是单楼号池（随机与固定结果相同）。

---

## 6. 页面与操作（阶段 1 界面）

- `index.html`：三步选择 + 楼号池预览（主池 / 兼容池）+ 模式/固定楼号/seed + 分配结果卡 + JSON 输出 + 出生点地图 + 楼号→校区映射 + 两图差异 + 数据说明 + 3 个样例。
- `dev.html`：阶段 0 调试台（选学院/性别→分配、地图点节点查通勤、时间结构、自检、存档测试），继续可用。
- 调试 hash：`index.html#demo=cs_male` / `#demo=biz_female` / `#demo=comm_male` 自动跑样例。
- 交互联动（已用 Playwright 实测）：
  - 学院变化 → 专业列表、简介、男女楼号池、固定楼号选项全部刷新；
  - 性别切换 → 楼号池高亮对应行，固定楼号选项切到对应性别的池；已选的固定楼号不合法时自动重置为「随机」；
  - 模式切到「主池 + 兼容池」→ 固定楼号下拉出现兼容楼号（如计软男多出 d13、d20）；
  - 土木男 → 显示「当前池跨校区：1# 西北 / 21# 东南，最终校区按命中的楼栋自动映射」；
  - 分配后地图只调用 `setPlayerNode(dorm)`，不画路线、不移动。

---

## 7. 验收标准

### A. 数据（自动化，全部通过）

| # | 验收项 | 方法 | 实测 |
| --- | --- | --- | --- |
| A1 | 15 个学院、52 个专业，每学院 ≥2 个专业，`majorIds` 与 `collegeId` 双向一致 | validator | 0 错误 |
| A2 | 主表 15 行全部进入 `dorms.allocation`，且 `primary` 与图逐项一致 | 人工核对（§1.1） | 一致 |
| A3 | 25 栋楼、三校区 10/11/4；`campusRanges` 不重不漏覆盖 1#-25#，且与每栋 `campus` 一致 | validator | 0 错误 |
| A4 | 所有 `primary` / `compat` 池楼栋存在、性别匹配 | validator | 0 错误 |
| A5 | 16 组兼容池、21 个兼容楼号，不重复、不引入主池外校区 | validator + `getConflicts()` | 通过 |
| A6 | 每栋楼至少被一个池引用；NPC 锚点与楼栋性别一致 | validator + 脚本 | 通过 |
| A7 | 阶段 0 的其他配置（活动 22 / 事件 23 / NPC 8 / 8 学期 / 448 槽）未被破坏 | validator | 0 错误，仅 2 条五年制提示 |

### B. 分配逻辑（Node 脚本，全部通过）

| # | 验收项 | 实测 |
| --- | --- | --- |
| B1 | 15 学院 × 2 性别全部可分配，结果含 6 个核心字段 + seed + dormHistory，`spawnNode === dorm` | 30/30 通过 |
| B2 | 分到的楼栋一定在当前楼号池内，且 `dorm.campus === campus` | 通过 |
| B3 | 专业不属于当前学院 / 性别非法 / 学院不存在 / 固定楼号不在池内 → 明确报错不产出结果 | 通过 |
| B4 | 固定分配：`cs` 男固定 `d17` → `d17`；实际选中兼容楼 `d20`（union 模式）→ `d20`；primary 模式下固定兼容楼被拒 | 通过 |
| B5 | union 模式 3600 次抽取全部落在 `primary ∪ compat`，且不引入新校区 | 0 个越界 |
| B6 | 同 seed + 同学院 + 同性别两次调用结果一致；计软男 200 个种子覆盖 11#/12#/17#（73/65/62） | 通过 |

### C. 界面（Playwright，全部通过）

| # | 验收项 | 实测 |
| --- | --- | --- |
| C1 | 首屏默认：计软 / 计软专业 / 男生；固定楼号选项 = 随机 + 11#/12#/17# | 通过 |
| C2 | 三个样例按钮自动填入并分配，样例列表 3 个「符合预期」 | 3/3 |
| C3 | 范蠡商女分配 → 16#、东南、d16；传媒男 → 22#、东校区、d22 | 通过 |
| C4 | 土木男显示跨校区提示 | 通过 |
| C5 | union 模式固定楼号出现 d13/d20，固定 d20 结果正确 | 通过 |
| C6 | 切性别后固定楼号重置 | 通过 |
| C7 | 自检 toast：15 学院 / 52 专业 / 25 栋，2 条提示 | 通过 |
| C8 | 无 JavaScript 报错、无横向溢出；页面 1440 宽度下布局与地图正常 | 通过 |

### D. 回归

- `dev.html#demo=cs` 阶段 0 调试台仍可分配、查通勤、跑自检（15 学院 / 52 专业 / 25 栋）。
- `index.html`、`dev.html` 均可在 `file://` 下双击运行，无网络请求。

---

## 8. 边界与下一步

**本阶段明确没做**：地图移动与行走动画、通勤路线、时间槽推进、属性结算、事件系统、真实换宿舍事件、容量满员判定（`capacityPerDorm` 仅保留数据）。

**已知不确定项**（均在数据说明中标注，可随时改配置）：人工智能学院的两个专业是拆分假设；辅表「信息」专业行首项字迹重叠，按 4 个专业处理；「精密仪器工程」为图上可辨识名称；楼栋性别为图源推导。

**阶段 2 建议**：新建 `js/game/state.js`（玩家档案 = 分配结果 + 属性 + 时间快照），把 `AssignSystem.assign` 的输出直接作为存档初始状态；地图移动只读 `spawnNode`；所有后续换宿舍只往 `dormHistory` push 记录。
