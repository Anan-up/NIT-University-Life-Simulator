# 阶段 3：全阶段时间与活动系统

> 版本：v0.4.0 · phase3
> 范围：只做「448 时间槽 + 学年解锁 + 29 个活动 + 属性上下限 + 日/周/学期/毕业结算 + 早八迟到 + 流程测试」。
> 不做：剧情事件弹窗与 NPC 好感（阶段 4）、正式存档 / 换宿舍事件（阶段 5）、复杂恋爱系统。

## 1. 理解确认

阶段 3 把阶段 2 的「走路模拟」接成真正的「四年时间循环」：每点一次「执行」就是过一个时段，时间自动推进、属性自动结算、到点自动结账。

1. **时间结构按阶段 0 的 448 槽**：8 个学期 → 每学期 3~4 个代表周（4/4/3/3/4/3/4/3，共 28 周）→ 每个工作日 3 个时段（上午/下午/晚上）+ 1 个周末槽 = 16 槽/周，一共 **448 槽**。一学年 = 2 学期 = 7 周 = 112 槽。
2. **移动只花分钟，不占时段**：沿用阶段 2 的「点击移动」；`slotMinutes` 只影响钟点（`08:00 → 08:09`），不推进时间槽，所以「先去教学楼再上课」不会吃掉上午。
3. **行动才推进时段**：一次活动消耗 `cost.time`（1 或 2）个连续时段；`act_intern` 实习占 2 个连续时段，其他活动占 1 个。
4. **活动按学年解锁**：每个活动同时有 `terms: [最少学期, 最多学期]`、`grades`（双保险）、`slots`（时段）、`locationIds`（地点）、`require.unlock`（解锁项）、`require.minAttrs`（最低属性）六道门槛，任何一道不满足都不能执行，并把原因显示在按钮上（`时段不符（仅 晚上）`、`学期不符（仅第 7~8 学期可做）`、`尚未解锁（毕业设计）`、`精力不足（需要 12，当前 5）` 等）。大一做不了毕设、大三前做不了实习和秋招。
5. **属性有上下限、正收益边际递减**：6 个基础属性（绩点/精力/心情/金钱/社交/体质）+ 6 个扩展进度（证书/实习/考研/就业/考公/毕设）。绩点越高越难涨（`gpaFactor`），社交越接近 100 越难涨（`socialFactor`）；所有增减逐项 clamp，越界的部分不生效并记录在 `clamped`。
6. **自动结算挂在时间槽上**：工作日晚上结束 → 日结；周末槽结束 → 周结；学期最后一周的周末槽 → 追加学期结算；第 8 学期最后一周 → 追加毕业结算并判定结局。玩家不需要点「结束当天/结束本学期」。
7. **早八迟到只和非宿舍区相关**：仅上午执行 `act_class` 时掷骰，按「当前宿舍 → 当前教学楼」的实际通勤分钟算风险（阶段 2 的 `morningLateRisk`），迟到扣 `gpa -0.03 / mood -2` 并计 `lateCount`。
8. **不加复杂恋爱系统**：`act_date`（约会 / 压马路）只作为普通社交活动保留，没有好感度、没有角色攻略线。

## 2. 方案

### 2.1 时间结构：8 学期 / 28 代表周 / 448 时间槽

| 学期 | 主题 | 代表周数 | 槽数 | 学期解锁 |
| --- | --- | --- | --- | --- |
| 1 大一上 | 适应与新鲜 | 4 | 64 | `club` 社团活动、`parttime` 兼职 |
| 2 大一下 | 混熟与试探 | 4 | 64 | + `contest_basic` 基础竞赛 |
| 3 大二上 | 专业课来了 | 3 | 48 | + `cet4` 四级、`contest` 竞赛、`lab` 实验室 |
| 4 大二下 | 竞赛与实验 | 3 | 48 | + `cet6` 六级 |
| 5 大三上 | 分岔路口 | 4 | 64 | + `intern` 实习、`kaoyan` 考研备考、`civil` 考公备考、`job` 求职 |
| 6 大三下 | 冲刺与实习 | 3 | 48 | + `kaoyan_sprint` 考研冲刺 |
| 7 大四上 | 秋招与毕设 | 4 | 64 | + `thesis` 毕业设计、`autumn_recruit` 秋招、`kaoyan_exam` 考研初试 |
| 8 大四下 | 交卷 | 3 | 48 | + `graduation` 毕业 |

- **一周 16 槽**：周一~周五 ×（上午 `morning` / 下午 `afternoon` / 晚上 `evening`）+ 周末 `weekend` 槽。
- **时段钟点**：上午 08:00、下午 14:00、晚上 19:00、周末 09:00（`mapData.clock.slotStarts`），时段跨度 240 分钟（`slotSpan`）；移动分钟累加后由 `MoveSystem.slotClock(slot, slotMinutes)` 输出 `周一 08:09 · 上午` 这类钟点。
- **周末槽可行动**：`timeline.meta.weekendAction = true`。周末既能做一个周末活动（逛街/社团/复习/开黑…），结束后也会触发周结；如果这是本学期最后一周，还会追加学期结算。

