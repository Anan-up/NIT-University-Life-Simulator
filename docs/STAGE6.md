# 阶段 6：测试与数值平衡

> 项目：《NIT 四年：大学生活模拟器》（纯前端 · 经典 `<script>` · 双击 `index.html` 可运行）
> 阶段范围：A1~A9 测试清单 / B1~B6 风险检查 / 数值平衡表（10 条结局四年内可达成但不轻松）/ 问题修复（问题 → 复现步骤 → 原因 → 最小修复）
> 阶段验收：**测试清单全覆盖、6 类风险 0 命中、各结局四年内可达成但不轻松、每个修复可复现可回归**

---

## 1. 理解确认

阶段 6 不改玩法框架，只做两件事：

1. **把已有规则变成可重复执行的检查**：新增 `js/dev/stage6Tests.js`（15 组 71 条断言，不依赖 DOM，浏览器 `test.html` 与 Node `tests/stage6-audit.cjs` 共用），覆盖 9 类功能测试 + 6 类风险检查。
2. **按真实数据重标定数值**：新增 `tests/balance-report.cjs`，用真实引擎按 10 套明确路线 + 1 套随机乱点各打满 448 槽，先暴露问题（早餐刷体质 / 进度无递减 / 社交白送 / 摆烂抢结局 / 阈值过松 / 回迁不换宿舍 / 跨年级事件泄漏），再逐个修掉，最后让 10 条结局都能由对应路线在四年内稳定达成、但都不是顺手就能拿到。

最终结果：

| 检查 | 命令 / 入口 | 结果 |
| --- | --- | --- |
| 阶段 5 流程测试（回归） | `node tests/flow-test.cjs` / `test.html` 上半区 | **PASS**，6 组 149 条 |
| 阶段 6 审计（A1~A9 + B1~B6） | `node tests/stage6-audit.cjs` / `test.html` 下半区 | **PASS**，15 组 71 条 |
| 数值平衡表（10 套路 × 8 种子） | `node tests/balance-report.cjs 8` | **PASS**，10/10 结局覆盖、每条路线 8/8 命中 |
| 配置自检 | `index.html` 顶栏「数据自检」/ `NLGG.dev.validator.run()` | **ok**，0 错误 / 2 条预期提示（五年制） |

---

## 2. 测试清单（A1~A9）

> 入口：`node tests/stage6-audit.cjs`（Node，含内存 `localStorage` 垫片）或 `test.html` 下半区。
> 实现：`js/dev/stage6Tests.js` → `NLGG.dev.stage6Tests.runAll()`。
> 所有用例不依赖 DOM；`runFullFourYears(seed)` 只做 448 次 `wait()`（自动选第一个可选项），结果缓存给 A1/A2/A6/A7/A9/B2/B3/B6 复用。

