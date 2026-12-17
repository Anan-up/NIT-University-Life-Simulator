# 阶段 4：NPC 与全阶段事件系统

> 版本：v0.5.0 · phase4
> 范围：只做「常驻 NPC + 好感度 + 34 个全阶段事件 + 条件/概率/前置/冷却 + 手动事件弹窗 + 结果落账与追踪」。
> 不做：正式存档与读档（阶段 5）、换宿舍事件对通勤的实际改写、复杂恋爱系统、事件立绘/插画。

## 1. 理解确认

阶段 4 给阶段 3 的「448 槽四年循环」加上人和故事：玩家不再是和地图、数值打交道，而是在宿舍遇到室友、在图书馆遇到学霸同学、在活动中心遇到社团学姐；每个学年有必须面对的关键事件，做选择会改属性、改好感、改去向进度。

1. **常驻 NPC 至少 3 个**：室友许嘉、学霸同学林知夏、社团学姐苏晴，各自带好感度与三档台词；另外扩展辅导员陈老师、兼职老板罗老板、实习导师韩工等，共 11 位、其中常驻 7 位。
2. **事件按学年划分**：大一 11 个、大二 9 个、大三 7 个、大四 7 个，共 34 个；事件覆盖题目点名的全部主题——大一（老师点名、突击小测、社团招新、室友借笔记、早八迟到）、大二（四六级报名、竞赛组队、专业课大作业、社团换届）、大三（实习面试、考研/就业分流、实验室招募、兼职纠纷）、大四（秋招、毕设选题、答辩、毕业散伙饭）。
3. **触发条件**：学年 / 学期 / 周窗口 / 时段 / 地点 / 属性上下限 / 迟到次数 / 好感 / 概率 / 前置事件 / flags 逐项判定，全部满足才触发。
4. **结果可追踪**：事件选完立即落账——属性（自动 clamp）、NPC 好感、flags、去向进度（考研/就业/考公/证书/实习/毕设），并写进最近动态、`firedEvents`、`eventHistory`、`eventWeek`。
5. **防刷屏**：`once / maxTimes` 次数上限、`cooldownSlots` 冷却、`maxRandomPerWeek` 每周随机上限、`maxEventsPerSlot` 每槽最多 1 个事件；关键事件由学期白名单调度，不会重复弹。
6. **不卡死**：手动模式下事件挂起后锁住行动，必须做出选择；弹窗不可通过遮罩/Esc 关闭；第 8 学期最后一个槽挂起事件时先停在原地，选完补做毕业结算；关键事件没在指定地点触发会在同周剩余槽不够时补触发，不会漏掉主线。
7. **不扩恋爱系统**：`ev_g2_crush` 只做社交事件，没有攻略线、没有恋爱数值。

## 2. 方案

### 2.1 NPC 体系（`npcs.js` v2 · 11 位 / 常驻 7 位）

| id | 姓名 | 身份 | 性别 | 常驻 | 初始好感 | 出没地点 · 时段 | 解锁 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `npc_roommate` | 许嘉 | 室友 | 不限 | 是 | 25 | 自己宿舍（`@dorm`）· 任意 | 大一 |
| `npc_lin` | 林知夏 | 学霸同学 | 女 | 是 | 15 | 东南图书馆 · 工作日上午/下午/晚上 + 周末 | 大一 |
| `npc_su` | 苏晴 | 社团学姐 | 女 | 是 | 10 | 西北活动中心 · 工作日下午/晚上 + 周末晚上 | 大一 |
| `npc_chen` | 陈老师 | 辅导员 | 女 | 是 | 10 | 事务大厅 · 工作日上午/下午 | 大一 |
| `npc_boss` | 罗老板 | 兼职老板 | 男 | 是 | 15 | 东南校门 · 工作日晚上/周末下午；东南食堂二楼 · 周末上午 | 大一 |
| `npc_zhou` | 周野 | 球搭子 | 男 | 是 | 20 | 东南操场 · 工作日下午/晚上；西北操场 · 周末下午 | 大一 |
| `npc_ma` | 马大姐 | 食堂阿姨 | 女 | 是 | 25 | 东南食堂二楼 · 工作日三餐 | 大一 |
| `npc_mentor` | 韩工 | 实习导师 | 男 | 否 | 10 | 东南实验楼 / 计算中心 · 工作日下午/晚上 | 大三 |
| `npc_he` | 何满 | 摄影同好 | 男 | 否 | 20 | 东区食堂三楼 / 东区五教 / 东南校门 | 大一 |
| `npc_gu` | 顾南 | 竞赛搭子 | 男 | 否 | 10 | 东南实验楼 · 工作日下午/晚上 + 周末晚上 | 大二 |
| `npc_yu` | 于小满 | 兼职达人 | 女 | 否 | 15 | 东南校门 / 东南食堂二楼 | 大一 |

**好感规则（`npcs.favorTiers` / `npcs.interaction`）**

| 项目 | 值 | 说明 |
| --- | --- | --- |
| 好感范围 | `0 ~ favor.max`（默认 100） | 存在 `state.npcFavor[npcId]`，越界截断 |
| 分档 | 陌生 `0~39` / 熟络 `40~74` / 铁杆 `≥75` | `NpcSystem.tierOf(favor)`，事件弹窗和聊天 toast 会提示档位升级 |
| 台词 | `dialogue.low / mid / high` | 按档位取，`lineFor(npc, state, favor, ctx)` |
| 聊两句 | 好感 `+2`、心情 `+1` | `NpcSystem.talk`，写在 `npcs.interaction`，改数值不用改代码 |
| 聊天冷却 | `3` 个时间槽 | `state.npcTalked[npcId]` 记上次聊天槽位；冷却中按钮禁用并给出原因 |
| 在场判定 | `unlockGrade ≤ 年级` 且 `schedule` 命中 | `days` 支持 `any / weekday / weekend`，`slot` 支持 `any / morning / afternoon / evening / weekend`，`nodeId` 支持 `@dorm` 动态解析当前宿舍 |

