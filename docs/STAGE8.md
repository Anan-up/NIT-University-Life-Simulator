# 阶段 8（P0 拓展）· 游戏内手机 / 通知系统

> 需求原文称「阶段 7」，但工程里的阶段 7 已是官方底图 2D 校园（`v0.8.0 / STAGE7.md`），因此本阶段顺延为 **阶段 8**：版本 `0.9.0 / phase8`，文档 `STAGE8.md`，功能即需求里的 P0 手机 / 通知系统。
>
> 范围：纯前端增量扩展——新增 `phoneData.js`（数据）、`phoneSystem.js`（逻辑）、`phoneUI.js`（DOM 面板）、`stage8.css`（样式）；只改引擎 `game.js` 的 3 个接入点（暂停闸 / 事件推送 / 槽推进）与 `gameUI.js` 的 3 个挂载点。**时间、属性、事件、宿舍分配、存档格式（v2）核心规则未改**。

---

## 1. 手机数据结构与 state 字段

### 1.1 state 新增字段（唯一入口：`state.phone`）

`js/game/state.js` 的运行时档案增加 `phone: null`，由 `PhoneSystem.ensure(state)` 在 `engine.init → ensureStats` 时补齐（新档 / 读档 / 重开都经过）。**旧档没有 phone 字段也能读**：ensure 会生成默认结构 + 2 条欢迎未读，不改存档版本（仍为 v2，`state.phone` 随 state 整体 JSON 序列化）。

```js
state.phone = {
  version: 1,
  unlocked: ['edu', 'wechat', 'wall', 'run', 'food', 'card'],  // 已解锁 App（默认 6 个，随存档保存）
  msgs: [                                                      // 通知中心：最新在前，最多 60 条
    { id: 'm12', app: 'wechat', group: 'counselor', kind: 'event',
      title: '事件提醒 · 期末复习周', text: '……', at: 12,
      atLabel: '大一上 · 第1周 周一 · 晚上', read: false, goto: 'wechat' }
  ],
  unread: { total: 3, byApp: { wechat: 1, edu: 2 } },          // 未读缓存（每次变更后 recalcUnread 重算）
  seq: 12,                                                     // 自增序号 → 消息 id = 'm' + seq

  groups: {                                                    // 4 个微信群，每群最多 40 条
    class:     { msgs: [{ from: '班长', text: '…', mine: false, at: 0, atLabel: '开学' }],
                 unread: 1, slotKey: '', slotCount: 0 },
    dorm:      { … }, club: { … }, counselor: { … }
  },
  courses: { picked: ['c_math'], crash: 1, attempts: 3, lastAttempt: { courseId, ok, crash, at },
             slotKey: '0', slotCount: 2 },                     // 选课 / 抢课崩溃（每槽最多 6 次尝试）
  grades: null,                                                // 预留缓存（成绩由 gradesOf 确定性生成）
  wall: { liked: ['w1'], bought: ['m1'], claimed: [] },        // 表白墙 / 集市互动记录
  run: { km: 6, runs: 3, weeks: { '1-1': 3 }, lastSlot: 2, termKey: 1, log: [{ t, km, week }] },  // 校园跑
  food: { orders: [{ id: 'fo1', kind: 'delivery', shop: '老街黄焖鸡', name: '老街黄焖鸡',
                     price: 22, queue: 0, at: 0, atLabel: '…', readyAt: 2, etaSlots: 2,
                     state: 'preparing' /* preparing | done | stolen | refunded | lost */,
                     handled: '' /* '' | 'appeal' | 'giveup' */ }],
          seq: 1, lastOrderSlot: 0 },                          // 订单最多 12 条
  card: { log: [{ t: '开学', text: '家长打款 · 校园卡充值', delta: 1500, balance: 1500 }], lost: false },  // 流水最多 30 条
  marks: { lastTermNotice: 1, lastWeekKey: '1-1' }             // 跨学期 / 跨周去重标记（防重复推送）
}
```