### 2.2 学年节点（`timeline.gradeNodes`）

| 学年 | 起始学期 `termIndex` | 标题 | 副标题 | 说明 | 对应关键事件 |
| --- | --- | --- | --- | --- | --- |
| 大一 | 1 | 适应期 | 先活下来 | 军训、早八、社团招新，把课表和作息跑顺。 | `ev_g1_military` / `ev_g1_first8` / `ev_g1_club_fair` |
| 大二 | 3 | 专业课 | 难度陡增 | 专业课压上来，四六级和竞赛开始分流人群。 | `ev_g2_major_hell` / `ev_g2_cet4` / `ev_g2_contest_invite` |
| 大三 | 5 | 分岔路口 | 选一条路 | 实习、考研、考公、就业，第一次为「以后」做决定。 | `ev_g3_branch` / `ev_g3_intern` |
| 大四 | 7 | 收尾 | 交卷 | 毕设、秋招、答辩、退宿，把四年收进一页纸。 | `ev_g4_thesis` / `ev_g4_autumn` / `ev_g4_defense` |

- 顶部时间条常驻显示当前学年节点；跨学期时写一条「进入 大一下（…）· 解锁：…」日志；学期结算弹窗会列出新解锁项与下一个学年节点。
- 关键事件本身仍在 `events.js` 中，留到阶段 4 弹窗触发；本阶段只在 `gradeNodes.highlight` 里挂了事件 id。

### 2.3 活动体系（29 条，`activities.js` v3）

字段：`id / name / category / icon / mark / desc / locationIds / slots / grades / terms / cost{energy,money,time} / effects / require{unlock,minAttrs} / weight / repeatable`。
`locationIds` 里的 `@dorm` 特指「玩家自己的宿舍」（不是任意一栋宿舍楼）。