- 每位 NPC 还有 `roleKey / intro / avatar{glyph,color} / passive / relatedEvents / tags`，人物志里展示介绍、标签、好感条和「在此地」。
- `roleKey` 覆盖 `roommate / study / club / counselor / boss / mentor / sport / canteen / photo / contest / parttime`，校验器强制要求常驻 NPC ≥ 3 且必须存在 `roommate / study / club` 三个核心常驻角色。

### 2.2 事件体系（`events.js` v2 · 34 个）

| 学年 | 关键 `key` | 随机 `random` | 后续 `chain` | 合计 |
| --- | --- | --- | --- | --- |
| 大一 | 4 | 6 | 1 | 11 |
| 大二 | 6 | 2 | 1 | 9 |
| 大三 | 4 | 3 | 0 | 7 |
| 大四 | 7 | 0 | 0 | 7 |
| 合计 | **21** | **11** | **2** | **34** |

**关键事件（21 个）**

| 学年 | 学期 | 事件 | 主题 | 触发要点 |
| --- | --- | --- | --- | --- |
| 大一 | 1 | `ev_g1_military` 军训第一天 | 军训 | 第 1 周 上午/下午，西北操场 / 东南体育场 |
| 大一 | 1 | `ev_g1_first8` 第一次早八 | 早八 | 第 2 周 上午，5 栋教学楼 |
| 大一 | 1 | `ev_g1_club_fair` 社团招新 | 社团 | 第 3 周 下午，西北活动中心 / 东南体育场；苏晴在场 |
| 大一 | 2 | `ev_g1_homesick` 第一次想家 | 适应 | 第 1~3 周 晚上，自己宿舍 |
| 大二 | 3 | `ev_g2_move_campus` 回迁通知 | 宿舍 | 第 1 周 任意时段、任意地点；仅 `dma / biz / lang` 学院 |
| 大二 | 3 | `ev_g2_major_hell` 专业课的迎头一击 | 专业课 | 第 1 周 上午，5 栋教学楼 |
| 大二 | 3 | `ev_g2_cet4` 四六级报名 | 四六级 | 第 2 周 下午，事务大厅 / 三教；陈老师在场；「报辅导班」需 `money ≥ 300` |
| 大二 | 3 | `ev_g2_big_homework` 专业课大作业 | 专业课 | 第 2 周 下午/晚上，宿舍 / 图书馆 / 教学楼 / 实验楼 |
| 大二 | 4 | `ev_g2_contest_invite` 竞赛组队 | 竞赛 | 第 1~2 周 晚上，图书馆 / 实验楼；`minAttrs.gpa 2.5`；顾南在场 |
| 大二 | 4 | `ev_g2_club_election` 社团换届 | 社团 | 第 1~2 周 下午/晚上，活动中心 / 事务大厅 / 体育场；苏晴在场 |
| 大三 | 5 | `ev_g3_branch` 考研 / 就业分流 | 分流 | 第 1 周 晚上，宿舍 / 东南图书馆；陈老师在场；写 `plan_*` |
| 大三 | 5 | `ev_g3_lab_recruit` 实验室招募 | 实验室 | 第 2~3 周 下午/晚上，实验楼 / 计算中心；韩工在场 |
| 大三 | 6 | `ev_g3_intern` 实习面试 | 实习 | 第 1~2 周 上午/下午，校门 / 事务大厅；韩工在场；写 `intern_*` |
| 大三 | 6 | `ev_g3_kaoyan_sprint` 冲刺期的自习室 | 考研 | 第 3 周 晚上，东南图书馆；需 `plan_kaoyan`；林知夏在场 |
| 大四 | 7 | `ev_g4_thesis` 毕设选题 | 毕设 | 第 1 周 上午/下午，教学楼 / 实验楼；韩工在场 |
| 大四 | 7 | `ev_g4_autumn` 秋招 | 秋招 | 第 2 周 上午/下午，事务大厅 / 校门；写 `autumn_hunt / skip_autumn` |
| 大四 | 7 | `ev_g4_interview` 终面 | 秋招 | 第 3~4 周 上午/下午，事务大厅 / 校门；需 `autumn_hunt` |
| 大四 | 8 | `ev_g4_defense` 答辩 | 答辩 | 第 1 周 上午/下午，教学楼 / 实验楼；韩工在场 |
| 大四 | 8 | `ev_g4_move_out` 毕业前的退宿 | 宿舍 | 第 2 周 上午/下午，自己宿舍 |
| 大四 | 8 | `ev_g4_final_offer` 手里有两个选择 | 就业 | 第 3 周 晚上，宿舍 / 东南食堂二楼 / 东南校门 |
| 大四 | 8 | `ev_g4_farewell` 毕业散伙饭 | 毕业 | 第 3 周 晚上，东南食堂二楼 / 东南校门 / 宿舍；室友在场 |

**随机事件（11 个）**

