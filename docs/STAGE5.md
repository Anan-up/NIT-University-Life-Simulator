# 阶段 5：毕业去向、结局、存档与网页 UI

> 项目：《南理工四年：大学生活模拟器》（纯前端 · 经典 `<script>` · 双击 `index.html` 可运行）
> 阶段范围：HUD 扩展 / 地点活动面板 / 事件弹窗 / 周结与学期结算面板 / 大三去向分流 / 大四结局判定 / localStorage 存档读档与重开 / 桌面浏览器适配
> 阶段验收：**能存档读档，8 学期流程可跑完，结局可复现**

---

## 1. 理解确认

阶段 5 把前四个阶段的「数据与引擎」收拢成一个可玩、可停、可继续的完整网页游戏：

| 目标 | 落地方式 |
| --- | --- |
| 页面 HUD：学年 / 学期 / 周 / 时段、当前校区、属性、去向进度 | 时间条新增「当前校区」「毕业去向」两个 chip；档案卡新增「毕业去向」与自动存档提示；属性区改为 6 项基础 + 7 项四年进度（新增创业），当前去向对应格高亮 |
| 地点活动面板 | 沿用右栏「这里能做什么」：每个活动显示类别、消耗、收益、可执行 / 不可执行原因；新增 `act_startup` 创业 / 自由尝试 |
| 事件弹窗 | 沿用阶段 4 弹窗：事件徽章、选项收益预览、锁定、结果落账；去向 flag 在结果里显示为「去向 · 考研」 |
| 周结算 / 学期结算面板 | 最近动态卡新增「结算面板」入口：弹窗列出最近 16 条日结 / 周结 / 学期结算 / 毕业结算报告；学期末仍有学期结算弹窗 |
| 大三去向分流：考研 / 就业 / 考公 / 创业·自由 | 大三上第 1 周关键事件 `ev_g3_branch`「毕业去向分流」5 个选项 → 写 `plan_*` flag → 同步 `state.plan`；`timeline.plans` 统一描述 5 个去向 |
| 大四按四年总属性与去向进度判定结局 | `timeline.endings` 10 条（新增「创业 / 自由人」），`evaluateEndings` 支持 `{ plan }` 条件；`settleFinal` 用 `state.plan` + 13 项属性判定 |
| localStorage 存档 / 读档 / 重开 | `SaveSystem` 正式启用：`nlgg_v2_slot_*`，version 2，4 个槽位（auto + slot1~3）；每次行动自动存档；`?fresh=1` 跳过自动读档；`#demo` 演示模式不写自动档；重开同档案 |
| UI 不遮挡地图交互，适配桌面浏览器 | 所有新增元素都在文档流内或弹窗内；三栏网格不变（`292px / minmax(0,1fr) / 374px`）；1440 / 1180 / 900 / 430 无横向溢出；地图中心点始终命中画布 |

---

## 2. 方案

### 2.1 网页 UI 线框（1440 宽）

**主界面（三栏 · 地图居中）**

```
┌───────────────────────────────────────────────────────────────────────────────────────────────┐
│ 南 南理工四年：大学生活模拟器        [存档 / 读档] [重开] [新生报到] [流程测试] [数据自检]      │
│    南阳理工学院 · 2D 校园生活模拟 · [阶段 5：毕业去向 · 结局 · 存档 · 网页 UI]                │
├───────────────────────────────────────────────────────────────────────────────────────────────┤
│ 大一上        本学期 适应与新鲜 · 本周 报到与军训 [军训]        学年节点  大一 · 适应期        │
│ 第1周 · 周一 · 上午  08:00     ▓▓░░░░░░░░░░░░░░░░░░  0 / 448 槽  军训、早八、社团招新……        │
│ [东南校区] [去向 · 未分流]          （← 阶段5 HUD chip，文档流内）                             │
├─────────────────────┬───────────────────────────────────────────┬───────────────────────────────┤
│ 我的档案     [默认] │ 校园地图 · 点击地点移动  [图例]            │ 在这个地点遇到        1 人 人物志│
│ 男 计算机科学与技术 │ 当前位置：17号学生公寓 · 东南校区 ……      │ 许 许嘉 室友·陌生  好感25 聊两句│
│ 宿舍 17# · 东南校区 │ ┌────────── 三校区画布（46 节点）───────┐ │                               │
│ 所在校区 东南校区   │ │ 西北校区 │ 东南校区 │ 东校区（虚线）   │ │ 这里能做什么      [东南校区]  │
│ 毕业去向 未分流     │ │  + 77 条带 cost 道路 + 红点路线         │ │ 17号学生公寓 宿舍·开放……      │
│ 四年进度 0 个行动   │ └────────────────────────────────────────┘ │ ┌ 懒觉休息 生活 [可执行] 执行 ┐│
│ [重新报到][回到宿舍]│ 当前位置：… ｜ 本时段已走 0 分钟           │ ├ 宿舍复习 学习 [时段不符] 不可做┤│
│ 自动存档：尚未触发  │ [下拉选择地点 ▾] [前往] [清空]             │ ├ 创业/自由尝试 [可执行] …    ┤│
│                     │                                           │ └ ……                          ┘│
│ 属性      [上限生效]│ 最近动态                          8 条 结算面板│ [跳过本时段]（占 1 个时段）   │
│ 绩点 ▓▓▓░ 2.25      │ 大一下 第1周 周一 …                       │                               │
│ 精力 ▓▓▓░ 75        │ 【事件】毕业去向分流：考研——…              │                               │
│ 心情 / 金钱 / 社交  │ 【日结】夜晚睡够：精力 +10…                │                               │
│ 体质                │                                           │                               │
│ 四年进度（7 项 · 2 列）                                                        │
│ 证书 0 │ 实习 0  考研 0 │ 就业 0  考公 0 │ 创业 0  毕设 0   ← 当前去向格 .is-plan 高亮     │
└─────────────────────┴───────────────────────────────────────────┴───────────────────────────────┘
```

