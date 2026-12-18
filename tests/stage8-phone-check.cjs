/**
 * Node 端阶段8 手机 / 通知自检入口
 * 用法：node tests/stage8-phone-check.cjs
 * 校验：手机数据结构 / 通知与未读 / 事件推送 / 6 个 App 互动 / 暂停闸 / 存档读档 / 448 槽不无限增长。
 * 只读 js/config/phoneData.js + js/systems/phoneSystem.js + 既有引擎，不依赖浏览器 DOM。
 */
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
global.window = global;

// 极简 localStorage 垫片（存档用例在 Node 里也走真实读写路径）
if (!global.localStorage) {
  const store = {};
  global.localStorage = {
    get length() { return Object.keys(store).length; },
    key: function (i) { return Object.keys(store)[i] || null; },
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; },
    clear: function () { Object.keys(store).forEach(function (k) { delete store[k]; }); }
  };
}

[
  'js/core/ns.js',
  'js/config/colleges.js',
  'js/config/dorms.js',
  'js/config/mapData.js',
  'js/config/activities.js',
  'js/config/events.js',
  'js/config/npcs.js',
  'js/config/timeline.js',
  'js/config/phoneData.js',
  'js/systems/dormSystem.js',
  'js/systems/mapSystem.js',
  'js/systems/moveSystem.js',
  'js/systems/settlementSystem.js',
  'js/systems/timeSystem.js',
  'js/systems/activitySystem.js',
  'js/systems/npcSystem.js',
  'js/systems/eventSystem.js',
  'js/systems/saveSystem.js',
  'js/systems/assignSystem.js',
  'js/systems/phoneSystem.js',
  'js/dev/validator.js',
  'js/game/state.js',
  'js/game/game.js'
].forEach(function (f) { require(path.join(ROOT, f)); });

const N = global.NLGG;
const P = N.systems.phone;
const E = N.game.engine;

function setup() {
  N.systems.dorm.init(N.data.dorms);
  N.systems.map.initData(N.data.mapData);
  N.systems.move.init();
  N.systems.assign.init();
  N.systems.activity.init(N.data.activities);
  N.systems.settlement.init(N.data.timeline, N.data.colleges);
  N.systems.npc.init(N.data.npcs);
  N.systems.event.init(N.data.events);
  N.systems.save.init({ prefix: 'nlgg_phone_test_', version: 2 });
  P.init(N.data.phone);
}
setup();

function fresh(seed) {
  const r = E.start({ collegeId: 'cs', majorId: 'm_cs', gender: '男', seed: seed == null ? 2026 : seed });
  if (!r.ok) throw new Error('start failed: ' + r.error);
  return r.state;
}

function slotPos(s) {
  return N.systems.time.now() ? N.systems.time.now().position : (s.timeIndex || 0);
}

function unreadFromMsgs(phone) {
  const by = {};
  let total = 0;
  phone.msgs.forEach(function (m) {
    if (!m.read) { total++; by[m.app] = (by[m.app] || 0) + 1; }
  });
  return { total: total, byApp: by };
}

const groups = [];
function group(name, fn) {
  const checks = [];
  function ok(cond, text) { checks.push({ ok: !!cond, text: text }); }
  try { fn(ok); } catch (e) { checks.push({ ok: false, text: '异常：' + (e && e.message ? e.message : e) }); }
  groups.push({ name: name, checks: checks });
}

// ---------------------------------------------------------------------------
group('A1 · 手机数据与 6 个 App', function (ok) {
  const apps = N.data.phone.apps.map(function (a) { return a.id; });
  ok(apps.length === 6 && ['edu', 'wechat', 'wall', 'run', 'food', 'card'].every(function (x) { return apps.indexOf(x) >= 0; }),
    '6 个 App 配置齐全：' + apps.join(' / '));
  const d = P.defaults();
  ok(d.unlocked.length === 6 && d.msgs.length === 0 && d.unread.total === 0 && d.seq === 0,
    'defaults：6 个已解锁 App / 0 条消息 / 未读 0');

  const s = fresh();
  ok(!!s.phone, '新档 state.phone 已创建');
  ok(s.phone.msgs.length === 2 && s.phone.unread.total === 2,
    '新档 2 条欢迎通知 + 未读 2（' + s.phone.msgs.length + ' / ' + s.phone.unread.total + '）');
  ok(s.phone.unlocked.length === 6, '已解锁 App 写入 state：' + s.phone.unlocked.join(','));
  const gids = Object.keys(s.phone.groups);
  ok(gids.length === 4 && gids.indexOf('class') >= 0 && gids.indexOf('dorm') >= 0 && gids.indexOf('club') >= 0 && gids.indexOf('counselor') >= 0,
    '4 个微信群初始化：' + gids.join(' / '));
  ok(s.phone.groups.class.msgs.length === 2 && s.phone.groups.class.unread === 1, '班级群 2 条开学消息 / 未读 1');
  ok(s.phone.card.log.length === 1 && s.phone.card.log[0].delta === 1500, '校园卡初始 1 条开学充值流水（+1500）');

  const before = JSON.stringify(s.phone);
  P.ensure(s);
  ok(JSON.stringify(s.phone) === before, 'ensure 幂等：重复调用不改变已有手机状态');

  const legacy = { attrs: { money: 800 }, timeIndex: 10, termLabel: '大一上' };
  P.ensure(legacy);
  ok(!!legacy.phone && legacy.phone.msgs.length === 2 && legacy.phone.unlocked.length === 6,
    '旧档（无 phone 字段）ensure 后补齐 6 个 App + 2 条欢迎通知');

  ok(P.isUnlocked(s, 'edu') && !P.isUnlocked(s, 'newapp'), 'isUnlocked 判断已解锁 / 未解锁');
  ok(P.unlock(s, 'newapp') === true && P.unlock(s, 'newapp') === false && s.phone.unlocked.indexOf('newapp') >= 0,
    'unlock 可新增 App，重复解锁返回 false');

  const val = N.dev.validator.run();
  ok(val.ok === true && val.summary.phoneApps === 6, 'validator：手机配置校验 0 错误（apps=' + val.summary.phoneApps + ' / groups=' + val.summary.phoneGroups + '）');
});