| 学年 | 事件 | 条件要点 |
| --- | --- | --- |
| 大一 | `ev_g1_rollcall` 老师点名 | 第 2~4 周 上午/下午，5 栋教学楼；`chance 0.32`、最多 2 次、冷却 24 槽 |
| 大一 | `ev_g1_quiz` 突击小测 | 第 3~4 周 上午/下午，5 栋教学楼；`chance 0.30`、最多 2 次、冷却 24 槽 |
| 大一 | `ev_g1_borrow_notes` 室友借笔记 | 第 2~4 周 晚上，自己宿舍；`chance 0.45`、仅 1 次；触发后解锁后续事件 |
| 大一 | `ev_g1_late` 早八迟到 | 第 1~4 周 上午，5 栋教学楼；`require.minLate 1`、`chance 0.8`、仅 1 次 |
| 大一 | `ev_g1_roommate_night` 室友的深夜五排 | 第 2~4 周 晚上，自己宿舍；`chance 0.35`、最多 2 次、冷却 32 槽 |
| 大一 | `ev_g1_money_short` 生活费告急 | 第 3~4 周 晚上，任意地点；`chance 0.30`、最多 2 次、冷却 32 槽 |
| 大二 | `ev_g2_failing_edge` 挂科边缘 | 第 2~3 周 晚上，宿舍 / 东南图书馆；`require.maxAttrs.gpa 2.4`、`chance 0.35`、最多 2 次 |
| 大二 | `ev_g2_crush` 有点心动 | 第 1~3 周 晚上，东南图书馆 / 东南操场 / 西北活动中心；`chance 0.3`、仅 1 次 |
| 大三 | `ev_g3_groupwork` 小组作业 | 第 2~4 周 晚上，宿舍 / 东南图书馆；`chance 0.35`、最多 2 次、冷却 24 槽 |
| 大三 | `ev_g3_burnout` 突然不想动了 | 第 1~3 周 晚上，自己宿舍；`chance 0.3`、仅 1 次 |
| 大三 | `ev_g3_parttime_dispute` 兼职纠纷 | 第 1~4 周 晚上/周末，东南校门 / 东南食堂二楼 / 宿舍；`chance 0.4`、最多 2 次、冷却 24 槽；`term` 缺省 = 大三上下学期都可触发 |

**后续事件（链式，2 个）**

| 事件 | 前置 | 条件要点 |
| --- | --- | --- |
| `ev_chain_roommate_tea` 室友请喝的奶茶 | `ev_g1_borrow_notes` | 大一上 第 2~4 周 晚上，自己宿舍；`chance 1` |
| `ev_chain_contest_result` 竞赛结果 | `ev_g2_contest_invite` + flag `contest_joined` | 大二下 第 2~3 周 晚上，图书馆 / 实验楼；`chance 1` |

**去向进度写入**：`ev_g3_branch` → `plan_kaoyan / plan_job / plan_civil / plan_undecided`；`ev_g3_intern` → `intern_big / intern_small`；`ev_g4_autumn` → `autumn_hunt / skip_autumn`；`ev_g4_farewell` → `farewell_high / farewell_early / farewell_photo`；选项的 `effects` 直接改 `kaoyan / job / civil / cert / internship / thesis` 与六项基础属性。

**元信息**
- `meta.defaults`：`randomChance 0.35`、`randomMaxTimes 2`、`randomCooldownSlots 32`、`chainMaxTimes 1`、`chainCooldownSlots 16`、`maxRandomPerWeek 1`、`maxEventsPerSlot 1`。
- `meta.coreByGrade`：每个学年的代表事件（校验器要求每学年 ≥ 4 个、引用存在、年级一致、带 `topic`）。
- `meta.types`：`key / random / chain` 的中文名与徽章配色。
- `chains`：两条链式关系的声明，校验器检查 `from/to` 存在、`to.require.preEvents` 包含 `from`、不允许跨年级回退。

### 2.3 触发条件与判定顺序（`EventSystem`）

每个时间槽结束前，`engine.finishSlot` 先调一次 `triggerEventForSlot`，再走日结/周结/学期结算：

```
trigger(state, ctx)
  ├─ 0) state.pendingEvent 存在，或本槽已达 maxEventsPerSlot，或 state.ended → null
  ├─ 1) 关键事件：timeline.terms[termIndex].keyEventIds ∩ 配置
  │      严格 canFire（年级/学期/周窗口/时段/地点/属性/flags/次数/冷却）
  │      不中 → 收集 ignorePlace 可命中的 dueBase；若 dueBase.length ≥ futureSlotsInWeek + 1 → 补触发（forced）
  ├─ 2) 后续事件：chains 里 to 事件，要求前置已触发 + 可选 flag + 同样走 canFire
  └─ 3) 随机事件：本周随机数 < maxRandomPerWeek 才进入随机池
         按权重轮盘抽签（seed|random|槽位）→ canFire 过滤 → chancePass（seed|chance|事件id|槽位）
```

- `matches(ev, ctx, state, opts)` 的判定项（全部 AND）：
  - 年级：`ev.grade === ctx.grade`；学期：`ev.term != null` 时必须等于 `ctx.termIndex`（不填 = 本学年两个学期都生效）；
  - 周窗口：`weekRange[0] ≤ ctx.weekIndex ≤ weekRange[1]`；
  - 时段 `slots`、地点 `locationIds`（`@dorm` 解析为 `ctx.dormNodeId`），留空 = 任意；`opts.ignorePlace` 可跳过这两项（只用于关键事件补触发判定）；
  - `require.colleges / gender / minAttrs / maxAttrs / flags / notFlags / minFavor / maxFavor / minLate / maxLate / preEvents / notEvents`；
  - `once` → 最多 1 次；`maxTimes`；冷却 `cooldownSlots`（随机事件有默认冷却，关键事件不冷却）；
  - 概率：`chance` 缺省取 `meta.defaults.randomChance`，`0` 必不触发、`1` 必触发，其余按种子掷骰。