**弹窗线框**（共用 `#s3-modal` / `.s3-modal-box`，最大宽 580px，`max-height: 88vh` 内滚动，不覆盖地图以外的常驻区域）

```
① 存档 / 读档                         ② 重开确认                    ③ 结算面板
┌──────────────────────────────┐    ┌──────────────────────┐    ┌──────────────────────────────┐
│ 存档 / 读档 · localStorage   │    │ 重新开始             │    │ 结算面板 · 最近 8 条         │
│ 进度存档                     │    │ 重开四年？           │    │ 周结 / 学期结算 / 毕业结算   │
│ ┌ 提示（localStorage 可用）─┐│    │ 同一份档案：计软·计科│    │ ┌ [周结算] 第1周·周末结算 ──┐│
│ │ 当前进度：学院·专业·学期  ││    │ · 男生 · seed 2026   │    │ │ · 本周完成 0 个行动 …      ││
│ └───────────────────────────┘│    │ ┌ 影响说明 3 条 ────┐│    │ │ · 周末休整：精力 +15 …     ││
│ ┌AUTO 自动存档 ─ 摘要 2 行 ─┐│    │ └───────────────────┘│    │ │ [心情+4][¥+300][绩点-0.04] ││
│ │                    [读取] ││    │ [再想想] [确认重开]  │    │ └────────────────────────────┘│
│ └───────────────────────────┘│    └──────────────────────┘    │ ┌ [学期结算] 大一上·学期结算┐│
│ ┌SLOT 1 存档1 ─ 空档位 ────┐│                                  │ │ ……（.is-term 橙底）        ││
│ │              [保存到此]   ││   ④ 事件弹窗（锁定）            │ └────────────────────────────┘│
│ └───────────────────────────┘│    ┌──────────────────────┐    │ ┌ [毕业结算] 毕业结算 ─────┐│
│ ┌SLOT 2 存档2 ─ 摘要 ──────┐│    │ 事件 · 大三上·第1周  │    │ │ ……（.is-final 绿底）      ││
│ │      [读取][覆盖][删除]  ││    │ 毕业去向分流         │    │ └────────────────────────────┘│
│ └───────────────────────────┘│    │ [关键事件][陈老师]   │    │                              │
│ ┌SLOT 3 存档3 ─ 空档位 ────┐│    │ 描述……               │    │                              │
│ │              [保存到此]   ││    │ ┌ 考研  gpa+0.04 ─┐ │    │                              │
│ └───────────────────────────┘│    │ ├ 就业  social+3  ┤ │    │                              │
│ [前往新生报到]        [关闭] │    │ ├ 考公/考编 ……    ┤ │    │                              │
└──────────────────────────────┘    │ ├ 创业/自由职业   ┤ │    │                              │
                                    │ └ 先不定 ……       ┘ │    │                              │
                                    │ （不选完不可关闭）   │    │                              │
                                    └──────────────────────┘    └──────────────────────────────┘

⑤ 毕业结局
┌────────────────────────────────────────┐
│ 毕业结算 · 四年结局                    │
│ 摆烂之王（tone 配色）                  │
│ 描述……                                 │
│ 毕业去向：考研 [考研进度 10] [毕设进度 7]  ← 阶段5 新增去向行    │
│ 「毕业照上你笑得很松弛……」             │
│ · 四年共完成 448 个行动 …              │
│ · 毕业设计进度 7（< 60）…              │
│ · 结局判定：摆烂之王 —— …              │
│ [绩点][精力][心情][金钱][社交][体质]    │
│ [考研][就业][考公][创业][证书][毕设]    │
│ [再来四年（重新报到）]      [继续看看]  │
└────────────────────────────────────────┘
```