// ---------------------------------------------------------------------------
group('B1 · 通知推送、未读与上限', function (ok) {
  const s = fresh();
  const base = s.phone.unread.total;
  const msg = P.push(s, { app: 'edu', kind: 'notice', title: '测试通知', text: '一条测试消息' });
  ok(!!msg && msg.id === 'm' + s.phone.seq && s.phone.msgs[0].id === msg.id, 'push 后新消息排在最前（倒序）');
  ok(s.phone.unread.total === base + 1 && P.unreadOf(s, 'edu') === 2,
    '未读 +1（总数 ' + s.phone.unread.total + '，edu ' + P.unreadOf(s, 'edu') + '）');

  P.markRead(s, msg.id);
  ok(s.phone.unread.total === base && P.unreadOf(s, 'edu') === 1, 'markRead 单条：未读 -1');
  P.markAppRead(s, 'edu');
  ok(P.unreadOf(s, 'edu') === 0, 'markAppRead 清空该 App 未读');
  P.markAllRead(s);
  ok(s.phone.unread.total === 0, 'markAllRead 清零全部未读');

  // 上限：推 100 条 → 只保留最近 60 条
  for (let i = 1; i <= 100; i++) {
    P.push(s, { app: 'wall', kind: 'notice', title: '批量' + i, text: '第 ' + i + ' 条' });
  }
  const ph = s.phone;
  ok(ph.msgs.length === N.data.phone.msgMax && ph.msgs.length === 60, '消息上限 60 条生效（当前 ' + ph.msgs.length + '）');
  ok(ph.msgs[0].title === '批量100' && ph.msgs[ph.msgs.length - 1].title === '批量41', '保留最近 60 条：最新 批量100、最旧 批量41');
  ok(!ph.msgs.some(function (m) { return m.title === '批量1'; }), '超出上限的最旧消息被丢弃');
  const ids = new Set(ph.msgs.map(function (m) { return m.id; }));
  ok(ids.size === ph.msgs.length, '消息 id 不重复（' + ids.size + ' / ' + ph.msgs.length + '）');
  const recalc = unreadFromMsgs(ph);
  ok(recalc.total === ph.unread.total && JSON.stringify(recalc.byApp) === JSON.stringify(ph.unread.byApp),
    '截断后未读缓存与消息重新计算一致（未读 ' + ph.unread.total + '）');
  let desc = true;
  for (let i = 1; i < ph.msgs.length; i++) if (ph.msgs[i].at > ph.msgs[i - 1].at) desc = false;
  ok(desc, '消息按时间倒序（at 非递增）');
});