- 选项级门槛：`choice.require.minAttrs / maxAttrs / flags / notFlags`，不满足的选项禁用并显示原因（如 `金钱不足（需要 ¥300，当前 ¥240）`），`resolve` 时还会再校验一次。
- 每个事件必须至少有一个可用选项（校验器检查），避免弹出却选不了的死局。

### 2.4 防刷屏 / 防无限触发

| 机制 | 字段 | 落点 |
| --- | --- | --- |
| 一次性 | `once: true` | `maxTimesOf` 返回 1，`firedEvents[id].count ≥ 1` 即拒 |
| 次数上限 | `maxTimes` | `resolve` 二次校验，超限返回 `触发次数已达上限（n）` |
| 冷却 | `cooldownSlots` | `ctx.position - lastSlot < cooldown` 拒绝，提示 `冷却中（还需 n 个时段）` |
| 每周随机上限 | `maxRandomPerWeek` | `state.eventWeek.random ≥ 上限` 时 `trigger` 不进随机池 |
| 每槽上限 | `maxEventsPerSlot` | 每槽只判一次、只出 1 个事件 |
| 关键事件白名单 | `timeline.terms[].keyEventIds` | 不在当前学期白名单里的关键事件不会被调度 |
| 事件不重复进历史 | `resolve` 只接受 `pendingEvent` / 指定事件一次 | 结果弹窗与日志只写一次 |

### 2.5 手动挂起 / 自动模式 / 防卡死

- **自动模式**（`engine.autoEvents = true`，`init` 默认值）：无头测试、4 年自动对局用，触发后直接 `resolve` 第一个可用选项并写日志。
- **手动模式**（界面 `init` 后调用 `engine.setAutoEvents(false)`）：触发时把 `{ eventId, ctx, triggeredAt, forced }` 挂到 `state.pendingEvent`，`act / wait / moveTo` 检测到挂起就返回 `{ ok: false, reasons: ['有待处理的事件，请先做出选择'], pendingEvent }`，界面据此锁定。
- **界面弹窗**：`showEventModal` 用 `showModal(html, { locked: true })`，`closeModal` 在锁定时直接 return，遮罩点击与 Esc 都关不掉；选完才 `resolveEvent`。
- **防丢失**：`ensureStats` 在每次进入引擎时检查 `pendingEvent` 的事件是否还存在、ctx 是否有效，无效则丢弃并置空，不会因为旧存档/脏数据卡死。
- **关键事件补触发**：`makeEventContext` 带 `futureSlotsInWeek`（本周还剩几个槽）；`_firstDueKey` 在「严格条件不中、忽略地点能中」且「剩余槽数 < 本周待触发关键事件数」时提前触发，`forced: true`，日志与徽章写「周末补触发 / 补触发」。这保证玩家一直窝在宿舍跳过也不会漏掉军训、早八等主线；补触发仍然要求年级/学期/周/属性/flags 全部成立，不会跨周乱触发。
- **最后一槽挂起**：第 8 学期最后一周周末槽触发事件时，`finishSlot` 先做日结/周结/学期结算，再检测 `isFinal && pendingEvent` → `pendingFinal = true` 并停在原地；玩家选完后 `resolveEvent` 补做 `settleFinal`、写毕业结算日志、置 `ended`、`timeIndex = total()`。已用临时注入的「毕业前最后一晚」事件单独压测（见 §5.1）。

### 2.6 结果落账与可追踪

`EventSystem.resolve(eventId, choiceIndex, state, ctx)` 的落账顺序：

1. 校验事件、选项索引与选项门槛；
2. `SettlementSystem.applyDeltas(state.attrs, choice.effects)` → 属性（自动 clamp，记录 `requested` 与 `clamped`）；
3. `NpcSystem.addFavorMap(state, choice.favor)` → 好感（0~max，返回前后值 / 档位变化）；
4. 写 `state.flags`（选项 `flags`、数组或对象）；
5. 写 `state.firedEvents[id]`：`count / firstSlot / lastSlot / lastChoice / lastTerm / lastWeek`；
6. 追加 `state.eventHistory[]`（字段见下）；
7. 更新 `state.eventWeek`（`total / random / chain`，跨周清零）与 `state.pendingEvent = null`；
8. 返回 `{ ok, event, choice, choiceIndex, record, deltas, attrs, favorChanges, flags, result }` 给日志与界面。

`eventHistory` 单条记录：

```js
{
  id: 'ev_g1_military', title: '军训第一天', type: 'key',
  grade: 1, termIndex: 1, termLabel: '大一上', weekIndex: 1, slot: 'weekend',
  nodeId: 'd17', position: 15,
  choiceIndex: 0, choiceText: '咬牙站到最后',
  result: '你成了方阵里站得最直的那个，教官多看了你两眼。',
  effects: { fitness: 5, energy: -10, mood: -2 },
  requested: { fitness: 5, energy: -10, mood: -2 },
  clamped: {},
  favor: [],
  flags: [],
  forced: true, npc: null
}
```

界面可追踪入口：事件结果弹窗的 pills、最近动态里的 `【事件】…（周末补触发）` 条目、人物志里的好感条与档位、右栏「待处理的事件」提示。

### 2.7 界面（`index.html` / `stage4.css` / `gameUI.js`）