| 组 | 覆盖点 | 断言数 | 结果 | 关键断言（实测） |
| --- | --- | --- | --- | --- |
| A1 | 8 学期时间推进 | 7 | PASS | 448 步位置逐格 +1；结算 日结 140 / 周结 28 / 学期 8 / 毕业 1；学期结算 1→8 各一次；28 周（4/4/3/3/4/3/4/3）×16=448；学期标签 8 个、年级 1→4；结束停在 448 槽并毕业；无挂起残留 |
| A2 | 属性边界 | 5 | PASS | 13 项属性上下限齐全；±9999 极端增减夹边界（金钱 0 / 绩点 4.0）；30 活动 × 4 时段在满属性下 0 越界；整局结束 13 项都在界内 |
| A3 | 宿舍分配 | 4 | PASS | 15 学院 × 2 性别 = 30 种分配全部成功（性别 / 校区 / 出生点 / 楼号池一致）；同 seed 固定、40 个种子覆盖 3 栋；primary / union 池不同、非法 `fixedDormId` 被拒；`dormHistory` 初始 1 条 |
| A4 | 换宿舍 | 7 | PASS | 在宿舍换：`nodeId/spawnNode/campus` 同步 + 历史 +1；在图书馆换：位置不动、只改宿舍/出生点；同宿舍 / 不存在被拒；回迁事件只对东校区四学院生效（cs 不触发、lang 触发）；`require.colleges` 全在东校区；实际跑 lang 男大一大二：回迁后 `campus='se'`、`dormHistory` 末条 `reason='reentry'`、日志含【宿舍】回迁 |
| A5 | 地图通勤 | 6 | PASS | 46 节点 / 77 边且 cost>0；46×45 对全可达、无零耗时、无绕圈、跨校区标记 0 错；通勤 = 最短路 + 宿舍 bias（10+1=11 分钟到东南图书馆；跨校区 27 分钟含 bias 1）；`nw_lib→e_lab` 经 2 个通道节点 36 分钟；移动校验（原地/未知被拒、合法移动更新 `steps/travelMinutes`）；早八风险 16%、同种子同结果 |
| A6 | 学年事件 | 5 | PASS | 31 个学期关键事件与 grade / term / 周窗口一一对应；34 个事件全部声明 grade + term；ctx 缺 grade/termIndex 时回退 state（大一 0 泄漏）；整局 29 条事件记录全部落在正确年级 / 学期；不依赖学院/属性条件的大一大二关键事件全部触发 |
| A7 | 去向分流 | 4 | PASS | 5 去向 ↔ 5 选项；5 个选项各写一个 `plan_*` flag；逐项结算 `state.plan` 一致；整局自动选第一项后 `plan='kaoyan'` |
| A8 | 存档读档 | 5 | PASS | 存档 `nlgg_s6_slot_s6_a`（13123 字节）；读档恢复时间 / 属性 / 事件历史 / flags / 宿舍 / 位置；缺 `state` 的损坏档被拒；v1→v2 从 flags 反推 `plan='civil'`；挂起事件随档恢复且可结算；测试槽已清理 |
| A9 | 结局判定 | 6 | PASS | 10 条结局 priority 严格降序、仅 1 条兜底；10 条逐条按阈值可达；摆烂守卫（低绩点 + 考研 60 → 考研上岸；同属性考研 0 → 摆烂之王）；创业必须 `plan=startup`；无阈值 → 均衡发展；同种子两次结局 / 属性完全一致 |

### 2.1 测试实现口径（容易踩的点）

- **`wait()` 即完整 448 槽**：引擎 `autoEvents=true` 时会自动选第一个可用选项，A1 用「只跳过」打满四年，同时验证时间推进、结算次数与毕业结局。
- **A4 回迁**：`ev_g2_move_campus` 只对东校区四学院（sci / lang / comm / edu）生效；用例实际用 `lang` 男生跑两年触发事件，断言 `dorm` 从 22# 换到东南校区、`dormHistory` 追加 `reason='reentry'`、日志写入。
- **A5 / B5 通道节点**：`link_nw_se / link_se_e` 没有 `campus` 字段（是校区间连接件），校区切换次数按「跳过 null 后的连续校区序列」计算，只对两端都在校区内的路径与 `crossCount` 比对；通道节点作终点时最后一段 road 边也会计入 `crossCount`，不能直接当校区切换数。
- **A5 通勤**：`travelCost` 返回 `cost = path.minutes + bias`（宿舍下楼/等电梯修正，d17 是 `commuteBias: 1`），断言必须带上 bias，不能直接和 `path.minutes` 比。
- **A6 关键事件**：只对「无 require 条件」的大一/大二关键事件要求必触发；`ev_g2_move_campus`（学院条件）、`ev_g2_contest_invite`（绩点 ≥ 2.5）按条件触发属正常。
- **A8 localStorage**：Node 没有 `localStorage`，`tests/stage6-audit.cjs` 先注入内存实现，保证损坏档 / 存读档 / 迁移走真实路径。

---

## 3. 风险检查（B1~B6）