### 1.2 数据配置（`js/config/phoneData.js`）

| 键 | 内容 |
| --- | --- |
| `apps` | 6 个 App：`edu` 教务系统 / `wechat` 微信群 / `wall` 表白墙·集市 / `run` 校园跑 / `food` 外卖·食堂 / `card` 校园卡（含图标字、主色、副标题） |
| `groups` + `groupSeed` + `groupWeekly` + `groupReplyPool` | 4 个群（班级 / 宿舍 / 社团 / 辅导员通知）的开学消息、跨周自动消息模板、快捷回复、群友回复池 |
| `timetable` | 4 个年级 × 5 天 × 3 时段课表（课程名 / 地点 / 教师） |
| `courses` | 选课池 16 门（`terms` 声明开设学期；`hot` 标记热门课，抢课更易崩溃） |
| `wallBoards` + `wallPosts` | 表白墙 4 条 / 二手 5 条（带 `price`）/ 失物招领 4 条 |
| `food` | 3 个食堂窗口（各 2 个菜品 + `queueBase`）、3 家外卖（价格、`etaSlots`）、`stealRate 0.18`、`maxOrders 12` |
| `run` | `weekTarget 3` 次/周、`termTargetKm 60` km/学期、`kmPerRun 2` km/次 |
| `msgMax` | 通知中心上限 60 条 |
| `welcome` | 新档 2 条欢迎通知（教务系统 + 辅导员通知） |

### 1.3 防无限增长（四道上限 + 四道限流）

| 对象 | 上限 / 限流 | 实现位置 |
| --- | --- | --- |
| 通知中心 `msgs` | 60 条，超出丢最旧，未读随截断重算 | `PhoneSystem.trim / push` |
| 群消息 `groups[].msgs` | 每群 40 条（保留最新） | `trim / sendGroup / weeklyChatter` |
| 订单 `food.orders` | 12 条 | `orderFood` |
| 校园卡流水 / 跑步日志 | 30 条 / 10 条 | `cardLog / runCheckin` |
| 抢课 | 每时段最多 6 次尝试 → 之后提示「歇一会儿」 | `pickCourse`（`slotCount`） |
| 点餐 / 校园跑 / 群发言 | 每时段 1 单 / 1 次 / 每群 3 条 | `orderFood / runCheckin / sendGroup` |
| 自动消息 | 每学期 1 条（`lastTermNotice`）、每跨周每群 1 条（`lastWeekKey`）、事件 1 条/次 | `onSlotAdvance / onEventTriggered` |

---

## 2. 手机 UI 线框 + 文件清单

### 2.1 入口与抽屉（不遮地图）

```
顶栏：[手机 ③] [存档/读档] [重开] [新生报到] [流程测试] [数据自检]
                    │ 点击顶栏「手机」或右下角悬浮按钮 [📱 手机 ③]
                    ▼
┌─ 页面（1440 视口，三栏：左 292 | 中 地图 674 | 右 374）───────────────┐
│  …地图完整可见，手机抽屉贴在右侧（宽 384，top 70，高 min(690, 100vh-92)） │
│                                                    ┌───────────────┐ │
│                                                    │校园通 5G 08:00 已暂停 收起✕│
│                                                    │┌─────────────┐│ │
│                                                    ││ 手机屏幕（会变）││ │
│                                                    │└─────────────┘│ │
│                                                    └───────────────┘ │
│                  [手机打开中 · 时间已暂停（收起手机后继续）]（底部居中）      │
└────────────────────────────────────────────────────────────────────┘
```

- 无全屏遮罩：`#phone-panel` 是 `position: fixed`，1440 视口下 `panel.left = 1040 > map.right = 1016`，**与地图零重叠**；窄屏（≤1100px）面板贴右，点地图会先自动收起手机再移动。
- 顶栏按钮与 FAB 都带未读数字徽标（`#phone-badge` / `#phone-fab-badge`）；徽标 = 通知中心未读（`state.phone.unread.total`），微信群图标另叠加 4 个群的未读之和。
- 打开手机：`engine.pause('phone')` + 顶部/底部提示「时间已暂停」；收起（按钮 / ✕ / Esc）：`engine.resume('phone')`。