| id | 名称 | 类别 | 学期 | 时段 | 地点 | 消耗 | 收益 | 解锁 / 门槛 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `act_class` | 去上课 | 学习 | 1~8 | 上午 / 下午 | 5 栋教学楼 | 精力 12 | 绩点 +0.022、心情 -1 | — |
| `act_library` | 图书馆自习 | 学习 | 1~8 | 下午 / 晚上 / 周末 | 3 座图书馆 | 精力 10 | 绩点 +0.015、心情 +1 | — |
| `act_dorm_study` | 宿舍复习 | 学习 | 1~8 | 晚上 / 周末 | 宿舍 | 精力 6 | 绩点 +0.01、心情 +1 | — |
| `act_online_course` | 刷网课 | 学习 | 1~8 | 下午 / 晚上 / 周末 | 宿舍 / 计算中心 / 实训楼 | 精力 5 | 绩点 +0.008、证书 +1、心情 -1 | — |
| `act_lab` | 实验 / 实训 | 学习 | 1~8 | 下午 | 计算中心 / 实训楼 | 精力 14 | 绩点 +0.02、体质 +1、社交 +1 | — |
| `act_cert` | 考证备考 | 学习 | 2~8 | 下午 / 晚上 / 周末 | 图书馆 | 精力 10、¥20 | 证书 +2、绩点 +0.01、心情 -1 | — |
| `act_kaoyan` | 考研备考 | 学习 | 5~8 | 上午 / 下午 / 晚上 / 周末 | 图书馆 | 精力 14、¥10 | 考研 +2、绩点 +0.01、心情 -1 | 绩点 ≥ 2.0 |
| `act_civil` | 考公备考 | 学习 | 5~8 | 下午 / 晚上 / 周末 | 图书馆 | 精力 12、¥15 | 考公 +2、绩点 +0.005、心情 -1 | — |
| `act_thesis` | 做毕设 | 学习 | 7~8 | 下午 / 晚上 / 周末 | 教学楼 / 实验室 / 图书馆 | 精力 18 | 毕设 +5、绩点 +0.01、心情 -2 | `thesis` |
| `act_breakfast` | 吃早饭 | 生活 | 1~8 | 上午 | 3 个食堂 | ¥8 | 精力 +12、心情 +3、体质 +1 | — |
| `act_meal` | 食堂吃饭 | 生活 | 1~8 | 下午 / 晚上 / 周末 | 3 个食堂 | ¥15 | 精力 +18、心情 +2 | — |
| `act_laundry` | 洗衣打扫 | 生活 | 1~8 | 下午 / 晚上 / 周末 | 宿舍 | 精力 5、¥4 | 心情 +4、社交 +1 | — |
| `act_errand` | 去事务大厅办事 | 生活 | 1~8 | 上午 / 下午 | 事务大厅 | 精力 6、¥10 | 心情 +1、证书 +1、社交 +1 | — |
| `act_run` | 操场夜跑 | 运动 | 1~8 | 晚上 | 3 个操场 | 精力 15 | 体质 +4、心情 +3、精力 +2（净 -13） | — |
| `act_ball` | 打球 | 运动 | 1~8 | 下午 | 3 个操场 | 精力 18 | 体质 +5、社交 +3、心情 +4 | — |
| `act_morning_run` | 早起晨跑 | 运动 | 1~8 | 上午 | 3 个操场 | 精力 10 | 体质 +3、心情 +2、精力 +4（净 -6） | — |
| `act_club` | 社团活动 | 社交 | 1~8 | 下午 / 晚上 / 周末 | 大学生活动中心 | 精力 10 | 社交 +6、心情 +4 | `club` |
| `act_party` | 聚餐 / 夜宵 | 社交 | 1~8 | 晚上 / 周末 | 食堂 / 南门 / 西北食堂 | 精力 5、¥60 | 社交 +5、心情 +6、体质 -1 | — |
| `act_date` | 约会 / 压马路 | 社交 | 1~8 | 晚上 / 周末 | 操场 / 南门 / 东区食堂 | 精力 6、¥80 | 心情 +9、社交 +4、绩点 -0.01 | — |
| `act_room_game` | 和室友开黑 | 休息 | 1~8 | 晚上 / 周末 | 宿舍 | 精力 8 | 心情 +8、社交 +2、绩点 -0.01 | — |
| `act_parttime` | 校门口兼职 | 发展 | 1~8 | 晚上 / 周末 | 南门 / 东南食堂 | 精力 22 | 金钱 +100、社交 +2、绩点 -0.02、体质 -1 | — |
| `act_intern` | 实习 | 发展 | 5~8 | 上午 / 下午 | 南门 / 事务大厅 | 精力 24、**占 2 个连续时段** | 实习 +5、就业 +3、金钱 +100、绩点 -0.005、心情 -2 | `intern` |
| `act_job_fair` | 秋招投递 | 发展 | 7~8 | 上午 / 下午 | 事务大厅 / 南门 | 精力 10、¥10 | 就业 +4、心情 -2、社交 +1 | `autumn_recruit` |
| `act_contest` | 竞赛组队 | 发展 | 2~8 | 下午 / 晚上 / 周末 | 计算中心 / 实训楼 / 图书馆 | 精力 15、¥50 | 证书 +3、绩点 +0.01、社交 +3、心情 +1 | 绩点 ≥ 2.4 + `contest` |
| `act_weekend_trip` | 周末逛个街 | 休息 | 1~8 | 周末 | 南门 | 精力 8、¥120 | 心情 +10、体质 +2、社交 +2 | — |
| `act_nap` | 午睡 | 休息 | 1~8 | 下午 | 宿舍 | — | 精力 +15、心情 +2 | — |
| `act_early_sleep` | 早睡 | 休息 | 1~8 | 晚上 | 宿舍 | — | 精力 +20、心情 +3 | — |
| `act_sleep_in` | 睡懒觉 | 休息 | 1~8 | 上午 | 宿舍 | — | 精力 +14、心情 +4、绩点 -0.01 | — |
| `act_drama` | 追剧 / 刷视频 | 休息 | 1~8 | 晚上 / 周末 | 宿舍 | 精力 2 | 心情 +5、绩点 -0.005 | — |

> 上表是配置里的**标称值**。实际结算时正绩点会乘 `gpaFactor`、正社交会乘 `socialFactor`（§2.5），所以高绩点时「去上课」涨得比 0.022 少。

`mark` 是结算统计用的白名单（`class / study / meal / sport / social / sleep / parttime / intern / thesis / job / life`），周结与学期结算靠它统计「上课几节、运动几次、社交几次」。

### 2.4 属性上下限（`colleges.attributeBounds`）与边际递减

| 属性 | 范围 | 精度 | 说明 |
| --- | --- | --- | --- |
| `gpa` 绩点 | 0 ~ 4.0 | 3 位小数 | 正收益边际递减：`gpaFactor = clamp(1 - (gpa - 2.4) / 2.6, 0.35, 1)`，即 2.4 以下不打折、4.0 时只剩 35% |
| `energy` 精力 | 0 ~ 100 | 1 位小数 | 低于 25 时晚上会额外扣心情 |
| `mood` 心情 | 0 ~ 100 | 1 位小数 | — |
| `money` 金钱 | 0 ~ 99999 | 整数 | 为 0 时花钱活动被拦截 |
| `social` 社交 | 0 ~ 100 | 1 位小数 | 正收益边际递减：`socialFactor = max((1 - social/100)^1.2, 0.05)` |
| `fitness` 体质 | 0 ~ 100 | 1 位小数 | — |
| `cert` / `internship` / `kaoyan` / `job` / `civil` / `thesis` | 0 ~ 100 | 1 位小数 | 四年进度，对应考证、实习、考研、就业、考公、毕设 |

### 2.5 活动门禁（`ActivitySystem.evaluate`）

检查顺序与提示文案：