group('B2 · 事件系统接入：触发即推送', function (ok) {
  const s = fresh();
  E.setAutoEvents(true);
  let pending = null;
  for (let i = 0; i < 48; i++) {
    const w = E.wait();
    if (!w.ok) break;
    if (w.pendingEvent) { pending = w.pendingEvent; break; }
    if (w.events && w.events.length) break;
  }
  const evMsgs = s.phone.msgs.filter(function (m) { return m.kind === 'event'; });
  ok(evMsgs.length >= 1, '推进时间槽后，事件推送到手机（当前 ' + evMsgs.length + ' 条事件消息）');
  ok(evMsgs[0] && evMsgs[0].app === 'wechat' && evMsgs[0].group === 'counselor' && evMsgs[0].title.indexOf('事件提醒') === 0,
    '事件消息落在「辅导员通知」：' + (evMsgs[0] && evMsgs[0].title));
  ok(evMsgs[0] && evMsgs[0].read === false && s.phone.unread.byApp.wechat >= 1, '事件消息默认未读，增加微信未读');
  ok(evMsgs[0] && evMsgs[0].goto === 'wechat', '事件消息带 goto=wechat，可在通知中心点击直达');

  // 手动模式：挂起时也推送，且每个事件只推 1 条
  const s2 = fresh(77);
  E.setAutoEvents(false);
  let pe = null;
  for (let i = 0; i < 80; i++) {
    const w = E.wait();
    if (!w.ok) break;
    if (s2.pendingEvent) { pe = s2.pendingEvent; break; }
  }
  ok(!!pe, '手动模式推进到挂起事件（' + (pe && pe.eventId) + '）');
  const evMsgs2 = s2.phone.msgs.filter(function (m) { return m.kind === 'event'; });
  ok(evMsgs2.length === 1, '挂起事件推送 1 条通知（当前 ' + evMsgs2.length + '）');
  const beforeCount = s2.phone.msgs.length;
  const r = E.resolveEvent();
  ok(r.ok && s2.phone.msgs.filter(function (m) { return m.kind === 'event'; }).length === 1,
    '选择结算后不重复推送事件消息（' + beforeCount + ' → ' + s2.phone.msgs.length + '）');
  const firedTotal = Object.keys(s2.firedEvents).reduce(function (sum, k) { return sum + (s2.firedEvents[k].count || 1); }, 0);
  ok(evMsgs2.length <= firedTotal, '事件推送条数 ≤ 事件触发次数（' + evMsgs2.length + ' ≤ ' + firedTotal + '）');
});

// ---------------------------------------------------------------------------
group('C1 · 教务系统：课表 / 成绩 / 选课 / 抢课崩溃', function (ok) {
  const s = fresh();
  const tt = P.timetableOf(s);
  ok(tt.grid.length === 5 && tt.days.length === 5 && tt.slots.length === 3, '课表 5 天 × 3 时段');
  ok(tt.days[0] === '周一' && tt.slots[0] === '上午' && tt.grid[0][0] && tt.grid[0][0].name === '高等数学（上）',
    '周一上午第一门课：' + (tt.grid[0][0] && tt.grid[0][0].name));
  ok(tt.now && tt.now.d === 0 && tt.now.s === 0, '当前定位到周一上午（新档第一格）');

  const g0 = P.gradesOf(s);
  ok(g0.list.length === 0 && g0.note.length > 0, '大一上成绩未出：空列表 + 提示');
  s.termsFinished = 1;
  const g1 = P.gradesOf(s);
  ok(g1.list.length === 1 && g1.list[0].termLabel === '大一上' && g1.list[0].courses.length === 4,
    '结束 1 学期后生成成绩单：' + g1.list[0].termLabel + ' · ' + g1.list[0].courses.length + ' 门 · 均分 ' + g1.list[0].avg);
  ok(g1.list[0].courses.every(function (c) { return c.score >= 60 && c.score <= 100; }), '成绩都在 60~100 之间');
  s.termsFinished = 0;

  const cs = P.coursesOf(s);
  ok(cs.length === 4 && cs.every(function (c) { return c.id && c.name && c.teacher && c.credit > 0 && c.cap > 0 && c.taken <= c.cap; }),
    '第 1 学期可选课程 4 门，字段完整：' + cs.map(function (c) { return c.name; }).join(' / '));

  // 抢课：同槽最多 6 次，崩溃后重试最终成功
  let got = false, crashed = 0, limited = false;
  for (let i = 0; i < 8; i++) {
    const r = P.pickCourse(s, 'c_pe1');
    if (r.crash) crashed++;
    if (r.ok) { got = true; break; }
    if (r.limited) { limited = true; break; }
  }
  ok(got, '体育课抢课最终成功（崩溃 ' + crashed + ' 次后）');
  ok(s.phone.courses.picked.indexOf('c_pe1') >= 0, '已选课程写入 state.phone.courses.picked');
  ok(s.phone.msgs.some(function (m) { return m.title === '选课成功' && m.app === 'edu'; }), '选课成功推送「选课成功」通知');
  const again = P.pickCourse(s, 'c_pe1');
  ok(!again.ok && again.already, '已选课程不可重复抢（already=true）');

  // 同一时段抢课 6 次上限：找一个热门课连续崩溃 6 次的 seed，第 7 次必须被限流
  let limitedSeed = null, limitedMsg = '';
  for (let sd = 1; sd <= 300 && !limitedSeed; sd++) {
    const sx = fresh(sd);
    for (let i = 0; i < 8; i++) {
      const r = P.pickCourse(sx, 'c_pe1');
      if (r.limited) { limitedSeed = sd; limitedMsg = r.msg; break; }
      if (r.ok) break;
    }
  }
  ok(!!limitedSeed, '同一时段抢课上限 6 次：seed ' + limitedSeed + ' 连续崩溃第 7 次被限流（' + limitedMsg + '）');

  // 换多个 seed 统计崩溃确实可触发（确定性随机，不是假崩溃）
  let crashSeeds = 0, okSeeds = 0;
  for (let sd = 1; sd <= 16; sd++) {
    const sx = fresh(sd);
    const r = P.pickCourse(sx, 'c_pe1');
    if (r.crash) { crashSeeds++; if (sx.phone.msgs.some(function (m) { return m.title === '教务系统崩溃（502）' && m.kind === 'alert'; })) okSeeds++; }
  }
  ok(crashSeeds > 0, '换 16 个 seed 抢热门课：出现抢课崩溃 ' + crashSeeds + ' 次（可复现）');
  ok(okSeeds === crashSeeds, '每次崩溃都推送「教务系统崩溃（502）」未读通知（' + okSeeds + '/' + crashSeeds + '）');
});