### 2.2 桌面（Home）

```
┌─────────────────────────────┐
│ 大一上 · 第1周 周一 · 上午     [未读 2] │
│ 计算机与软件学院 · 计算机科学与技术        │
│ ┌──────┐ ┌──────┐ ┌──────┐  │
│ │ 教 ① │ │ 微 ⑤ │ │ 墙   │  │  ← 图标角标 = 该 App 未读（微信含群未读）
│ │教务系统│ │微信群 │ │表白墙·集市│ │
│ │课表·成绩·选课│ │班级·宿舍·社团·辅导员│ │表白墙·二手·失物招领│ │
│ └──────┘ └──────┘ └──────┘  │
│ ┌──────┐ ┌──────┐ ┌──────┐  │
│ │ 跑   │ │ 饭   │ │ 卡   │  │
│ │校园跑 │ │外卖·食堂│ │校园卡 │  │
│ └──────┘ └──────┘ └──────┘  │
│ 通知中心            共 2 条 → │
│ ┌─────────────────────────┐ │
│ │[教务系统] 教务系统    大一上│ │
│ │[微信] 辅导员通知          │ │
│ └─────────────────────────┘ │
└─────────────────────────────┘
```

### 2.3 通知中心（消息倒序 / 未读高亮 / 全部已读）

```
┌─────────────────────────────┐
│ ← 桌面      通知中心      全部已读 │
│ ┌─────────────────────────┐ │
│ │[外卖·食堂] 外卖已送达      ●│ │  ← 未读：浅蓝底 + 左侧蓝条 + 红点
│ │ 「老街黄焖鸡」已送到宿舍楼下…   │ │
│ │ 大一上 · 第1周 周一 · 下午 · 点击查看│ │
│ ├─────────────────────────┤ │
│ │[教务系统] 选课成功         ●│ │
│ │ 已选上「高等数学（上）」…      │ │
│ └─────────────────────────┘ │
└─────────────────────────────┘
```

点击单条 → 标记已读并跳到 `goto` 对应 App（没有 goto 则原地刷新）；「全部已读」→ 未读清零、徽标消失。

### 2.4 六个 App 页面（简线框）

| App | 顶部 tab | 内容 | 可做的互动 |
| --- | --- | --- | --- |
| 教务系统 | 课表 / 成绩 / 选课 | 课表：周一~周五 chip + 当天上午/下午/晚上 3 格（当前节高亮「正在上」）；成绩：当前绩点 + 已结束学期逐门分数；选课：本学期 4~5 门，进度条「已选 34/60」 | **抢课** → 概率弹出红色「502 Bad Gateway · 教务系统崩溃了」卡片（刷新重试 / 算了）；成功则按钮变「已选上」 |
| 微信群 | —（群列表 → 群聊） | 4 个群：班级群（专业名动态）、宿舍群（`17# 宿舍群` 动态）、社团群、辅导员通知；群聊气泡左他右我 + 时间 | 快捷短语 chips + 输入框回复，群友会概率接话；打开群清该群未读 |
| 表白墙 · 集市 | 表白墙 / 校园集市 / 失物招领 | 帖子卡：作者、正文、时间、点赞数；二手带 ¥ 价格 | 点赞（可取消）/ 买下（扣校园卡余额、心情 +2、记流水）/ 失物登记（心情 +1），每帖只可一次，余额不足拒绝 |
| 校园跑 | — | 本学期 km / 60 km 进度条、本周打卡 n/3、累计次数、最近打卡记录 | 「去操场打卡 +2 km」：每时段 1 次；周目标 3 次 / 学期 60 km 达成推送通知 |
| 外卖 · 食堂 | 食堂点餐 / 外卖 | 我的订单（备餐中「还需 N 个时段」/ 已送达 / 被偷了 / 已赔付 / 已认栽）+ 3 个食堂窗口（排队人数 + 菜品）或 3 家外卖 | 点餐 / 下单（每时段 1 单、扣余额、记流水、推通知）；**被偷订单 →「申请赔付 / 认栽」** |
| 校园卡 | — | 绿色卡面：余额大字 + 状态标签 + 尾号；累计支出 / 入账 / 流水条数；消费记录列表 | 挂失 / 解挂（挂失后消费被拒）；消费与赔付自动记流水 |