**状态与遮挡约定**

- 新增 UI 全部在三栏的卡片内部（`.s5-chips`、`.s5-save-hint`、`#btn-settle`、`#btn-save`、`#btn-restart`）或 `#s3-modal` 弹窗里；没有新增 `position: fixed/absolute` 覆盖层。
- 地图仍是中栏唯一画布，`#map` 中心点 `document.elementFromPoint` 命中 `CANVAS`（浏览器验收 A7）。
- 窄屏（≤ 900 / ≤ 620）已有阶段 3 断点接管；存档行在 ≤ 620 改为单列（`stage5.css` 的 `@media`）。

### 2.2 去向前提：5 个去向（`js/config/timeline.js` → `plans`）

| id | 标签 | flag | 进度属性 | 颜色 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `kaoyan` | 考研 | `plan_kaoyan` | `kaoyan` | `#b45309` | 图书馆占座、真题刷三遍，十二月进考场 |
| `job` | 就业 | `plan_job` | `job` | `#1d4ed8` | 改简历、投岗位、跑面试，毕业前拿 offer |
| `civil` | 考公 | `plan_civil` | `civil` | `#0f766e` | 行测申论、岗位表、笔试面试 |
| `startup` | 创业 / 自由 | `plan_startup` | `startup` | `#7c3aed` | 不投简历也不进考场，自己给自己发工牌 |
| `undecided` | 暂未确定 | `plan_undecided` | —（无对应进度） | `#64748b` | 先走一步看一步，答案留给大四 |

`state.plan` 是唯一去向字段：`EventSystem.resolve` 写完 flag 后调用 `syncPlan(state)`（遍历 `plans[].flag` 匹配）；`ensureStats` 每次补字段时也会同步一次；`settleFinal` 在 `state.plan` 为空时用 `SettlementSystem.planFromFlags(state.flags)` 兜底。

### 2.3 大三上分流事件（`ev_g3_branch`「毕业去向分流」）

- 触发：大三上（term 5）第 1 周 · 晚上 · 自己宿舍 / 东南图书馆 · 陈老师在场 · 必触发（`once`、`chance 1`、`weight 100`），没去也会在周末补触发。
- 5 个选项（顺序固定，自动模式默认选第一个可选项）：

| 选项 | 即时效果 | 写入 flag | 结果文案（节选） |
| --- | --- | --- | --- |
| 考研 | 绩点 +0.04 · 精力 -8 · 心情 -2 | `plan_kaoyan` | 你买了全套参考资料，在书桌角贴了一张倒计时。 |
| 就业 | 社交 +3 · 精力 -5 | `plan_job` | 你打开招聘网站，第一次认真写简历。 |
| 考公 / 考编 | 绩点 +0.02 · 精力 -6 | `plan_civil` | 你下载了岗位表，行测的常识题让你怀疑人生。 |
| 创业 / 自由职业 | 创业 +6 · 社交 +2 · 精力 -4 · 心情 +1 | `plan_startup` | 你在「其他」一栏写下「创业 / 自由职业」。 |
| 先不定，走一步看一步 | 心情 +2 | `plan_undecided` | 表格上你留了空白。有些事，拖着拖着就来不及了。 |

结果弹窗里 `plan_*` 的 flag pill 会显示成「去向 · 考研」而不是「标记 plan_kaoyan」（`flagLabel()`）。

### 2.4 新增属性 `startup` 与活动 `act_startup`

- 属性：`NLGG.ATTR_KEYS` 加入 `startup`（放在 `civil` 与 `thesis` 之间），`ATTR_LABELS.startup = '创业'`；`colleges.baseAttributes.startup = 0`；`settlement.DEFAULT_BOUNDS.startup = { min: 0, max: 100 }`。属性总数 12 → **13**；界面的「四年进度」由 6 项变 **7 项**（证书 / 实习 / 考研 / 就业 / 考公 / 创业 / 毕设）。
- 解锁：`timeline.meta.unlockNames.startup = '创业 / 自由'`；学期 5 `unlock` 加入 `startup`，学期 6 继续保留。
- 活动（`activities.list` 29 → **30**）：