- **右栏人物卡**（`#s3-npc-card`）：标题「在这个地点遇到」+ 人数标签 +「人物志」按钮；卡片含头像、姓名、身份 · 档位、好感值、好感条、当前档位台词、「聊两句 / 刚聊过」按钮（禁用时 `title` 写冷却原因）。没遇到人时给出「去图书馆找林知夏、活动中心找苏晴…」的引导。
- **人物志弹窗**：11 位 NPC 的完整列表（角色、常驻/阶段人物、标签、介绍、好感条、`n / max`、档位、是否「在此地」）。
- **待处理事件**：`renderActs` 在 `pendingEvent` 存在时把活动区替换成「待处理的事件：xxx / 先做出选择，才能继续行动 / 去选择」。
- **事件弹窗**：事件类型徽章（关键 / 随机 / 后续）、NPC 徽章、补触发徽章、描述、选项列表（选项文案 + 收益/好感预览 + 禁用原因）。
- **事件结果弹窗**：你的选择、结果文案、属性/好感/flag pills、`继续`（毕业时为 `查看毕业结局`）。
- **日志**：新增 `kind: 'event'`（带 `is-event` 样式）与 `kind: 'npc'`（`is-npc` 样式）。

### 2.8 数值平衡（回归 5 策略 5 结局）

事件会额外给属性/社交，第一版接入时「摆烂」被抬到「均衡发展」、「均衡」被抬到「社牛本牛」；把事件选项的社交收益整体下调（社团招新、室友五排、借笔记、奶茶、大作业、社团换届、兼职纠纷、散场饭等）后，5 种策略重新打出 5 种不同结局，且 5 条主线关键事件在每条策略下都全部触发。

## 3. 文件清单

### 新增（4 个）

| 文件 | 说明 |
| --- | --- |
| `js/systems/npcSystem.js` | NPC 好感、在场、聊天冷却、分档、人物志数据（纯逻辑，不碰 DOM） |
| `js/systems/eventSystem.js` | 事件条件、概率、关键词调度、补触发、链式、随机池、防刷屏、结算 |
| `css/stage4.css` | 人物卡、好感条三档、事件徽章/选项/结果 pills、日志、人物志、响应式 |
| `docs/STAGE4.md` | 本文档 |

### 修改（既有文件）

| 文件 | 改动 |
| --- | --- |
| `js/config/npcs.js` | v2：8 位 → 11 位（7 位常驻）；新增 `favorTiers / interaction`；每位的 `schedule / dialogue / intro / relatedEvents` 重写 |
| `js/config/events.js` | v2：23 个 → 34 个事件（21 key / 11 random / 2 chain）；新增 `meta.defaults / meta.coreByGrade / chains`；选项 `require`、`favor`、去向 flags |
| `js/config/timeline.js` | `terms[].keyEventIds` 补齐学期 3 / 4 / 5 / 8 的关键事件 |
| `js/game/state.js` | `makeRuntime` 新增 `npcFavor / npcTalked / firedEvents / eventHistory / eventWeek / pendingEvent / pendingFinal` |
| `js/game/game.js` | `autoEvents` 开关、`makeEventContext`、`triggerEventForSlot`、`finishSlot` 接入事件与 `pendingFinal`、`resolveEvent`、`presentNpcs / allNpcs / talkTo`、挂起拦截 |
| `js/game/gameUI.js` | 人物卡、聊两句、人物志、事件弹窗/结果弹窗、待处理提示、锁定弹窗、`renderAll` 增加 NPC 渲染 |
| `index.html` | 阶段 4 标题/徽章/页脚、人物卡、`stage4.css`、`npcSystem.js / eventSystem.js` |
| `css/stage3.css` | 仅少量配合（无结构性改动） |
| `js/dev/validator.js` | 事件/NPC 校验扩展：`defaults`、`term` 学年一致、`weekRange`、`preEvents`、`chains`、`coreByGrade`、`favorTiers / interaction`、常驻核心角色等 |
| `js/dev/flowTests.js` | 新增 `runEventRules`、`runNpcFlow`；`setup` 初始化 NPC/事件；8 学期每策略追加事件与好感断言 |
| `tests/flow-test.cjs` | 加载 `npcSystem.js / eventSystem.js` |
| `test.html` | 阶段 4 文案、5 组用例、页脚统计 11 NPC / 34 事件 |
| `js/core/ns.js` | `meta` 升到 `version 0.5.0 · phase4` |
| `README.md` | 阶段 4 说明 |

## 4. 代码 / 配置

### 4.1 `npcs.js` 字段示例

```js
NLGG.data.npcs = {
  version: 2,
  favorTiers: { low: 0, mid: 40, high: 75 },
  interaction: { talkFavor: 2, talkMood: 1, talkCooldownSlots: 3 },
  list: [
    {
      id: 'npc_roommate', name: '许嘉', role: '室友', roleKey: 'roommate',
      gender: 'any', permanent: true, unlockGrade: 1,
      homeNodeId: 'd17', avatar: { glyph: '许', color: '#0f766e' },
      intro: '住你对面铺的室友，闹钟永远比你早响五分钟。',
      favor: { initial: 25, max: 100 },
      schedule: [{ days: 'any', slot: 'any', nodeId: '@dorm' }],
      dialogue: { low: '…', mid: '…', high: '…' },
      passive: '…', relatedEvents: ['ev_g1_roommate_night', 'ev_g1_borrow_notes', 'ev_chain_roommate_tea', 'ev_g4_farewell'],
      tags: ['室友', '常驻']
    },
    {
      id: 'npc_lin', name: '林知夏', role: '学霸同学', roleKey: 'study',
      gender: '女', permanent: true, unlockGrade: 1,
      homeNodeId: 'se_lib', favor: { initial: 15, max: 100 },
      schedule: [{ days: 'weekday', slot: 'morning', nodeId: 'se_lib' }, /* … */],
      /* … */
    }
    /* … 共 11 位 */
  ]
};
```

### 4.2 `events.js` 字段示例