### 2.5 文件清单

| 文件 | 变更 | 说明 |
| --- | --- | --- |
| `js/config/phoneData.js` | **新增** | 6 App、4 群、4 套课表、16 门选课、13 条墙帖、食堂/外卖、校园跑、欢迎通知 |
| `js/systems/phoneSystem.js` | **新增** | `NLGG.systems.phone`：ensure / push / 未读 / 6 个 App 逻辑 / 订单状态机 / 事件与槽推进钩子 |
| `js/game/phoneUI.js` | **新增** | `NLGG.game.phoneUI`：抽屉开关、桌面、通知中心、6 个 App 视图、事件委托、徽标 |
| `css/stage8.css` | **新增** | 手机壳、抽屉、App 网格、气泡、订单卡、校园卡等全部样式（含 ≤1100 / ≤620 响应式） |
| `js/game/game.js` | 增量改造 | `ensureStats` 补 `phone.ensure`；`triggerEventForSlot` 两处推事件；`finishSlot` 的 `t.next()` 后调 `onSlotAdvance`；新增 `pause / resume / isPaused / pauseReason`，`act` / `wait` 头部拦截 |
| `js/game/gameUI.js` | 增量改造 | `init` 末尾 `phoneUI.init()`；`applyLoadedState` 调 `phoneUI.onStateReplaced()`；地图 `click` 先收手机；导出 `NLGG.game.ui = { refresh, autosave }` |
| `js/game/state.js` | 增量 | 运行时档案增加 `phone: null` |
| `index.html` | 增量 | 顶栏「手机」按钮 + 暂停提示条 + FAB + 手机面板 + 引入 `stage8.css` 与 3 个脚本 |
| `js/core/ns.js` | 改动 | 版本 `0.9.0`、阶段 `phase8` |
| `js/dev/validator.js` | 增量 | 校验手机配置（6 App / 4 群 / 4 套课表 / 选课 / 墙帖板块 / 食堂外卖 / 校园跑），未加载 phoneData 的旧页面自动跳过 |
| `dev.html` | 增量 | 引入 `phoneData.js` / `phoneSystem.js` |
| `tests/stage8-phone-check.cjs` | **新增** | Node 自检 12 组 126 条 |
| `docs/STAGE8.md`、`README.md` | 新增 / 更新 | 本文档与 README 阶段 8 |

---

## 3. 最小实现代码（核心片段）

### 3.1 消息推送与未读（`phoneSystem.js`）

```js
function push(state, opts) {
  const phone = ensure(state);
  if (!phone) return null;
  const msg = pushRaw(state, phone, opts);   // unshift 到头部：最新在前
  trim(phone);                               // 60 条上限，超出丢最旧
  recalcUnread(phone);                       // 未读数从 msgs 重算，保证与列表一致
  emit(phone);                               // 通知 phoneUI 重绘 + 更新徽标
  return msg;
}

function recalcUnread(phone) {
  let total = 0; const by = {};
  phone.msgs.forEach(function (m) {
    if (m && !m.read) { total++; by[m.app] = (by[m.app] || 0) + 1; }
  });
  phone.unread = { total: total, byApp: by };
  return phone.unread;
}
```

### 3.2 引擎接入：暂停闸 + 事件推送 + 槽推进（`game.js`）