```js
{ id: 'act_startup', name: '创业 / 自由尝试', category: 'parttime', icon: '创',
  locationIds: ['se_center', 'se_gate', 'se_lab'],
  slots: ['afternoon', 'evening', 'weekend'], grades: [3, 4], terms: [5, 8],
  cost: { energy: 16, money: 20, time: 1 },
  effects: { startup: 4, social: 1, mood: 1, gpa: -0.008 },
  require: { unlock: 'startup' }, weight: 5, repeatable: true,
  desc: '去事务大厅问注册流程，到南门摆摊试水，或者接点私活攒作品集。没人为你兜底，但每一步都算数。',
  tags: ['创业', '自由', '发展'] }
```

### 2.5 结局表（`timeline.endings` · 10 条）

`evaluateEndings(endings, attrs, { flags, plan })` 按 `priority` 从高到低逐条判，`when` 全部满足才命中（空 `when` 兜底）。条件支持 `{ attr, op, value }`、`{ flag }`、`{ plan }`。

| 优先级 | id | 名称 | 条件（全部满足） |
| --- | --- | --- | --- |
| 95 | `end_slacker` | 摆烂之王 | 绩点 < 1.9 且 体质 < 45 且 社交 < 35 |
| 92 | `end_kaoyan_top` | 学术新星 | 考研 ≥ 70 且 绩点 ≥ 3.2 |
| 88 | `end_kaoyan` | 考研上岸 | 考研 ≥ 50 |
| 86 | `end_social` | 社牛本牛 | 社交 ≥ 82 且 心情 ≥ 62 |
| **85** | **`end_startup`** | **创业 / 自由人** | **去向 = startup 且 创业 ≥ 40** |
| 84 | `end_civil` | 上岸体制 | 考公 ≥ 55 |
| 83 | `end_hustler` | 折腾王 | 证书 ≥ 55 且 金钱 ≥ 6000 |
| 82 | `end_bigtech` | 大厂打工人 | 就业 ≥ 60 且 证书 ≥ 30 |
| 78 | `end_job` | 稳稳就业 | 就业 ≥ 40 |
| 10 | `end_balanced` | 均衡发展 | （兜底，无 `when`） |

结局「可复现」的三层验证：① 存档中途续玩 vs 一次性打完，结局与属性完全一致；② 同种子同策略重打，结局一致；③ 结局表 10 条逐条构造属性可达（`flowTests` 的 `buildFor(when)`）。

### 2.6 存档系统（`js/systems/saveSystem.js` · v2）

- 键：`nlgg_v2_slot_<slotId>`；槽位 `auto / slot1 / slot2 / slot3`。
- 记录：`{ version: 2, savedAt: ISO 时间, meta: {...}, state: {...} }`；`meta` 用于列表展示（学院专业、学期、周、时段、进度、绩点、金钱、去向标签、结局）。
- `localStorage` 不可用（隐私模式）时自动降级为内存兜底（本次会话有效），`save()` 返回 `persisted: false`，界面提示。
- 迁移 `migrate(record)`：`version < 2` 时补 `state.plan`（按 `flags` + `plans` 反推）、确保 `flags` 是数组；`load()` 在迁移后校验 `state` 存在，缺 state 返回「存档损坏」。
- 引擎接口（`js/game/game.js`）：

| 接口 | 作用 | 返回 |
| --- | --- | --- |
| `engine.save(slotId)` | 把当前 `state` 与 `saveMeta()` 写入槽位 | `{ ok, key, bytes, savedAt, persisted }` |
| `engine.load(slotId)` | 读档 → `init(state)`（保留 `autoEvents` 模式）→ `NLGG.game.state.set(state)` | `{ ok, state, meta, savedAt, version, ended, ending, pendingEvent }` |
| `engine.saveMeta()` | 当前进度摘要（供存档列表） | `{ collegeName, majorName, termLabel, slotText, progress, gpa, money, plan, planLabel, ended, endingName … }` |
| `engine.restart(opts)` | 同 `start(opts)`，语义化的「重开」 | `{ ok, state, result }` |

- 界面规则（`gameUI.js`）：
  - 启动：无 URL 档案 / 无 `#demo` 时**优先读自动存档**；`?fresh=1`（query 或 hash 均可）跳过自动读档、使用默认档案；`#demo=<样例>` 走测试样例、不读也不写自动存档。
  - 自动存档 `autosave()`：事件选择、聊两句、执行活动、跳过时段、移动到达、重开确认后各写一次 `auto` 槽；`#demo` 模式下跳过。
  - 读档：关闭弹窗 → 重置地图（`setPlayerNode` / `clearRoute` / `setHighlight`）→ `renderAll()` → 若存档已毕业则弹出结局弹窗，若有挂起事件则重新打开事件弹窗。
  - 删除手动档：第一次点击按钮变「确认删除？」，第二次才真删；自动档不提供删除。