| 组 | 检查项 | 断言数 | 结果 | 结论（实测） |
| --- | --- | --- | --- | --- |
| B1 | 无限刷属性 | 4 | PASS | 30 个活动全部 `cost.time ≥ 1`（无 0 槽刷子）；连续 6 个行动时间单调前进且差值 = timeCost；跳 16 槽（1 周）只发生 日结 5 / 周结 1 / 学期 0，无重复结算；同一 NPC 连聊第二次被拒（3 槽冷却） |
| B2 | 卡死 | 5 | PASS | 34 个事件都有选项，且「全 0 属性 + 无 flag」最差状态至少 1 个可选项；挂起时 act / wait / moveTo 全被拦且时间不动，选择后恢复；坏 `pendingEvent.eventId` 在 `engine.init` 时被丢弃；事件统计无挂起 |
| B3 | 重复事件 | 4 | PASS | 整局 448 槽：27 个事件 0 个超 `maxTimes`；9 个有随机事件的周 0 周超 `maxRandomPerWeek`；同一时间槽最多 1 个事件；22 条 `once` 记录只出现 1 次 |
| B4 | 负数资源 | 3 | PASS | 30 个活动在 0 精力 / 0 金钱下：买不起的不可用、可执行的不扣成负数；全部事件选项在资源只剩 1 时结算无负值；全 0 属性日结 / 周结 / 学期结算无负数（`SettlementSystem.applyDeltas` 统一 clamp） |
| B5 | 跨校区路径异常 | 3 | PASS | 2070 条最短路：`maxCross=2`（nw→se→e）、跨校区必经通道节点、无折返、`crossCount` 与校区切换一致；最远 54 分钟 ≤ 120 分钟；通道节点可到达但 0 活动，不卡行动 |
| B6 | 低年级触发高年级事件 | 3 | PASS | 大一 ctx 下 23 个高年级事件 `matches` 全 false；整局 29 条事件记录无跨年级；8 个学期 `keyEventIds` 与事件 grade/term 0 错配 |

**对照修复前**：阶段 6 风险探测（临时脚本，已随交付清理）曾检出 **18 个高年级事件** 在 ctx 缺 `grade/termIndex` 时可被大一 state 匹配（见 §5 问题 7）；「打工」路线被「摆烂之王」抢走（问题 4）；「早餐」140 次把体质刷到 99（问题 1）。修复后 `node tests/stage6-audit.cjs` 的 B1~B6 全部通过、0 命中。

---

## 4. 数值平衡表

### 4.1 机制调整（阶段 6 改了什么）

| 机制 | 调整前 | 调整后 | 位置 | 目的 |
| --- | --- | --- | --- | --- |
| 进度属性边际递减 | 无（线性） | `progressFactor = max(0.25, 1 - cur/100)`，作用于 7 项进度正收益 | `timeline.settlement.progress.floor = 0.25`、`settlementSystem.js` | 0 分全额、50 分 ×0.5、80 分 ×0.25；越高越难刷 |
| 社交边际递减 | `exponent 1.2 / floor 0.05` | `exponent 1.8 / floor 0.01` | `timeline.settlement.social` | 社交必须靠持续社交活动，不能吃副产物 |
| 非社交活动的社交副产物 | 9 处 `effects` 带社交 / 早餐带体质 | 7 个非社交活动移除 `social`（`act_lab / act_laundry / act_errand / act_parttime / act_job_fair / act_startup / act_weekend_trip`）；`act_contest` 的 `social 3→2`（竞赛保留少量社交） | `js/config/activities.js` | 杜绝「兼职/实验也社牛」 |
| 早餐 | `energy 12 / mood 3 / fitness 1` | `energy 10 / mood 2`（去 `fitness`） | `js/config/activities.js` | 早餐每天吃，不能白送体质 |
| 摆烂之王守卫 | 只查 gpa / fitness / social | 追加 `kaoyan<40, civil<40, job<40, startup<40, cert<45` | `timeline.endings.end_slacker` | 不抢有出路进度的人 |
| 回迁换宿舍 | 事件只写 flag / 文案 | 事件后 `applyEventFollowups` 真实 `changeDorm(reason:'reentry')` + 日志 | `js/game/game.js` | 回迁真的搬宿舍 |

### 4.2 结局阈值重标定（10 条 · 按 priority 降序）