```js
// ① 暂停闸：手机打开时 act / wait 被拒绝，时间槽不前进；关闭后恢复
act: function (activityId) {
  if (!inited || !state) return { ok: false, reasons: ['游戏尚未初始化'] };
  if (apiPaused()) return { ok: false, paused: true, reasons: ['手机打开中，时间已暂停（先收起手机）'] };
  ...
}
wait: function () {
  if (!inited || !state) return { ok: false, reasons: ['游戏尚未初始化'] };
  if (apiPaused()) return { ok: false, paused: true, reasons: ['手机打开中，时间已暂停（先收起手机）'] };
  ...
}
// ② 事件触发 → 手机推送（自动 / 手动挂起都推；无 phoneSystem 的旧测试自动跳过）
function notifyPhoneEvent(s, ev, trig) {
  const ps = NLGG.systems && NLGG.systems.phone;
  if (ps && ps.onEventTriggered) ps.onEventTriggered(s, ev, { forced: !!(trig && trig.forced) });
}
// ③ 时间槽推进（finishSlot 里 t.next() 之后）→ 订单流转 / 新学期提醒 / 跨周群消息
function notifyPhoneSlot(s, prevSlot) {
  const ps = NLGG.systems && NLGG.systems.phone;
  if (ps && ps.onSlotAdvance) ps.onSlotAdvance(s, prevSlot);
}
```

### 3.3 事件与槽推进钩子（`phoneSystem.js`）

```js
function onEventTriggered(state, ev, opts) {
  return push(state, {
    app: 'wechat', group: 'counselor', kind: 'event',
    title: '事件提醒 · ' + (ev.title || '新事件'),
    text: (ev.desc || '').slice(0, 66) + (opts && opts.forced ? '（周末补触发）' : ''),
    goto: 'wechat'
  });
}

function onSlotAdvance(state, prevSlot) {
  const phone = ensure(state), slot = nowSlot();
  if (!phone || !slot) return;
  tickOrders(state, slot);                                    // 到点订单：送达 / 被偷（每单一次）
  if (phone.marks.lastTermNotice !== slot.termIndex) {        // 每学期 1 条教务提醒
    phone.marks.lastTermNotice = slot.termIndex;
    pushRaw(state, phone, { app: 'edu', kind: 'notice', title: '新学期 · ' + slot.termLabel, ... });
  }
  const wk = slot.termIndex + '-' + slot.weekIndex;           // 每跨周：各群 1 条自动消息
  if (phone.marks.lastWeekKey !== wk) { phone.marks.lastWeekKey = wk; weeklyChatter(state, phone, slot); }
  trim(phone); recalcUnread(phone); emit(phone);
}
```

### 3.4 抢课崩溃（教务）

```js
const r = rng(state, 'pick|' + courseId + '|' + key + '|' + phone.courses.attempts)();
const crash = r < (c.hot ? 0.55 : 0.28);          // 热门 55% / 普通 28%，同 seed 同槽同结果
if (crash) {
  phone.courses.crash++;
  push(state, { app: 'edu', kind: 'alert', title: '教务系统崩溃（502）',
                text: '抢「' + c.name + '」时教务系统开小差了…', goto: 'edu' });
  return { ok: false, crash: true, msg: '教务系统崩溃（502），请重试' };
}
phone.courses.picked.push(courseId);
```

### 3.5 外卖订单状态机（下单 → 送达 / 被偷 → 申诉 / 认栽）

```js
// 下单：每时段 1 单，扣余额（SettlementSystem.applyDeltas 保证不为负），写卡流水，推通知
orderFood(state, { kind: 'delivery', shopId: 'o1' })
// 槽推进：preparing 且 slot.position >= readyAt →
//   外卖且 rng(seed|'food|'+id+'|'+readyAt) < 0.18 → state='stolen' + 推「外卖被偷了！」未读
//   否则 state='done' + 心情 +1 + 推「外卖已送达 / 食堂取餐提醒」
// 被偷后：appealOrder(state, id, 'appeal' | 'giveup')
//   giveup → state='lost'，心情 -1
//   appeal → 45% 成功：赔付价格一半退回校园卡（state='refunded'）；否则 state='lost'，心情 -1
//   每单 handled 只处理一次，重复调用返回 { ok:false, done:true }
```