### 2.7 `gameUI.js` 新增 / 改动函数

| 函数 | 作用 |
| --- | --- |
| `planOf(id)` / `flagLabel(flag)` | 去向配置查找 / flag 可读文本 |
| `fmtSavedAt(iso)` | ISO → 「7月5日 14:20」 |
| `updateHudChips()` | 时间条「当前校区」「去向 · xx」两个 chip（含 `data-plan` 配色、毕业态） |
| `updateSaveHint(text?)` | 档案卡下方自动存档提示（已读取 / 新档 / 演示模式 / 最近写入时间） |
| `autosave()` | 写 `auto` 槽并刷新提示 |
| `renderAttrs()` | 四年进度 7 项 + 当前去向格 `.is-plan` |
| `showSaveModal()` / `saveRowHtml()` / `doSave()` / `doLoad()` / `doDeleteSave()` | 存档 / 读档弹窗与操作 |
| `showRestartConfirm()` | 重开确认弹窗（同档案 `college / major / gender / seed / mode`） |
| `applyLoadedState(res, label)` | 读档 / 重开后统一对齐界面与地图 |
| `showSettlePanel()` / `reportHtml(rep)` | 结算面板（最近 16 条日 / 周 / 学期 / 毕业报告） |
| `showEndingModal()` | 结局弹窗新增去向行（去向 + 去向进度 chip + 毕设进度 chip）与 12 项统计网格 |
| `showEventResult()` | flag pill 用 `flagLabel()`，去向显示「去向 · 考研」 |

---

## 3. 文件清单

### 新增（2 个）

| 文件 | 内容 |
| --- | --- |
| `css/stage5.css` | HUD chips（校区 / 去向 5 色）、存档提示、当前去向进度格高亮、结算面板（报告卡 / 徽章 / deltas pill / 空态）、存档 / 读档弹窗（四槽行、操作按钮、存储提示）、结局去向行、≤620px 响应式 |
| `docs/STAGE5.md` | 本文档（UI 线框 / 方案 / 文件清单 / 接口 / 数据流 / 测试 / 验收 / 下一步） |

### 修改（既有文件）

| 文件 | 改动 |
| --- | --- |
| `js/core/ns.js` | `meta.version 0.6.0 / phase phase5`；`ATTR_KEYS` 加 `startup`；`ATTR_LABELS.startup = '创业'` |
| `js/config/colleges.js` | `baseAttributes.startup = 0`；`attributeBounds.startup = { min: 0, max: 100 }` |
| `js/config/timeline.js` | `unlockNames.startup`；学期 5/6 `unlock` 加 `startup`；大三 `gradeNodes` 描述加「创业」；新增 `plans`（5 个）；`endings` 加 `end_startup`（共 10 条） |
| `js/config/activities.js` | 新增 `act_startup`「创业 / 自由尝试」（活动 29 → 30） |
| `js/config/events.js` | `coreByGrade[3]` 主题「考研 / 就业分流」→「毕业去向分流」；`ev_g3_branch` 标题 / 描述改为去向分流，新增「创业 / 自由职业」选项（5 选项） |
| `js/systems/settlementSystem.js` | `DEFAULT_BOUNDS.startup`；新增并导出 `planFromFlags(flags)`；`settleFinal` 用 `state.plan || planFromFlags` 并写入 `state.plan` |
| `js/systems/eventSystem.js` | 新增 `syncPlan(state)`；`resolve()` 写完 flags 后同步 `state.plan` |
| `js/systems/saveSystem.js` | `prefix = 'nlgg_v2_slot_'`、`version = 2`；`load` 校验缺 `state` 报错；`migrate` v1→v2 补 `state.plan` / `flags` |
| `js/game/state.js` | 运行档案新增 `plan: null` |
| `js/game/game.js` | `ensureStats` 补 `plan` 并 `syncPlan`；`addReport` 上限 8 → 16；`context()` 加 `plan`；`status()` 加 `plan / campusName`；新增 `restart / saveMeta / save / load` |
| `js/game/gameUI.js` | HUD chips、去向卡、自动读档 / 自动存档、存档弹窗、重开确认、结算面板、结局去向行、7 项进度与 `is-plan` 高亮、`renderAttrs` 修复 |
| `index.html` | 阶段 5 标题 / badge / 页脚；引入 `stage5.css` 与 `saveSystem.js`；顶栏「存档 / 读档」「重开」；时间条 HUD chips；档案卡「毕业去向」与 `#save-hint`；最近动态「结算面板」按钮 |
| `test.html` | 阶段 5 文案与页脚；引入 `saveSystem.js`；自检信息加「5 个去向 / 30 个活动」 |
| `js/dev/validator.js` | 阶段 5 校验：`plans` ≥ 5、id / label / flag 不重复、`progress` 属性合法、结局 `plan` 引用存在且至少一条、`ev_g3_branch` 覆盖全部去向 flag；`summary.plans / planFlags` |
| `js/dev/flowTests.js` | 新增第 6 组 `runStage5Flow`（22 条检查）；`runEightTerms` 每策略追加去向断言（5 条） |
| `tests/flow-test.cjs` | 引入 `js/systems/saveSystem.js` |
| `README.md` | 更新为阶段 5：能玩什么、去向 / 结局 / 存档规则、目录、测试结果、验收对照 |
| `css/stage5.css`（新建）见上 | — |