| 顺序 | 条件 | 不满足时的提示示例 |
| --- | --- | --- |
| 1 | `terms: [min, max]` 包含当前学期 | `学期不符（仅第 7~8 学期可做）` |
| 2 | `grades: [min, max]` 包含当前年级 | `年级不符（仅 大4 可做）` |
| 3 | `slots` 包含当前时段 | `时段不符（仅 晚上 / 周末）` |
| 4 | 当前地点在 `locationIds` 中（`@dorm` 只认自己的宿舍） | `地点不符（这里不能做）` |
| 5 | `require.unlock` 已被累计解锁 | `尚未解锁（毕业设计）` |
| 6 | `require.minAttrs` 全部达标 | `绩点不足（需要 2.4，当前 2.25）` |
| 7 | `require.college`（如果有） | `学院不符` |
| 8 | `require.flags`（如果有） | `缺少前置：xxx` |
| 9 | 精力 ≥ `cost.energy` | `精力不足（需要 12，当前 5）` |
| 10 | 金钱 ≥ `cost.money` | `金钱不足（需要 ¥15，当前 ¥0）` |
| 11 | `cost.time = 2` 时剩余时段足够（不能跨天/跨周） | `剩余时段不足（需要 2 个连续时段，当前只剩 1 个）` |

- 不可用原因既显示在卡片右上角的胶囊标签里（`title` 为完整原因），也会在 `engine.act()` 被拒时通过 toast 提示。
- `engine.unlockedAt(termIndex)` 把 `timeline.terms[1..termIndex].unlock` 取并集写入 `state.unlocked`，是按学年解锁的唯一依据。

### 2.6 自动结算（`SettlementSystem`）

规则全部来自 `timeline.settlement`，改数值不用碰代码。

| 触发点 | 结算函数 | 规则 | 计数器 |
| --- | --- | --- | --- |
| 工作日 `evening` 槽结束 | `settleDay` | 夜间睡眠 **精力 +10**；收尾时精力 < 25 则 **心情 -3**；当天没吃正餐则 **心情 -3、体质 -1**；清空 `dayStats` | `daysFinished += 1` |
| `weekend` 槽结束 | `settleWeek` | 周末休整 **精力 +15、心情 +4**；生活费 **¥+300**；本周上课 < 2 节 **绩点 -0.04**；本周没运动 **体质 -1**；本周没社交 **社交 -1**；清空 `weekStats` | `weeksFinished += 1` |
| 学期最后一周的周末槽结束 | `settleTerm` | 假期休整 **精力 +20、心情 +8**；本学期上课 ≥ 周数×2（达标）**绩点 +0.05**，不足一半 **绩点 -0.05**；结算后绩点 < 1.6 打上 `学业预警` flag 并 **心情 -6**；清空 `termStats` | `termsFinished += 1` |
| 第 8 学期最后一周 | `settleFinal` | 不加减属性；毕设 ≥ 60 记「答辩通过」flag，否则记「勉强通过」；按 `timeline.endings` 的 `priority` 从高到低匹配，条件全部满足才命中，空条件为兜底；写 `state.ended = true` 与 `state.ending` | — |

**结局表（`timeline.endings`，按优先级）**

| 优先级 | 结局 | 条件 |
| --- | --- | --- |
| 95 | 摆烂之王 | 绩点 < 1.9 且 体质 < 45 且 社交 < 35 |
| 92 | 学术新星 | 考研 ≥ 70 且 绩点 ≥ 3.2 |
| 88 | 考研上岸 | 考研 ≥ 50 |
| 86 | 社牛本牛 | 社交 ≥ 82 且 心情 ≥ 62 |
| 84 | 上岸体制 | 考公 ≥ 55 |
| 83 | 折腾王 | 证书 ≥ 55 且 金钱 ≥ 6000 |
| 82 | 大厂打工人 | 就业 ≥ 60 且 证书 ≥ 30 |
| 78 | 稳稳就业 | 就业 ≥ 40 |
| 10 | 均衡发展 | 兜底（无条件） |

**报告结构**：日/周/学期/毕业结算都返回 `{ type, title, lines[], deltas, before, after, stats }`；学期与毕业报告另带 `termIndex / termLabel` 或 `ending`。`engine.act()/wait()` 返回的 `reports[]` 按触发顺序排列（例如学期最后一天：`day → week → term`）。

### 2.7 早八迟到

```js
// game.js · act() 里，仅「上午 + 去上课」才掷骰
const roll = NLGG.systems.move.rollLate({
  dormId: state.dorm,
  teachNodeId: state.nodeId,                  // 当前所在教学楼
  seed: state.seed + '|late|' + cur.termIndex + '-' + cur.weekIndex + '-' + cur.dayIndex
});
// risk = clamp(0.02 + max(0, 通勤分钟 - 4) × 0.02 + 楼栋 morningBias, 0.02, 0.55)
// 迟到惩罚：gpa -0.03、mood -2，lateCount += 1
```