---

## 4. 与事件系统 / 存档系统的接入点

### 4.1 事件系统（不改 `eventSystem.js`，只在引擎调用处挂钩）

| 接入点（`game.js`） | 时机 | 动作 |
| --- | --- | --- |
| `triggerEventForSlot` → 自动模式 `es.resolve` 之后 | 事件触发并自动选完 | `notifyPhoneEvent(s, ev, trig)` |
| `triggerEventForSlot` → 手动模式写 `pendingEvent` 之后 | 事件挂起等待选择 | `notifyPhoneEvent(s, ev, trig)`（同样 1 条未读） |
| `resolveEvent` | 选择结算 | **不重复推送**：一次事件只对应 1 条事件提醒 |

- 推送内容：`app:'wechat'`、`group:'counselor'`、`kind:'event'`、`title:'事件提醒 · ' + ev.title`、`text` 取 `ev.desc` 前 66 字、`read:false`、`goto:'wechat'`。
- 没有加载 `phoneSystem.js` 的旧测试（`flow-test` / `stage6-audit` / `balance-report` / `stage7-map-check`）里 `phoneSys()` 为 `undefined` → 直接跳过，行为与阶段 6 完全一致（已回归通过）。

### 4.2 存档系统（不改 `saveSystem.js`，v2 格式不变）

| 项 | 做法 |
| --- | --- |
| 写入 | `state.phone` 是 state 的普通字段，`SaveSystem.save` 本来就整体 `JSON.stringify(record.state)` → 消息、未读、已解锁 App、群聊、选课、订单、卡流水随存档一起写 |
| 读取 | `engine.load → init → ensureStats → PhoneSystem.ensure(s)`：已有 phone 保留并补齐缺失字段；旧档无 phone 时生成默认（6 App + 2 条欢迎未读），不报错 |
| 自动存档 | 手机内任何改变状态的操作（选课 / 群回复 / 购买 / 打卡 / 下单 / 申诉 / 挂失 / 标记已读）→ `NLGG.game.ui.autosave()` 写 `auto` 档，刷新页面自动恢复 |
| 读档 / 重开 | `gameUI.applyLoadedState` → `phoneUI.onStateReplaced()`：收起手机、清空视图、`engine.resume('phone')`、刷新徽标；`engine.init` 同时清空暂停集合 |
| 迁移 | 不升版本：v2 直通，靠 `ensure` 做字段级兼容（与阶段 4/5 的 NPC / 事件字段同一套路） |

### 4.3 其它接入点

- **时间系统**：`finishSlot` 在 `t.next()` 后调 `notifyPhoneSlot(s, cur)`；手机打开时 `act/wait` 在进入 `finishSlot` 之前就被拦下，所以时间与订单状态都不动。
- **地图**：`gameUI.bindMapEvents` 的 `click` 先 `phoneUI.close()` 再 `moveTo` → 打开手机时点地图仍可走（且自动收起手机）。`moveTo` 不推进时间槽，暂停期间也允许。
- **结算系统**：校园卡消费 / 赔付 / 心情微调全部走 `SettlementSystem.applyDeltas`，与主游戏共用上下限与 clamp（金钱不为负、心情 0~100）。

---

## 5. 验收标准