> 配置 / 系统 / 测试层在上一轮已完成并保持通过；本轮补齐 `gameUI.js` 与浏览器验收，UI 线框与文件清单在此统一列出。

---

## 4. 代码 / 配置

### 4.1 `timeline.plans`（新增配置）

```js
plans: [
  { id: 'kaoyan', label: '考研', flag: 'plan_kaoyan', color: '#b45309', progress: 'kaoyan',
    desc: '图书馆占座、真题刷三遍，十二月进考场。' },
  { id: 'job', label: '就业', flag: 'plan_job', color: '#1d4ed8', progress: 'job',
    desc: '改简历、投岗位、跑面试，毕业前拿到 offer。' },
  { id: 'civil', label: '考公', flag: 'plan_civil', color: '#0f766e', progress: 'civil',
    desc: '行测申论、岗位表、笔试面试，一步一步来。' },
  { id: 'startup', label: '创业 / 自由', flag: 'plan_startup', color: '#7c3aed', progress: 'startup',
    desc: '不投简历也不进考场，自己给自己发工牌。' },
  { id: 'undecided', label: '暂未确定', flag: 'plan_undecided', color: '#64748b', progress: null,
    desc: '先走一步看一步，答案留给大四。' }
],
```

### 4.2 新增结局（`timeline.endings`）

```js
{ id: 'end_startup', name: '创业 / 自由人', tone: 'gold', priority: 85,
  when: [{ plan: 'startup' }, { attr: 'startup', op: '>=', value: 40 }],
  desc: '没投简历，也没进考场，你给自己发了一张工牌。',
  epilogue: '工作室不大，招牌是自己写的。第一个客户付款那天，你把截图发给了室友。' }
```

### 4.3 存档记录与槽位

```json
{
  "version": 2,
  "savedAt": "2026-07-05T14:20:11.000Z",
  "meta": {
    "collegeName": "计算机与软件学院", "majorName": "计算机科学与技术",
    "termLabel": "大三上", "weekIndex": 1, "slotText": "第1周 · 周二 · 上午",
    "progress": "227 / 448", "gpa": 1.77, "money": 5535,
    "plan": "kaoyan", "planLabel": "考研", "ended": false, "endingName": null
  },
  "state": { "timeIndex": 227, "termIndex": 5, "plan": "kaoyan", "flags": ["plan_kaoyan"], "...": "..." }
}
```

| key | 说明 |
| --- | --- |
| `nlgg_v2_slot_auto` | 自动存档，每次行动后覆盖；`#demo` 不写；已毕业不再写 |
| `nlgg_v2_slot_slot1~3` | 手动存档，可保存 / 覆盖 / 读取 / 删除（二次确认） |

### 4.4 校验器（`js/dev/validator.js`）阶段 5 新增项

- `plans.length >= 5`，每个 `id / label / flag` 必填且不重复，`progress` 必须是合法属性或 `null`；
- 结局 `when[].plan` 必须存在于 `plans`，且 10 条结局里至少有一条带去向条件；
- `ev_g3_branch` 必须存在，其 choices 的 `flags` 覆盖 `plans[].flag` 全部 5 个；
- `summary.plans = 5`、`summary.planFlags` 供界面页脚与 `test.html` 展示。

当前结果：`ok=true · 0 errors · 2 warnings · plans=5 · activities=30 · events=34 · npcs=11 · timeSlots=448`。

### 4.5 一次「存档 → 刷新 → 读档 → 毕业」数据流