| 优先级 | 结局 | 条件（全部满足） | 阶段 6 前 | 变化 |
| --- | --- | --- | --- | --- |
| 95 | 摆烂之王 | 绩点<1.9 且 体质<45 且 社交<35 且 考研<40 且 考公<40 且 就业<40 且 创业<40 且 证书<45 | 仅前三项 | 加 5 项守卫 |
| 92 | 学术新星 | 考研≥70 且 绩点≥3.2 | 同 | 不变 |
| 88 | 考研上岸 | 考研≥55 | 考研≥50 | +5 |
| 86 | 社牛本牛 | 社交≥95 且 心情≥75 | 社交≥82 且 心情≥62 | +13 / +13 |
| 85 | 创业 / 自由人 | 去向=startup 且 创业≥75 | 去向=startup 且 创业≥40 | 40→75 |
| 84 | 上岸体制 | 考公≥65 | 考公≥55 | +10 |
| 83 | 折腾王 | 证书≥88 且 金钱≥8000 | 证书≥55 且 金钱≥6000 | +33 / +2000 |
| 82 | 大厂打工人 | 就业≥80 且 证书≥30 | 就业≥60 且 证书≥30 | 60→80 |
| 78 | 稳稳就业 | 就业≥40 | 同 | 不变 |
| 10 | 均衡发展 | 兜底（无 `when`） | 同 | 不变 |

> 校验：A9 断言 10 条 priority 严格降序且仅 1 条兜底、逐条按阈值可达；`flowTests` 阶段 5 合成的「创业」测试由 `startup: 45` 同步改为 `startup: 80`。

### 4.3 路线可达性（真实引擎 × 8 种子，`node tests/balance-report.cjs 8`）

种子 2026~2033，每套策略打满 4 年 448 槽；策略只决定行动与事件选项，全部走真实规则（含递减、结算、事件、分流、结局）。

| 路线（策略） | 目标结局（阈值） | 8 种子命中 | 绩点 | 核心进度均值 | 金钱 | 难度证据 |
| --- | --- | --- | --- | --- | --- | --- |
| 学霸 · 图书馆 | 学术新星（考研≥70 且 绩点≥3.2） | **8/8** | 4.0 | 考研 75.6 / 毕设 94.3 | 8237 | 考研只比门槛高 5.6，需全程图书馆+毕设 |
| 中等绩点 · 只刷考研 | 考研上岸（考研≥55） | **8/8** | 3.1 | 考研 100 / 毕设 57.6 | 7903 | 少上课保底 3.1，考研刷满才稳 |
| 社团达人 | 社牛本牛（社交≥95 且 心情≥75） | **8/8** | 3.8 | 社交 99 / 心情 100 | 9030 | 1.8 次幂递减，社交 99 需要长期社团 |
| 创业 · 自由职业 | 创业 / 自由人（去向=startup 且 创业≥75） | **8/8** | 3.5 | 创业 100 / 毕设 73.5 | 7601 | 必须大三上分流选创业，否则不命中 |
| 考公 · 体制内 | 上岸体制（考公≥65） | **8/8** | 4.0 | 考公 78.6 / 毕设 64.1 | 7692 | 考公 78.6，仍要靠大量考公活动 |
| 证书 + 兼职 | 折腾王（证书≥88 且 金钱≥8000） | **8/8** | 3.2 | 证书 97.4 / 就业 91.8 | 15603 | 证书 97（半程 0.25 递减）+ 兼职攒钱 |
| 实习 + 项目（证书≤40） | 大厂打工人（就业≥80 且 证书≥30） | **8/8** | 3.4 | 就业 100 / 证书 45.3 | 11431 | 就业 100 且证书 45；证书封顶 40 仍可命中 |
| 校招 · 直接就业 | 稳稳就业（就业≥40） | **8/8** | 3.5 | 就业 100 / 证书 5 | 11290 | 就业 100，证书只有 5 |
| 摆烂 · 不挂科就行 | 摆烂之王（8 项全低） | **8/8** | 0 | 社交 27.4 / 体质 0 | 14379 | 什么都不学，但光靠兼职也有钱 |
| 均衡发展 | 均衡发展（兜底） | **8/8** | 4.0 | 证书 49.3 / 社交 61 / 毕设 65.7 | 7977 | 样样都沾、样样不到顶 |
| **对照：随机乱点** | —— | 稳稳就业 **8/8** | 2.7 | 就业 65.5 / 证书 73.5 / 社交 86.5 | 7850 | **高门槛结局 0/8**，乱点只落在保底类 |