- 公式与阶段 2 相同，只是从「模拟明早」升级为真实结算：17# → 14号教学楼 通勤 8 分钟、楼栋修正 +4% → **14%**；17# → 第三教学楼 9 分钟 → **16%**；17# → 西北一教 31 分钟 → 封顶 **55%**。
- 同一学期/周/天/教学楼/宿舍必出同一结果（seed 确定），方便复现与测试。
- 只在上午「去上课」时判断；下午上课不掷骰（不算早八）。

### 2.8 引擎循环与页面流程

```
点击「执行」/「跳过本时段」/ 点地图移动
        ↓
engine.act(id) ── 门禁检查 ── 失败：返回 reasons（toast 提示，不推进时间）
        ↓ 通过
ActivitySystem.execute → SettlementSystem.applyActivity（扣精力/金钱、加收益、clamp）
        ↓（上午上课时追加早八掷骰）
写日志、更新 actionsDone / 日周学期统计
        ↓
finishSlot × cost.time（1 或 2 次）
   每个槽结束：
     工作日 evening → settleDay
     weekend → settleWeek（学期最后一周再 settleTerm）
     slotMinutes = 0 → TimeSystem.next()
     第 8 学期最后一周末尾 → settleFinal（state.ended = true）
     否则 syncFromSlot：更新 termIndex/grade/unlocked，跨学期写「进入学期」日志
        ↓
返回 { ok, activity, deltas, attrs, late, reports, ended, ending }
        ↓
gameUI：renderAll() + toast + 学期结算弹窗 / 毕业结局弹窗
```

- **时间推进只有一个入口**：`engine.finishSlot`。界面不直接调 `TimeSystem.next()`，避免结算被跳过。
- **移动不触发任何结算**：`engine.moveTo` 只调用 `MoveSystem.move`，累计 `slotMinutes`。

## 3. 文件清单

### 新增（8 个）

| 文件 | 说明 |
| --- | --- |
| `js/systems/settlementSystem.js` | 属性上下限、活动结算、日/周/学期/毕业结算、结局匹配、规则读取 |
| `js/game/game.js` | 阶段 3 引擎：448 槽驱动、移动/行动/跳过、自动结算触发、学年解锁、早八掷骰 |
| `js/game/gameUI.js` | 阶段 3 主界面逻辑：时间条、档案、属性、地图、活动列表、动态、弹窗、地址栏演示 |
| `js/dev/flowTests.js` | 浏览器 & Node 共用的三组流程测试 + 5 种自动对局策略 |
| `tests/flow-test.cjs` | Node 端测试入口（`node tests/flow-test.cjs`） |
| `test.html` | 双击即可看的流程测试页（1 天 / 1 学期 / 8 学期） |
| `css/stage3.css` | 阶段 3 样式（时间条、属性条、活动卡、结算摘要、弹窗、响应式） |
| `docs/STAGE3.md` | 本文档 |

### 修改（既有文件）

| 文件 | 改动 |
| --- | --- |
| `js/config/activities.js` | 22 → 29 条；新增 `mark / terms / cost.time / require.unlock`；重写 `act_cert / act_kaoyan / act_civil / act_thesis / act_intern / act_job_fair / act_sleep_in`；平衡调整上课/自习/兼职数值 |
| `js/config/timeline.js` | `meta.weekendAction = true`、`meta.unlockNames`；`gradeNodes[].termIndex`；新增 `settlement` 全段规则 |
| `js/config/colleges.js` | `baseAttributes` 与 `attributeBounds` 覆盖 12 个属性（新增扩展项 0~100） |
| `js/config/mapData.js` | `clock.slotStarts` 与 `clock.slotSpan = 240`（时段钟点） |
| `js/core/ns.js` | `version 0.4.0 / phase3`；`ATTR_KEYS` 加 `thesis`；新增 `ATTR_LABELS` |
| `js/systems/activitySystem.js` | 重写：`evaluate` 增加学期/解锁/精力/金钱判断并返回中文原因；`execute` 接通 `applyActivity` |
| `js/systems/timeSystem.js` | 新增 `isReady()`、`termMeta(index)` |
| `js/systems/moveSystem.js` | 新增 `slotClock(slot, inSlotMinutes)`；`move()` 累加 `state.slotMinutes`（不占时段） |
| `js/systems/mapSystem.js` | 新增无画布初始化 `initData(mapData)` 与 `isReady()`，供 Node 测试使用 |
| `js/game/state.js` | 运行档案加时间/学期/统计/日志/结局字段；`clock()` 支持时段钟点；`activityContext()` 补 `termIndex / unlocked` |
| `js/dev/validator.js` | 校验 12 个属性上下限、活动 `terms / cost.time / mark / unlock`、10 个核心活动、`timeline.settlement` 必填数字 |
| `index.html` | 重写为阶段 3 主界面（时间条 + 三栏 + 弹窗）；旧页面改名为 `map.html` 存档 |
| `map.html` | 阶段 2 存档页（新增）；链接指向阶段 3 主界面 |
| `assign.html` / `js/game/assignUI.js` / `js/game/mapUI.js` | 提示与链接文案更新为阶段 3 |
| `README.md` | 更新到阶段 3 说明 |