// ---------------------------------------------------------------------------
group('D1 · 微信群：列表 / 回复 / 上限 / 跨周消息', function (ok) {
  const s = fresh();
  const list = P.groupList(s);
  ok(list.length === 4, '群列表 4 个：' + list.map(function (g) { return g.name; }).join(' / '));
  const dorm = list.find(function (g) { return g.id === 'dorm'; });
  ok(dorm && dorm.name.indexOf('17#') >= 0, '宿舍群名称按当前宿舍动态生成：' + (dorm && dorm.name));
  ok(P.groupMessages(s, 'class').length === 2 && s.phone.groups.class.unread === 0, '打开群后该群未读清零');

  const r1 = P.sendGroup(s, 'class', '收到');
  const mine = s.phone.groups.class.msgs.filter(function (m) { return m.mine; });
  ok(r1.ok && mine.length === 1 && mine[0].text === '收到' && mine[0].from === '我',
    '群里回复「收到」成功，写入我发出的消息（' + s.phone.groups.class.msgs.length + ' 条群消息）');
  P.sendGroup(s, 'class', '第二条');
  P.sendGroup(s, 'class', '第三条');
  const r4 = P.sendGroup(s, 'class', '第四条');
  ok(!r4.ok && r4.limited, '同一时段同一群最多发 3 条，第 4 条被限流');
  const empty = P.sendGroup(s, 'class', '   ');
  ok(!empty.ok, '空消息被拒绝');

  // 群消息上限 40：跨 20 个槽每槽发 3 条
  const s2 = fresh();
  const basePos = slotPos(s2);
  for (let i = 0; i < 22; i++) {
    N.systems.time.seek(basePos + i);
    P.sendGroup(s2, 'dorm', '刷屏测试 ' + i + '-1');
    P.sendGroup(s2, 'dorm', '刷屏测试 ' + i + '-2');
    P.sendGroup(s2, 'dorm', '刷屏测试 ' + i + '-3');
  }
  ok(s2.phone.groups.dorm.msgs.length <= 40, '单个群消息上限 40 条（当前 ' + s2.phone.groups.dorm.msgs.length + '）');

  // 跨周：每周每群 +1 条自动消息（只加一次）
  const s3 = fresh(123);
  const before = s3.phone.groups.class.msgs.length;
  N.systems.time.seek(15);
  E.wait();                                  // 推进到第 2 周第一个槽
  const after = s3.phone.groups.class.msgs.length;
  ok(after === before + 1, '跨周后班级群自动多 1 条消息（' + before + ' → ' + after + '）');
  ok(s3.phone.groups.class.unread >= 1, '自动群消息计入群未读（' + s3.phone.groups.class.unread + '）');
  E.wait();
  ok(s3.phone.groups.class.msgs.length === after, '同一周内不重复生成群消息（仍为 ' + after + ' 条）');
});