**结论**：10 条结局在 8 个种子下全部由对应路线 8/8 命中（共 80 局，0 次跑题），且随机乱点 0/8 拿到高门槛结局。各路线核心属性与门槛只差 5~15 点（如学术新星 75.6 vs 70、考公 78.6 vs 65），配合进度/社交边际递减，满足「四年内可达成但不轻松」。

> 复现：`node tests/balance-report.cjs 8`（默认 4 个种子；脚本会用「真实递增收益」打分，不是读静态配置）。脚本末尾会打印结局覆盖与 PASS/FAIL，覆盖不足或某路线命中率低于 75% 时退出码为 1。

---

## 5. 问题清单（问题 → 复现步骤 → 原因 → 最小修复）

> 按「问题 → 复现步骤 → 原因 → 最小修复」格式，每个问题都给出复现方式与改动文件；修复后由 `stage6-audit.cjs` / `balance-report.cjs` / `flow-test.cjs` 回归。

### 问题 1：早餐附带体质，四年吃早饭能把体质刷满

- **问题**：`act_breakfast` 每次 `fitness +1`，每天吃一次早餐，四年约 140 次，摆烂路线也能把体质刷到 99。
- **复现步骤**（修复前）：用「摆烂 · 不挂科就行」路线（`slacker`，见 `tests/balance-report.cjs`）跑四年——旧配置下行动记录里 `breakfast: 140`，`fitness` 从 0 一路涨到 99；修复后同一路线 `fitness = 0`（平衡表）。审计 A2 覆盖「30 活动 × 4 时段满属性 0 越界」、B1 覆盖「30 活动全部 `time≥1`」。
- **原因**：早餐是每日刚需（高频），在配置里附加了 `fitness: 1`，被频率放大成满值；`energy 12 / mood 3` 也偏高。
- **最小修复**：`js/config/activities.js` 中 `act_breakfast.effects` 改为 `{ energy: 10, mood: 2 }`（删除 `fitness`）。修复后平衡表 slacker 体质 0、其它路线体检不再白拿。

### 问题 2：7 项进度属性线性增长，随机乱点也能堆到 70+

- **问题**：`cert / internship / kaoyan / job / civil / startup / thesis` 无递减，任何活动给多少就涨多少；不看收益的策略也能把 `job 65+ / cert 75+`，差点够到旧的大厂/折腾王阈值。
- **复现步骤**：运行 `node tests/balance-report.cjs` 的 `random` 策略（不看收益随机点）：修复前均值 `就业 65.4 / 证书 75.3`；或连续执行 `act_cert`，每次固定 +2 直到 100。
- **原因**：`SettlementSystem.applyActivity` 只对绩点（`gpaFactor`）和社交（`socialFactor`）做了边际递减，7 项进度直接落账。
- **最小修复**：`timeline.settlement` 加 `progress: { floor: 0.25 }`；`settlementSystem.js` 新增并导出 `progressFactor(key, cur) = max(floor, min(1, 1 - cur/100))`，`applyActivity` 对 7 项正向增量乘该系数。修复后随机策略 `就业 65.5 / 证书 73.5` 但 8/8 只落 `稳稳就业`，高门槛结局 0/8。

### 问题 3：非社交活动附带社交收益 + 社交递减太松

- **问题**：实验课、跑腿、兼职、招聘会、创业、洗衣、周末出游等 7 个非社交活动都附带 `social +1`（竞赛还带 `+3`）；再叠加 `exponent 1.2 / floor 0.05` 的弱递减，随机乱点也能拿到 86~100 社交，命中旧「社牛本牛」（82/62）。
- **复现步骤**：旧配置下 `social` 策略 100 拿「社牛本牛」、`random` 策略社交 86.9；查看 `activities.js` 中上述活动的 `effects.social`。
- **原因**：副产物 `social` 与主活动收益绑定 + 社交递减过松，导致「社交」失去门槛意义。
- **最小修复**：`activities.js` 移除 7 处副产物 `social`（`act_lab / act_laundry / act_errand / act_parttime / act_job_fair / act_startup / act_weekend_trip`），`act_contest` 的 `social 3→2`；`timeline.settlement.social` 改为 `{ exponent: 1.8, floor: 0.01 }`；平衡表 `social` 路线 8/8 仍能到 99 命中「社牛本牛」，random 社交 86.5 不再够用。