```
[执行活动 / 跳过时段]
        │  engine.finishSlot 结算、可能触发事件
        ▼
   renderAll()  →  renderTime → updateHudChips（校区 / 去向）
        │
        ▼
   autosave() → engine.save('auto') → SaveSystem.save('auto', state, saveMeta())
        │                                         │
        │                                         └─ localStorage['nlgg_v2_slot_auto'] = { version:2, savedAt, meta, state }
        ▼
   updateSaveHint() → 「自动存档：7月5日 14:20 · 每次行动后自动写入」

[刷新页面（无参数）]
        │  resolveInitialPlayer → SaveSystem.load('auto') → { ok, state, meta, savedAt }
        ▼
   engine.init(state) → ensureStats → syncPlan(flags → plan) → time.seek(timeIndex)
        │  init 流程：renderAll()、显示「自动存档：已读取（…）」横幅提示
        ▼
   若 state.ended → showEndingModal()（去向行 + 12 项统计）
   若 state.pendingEvent → showEventModal()（挂起事件恢复）

[点「存档 / 读档」→ 读取 slot1]
        │  engine.load('slot1') → SaveSystem.load → migrate → init → state.set
        ▼
   applyLoadedState：closeModal → 重置地图节点 / 路线 / 高亮 → renderAll → restoreBar → updateSaveHint
        │
        ▼
   继续游玩 → 同种子同策略结局可复现（flowTests 断言 end_balanced 一致）
```

### 4.6 测试结果

**Node 流程测试**（`node tests/flow-test.cjs`）：6 组全部 PASS，**149 条断言**。

| 组 | 名称 | 条数 | 结果 |
| --- | --- | --- | --- |
| 1 | 1 天流程（出生 → 上课 → 吃饭 → 夜跑 → 日结） | 19 | PASS |
| 2 | 1 学期流程（大一上 4 个代表周 · 均衡策略） | 16 | PASS |
| 3 | 8 学期流程（5 种策略 × 4 年 448 槽，含去向 = kaoyan） | 46 | PASS |
| 4 | 事件触发规则（条件 / 概率 / 前置 / 防刷屏 / 手动挂起） | 30 | PASS |
| 5 | NPC 与好感（常驻核心 / 在场 / 聊天冷却 / 分档 / 上下限） | 16 | PASS |
| 6 | 阶段 5 去向 / 结局 / 存档（22 条） | 22 | PASS |

阶段 5 组（第 6 组）覆盖：存档系统加载 → 5 个去向与顺序 → `ev_g3_branch` 5 选项覆盖 5 flag → 5 选项 resolve 后 `state.plan` 同步 → `act_startup` 配置与门槛（大一被拒、大三可用 0→4）→ 结局 10 条、`end_startup` 存在、10 条逐条可达 → 创业结局受去向约束（同属性 `plan=job` 走均衡）→ 中途存档 / 读档恢复（时间、属性、事件历史、好感、HUD 位置）→ 续玩结局与属性一致 → 同种子重打可复现 → 覆盖存档 / 列表 / 删除 → 去向随存档读写 → v1 旧档迁移（flags 反推 plan）→ `restart` 全部重置。

**浏览器验收**（Playwright + Chromium，本地静态服务器 + `file://` 双通道）：**73 项全部通过**，0 条控制台报错。

| 组 | 内容 | 结果 |
| --- | --- | --- |
| A | 首页无错、HUD 学期 / 校区 / 去向、7 项进度含创业、地图中心点命中画布、三按钮存在 | 9/9 |
| B | 跳过 → 写入 v2 自动档 → 提示刷新 → 刷新自动读档 → 进度保持 → 可继续 | 7/7 |
| C | 存档弹窗 4 槽、保存 slot1 摘要、localStorage 落地、读档回退、toast、删除二次确认 | 11/11 |
| D | `?fresh=1` 跳过自动读档、进度归零、新档提示 | 4/4 |
| E | `#demo=cs_male` 测试样例、可操作、不写自动档、演示模式提示 | 4/4 |
| F | 重开确认弹窗、确认后时间归零、去向复位、自动档被覆盖 | 6/6 |
| G | 结算面板空态、日结 / 周结出现、弹窗可关闭 | 3/3 |
| H | 448 槽自动跑完、结局判定、毕业档写入、刷新后自动弹结局（去向行 + 12 项统计）、毕业后活动面板提示、HUD 已毕业 | 9/9 |
| I | 推进到大三上并完成分流（自动模式选考研）、HUD 去向 chip、档案卡、进度格高亮、存档摘要去向 | 6/6 |
| J | 1440 / 1180 / 900 / 430 无横向溢出 | 4/4 |
| K | `test.html` 6 卡全 PASS、页脚 5 去向 / 30 活动、`assign.html` / `map.html` / `dev.html`、`file://` 打开正常 | 7/7 |
| — | 全程 0 JS 错误（console.error / pageerror） | ✓ |

**`test.html`**：6 张卡片全部 PASS（页脚 `5 个去向 / 30 个活动`），无控制台错误。

---

## 5. 验收标准

### 5.1 自动化实测（已全部通过）