```js
NLGG.data.events = {
  version: 2,
  meta: {
    defaults: {
      randomChance: 0.35, randomMaxTimes: 2, randomCooldownSlots: 32,
      chainMaxTimes: 1, chainCooldownSlots: 16,
      maxRandomPerWeek: 1, maxEventsPerSlot: 1
    },
    coreByGrade: { 1: [/* 依次是军训 点名 小测 招新 借笔记 早八迟到 想家 */], 2: [/* … */], 3: [/* … */], 4: [/* … */] },
    types: {
      key: { name: '关键事件', color: '#c2410c' },
      random: { name: '随机事件', color: '#2f6fed' },
      chain: { name: '后续事件', color: '#7c3aed' }
    }
  },
  list: [
    {
      id: 'ev_g1_military', title: '军训第一天', type: 'key',
      grade: 1, term: 1, weekRange: [1, 1], slots: ['morning', 'afternoon'],
      locationIds: ['nw_field', 'se_stadium'], once: true, chance: 1, weight: 100,
      desc: '九月的太阳还很毒……',
      choices: [
        { text: '咬牙站到最后', effects: { fitness: 5, energy: -10, mood: -2 }, result: '你成了方阵里站得最直的那个……' },
        { text: '悄悄把重心换到另一条腿', effects: { fitness: 2, energy: -5, mood: 2 }, result: '……' },
        { text: '装头晕去医务室', effects: { energy: 4, mood: 3, fitness: -3, social: -2 }, result: '……' }
      ],
      tags: ['大一', '军训']
    },
    {
      id: 'ev_g1_borrow_notes', title: '室友借笔记', type: 'random',
      grade: 1, term: 1, weekRange: [2, 4], slots: ['evening'], locationIds: ['@dorm'],
      npc: 'npc_roommate', once: true, chance: 0.45, weight: 9,
      desc: '……',
      choices: [
        { text: '整本借给他', effects: { social: 1, mood: 1 }, favor: { npc_roommate: 10 }, flags: ['notes_shared'], result: '……' },
        { text: '只拍两页重点给他', effects: { social: 1 }, favor: { npc_roommate: 4 }, flags: ['notes_shared'], result: '……' },
        { text: '说自己也还没整理', effects: { gpa: 0.01, mood: -1 }, favor: { npc_roommate: -5 }, result: '……' }
      ],
      tags: ['大一', '室友']
    },
    {
      id: 'ev_g2_cet4', title: '四六级报名', type: 'key',
      grade: 2, term: 3, weekRange: [2, 2], slots: ['afternoon'],
      locationIds: ['se_center', 'se_teach3'], npc: 'npc_chen', once: true, chance: 1, weight: 100,
      choices: [
        { text: '报辅导班，跟到底', require: { minAttrs: { money: 300 } }, effects: { money: -300, gpa: 0.03, cert: 1, energy: -6 }, favor: { npc_chen: 3 }, flags: ['cet4_prep'], result: '……' },
        /* … */
      ]
    }
  ],
  chains: [
    { from: 'ev_g1_borrow_notes', to: 'ev_chain_roommate_tea', note: '室友借笔记 → 室友请喝奶茶' },
    { from: 'ev_g2_contest_invite', to: 'ev_chain_contest_result', flag: 'contest_joined', note: '竞赛组队成功 → 竞赛结果' }
  ]
};
```

### 4.3 关键接口

**`NLGG.systems.npc`（`npcSystem.js`）**

| 方法 | 参数 | 返回 |
| --- | --- | --- |
| `init(npcs)` | 配置 | — |
| `list() / get(id)` | — | NPC 配置 |
| `ensure(state)` | 档案 | 补齐 `npcFavor / npcTalked` |
| `favorOf(state, id)` | — | 当前好感 |
| `tierOf(favor) / tierName(tier)` | — | `low / mid / high` 与中文名 |
| `addFavor(state, id, delta)` | 增量 | `{ id, name, role, delta, requested, before, after, tierBefore, tierAfter, tierChanged }` |
| `addFavorMap(state, map)` | `{ npcId: delta }` | 变化数组 |
| `isPresent(npc, state, ctx)` | 上下文 | 是否在场 |
| `lineFor(npc, state, favor, ctx)` | — | 当前档位台词 |
| `presentAt(state, ctx)` | — | `[{ npc, favor, tier, tierName, line, canTalk, talkReason, lastTalk }]` |
| `talk(state, id, ctx)` | — | `{ ok, npc, line, favor, delta, favorBefore, favorAfter, tier, tierBefore, tierChanged, moodDelta }` 或 `{ ok:false, reason }` |
| `all(state, ctx)` | — | 人物志列表（含 `present`） |
| `summary(state)` | — | `{ total, permanent, met, high, mid }` |

**`NLGG.systems.event`（`eventSystem.js`）**

| 方法 | 说明 |
| --- | --- |
| `init(events)` | 读配置，合并 `meta.defaults` |
| `list() / get(id) / types() / defaults()` | 基础访问 |
| `ensureState(state)` | 补齐 `firedEvents / eventHistory / eventWeek / pendingEvent` |
| `firedInfo(state, id) / firedCount(state, id) / hasFired(state, id)` | 触发记录查询 |
| `maxTimesOf(ev) / cooldownOf(ev) / chanceOf(ev)` | 有效上限 / 冷却 / 概率（含默认值） |
| `matches(ev, ctx, state, opts)` | 纯条件匹配，`opts.ignorePlace` 忽略时段/地点 |
| `canFire(ev, ctx, state, opts)` | → `{ ok, reason }`，含次数与冷却 |
| `chancePass(ev, state, ctx)` | 确定性概率 |
| `keyEventsFor(ctx, state) / randomPool(ctx, state) / candidates(ctx, state)` | 候选集 |
| `randomCountThisWeek(state, ctx) / rollRandom(ctx, state)` | 每周随机计数 / 抽签 |
| `trigger(state, ctx)` | → `{ event, forced, kind } \| null` |
| `choiceReason(choice, state, ctx) / choiceAvailable(...) / firstAvailableChoice(eventId, state, ctx)` | 选项门槛 |
| `previewChoice(eventId, index)` | 选项预览 |
| `resolve(eventId, index, state, ctx)` | 落账，返回 `{ ok, event, choice, choiceIndex, record, deltas, attrs, favorChanges, flags, result }` |
| `resolvePending(state, index)` | 按 `state.pendingEvent` 结算 |
| `history(state) / stats(state)` | 历史与统计 |