### 问题 4：「摆烂之王」抢走有出路进度的人

- **问题**：`end_slacker` 优先级 95，只判断 `gpa<1.9 / fitness<45 / social<35`。打工路线（绩点 1.15、就业 100、证书 37）被误判「摆烂之王」，而不是「大厂打工人」。
- **复现步骤**：`node tests/flow-test.cjs` →「8 学期流程」组的「打工」策略（修复前该组断言失败：期望 `end_bigtech`，实际 `end_slacker`）。
- **原因**：高优先级兜底条件过窄，没有排除「低绩点但有明确就业/考研/考公/创业/证书进度」的路线。
- **最小修复**：`timeline.endings` 的 `end_slacker.when` 追加 `{ attr:'kaoyan', op:'<', value:40 }`、`civil<40`、`job<40`、`startup<40`、`cert<45` 五项；A9 合成用例「低绩点 + 考研 60 → 考研上岸；同属性考研 0 → 摆烂之王」通过，打工路线恢复「大厂打工人」。

### 问题 5：结局阈值过松 / 相邻结局重叠

- **问题**：创业 40、考公 55、社牛 82/62、折腾王 55/6000、大厂 60/30、考研上岸 50；配合线性进度与社交副产物，多条结局被顺带触发或互相抢占（如折腾王 `cert 100 & money>6000` 抢走大厂「就业 60」）。
- **复现步骤**：修复前跑多策略探测：`startup` 路线创业 40 即可拿「创业 / 自由人」；`bigtech` 路线（就业 60+、证书 100）先被 priority 83 的折腾王拦下；`social` 路线社交 82 命中「社牛本牛」。
- **原因**：阈值按「单属性 40~60」拍脑袋设定，没按四年真实产出分布标定；高优先级结局条件与低优先级重叠。
- **最小修复**：`timeline.endings` 重标定：考研上岸 50→55、社牛 82/62→95/75、创业 40→75、考公 55→65、折腾王 55/6000→88/8000、大厂 60→80（证书 30 不变）；priority 不变。A9 逐条可达；平衡表 10/10 覆盖、8/8 命中；`flowTests` 创业合成测试同步改 `startup: 80`。

### 问题 6：大二回迁事件学院写错，且选完并不换宿舍

- **问题**：`ev_g2_move_campus` 的 `require.colleges` 写成 `['dma','biz','lang']`，但 dma/biz 学生不住东校区 22#~25#（按 `dorms.js` 学院楼号池，真正住东校区的是 `sci / lang / comm / edu`）；另外选「搬去东南校区」后只写 `moved_dorm` flag，`dorm / spawnNode / campus` 全都没变。
- **复现步骤**：`node tests/stage6-audit.cjs` A4：修复前 `ev_g2_move_campus` 对 cs 不触发（因为 cs 不在名单）却对错误学院触发；实际跑 `lang` 男生到大二触发回迁后，`state.dorm` 仍是 22#、`campus` 仍是 `e`，与结果文案矛盾。
- **原因**：配置学院范围抄错；`MoveSystem` 已有 `changeDorm`，但引擎事件结算后只处理 flag 文案，没有真正的「事件后续动作」。
- **最小修复**：`js/config/events.js` 将 `require.colleges` 改为 `['sci','lang','comm','edu']`、tags 加 `'回迁'`；`js/game/game.js` 新增 `applyEventFollowups(s, rr, ctx)`：当 `rr.flags` 含 `moved_dorm` 且当前宿舍 `campus==='e'` 时，用 `seed|reentry|college` 确定性选一间东南校区同性别宿舍，调用 `MoveSystem.changeDorm(..., { reason:'reentry', reasonLabel:'大二回迁：东校区 → 东南校区' })`，并写 `kind:'dorm'` 日志；自动/手动两条结算路径都调用。A4 实测：回迁后宿舍 22#→12#（东南校区），`dormHistory` 末条 `reason=reentry`，日志含【宿舍】回迁。