// ---------------------------------------------------------------------------
group('E1 · 表白墙 / 校园集市', function (ok) {
  const s = fresh();
  const love = P.wallPosts(s, 'love'), market = P.wallPosts(s, 'market'), lost = P.wallPosts(s, 'lost');
  ok(love.length === 4 && market.length === 5 && lost.length === 4, '帖子齐全：表白墙 4 / 二手 5 / 失物招领 4');

  const lk = P.likePost(s, 'w1');
  ok(lk.ok && lk.liked && lk.likes === 24 && s.phone.wall.liked.indexOf('w1') >= 0, '表白墙点赞：23 → 24');
  const lk2 = P.likePost(s, 'w1');
  ok(lk2.ok && !lk2.liked && lk2.likes === 23, '再次点击取消点赞（23）');

  const m0 = s.attrs.money, mood0 = s.attrs.mood;
  const buy = P.buyPost(s, 'm1');
  ok(buy.ok && s.attrs.money === m0 - 25, '集市买下台灯 ¥25：金钱 ' + m0 + ' → ' + s.attrs.money);
  ok(s.attrs.mood === Math.min(100, mood0 + 2), '购买二手心情 +2（' + mood0 + ' → ' + s.attrs.mood + '）');
  ok(s.phone.wall.bought.indexOf('m1') >= 0 && s.phone.card.log[0].delta === -25, '已购记录 + 校园卡流水 -25');
  ok(s.phone.msgs.some(function (m) { return m.title === '集市交易成功' && m.kind === 'order'; }), '交易成功推送「集市交易成功」未读');
  const buy2 = P.buyPost(s, 'm1');
  ok(!buy2.ok && buy2.bought, '同一商品不可重复购买');

  s.attrs.money = 5;
  const poor = P.buyPost(s, 'm4');
  ok(!poor.ok && s.attrs.money === 5, '余额不足时拒绝购买且不扣成负数（钱仍为 ' + s.attrs.money + '）');
  s.attrs.money = 500;

  const cl = P.claimPost(s, 'l1');
  ok(cl.ok && s.phone.wall.claimed.indexOf('l1') >= 0 && s.phone.msgs.some(function (m) { return m.title.indexOf('失物招领') === 0; }),
    '失物招领登记成功并推送通知');
  ok(!P.claimPost(s, 'l1').ok, '同一失物不可重复登记');

  P.toggleCardLost(s);
  const lostBuy = P.buyPost(s, 'm2');
  ok(!lostBuy.ok && s.phone.card.lost === true, '校园卡挂失后无法购买（' + lostBuy.msg + '）');
  P.toggleCardLost(s);
});

// ---------------------------------------------------------------------------
group('F1 · 校园跑打卡进度', function (ok) {
  const s = fresh();
  const r0 = P.runStatus(s);
  ok(r0.km === 0 && r0.weekCount === 0 && r0.weekTarget === 3 && r0.termTargetKm === 60, '初始进度：0 km / 本周 0/3 / 学期目标 60 km');
  const c1 = P.runCheckin(s);
  ok(c1.ok && c1.km === 2 && c1.weekCount === 1, '打卡 1 次：+2 km（本周 1/3）');
  const c2 = P.runCheckin(s);
  ok(!c2.ok && c2.limited && s.phone.run.km === 2, '同一时段不能重复打卡（仍 2 km）');
  E.wait(); P.runCheckin(s);
  E.wait();
  const c3 = P.runCheckin(s);
  ok(c3.ok && c3.weekCount === 3 && c3.km === 6, '跨 3 个时段打卡 3 次：6 km，本周 3/3');
  ok(s.phone.msgs.some(function (m) { return m.title === '校园跑周目标达成' && m.app === 'run'; }), '周目标达成推送通知');

  const s2 = fresh();
  s2.phone.run.km = 58; s2.phone.run.termKey = s2.termIndex;
  P.runCheckin(s2);
  ok(s2.phone.run.km === 60 && s2.phone.msgs.some(function (m) { return m.title === '校园跑学期目标达成'; }),
    '学期里程达到 60 km 推送「学期目标达成」');
});