**`NLGG.game.engine` 新增**

| 方法 | 说明 |
| --- | --- |
| `setAutoEvents(flag) / isAutoEvents()` | 切换自动/手动事件模式 |
| `pendingEvent()` | 当前挂起事件 |
| `resolveEvent(index)` | 落账选择；若 `pendingFinal` 则补做毕业结算，返回 `{ reports, ended, ending, ... }` |
| `presentNpcs()` | 当前地点 NPC（带聊天冷却） |
| `allNpcs()` | 人物志数据 |
| `talkTo(npcId)` | 聊两句，写日志与好感 |

`act / wait / moveTo` 在挂起时返回 `{ ok:false, reasons:['有待处理的事件，请先做出选择'], pendingEvent }`；`context()` 增加 `kind / gender / position / lateCount / npcFavor`。

### 4.4 一次「军训第一天」的数据流（手动模式）

```
玩家在宿舍连续点「跳过本时段」到第 1 周周末
  → engine.wait() → finishSlot()
  → makeEventContext：{ grade:1, termIndex:1, weekIndex:1, slot:'weekend', position:15,
                        nodeId:'d17', dormNodeId:'d17', futureSlotsInWeek:0, attrs, flags, ... }
  → EventSystem.trigger()
      keyEventsFor() 取学期 1 的 keyEventIds → ev_g1_military 严格条件不中（地点/时段），
      ignorePlace 可中（周 1、大一上、未触发）→ dueBase.length(1) ≥ futureSlotsInWeek+1(1) → 补触发 forced:true
  → state.pendingEvent = { eventId:'ev_g1_military', ctx, triggeredAt:15, forced:true }
  → finishSlot 继续做周结、写报告；因本周未到期末，正常 t.next() 到第 2 周周一上午
界面：
  → 弹窗（锁定）：关键事件 + 周末补触发徽章 + 3 个选项（含收益预览）
  → 玩家点「咬牙站到最后」→ engine.resolveEvent(0)
      EventSystem.resolve → applyDeltas(体质+5 精力-10 心情-2) → firedEvents/eventHistory/eventWeek
      → 清 pendingEvent → 写【事件】日志
  → 结果弹窗：选择 / 文案 / 3 个 pills → 「继续」关闭
  → 玩家继续行动，时间从第 2 周周一上午开始
```

### 4.5 测试结果（`node tests/flow-test.cjs`，全部 PASS）

| 用例 | 检查条数 | 关键结果 |
| --- | --- | --- |
| 1 天流程 | 19 | 出生 17# → 三教上课（早八未迟到 16%）→ 食堂 → 夜跑 → 日结 → 次日；门禁/上下限正常 |
| 1 学期流程 | 16 | 大一上 4 周：gpa 2.25 → 2.522，money 1500 → 2550；20 日结 / 4 周结 / 1 学期结算 |
| 8 学期流程（5 策略） | 41 | 5 种策略 5 种结局；事件记录 30 / 27 / 26 / 29 / 24 条；主线关键事件 20 / 20 / 19 / 19 / 20 个；NPC 好感 6~7 位变化；无挂起、无跨学年/跨学期/跨周、无超次数、无随机刷屏 |
| 事件触发规则 | 30 | 条件过滤（年级/学期/周/时段/地点/属性/迟到/好感）、概率边界与复现、选项结算、历史追踪、前置事件、次数上限、冷却、每周随机上限、手动挂起与阻断、选择后恢复推进 |
| NPC 与好感 | 16 | 11 位 / 7 常驻 / 核心 3 人、初始好感、在场判定、聊天 +2、3 槽冷却、分档升级、上限 100、下限 0、解锁年级、人物志 |

8 学期自动对局结果（seed 2026，计软男，事件自动选第一个可用项）：

| 策略 | 结局 | 绩点 | 心情 | 金钱 | 社交 | 体质 | 考研/就业/证书 | 事件记录 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 学霸 | 学术新星 | 3.892 | 23 | ¥7813 | 30 | 0 | 100 / 30 / 7 | 30 |
| 社牛 | 社牛本牛 | 3.377 | 100 | ¥4845 | 100 | 100 | 10 / 30 / 5 | 27 |
| 打工 | 大厂打工人 | 1.126 | 58 | ¥23052 | 97.4 | 0 | 10 / 100 / 39 | 26 |
| 摆烂 | 摆烂之王 | 0 | 94 | ¥10235 | 27 | 0 | 10 / 30 / 3 | 29 |
| 均衡 | 均衡发展 | 3.485 | 85 | ¥7997 | 80 | 94 | 10 / 30 / 5 | 24 |

校验器（`NLGG.dev.validator.run()`）：

```text
ok: true   errors: 0   warnings: 2（中医学 / 建筑学五年制，属预期）
colleges=15 majors=52 dorms=25 mapNodes=46 mapEdges=77 activities=29
events=34  key={1:4,2:6,3:4,4:7} random={1:6,2:2,3:3,4:0} chain={1:1,2:1} chains=2
npcs=11 permanentNpcs=7 npcRoles=roommate,study,club,counselor,boss,sport,canteen
terms=8 weeks=28 timeSlots=448
```