## 4. 代码 / 配置

### 4.1 `activities.js` 字段示例

```js
{
  id: 'act_thesis', name: '做毕设', category: 'study', icon: '毕', mark: 'thesis',
  desc: '开题、跑数据、改图表、应付导师的「再改一版」。', tags: ['毕设', '毕业'],
  locationIds: ['nw_teach1', 'se_teach3', 'se_teach4', 'se_teach14', 'e_teach5', 'se_lab', 'e_lab', 'se_lib'],
  slots: ['afternoon', 'evening', 'weekend'],
  grades: [4, 4], terms: [7, 8],
  cost: { energy: 18, money: 0, time: 1 },
  effects: { thesis: 5, gpa: 0.01, mood: -2 },
  require: { unlock: 'thesis' },
  weight: 6, repeatable: true
}
```

### 4.2 `timeline.js` 新增配置

```js
meta: {
  weekendAction: true,
  unlockNames: { club: '社团活动', parttime: '兼职', contest_basic: '基础竞赛', cet4: '四级', cet6: '六级',
    contest: '竞赛', lab: '实验室', intern: '实习', kaoyan: '考研备考', civil: '考公备考', job: '求职',
    kaoyan_sprint: '考研冲刺', thesis: '毕业设计', autumn_recruit: '秋招', kaoyan_exam: '考研初试', graduation: '毕业' }
},
gradeNodes: [{ id: 'gn_g4', grade: 4, termIndex: 7, title: '收尾', ... }],
settlement: {
  gpa: { softCapFrom: 2.4, span: 2.6, minFactor: 0.35 },
  social: { exponent: 1.2, floor: 0.05 },
  day: { energyRest: 10, lowEnergy: 25, lowEnergyMood: -3, skipMealMood: -3, skipMealFitness: -1 },
  week: { energyRest: 15, moodRest: 4, allowance: 300, minClasses: 2, skipClassGpa: -0.04, sportDecay: -1, socialDecay: -1 },
  term: { vacationEnergy: 20, vacationMood: 8, expectedClassesPerWeek: 2, goodGpaBonus: 0.05, poorGpaPenalty: -0.05, failLine: 1.6, failMood: -6 },
  final: { thesisPass: 60 }
}
```

### 4.3 关键接口

**ActivitySystem**（`NLGG.systems.activity`）

| 接口 | 返回 |
| --- | --- |
| `init(activities)` | — |
| `list() / get(id) / categories()` | 活动列表 / 单条 / 类别元数据 |
| `locationsOf(activityId, ctx)` | 该活动在当前上下文可用的地点 id 数组（解析 `@dorm`） |
| `timeCost(act)` | `1` 或 `2` |
| `evaluate(act, ctx)` | `{ ok, reasons[] }`，reasons 为中文原因 |
| `available(ctx, opts?)` | 可执行活动数组 |
| `preview(activityId, ctx)` | 预计增减 |
| `execute(activityId, ctx)` | `{ ok, activity, before, attrs, deltas, requested, clamped, cost, effects }` |

**SettlementSystem**（`NLGG.systems.settlement`）

| 接口 | 说明 |
| --- | --- |
| `init(timeline?, colleges?)` | 可注入配置；默认读 `NLGG.data.*` |
| `bounds() / clampAttr(key, v) / normalizeAttrs(attrs)` | 上下限与规范化 |
| `applyDeltas(attrs, deltas)` | 纯函数：`{ attrs, deltas(实际生效), clamped[], before }` |
| `gpaFactor(gpa) / socialFactor(social)` | 边际递减系数 |
| `applyActivity(attrs, act)` | 扣精力/金钱 + 加收益（含递减）→ 同上结构 + `requested` |
| `settleDay(state, slot)` | 日结报告 |
| `settleWeek(state, slot)` | 周结报告 |
| `settleTerm(state, slot)` | 学期结算报告（含 `termIndex / expectedClasses`） |
| `settleFinal(state)` | 毕业报告（含 `ending`，置 `state.ended`） |
| `evaluateEndings(endings, attrs, extra)` | 按优先级命中结局 |
| `emptyStats() / describe(key, value) / rules()` | 空统计 / 文案格式化 / 当前规则 |

**Engine**（`NLGG.game.engine`）