// ---------------------------------------------------------------------------
group('G1 · 外卖 / 食堂 / 被偷事件入口', function (ok) {
  const s = fresh();
  const menu = P.foodMenu(s);
  ok(menu.canteens.length === 3 && menu.deliveries.length === 3, '食堂窗口 3 个 / 外卖商家 3 家');
  ok(menu.canteens.every(function (c) { return c.queue >= 3 && c.queue <= 11 && c.dishes.length === 2; }),
    '每个窗口都有排队人数（' + menu.canteens.map(function (c) { return c.queue; }).join('/') + '）与 2 个菜品');

  const m0 = s.attrs.money;
  const o1 = P.orderFood(s, { kind: 'canteen', shopId: 'c1', dishId: 'd1' });
  ok(o1.ok && o1.order.state === 'preparing' && s.attrs.money === m0 - 12, '食堂点餐：¥12，订单进入备餐（' + o1.order.id + '）');
  ok(s.phone.food.orders[0].id === o1.order.id && s.phone.card.log[0].delta === -12, '订单写入 orders + 校园卡流水 -12');
  const o1b = P.orderFood(s, { kind: 'delivery', shopId: 'o1' });
  ok(!o1b.ok && o1b.limited, '同一时段限 1 单（第 2 单被拒绝）');

  const mood0 = s.attrs.mood;
  E.wait();                                  // 推进 1 槽 → 食堂订单可取
  const done = P.ordersOf(s).find(function (o) { return o.id === o1.order.id; });
  ok(done.state === 'done', '推进 1 个时段后食堂订单变为可取餐（' + done.state + '）');
  ok(s.attrs.mood === Math.min(100, mood0 + 1), '取餐心情 +1（' + mood0 + ' → ' + s.attrs.mood + '）');
  ok(s.phone.msgs.some(function (m) { return m.title === '食堂取餐提醒'; }), '推送「食堂取餐提醒」');

  // 外卖被偷：在同 seed 下多试几单，直到出现被偷（确定性随机）
  const s2 = fresh(2026);
  s2.attrs.money = 500;
  let stolenOrder = null;
  for (let i = 0; i < 30 && !stolenOrder; i++) {
    const res = P.orderFood(s2, { kind: 'delivery', shopId: 'o3' });
    if (!res.ok) { E.wait(); continue; }
    for (let k = 0; k < 2; k++) E.wait();
    const cur = P.ordersOf(s2).find(function (o) { return o.id === res.order.id; });
    if (cur && cur.state === 'stolen') stolenOrder = cur;
  }
  ok(!!stolenOrder, '外卖订单可被偷（试单后出现 stolen 订单）');
  if (stolenOrder) {
    const s3 = s2;
    const stealMsg = s3.phone.msgs.find(function (m) { return m.title === '外卖被偷了！'; });
    ok(!!stealMsg && stealMsg.kind === 'alert' && stealMsg.goto === 'food' && stealMsg.read === false,
      '被偷时推送「外卖被偷了！」未读通知并指向外卖 App');
    const moodBefore = s3.attrs.mood;
    const gu = P.appealOrder(s3, stolenOrder.id, 'giveup');
    ok(gu.ok && s3.attrs.mood === Math.max(0, moodBefore - 1), '认栽：心情 -1（' + moodBefore + ' → ' + s3.attrs.mood + '）');
    const ag = P.appealOrder(s3, stolenOrder.id, 'appeal');
    ok(!ag.ok && ag.done, '已处理过的订单不能重复申诉 / 认栽');
  }

  // 申诉：找一个被偷单走赔付分支
  const s4 = fresh(99);
  s4.attrs.money = 500;
  let ap = null;
  for (let i = 0; i < 40 && !ap; i++) {
    const res = P.orderFood(s4, { kind: 'delivery', shopId: 'o3' });
    if (!res.ok) { E.wait(); continue; }
    for (let k = 0; k < 2; k++) E.wait();
    const cur = P.ordersOf(s4).find(function (o) { return o.id === res.order.id; });
    if (cur && cur.state === 'stolen') {
      const beforeMoney = s4.attrs.money;
      const r = P.appealOrder(s4, cur.id, 'appeal');
      if (r.ok) {
        ap = { r: r, beforeMoney: beforeMoney, order: cur };
      }
    }
  }
  ok(!!ap, '可对整被偷订单发起申诉（申请赔付）');
  if (ap) {
    ok(ap.r.refund === 0 || ap.r.refund === Math.round(ap.order.price * 0.5),
      '申诉结果：赔付 ¥' + ap.r.refund + '（成功赔一半，失败心情 -1）');
    const after = P.ordersOf(s4).find(function (o) { return o.id === ap.order.id; });
    ok(after.handled === 'appeal' && (after.state === 'refunded' || after.state === 'lost'), '申诉后订单状态收口：' + after.state);
    ok(!P.appealOrder(s4, ap.order.id, 'appeal').ok, '同一被偷订单只能申诉一次');
  }

  // 余额不足 + 订单上限
  const s5 = fresh(5);
  s5.attrs.money = 0;
  const poor = P.orderFood(s5, { kind: 'canteen', shopId: 'c1', dishId: 'd1' });
  ok(!poor.ok && s5.attrs.money === 0 && s5.phone.food.orders.length === 0, '余额不足无法点餐且不会产生负数');
  s5.attrs.money = 2000;
  for (let i = 0; i < 20; i++) { P.orderFood(s5, { kind: 'canteen', shopId: 'c1', dishId: 'd1' }); E.wait(); }
  ok(s5.phone.food.orders.length <= 12, '订单列表上限 12 条（当前 ' + s5.phone.food.orders.length + '）');
});

// ---------------------------------------------------------------------------
group('H1 · 校园卡：余额与流水', function (ok) {
  const s = fresh();
  const info = P.cardInfo(s);
  ok(info.balance === 1500 && info.entries.length === 1 && info.entries[0].t === '开学' && info.entries[0].delta === 1500,
    '校园卡初始：余额 ¥1500，1 条开学充值流水');
  P.cardLog(s, '测试消费', -20);
  const info2 = P.cardInfo(s);
  ok(info2.entries[0].text === '测试消费' && info2.entries[0].delta === -20 && info2.spent === 20,
    'cardLog 记录流水并汇总累计支出（¥' + info2.spent + '）');
  for (let i = 0; i < 40; i++) P.cardLog(s, '流水' + i, -1);
  ok(s.phone.card.log.length === 30, '消费流水上限 30 条（当前 ' + s.phone.card.log.length + '）');
  const lost = P.toggleCardLost(s);
  ok(lost.ok && lost.lost === true && P.cardInfo(s).lost === true, '校园卡可挂失（状态写入 state）');
  const un = P.toggleCardLost(s);
  ok(un.ok && un.lost === false, '校园卡可解挂');
});