## 5. 验收标准

### 5.1 自动化实测（已全部通过）

| 验收点 | 验证方式 | 结果 |
| --- | --- | --- |
| 三项核心常驻 NPC 存在且带好感 | `runNpcFlow`：`roommate / study / club` 角色 + 初始 25 / 15 / 10 | 通过 |
| 好感规则（聊天、冷却、分档、上下限） | `runNpcFlow`：+2、3 槽冷却、44 → 熟络、100 封顶、0 归零 | 通过 |
| 事件条件过滤 | `runEventRules`：年级 / 学期 / 周 / 时段 / 地点 / 属性 / 迟到 / 好感逐项反向用例 | 通过 |
| 概率可复现 | `runEventRules`：`chance 0 / 1` 边界；同种子同槽结果一致 | 通过 |
| 前置事件 / 链式 | 借笔记 → 奶茶（+10、+8 好感）；新档案不满足；竞赛组队 + `contest_joined` → 竞赛结果 | 通过 |
| 防刷屏 / 不无限触发 | 借笔记第二次被拒；点名触发 2 次后永久拦截；冷却拦截；本周随机达上限 `trigger` 返回 null | 通过 |
| 跨学年不混乱 | 5 策略 4 年 `eventHistory` 逐条断言 `grade` 与 `termIndex` 匹配、`weekIndex` 不越界 | 通过 |
| 主线关键事件不漏 | 5 策略各检查 18 个 `mustKeys`，实际触发 19~20 个 | 通过 |
| 手动挂起不卡死 | 挂起时 `act / wait / moveTo` 被拦；选完时间推进到周二下午 | 通过 |
| 最后一槽挂起补毕业结算 | 临时注入只在「大四下第 3 周周末」触发的关键事件：`wait()` 后 `pendingFinal=true`、未提前结算；非法索引被拒；`resolveEvent(0)` 后 `ended=true`、`reports` 含 `final`、`timeIndex=448`、日志首条为「毕业结算」 | 通过 |
| 手动模式全流程 | 全「跳过」策略 477 步（448 槽 + 29 次选择）：29 个挂起事件全部选完，正常毕业为「摆烂之王」，无残留 `pendingEvent` | 通过 |
| 浏览器主界面 | Playwright（Chromium 1440×960）：人物卡许嘉好感 25 → 聊两句 27 → 按钮禁用 → toast → 日志；人物志 11 人；推进到周末弹出「军训第一天」+ 周末补触发徽章；遮罩/Esc 关不掉；选完结果弹窗 3 个 pills；继续后第 2 周周一；事件写入日志；无 JS 错误 | 35 / 35 通过 |
| 浏览器响应式 | 1440 / 1180 / 900 / 430 宽均无横向溢出；demo 档案 `comm_male` 22# 正常加载 | 通过 |
| 测试页与存档页 | `test.html` 5 张卡片全 PASS、页脚 `11 位 NPC / 34 个事件`、0 错误 / 2 提示；`assign.html / map.html / dev.html` 无 JS 错误 | 14 / 14 通过 |

### 5.2 需要你手动确认

1. 双击 `index.html`，在 17# 宿舍看到许嘉的卡片，点「聊两句」看 toast 与按钮变化，点「人物志」翻一遍 11 位 NPC。
2. 连续点「跳过本时段」到第 1 周周末，确认「军训第一天」弹窗带「周末补触发」徽章，选项卡片上的收益预览与禁用原因显示正常，弹窗关不掉。
3. 选一项后确认结果弹窗、属性/好感 pills、日志 `【事件】…` 与「继续」都正常。
4. 走到图书馆 / 活动中心 / 东南食堂，确认遇到林知夏 / 苏晴 / 马大姐并能聊天。
5. 打开 `test.html`，确认 5 张卡片全部 PASS，页脚统计为 11 位 NPC / 34 个事件。
6. 手机或窄窗口（≤ 430px）下确认人物卡与活动卡可读、无横向滚动。

## 6. 下一步（阶段 5 建议）

1. **正式存档**：`SaveSystem` 落地 `localStorage` 多槽存读档，存档结构包含 `state` 全字段（含 `npcFavor / firedEvents / eventHistory / pendingEvent`），读档后 `ensureStats` 校验并修复挂起事件。
2. **换宿舍 / 回迁**：把 `ev_g2_move_campus` 的结果真正写进 `state.dormId / spawnNode`，并让 `@dorm` 的 NPC 与事件、通勤时间、早八概率跟着变。
3. **学年节点过渡页**：大一/大二/大三/大四切换时整屏过渡，列出本年关键事件与解锁。
4. **事件表现**：事件插画 / NPC 立绘 / 打字机文案、结局图鉴与成就。
5. **更多内容**：每学年再加 2~3 个随机事件与 NPC 专属支线（如林知夏的保研线、苏晴的社团线、罗老板的兼职线），并按 `coreByGrade` 的 `topic` 补全覆盖。

---

**阶段 4 结论**：条件满足才触发（配置校验 + 30 条规则用例 + 浏览器实测）、跨学年不混乱（白名单调度 + 历史逐条断言）、结果可追踪（`firedEvents / eventHistory / eventWeek` + 日志 + 弹窗）、不卡死（挂起锁 + 锁定弹窗 + 补触发 + `pendingFinal` 兜底），四项验收全部通过；`node tests/flow-test.cjs` 5 组 122 条断言 PASS，校验器 0 错误。