| 接口 | 说明 |
| --- | --- |
| `init(state)` | 初始化时间槽、规范化属性、恢复已毕业档案 |
| `start(opts)` | 创建新档案并启动（`{ collegeId, majorId, gender, seed, mode?, fixedDormId? }`） |
| `state() / isReady() / unlockedAt(termIndex)` | 当前状态 / 就绪 / 截至某学期的解锁并集 |
| `context()` | 活动上下文：`{ grade, termIndex, slot, nodeId, dormNodeId, attrs, collegeId, flags, unlocked, weekIndex, termLabel }` |
| `status()` | HUD：时间槽、学期/周主题、年级节点、钟点、进度 `position / total`、各计数器 |
| `optionsAt(nodeId?)` | 当前地点活动评估列表，可做的在前，带 `reasons / timeCost / preview` |
| `timeBudget(n)` | 连续 n 个时段是否够用 |
| `moveTo(nodeId)` | 移动（只加 `slotMinutes`），`{ ok, cost, path, crossCampus, lastMove }` |
| `act(activityId)` | 执行活动 → `{ ok, activity, deltas, attrs, late, reports, ended, ending }` |
| `wait()` | 跳过当前时段 → `{ ok, reports, ended, ending }` |
| `ending()` | 当前结局对象 |

### 4.4 一次「上课」的数据流（示例）

```js
// 1) 移动到第三教学楼（9 分钟，时段不变）
engine.moveTo('se_teach3');           // slotMinutes: 0 → 9，clock: 08:00 → 08:09

// 2) 执行去上课
const res = engine.act('act_class');
// res.activity.name === '去上课'
// res.deltas ≈ { energy: -12, gpa: +0.022, mood: -1 }（早八迟到时再叠加 gpa -0.03 / mood -2）
// res.reports === []（上午不触发结算）
// 时间槽从 周一·上午 推进到 周一·下午

// 3) 晚上执行夜跑 → 日结并进入周二上午
const r2 = engine.act('act_run');
// r2.reports[0].type === 'day'，r2.reports[0].lines 含「夜间睡眠：精力 +10」「今天吃了 1 顿正餐」
// 若这是第 4 周周日，r2.reports 会是 [week, term] 两条

// 4) 也可直接调用结算函数
NLGG.systems.settlement.settleWeek(state, slot);
NLGG.systems.settlement.settleTerm(state, slot);
NLGG.systems.settlement.settleFinal(state);
```

### 4.5 8 学期 5 策略自动对局实测

`node tests/flow-test.cjs` 的内置策略只依据当前可见状态选活动、自动走到最近的合法地点。5 种策略各打完 448 个时间槽（实习占 2 槽时步数略少）：

| 策略 | 结局 | 绩点 | 精力 | 心情 | 金钱 | 社交 | 体质 | 考研 | 就业 | 证书 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 学霸 | 学术新星 | 3.808 | 48 | 12 | ¥7550 | 12 | 0 | 100 | 0 | 0 |
| 社牛 | 社牛本牛 | 3.104 | 55 | 100 | ¥4074 | 100 | 100 | 0 | 0 | 0 |
| 打工 | 大厂打工人 | 0.802 | 63 | 31 | ¥22915 | 92.7 | 0 | 0 | 100 | 36 |
| 摆烂 | 摆烂之王 | 0 | 100 | 94 | ¥9900 | 12 | 0 | 0 | 0 | 0 |
| 均衡 | 均衡发展 | 3.257 | 81 | 53 | ¥7800 | 72.1 | 93 | 0 | 0 | 0 |

- 所有策略都打满 140 次日结 / 28 次周结 / 8 次学期结算 / 1 次毕业结算，属性全部在上下限内，没有出现跨学期越权活动。
- 「摆烂」策略只上少量课、不运动不社交，被 95 优先级的「摆烂之王」接住；「学霸」考研 100 + 绩点 3.808 命中「学术新星」；「打工」就业 100 + 证书 36 命中「大厂打工人」。
- 「均衡」策略会去西北活动中心参加社团，从第 2 周起常在西北一教上课（跨校区 31 分钟，早八风险封顶 55%），所以 1 学期用例里迟到 9 次、绩点只涨到 2.448 —— 这是「跨校区上课」风险的真实体现，不是公式错误。

## 5. 验收标准

### 5.1 自动化实测（已全部通过）

**`node tests/flow-test.cjs` → 总结果 PASS（61 条断言全部通过）**

| 用例 | 断言 | 关键结果 |
| --- | --- | --- |
| 1 天流程 | 19 | 初始 `大一上 · 第1周 周一 · 上午`、17#；大一执行毕设被拒（`学期不符（仅第 7~8 学期可做）`）；宿舍上午只有「睡懒觉」可做，其余 7 个被时段拦截；移动到 `se_teach3` 用时 9 分钟、钟点 08:09、仍为上午；上课 → 下午；吃饭 → 晚上；夜跑 → 日结 → 周二上午；精力/金钱不足拦截；属性未越界 |
| 1 学期流程（大一上 4 周 · 均衡策略） | 16 | 日结 20 / 周结 4 / 学期 1；进入大一下；绩点 2.25 → 2.448；金钱 1500 → 2400（含 4 次生活费 ¥+300）；解锁累计 `club / parttime / contest_basic`；结算报告顺序 `day → week → term`；大一下仍禁止毕设 |
| 8 学期流程（5 策略 × 4 年 448 槽） | 26 | 每种策略 140 日结 / 28 周结 / 8 学期 / 1 毕业；5 种不同结局；无越权活动；属性未越界 |