// ---------------------------------------------------------------------------
group('I1 · 暂停闸：手机打开时时间不推进', function (ok) {
  const s = fresh();
  const pos0 = s.timeIndex;
  ok(E.pause('phone') === true && E.isPaused() === true, 'pause("phone") → 暂停生效');

  const act = E.act('act_sleep_in');
  ok(!act.ok && act.paused === true && s.timeIndex === pos0, '暂停时 act 被拒绝且时间槽不变（' + pos0 + '）');
  const w = E.wait();
  ok(!w.ok && w.paused === true && s.timeIndex === pos0, '暂停时 wait 被拒绝（时间保持 ' + s.timeIndex + '）');
  const mv = E.moveTo('se_teach14');
  ok(mv.ok && s.timeIndex === pos0, '暂停时仍可点击地图移动（不占时间槽，只花分钟）：' + s.nodeId);

  ok(E.resume('phone') === false && E.isPaused() === false, 'resume("phone") 解除暂停');
  const w2 = E.wait();
  ok(w2.ok && s.timeIndex === pos0 + 1, '恢复后 wait 正常推进（' + pos0 + ' → ' + s.timeIndex + '）');

  E.pause('a'); E.pause('b');
  E.resume('a');
  ok(E.isPaused() === true, '多个暂停原因：只解除一个仍保持暂停');
  E.resume('b');
  ok(E.isPaused() === false, '全部解除后恢复');
});

// ---------------------------------------------------------------------------
group('J1 · 存档 / 读档 / 重开：手机状态保留', function (ok) {
  const s = fresh(321);
  P.pickCourse(s, 'c_pe1');
  for (let i = 0; i < 4; i++) P.pickCourse(s, 'c_math');   // 直到选上或限流
  P.push(s, { app: 'wechat', kind: 'chat', title: '班级群', text: '一条未读群通知' });
  P.orderFood(s, { kind: 'delivery', shopId: 'o1' });
  P.runCheckin(s);
  P.likePost(s, 'w1');
  P.sendGroup(s, 'dorm', '晚安');

  const snap = {
    msgs: s.phone.msgs.length,
    firstId: s.phone.msgs[0].id,
    firstTitle: s.phone.msgs[0].title,
    unread: s.phone.unread.total,
    byApp: JSON.stringify(s.phone.unread.byApp),
    unlocked: s.phone.unlocked.join(','),
    picked: s.phone.courses.picked.join(','),
    pickedCrash: s.phone.courses.crash,
    dormMsgs: s.phone.groups.dorm.msgs.length,
    orders: s.phone.food.orders.length,
    cardLog: s.phone.card.log.length,
    runKm: s.phone.run.km,
    liked: s.phone.wall.liked.join(',')
  };
  ok(snap.msgs >= 3 && snap.unread >= 1, '存档前手机已有消息 ' + snap.msgs + ' 条 / 未读 ' + snap.unread + ' / 已选 ' + snap.picked);

  const sv = E.save('slot1');
  ok(sv.ok && sv.bytes > 0, '保存成功：' + sv.bytes + ' 字节');
  E.wait(); E.wait();                        // 存档后继续改变状态
  const ld = E.load('slot1');
  ok(ld.ok, '读档成功');
  const s2 = E.state();
  ok(s2.phone.msgs.length === snap.msgs && s2.phone.msgs[0].id === snap.firstId && s2.phone.msgs[0].title === snap.firstTitle,
    '读档后消息列表一致（' + s2.phone.msgs.length + ' 条，首条 ' + s2.phone.msgs[0].title + '）');
  ok(s2.phone.unread.total === snap.unread && JSON.stringify(s2.phone.unread.byApp) === snap.byApp,
    '读档后未读数保留（总数 ' + s2.phone.unread.total + '）');
  ok(s2.phone.unlocked.join(',') === snap.unlocked, '读档后已解锁 App 保留（' + s2.phone.unlocked.length + ' 个）');
  ok(s2.phone.courses.picked.join(',') === snap.picked && s2.phone.courses.crash === snap.pickedCrash,
    '读档后选课记录保留（' + s2.phone.courses.picked.join(',') + '）');
  ok(s2.phone.groups.dorm.msgs.length === snap.dormMsgs && s2.phone.food.orders.length === snap.orders &&
     s2.phone.card.log.length === snap.cardLog && s2.phone.run.km === snap.runKm && s2.phone.wall.liked.join(',') === snap.liked,
    '读档后群消息 / 订单 / 卡流水 / 跑步里程 / 点赞记录全部保留');
  const recalc = unreadFromMsgs(s2.phone);
  ok(recalc.total === s2.phone.unread.total, '读档后未读缓存与消息一致（' + recalc.total + '）');

  // 读档会清空暂停
  E.pause('phone');
  const ld2 = E.load('slot1');
  ok(ld2.ok && E.isPaused() === false, '读档（重新 init）后暂停状态清空');

  // 旧档（v2、无 phone 字段）读档：自动补齐不报错
  const oldState = JSON.parse(JSON.stringify(s2));
  delete oldState.phone;
  oldState.flags = ['plan_kaoyan'];
  const raw = {
    version: 2, savedAt: new Date().toISOString(), meta: {},
    state: oldState
  };
  global.localStorage.setItem(N.systems.save.getPrefix() + 'legacy', JSON.stringify(raw));
  const ld3 = E.load('legacy');
  ok(ld3.ok && !!E.state().phone && E.state().phone.msgs.length === 2 && E.state().phone.unlocked.length === 6,
    '旧版存档（无 phone）读档：手机状态自动补齐，2 条欢迎未读');
  ok(E.state().timeIndex === oldState.timeIndex && E.state().attrs.money === oldState.attrs.money,
    '旧档读档后时间与属性保持原值（' + E.state().timeIndex + ' / ¥' + E.state().attrs.money + '）');

  // 重开：手机重置
  E.pause('phone');
  const rs = E.restart({ collegeId: 'cs', majorId: 'm_cs', gender: '男', seed: 321 });
  ok(rs.ok && E.isPaused() === false && E.state().phone.msgs.length === 2 && E.state().phone.courses.picked.length === 0 &&
     E.state().phone.food.orders.length === 0 && E.state().phone.card.log.length === 1,
    '重开后手机状态重置（2 条欢迎 / 未选课 / 无订单 / 1 条开学流水）');
});