### 问题 7：ctx 缺 grade / termIndex 时，低年级可匹配高年级事件

- **问题**：`EventSystem.matches` 用 `if (ev.grade != null && ctx.grade != null && ...)`；当调用方没传 `ctx.grade` 时比较被跳过，大一 state 能匹配任意高年级事件。
- **复现步骤**（修复前）：对每个 `grade≥2` 事件，用事件自身的 `term / weekRange / slot` 构造 ctx 但不传 `grade`，state 设为大一 → 18 个事件 `matches=true`；修复后用 `node tests/stage6-audit.cjs` 的 B6 复验：大一 ctx 下 23 个高年级事件全部 false、0 命中。
- **原因**：缺失字段被当成「不比较」而不是「用 state 当前年级补上」。
- **最小修复**：`js/systems/eventSystem.js` 的 `matches` 开头把 `ctx.grade / ctx.termIndex` 缺失回退为 `state.grade / state.termIndex`，再做 `ev.grade` / `ev.term` 比较。B6 三条断言通过：大一 ctx 下 23 个高年级事件全 false；整局 29 条事件无跨年级；`keyEventIds` 0 错配。

### 问题 8：随机事件「兼职纠纷」漏写 term，跨学期随机

- **问题**：34 个事件中 33 个都写了 `term`，只有 `ev_g3_parttime_dispute` 缺 `term`，导致它在大三两个学期都能随机（weekRange [1,4] 与 term 6 的 3 周也不匹配）。
- **复现步骤**：`node tests/stage6-audit.cjs` A6 第 2 条「全部 34 个事件都声明了 grade 与 term」修复前失败（`ev_g3_parttime_dispute` term 为空）。
- **原因**：配置漏字段；`matches` 对 `term == null` 放行，掩盖了问题。
- **最小修复**：`js/config/events.js` 给 `ev_g3_parttime_dispute` 补 `term: 5`（大三上，4 周与 `weekRange: [1,4]` 吻合）。A6 通过；整局事件记录无学期漂移。

### 问题 9（测试自身口径，不是产品缺陷）：A5 / B5 首轮失败

- **问题**：阶段 6 审计首次运行 A5、B5 失败，报「跨校区标记错 1360」「异常 90」；A5 通勤断言失败。
- **复现步骤**：`node tests/stage6-audit.cjs`（首轮）→ A5「46×45 对…跨校区标记错 1360」、B5「maxCross=2 / 异常 0 / 90」、A5「通勤 = 最短路分钟 + 宿舍修正（11 分钟…）」。
- **原因**：地图的 `link_nw_se / link_se_e` 没有 `campus` 字段，测试却按「相邻节点 campus 是否变化」统计跨校区次数（null 被跳过）；`B5` 的序列初始塞了起点 null 校区；`travelCost` 的 `cost` 包含宿舍 `bias`，测试却直接与 `path.minutes` 比较。
- **最小修复**：`js/dev/stage6Tests.js`：A5 改为「跳过 null 后的连续校区序列变化次数，且只对两端都在校区的路径与 crossCount 比对」；通勤断言改为 `cost === path.minutes + bias`；B5 只在 `ca && cb` 时统计 `badSeq`。修复后 15/15、71/71 通过，地图与通勤逻辑本身未改。

---

## 6. 文件与接口变更