| 验收点 | 怎么验 | 结果 |
| --- | --- | --- |
| 页面 HUD：学年 / 学期 / 周 / 时段、当前校区、属性、去向进度 | 浏览器 A2–A5、I2–I4；截图 | 时间条「大一上 / 第1周·周一·上午 / 08:00」+ 校区 chip + 去向 chip；属性 6 项 + 四年进度 7 项，当前去向格高亮 |
| 地点活动面板 | 首页右栏；活动 30 个；`act_startup` 大一禁用 / 大三可用 | 执行 / 不可执行原因齐全，创业活动解锁后 `startup` 0→4 |
| 事件弹窗 | 浏览器事件弹窗 + `test.html` 事件规则组 | 锁定弹窗、收益预览、结果落账、flag 显示「去向 · xx」 |
| 周结算 / 学期结算面板 | 浏览器 G1–G3；`#btn-settle` | 空态 → 20 次跳过后有日结 / 周结；学期末仍有学期结算弹窗 |
| 大三去向分流 5 选项 | flowTests 第 6 组 + 浏览器 I1–I5 | 5 选项 → `state.plan` = kaoyan / job / civil / startup / undecided；自动模式选考研后 HUD / 档案 / 进度高亮 / 存档摘要全部联动 |
| 大四结局判定 | flowTests（10 条逐条可达）+ 浏览器 H | 10 条结局；创业结局同时要求去向 = startup 与创业 ≥ 40；结局弹窗显示去向行 + 12 项统计 |
| localStorage 存档 / 读档 / 重开 | flowTests 第 6 组；浏览器 B / C / D / E / F | 保存 / 读取 / 回退 / 删除（二次确认）/ 覆盖 / 自动档刷新恢复 / `?fresh=1` / `#demo` 不写 / 重开复位 / v1→v2 迁移 |
| 8 学期流程可跑完 | flowTests 5 策略（448 槽）+ 浏览器 H1–H3 | 5 种策略 5 种结局；浏览器自动跑完 448 槽，毕业存档刷新后自动弹结局 |
| 结局可复现 | flowTests：存档续玩 vs 一次打完 + 同种子重打 | `end_balanced / end_balanced`，绩点 3.485 / 3.485，金钱 7997 / 7997 |
| UI 不遮挡地图、桌面适配 | 浏览器 A7 + J1440~J430 + 三栏网格 | 地图中心点命中 `CANVAS`；4 档宽度 0 溢出；1440 宽三栏 `292 / 1fr / 374` |
| 不破坏前序阶段 | `test.html` 6 卡 + `assign.html` / `map.html` / `dev.html` + `file://` | 全部 PASS，0 报错 |

### 5.2 需要你手动确认

1. 双击 `index.html`（不经服务器）：玩两步 → 刷新，确认自动读档恢复；点「存档 / 读档」保存到「存档 1」，再刷新后读取。
2. 想重来：顶栏「重开」→ 确认 → 回到大一上第 1 周；或 `index.html?fresh=1` 跳过自动读档。
3. 想看分流：继续玩到大三上第 1 周晚上（宿舍或东南图书馆），在「毕业去向分流」里选「创业 / 自由职业」；之后 HUD 变为紫色「去向 · 创业 / 自由」，左栏「创业」进度格高亮。
4. 想直接看结局：点「流程测试」看 6 张卡片；或手动推进完 4 年（448 槽）看毕业结局弹窗。
5. 视觉/文案口味（配色、弹窗间距、文案措辞）如需调整，改 `css/stage5.css` 与 `timeline.plans / endings` 文案即可，无需动逻辑。

---

## 6. 下一步（可选迭代）

阶段 6 可考虑（当前未做，按你的优先级挑选）：

1. **换宿舍 / 回迁事件真正改写出生点**：`ev_g2_move_campus` 现在写 flag，可接 `state.changeDorm` 与通勤重算。
2. **结局图鉴 / 成就**：按 `state.ending.id` 收集已打出的结局，存 `localStorage` 独立键。
3. **存档导出 / 导入**：`SaveSystem.exportText / importText` 已备好，补界面（复制 JSON / 粘贴导入）。
4. **学年节点过渡页**：大一→大二→大三→大四整屏过场（现在只有时间条节点文案）。
5. **立绘 / 插画 / 音效**：纯 CSS 立绘或 SVG，保持零外部依赖。
6. **移动端深度适配**：当前 430 宽已无溢出，可做抽屉式地图与底部导航。
7. **更多事件 / 支线**：按 `events.meta.coreByGrade` 扩充，校验器与测试会自动兜底。

> 阶段 0–5 的接口与字段约定见 `docs/DESIGN.md`、`docs/STAGE1.md` ~ `docs/STAGE4.md`；运行与验收速查见根目录 `README.md`。