// ---------------------------------------------------------------------------
group('K1 · 448 槽全周期：不卡死、不无限增长', function (ok) {
  const s = fresh(2026);
  E.setAutoEvents(true);
  let steps = 0;
  while (!s.ended && steps < 460) {
    const w = E.wait();
    if (!w.ok) break;
    steps++;
  }
  ok(s.ended === true, '448 槽跑完并毕业（实际推进 ' + steps + ' 槽，结局 ' + (s.ending && s.ending.name) + '）');
  const ph = s.phone;
  ok(ph.msgs.length <= 60, '通知中心不超过 60 条（' + ph.msgs.length + '）');
  ok(Object.keys(ph.groups).every(function (k) { return ph.groups[k].msgs.length <= 40; }),
    '4 个群消息均不超过 40 条（' + Object.keys(ph.groups).map(function (k) { return ph.groups[k].msgs.length; }).join('/') + '）');
  ok(ph.food.orders.length <= 12 && ph.card.log.length <= 30 && ph.run.log.length <= 10,
    '订单 ≤12 / 卡流水 ≤30 / 跑步日志 ≤10（' + ph.food.orders.length + ' / ' + ph.card.log.length + ' / ' + ph.run.log.length + '）');
  const recalc = unreadFromMsgs(ph);
  ok(recalc.total === ph.unread.total && JSON.stringify(recalc.byApp) === JSON.stringify(ph.unread.byApp),
    '整局结束未读缓存与消息一致（未读 ' + ph.unread.total + '）');
  const firedTotal = Object.keys(s.firedEvents).reduce(function (sum, k) { return sum + (s.firedEvents[k].count || 1); }, 0);
  const evCount = ph.msgs.filter(function (m) { return m.kind === 'event'; }).length;
  ok(evCount <= firedTotal && evCount > 0, '事件推送条数 ≤ 事件触发次数（' + evCount + ' ≤ ' + firedTotal + '，含被 60 条上限截断）');
  let desc = true;
  for (let i = 1; i < ph.msgs.length; i++) if (ph.msgs[i].at > ph.msgs[i - 1].at) desc = false;
  ok(desc, '整局消息仍按时间倒序');
  ok(ph.unread.total <= ph.msgs.length, '未读数不超过消息总数（' + ph.unread.total + ' ≤ ' + ph.msgs.length + '）');
});

// ---------------------------------------------------------------------------
let total = 0, passCount = 0;
groups.forEach(function (g) {
  const okCount = g.checks.filter(function (c) { return c.ok; }).length;
  console.log('\n=== 阶段8 · ' + g.name + ' === ' + (okCount === g.checks.length ? 'PASS' : 'FAIL'));
  g.checks.forEach(function (c) {
    total++;
    if (c.ok) passCount++;
    console.log((c.ok ? '  ✓ ' : '  ✗ ') + c.text);
  });
});
const allPass = passCount === total;
console.log('\n==============================');
console.log('阶段8 手机自检：' + (allPass ? 'PASS' : 'FAIL') + ' · ' +
  groups.filter(function (g) { return g.checks.every(function (c) { return c.ok; }); }).length + '/' + groups.length +
  ' 组 · ' + passCount + '/' + total + ' 条断言');
process.exit(allPass ? 0 : 1);