| # | 验收点 | 怎么验 | 结果 |
| --- | --- | --- | --- |
| 1 | 手机可开关、可收起 | 顶栏「手机」/ 右下角 FAB 打开，`#phone-close` / 再点 / `Esc` 收起；`#phone-panel[hidden]` 切换正常 | 通过 |
| 2 | 不挡地图点击 | 1440 视口：面板 `[1040,70,384,690]`，地图 `[342,279,674,365]` → **零重叠**；手机开着直接点地图 14 号教学楼 → 自动收起手机并到达 `se_teach14`（走 8 分钟，时段不变） | 通过 |
| 3 | 事件能推送到手机并显示未读 | 模拟 448 槽：事件触发 29 次 → 手机收到 29 条 `kind:'event'` 未读（`事件提醒 · …`，app=wechat），`unread.byApp.wechat` 增加；手动挂起事件同样推 1 条且结算后不重复 | 通过 |
| 4 | 刷新读档后消息和未读保留 | 存档前 8 条消息 / 未读 0 / 已选 `c_math` / 订单 1 / 卡流水 2 / 班级群 5 条；刷新 `index.html` 自动读档 → 12 项快照逐项一致（`msgs 8 / seq 8 / unread 0 / unlocked 6 / picked c_math / cardLog 2 / groupMsgs 5 / orders 1 / slot 2 / node se_teach14`），0 控制台错误 | 通过 |
| 5 | 不出现消息无限增长 / 卡死 | 448 槽全周期：`msgs` 39 条（≤60）、4 个群各 30 条（≤40）、订单 0、卡流水 1、跑步日志 0；未读与重算一致；消息 at 非增；每次 `push` 截断后 `unread.total ≤ msgs.length` | 通过 |
| 6 | 手机打开时时间不自动推进，关闭后恢复 | `engine.pause('phone')` 后 `act` / `wait` 返回 `{ok:false, paused:true}`、`timeIndex` 不变；`resume` 后 `wait` 正常 +1；暂停期间 `moveTo` 仍可走（不占槽） | 通过 |
| 7 | 6 个 App 的互动可用 | 教务：抢课崩溃卡片 + 重试 + 已选；微信：4 群、快捷回复、群友接话；集市：点赞/买下（扣钱+心情）/失物登记；校园跑：每槽 1 次、周目标 / 学期目标推送；外卖：下单、送达、被偷（18%）、申诉 / 认栽、赔付；校园卡：余额、流水（上限 30）、挂失 / 解挂 | 通过 |
| 8 | 手机状态写入存档 | `state.phone` 含消息列表 / 未读 / 已解锁 App / 群聊 / 选课 / 订单 / 卡流水 / 跑步 / 点赞，随 v2 存档整体保存；旧档无 phone 自动补齐 | 通过 |
| 9 | 自动化自检 | `node tests/stage8-phone-check.cjs` → **PASS · 12/12 组 · 126/126 条** | 通过 |
| 10 | 回归 | `flow-test` 149 条 PASS、`stage6-audit` 71 条 PASS、`balance-report 8` 10/10 结局 PASS、`stage7-map-check` 52 条 PASS；`index.html` / `dev.html` / `map.html` 0 控制台错误，`validator` 0 错误 / 2 条预期提示（五年制） | 通过 |

**已知小项（不影响玩法）**

- 手机面板 z-index 58 低于事件 / 存档弹窗（60）：弹窗打开时手机在其下；手机打开时不会触发新事件（`act/wait` 被暂停）。
- 顶栏的存档 / 重开等按钮在 1440 视口下会被展开的手机面板遮住——收起手机即可（面板没有遮罩，不锁页面）。
- 窄屏（≤1100px）面板贴右会盖住地图右侧一部分；左侧仍可点击，且点地图会自动收起手机。
- 课表按年级通用（不区分专业）；成绩单由 `seed + 当前绩点` 确定性生成，仅作展示，不写回 `attrs.gpa`。
- 手机内的消费 / 心情微调是玩法设定（外卖 / 二手 / 失物登记每次 +1~2 心情，每时段 / 每帖限一次），不代表真实消费。

---

## 6. 后续可扩展

- 按学期解锁新 App（`phone.unlocked` 与 `PhoneSystem.unlock` 已就绪，例如大三上解锁「招聘 App」）。
- 手机事件选项直接跳转（消息带 `goto` 已支持 App 跳转，可扩展为 `gotoEvent`）。
- 群聊 @ 提醒、点外卖选择「放外卖柜」降低被偷概率、校园跑与 `fitness` 属性的联动（需重新跑一遍平衡表）。