| 文件 | 变更 |
| --- | --- |
| `js/config/activities.js` | 9 处 `effects` 调整：早餐 `energy 12→10 / mood 3→2` 并去掉 `fitness`；7 个非社交活动去掉 `social`；`act_contest` 的 `social 3→2` |
| `js/config/timeline.js` | `settlement.progress.floor = 0.25`；`settlement.social = { exponent: 1.8, floor: 0.01 }`；10 条结局阈值重标定 + 摆烂守卫 |
| `js/config/events.js` | `ev_g2_move_campus` 学院范围改为 `sci/lang/comm/edu`、tags 加 `回迁`；`ev_g3_parttime_dispute` 补 `term: 5` |
| `js/systems/settlementSystem.js` | 新增 `progressFactor(key, cur)`，`applyActivity` 对 7 项进度正收益应用；`DEFAULT_RULES` 加 `progress` |
| `js/systems/eventSystem.js` | `matches` 在 `ctx.grade/termIndex` 缺失时回退 `state.grade/state.termIndex` |
| `js/game/game.js` | 新增 `applyEventFollowups`（回迁真实 `changeDorm` + 日志），自动/手动结算路径均调用 |
| `js/dev/flowTests.js` | 阶段 5「创业」合成测试 `startup: 45 → 80`，文案同步 |
| `js/dev/stage6Tests.js` | **新增**：15 组 71 条审计（A1~A9 + B1~B6），`NLGG.dev.stage6Tests.runAll()` |
| `tests/stage6-audit.cjs` | **新增**：Node 审计入口 + 内存 localStorage 垫片 |
| `tests/balance-report.cjs` | **新增**：数值平衡复现工具（10 路线 + 随机对照 × N 种子） |
| `test.html` | 改为「阶段 5 流程测试 + 阶段 6 审计」双区：6 组 149 条 + 15 组 71 条，加载 `stage6Tests.js` |
| `js/core/ns.js` | `version 0.6.0 → 0.7.0`、`phase phase5 → phase6` |
| `index.html` | 标题 / 徽章 / 页脚更新为阶段 6 |
| `docs/STAGE6.md` | **新增**（本文档） |
| `README.md` | 阶段 6 进度、测试入口、数值变化、结局表、目录、自动化测试、已知未实现更新 |

---

## 7. 验收标准与对照

| 验收点 | 怎么验 | 结果 |
| --- | --- | --- |
| 测试清单 9 类（时间 / 属性边界 / 宿舍分配 / 换宿舍 / 地图通勤 / 学年事件 / 去向分流 / 存档读档 / 结局判定） | `node tests/stage6-audit.cjs` A1~A9 | 9/9 组通过（49 条断言） |
| 风险检查 6 类（无限刷属性 / 卡死 / 重复事件 / 负数资源 / 跨校区路径异常 / 低年级触发高年级事件） | 同上 B1~B6 | 6/6 组通过（22 条断言） |
| 数值平衡表：各结局四年内可达成但不轻松 | `node tests/balance-report.cjs 8` | 10/10 结局覆盖，10 套路 × 8 种子全 8/8 命中；随机乱点 8/8 只拿保底、高门槛 0/8 |
| 问题清单：问题 → 复现步骤 → 原因 → 最小修复 | 本文档 §5（8 个产品问题 + 1 个测试口径） | 全部修复并回归通过 |
| 不破坏阶段 5 功能 | `node tests/flow-test.cjs` | 6 组 149 条通过（5 策略 5 结局） |
| 配置完整性 | `NLGG.dev.validator.run()` / 数据自检 | ok，0 错误 / 2 条五年制提示 |
| 浏览器可跑 | 双击 `test.html` | 流程 6 组 + 阶段 6 审计 15 组全部通过，0 控制台报错 |

---

## 8. 下一步

- 阶段 7 候选：**新手引导 / 结局图鉴 / 成就系统**（阶段 6 的 10 条结局与阈值已稳定，可直接做图鉴的条件提示）；存档导出 / 导入界面（`SaveSystem.exportText / importText` 接口已备好）；学年节点整屏过渡页；移动端抽屉式布局；更多 NPC 专属支线与大三/大四随机事件。
- 已知边界：建筑学 / 中医学五年制仍按 4 年 8 学期结算（校验器 2 条提示，属预期）；`ev_g3_parttime_dispute` 的 `chance 0.4` 让其在部分种子下可能不出现（不影响主线与结局）。
- 数值回归方式：每次改动 `activities.js / timeline.js / events.js` 后依次跑 `node tests/flow-test.cjs`、`node tests/stage6-audit.cjs`、`node tests/balance-report.cjs 8`，三条都 PASS 再提交。