**浏览器交互实测（Playwright，index.html / test.html / assign.html / map.html / dev.html，66 项全部通过）**

- 首屏：时间条 `大一上 / 第1周·周一·上午 / 08:00 / 0 / 448 槽`，17#，宿舍上午仅「睡懒觉」可执行，其余 7 个标注「时段不符」。
- 地图移动：选目的地 → 前往，位置更新、时间槽索引不变、`slotMinutes = 9`、钟点 `08:09`、属性不变。
- 行动：上课后时段变下午、`actionsDone = 1`、绩点 2.25 → 2.272、精力 75 → 63、日志出现「去上课」；吃饭 → 晚上；夜跑 → `daysFinished = 1`、进入周二上午、体质 60 → 64。
- 跳过本时段：只推进 1 槽（3 → 4），不计入行动数。
- 学期结算弹窗：第 64 槽后弹出「大一上 结束」，列出进入大一下、新解锁「基础竞赛」，关闭后顶部显示大一下、`termsFinished = 1`。
- 毕业结局弹窗：第 448 槽后弹出「毕业结算 · 四年结局」，展示结局名、描述、结语、最终统计与「再来四年」入口；结束后时间条显示「已毕业」、活动面板提示已结束、跳过按钮禁用。
- 响应式：1440 / 1180 / 1000 / 900 / 768 / 430 宽度均无横向溢出。
- 地址栏：`#demo=comm_male` → 22# 东校区；`?college=biz&major=m_biz&gender=女&seed=2026#demo=cs_male&to=se_teach3&act=act_class&instant=1` → URL 档案生效并自动移动上课。
- `test.html`：3 组卡片全部 PASS、0 条失败断言、无 JS 报错。
- `assign.html` / `map.html` / `dev.html`：回归正常、无 JS 报错。

**数据自检（`NLGG.dev.validator.run()`）**

```
ok: true · errors: 0 · warnings: 2（中医学、建筑学五年制按 4 年结算，属预期）
15 学院 / 52 专业 / 25 栋宿舍 / 46 节点 / 77 条边 / 29 活动 / 23 事件 / 8 NPC / 8 学期 / 28 周 / 448 时间槽
```

### 5.2 需要你手动确认

1. 双击 `index.html`，走一遍第一天：17# → 下拉选「第三教学楼」→ 前往 → 去上课 → 去东南食堂吃饭 → 去东运动场夜跑，确认钟点、时段、属性和日志的节奏符合直觉。
2. 点「跳过本时段」连续跳到第 1 学期末，看学期结算弹窗的文案与解锁提示是否清楚。
3. 在宿舍上午点「睡懒觉」、下午点「午睡」、晚上点「早睡」，确认休息类活动回复精力的幅度是否合理（觉得太松/太紧改 `activities.js` 的 `effects` 即可）。
4. 想直接看结局：打开 `index.html#to=se_teach3&act=act_class&instant=1` 已验证自动演示；看结局可在浏览器控制台执行 `while(!NLGG.game.engine.status().ended && NLGG.game.engine.status().position<447) NLGG.game.engine.wait(); NLGG.game.engine.wait()`，或在 `test.html` 看 5 种策略的结局表。
5. 若觉得四年太慢/太快：`timeline.terms[].weeks` 增删代表周，校验器会同步重算总槽数（`slotsPerWeek = 16`）；当前 4/4/3/3/4/3/4/3 = 28 周 = 448 槽。
6. 数值平衡（生活费 300、迟到 -0.03、周末没课 -0.04、学期及格线 1.6 等）都在 `timeline.settlement` 与 `activities.js`，按手感微调后重跑 `node tests/flow-test.cjs` 确认 5 种策略仍能打出不同结局。

## 6. 下一步（阶段 4 建议）

阶段 3 已经把「时间—活动—结算—结局」的主循环跑通。阶段 4 建议只做「剧情事件 + NPC」，不改时间与结算结构：

1. **事件触发**：`EventSystem.resolve` 接上 `events.js`（23 个事件、按学年 3/4/3/6 分布），在进入新学期第一周 / 关键时间槽弹出剧情卡，选项写属性与 `flags`（军训标兵、分流志愿、实习 offer 等）。
2. **NPC 与常驻关系**：8 个 NPC（5 个常驻）按学年出现在校园节点，首次对话解锁事件链；不做好感度恋爱线，只做「认识 / 聊一次 / 给个小加成」。
3. **学年节点过渡页**：大一开学、大二专业课、大三分流、大四毕设四个整屏过渡，对应 `gradeNodes.highlight` 的三个关键事件。
4. **大三分流标记**：在事件里写 `plan_kaoyan / plan_job / plan_civil` flags，让对应进度成长更快（`endings.evaluateEndings` 已支持 `plan` 条件）。
5. **正式存档**：把运行档案（`attrs / timeIndex / unlocked / flags / log / ending`）接入 `SaveSystem` 与 `localStorage`，支持中途退出后继续。
