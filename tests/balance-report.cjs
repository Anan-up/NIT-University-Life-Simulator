/**
 * 阶段6 · 数值平衡复现工具（非单元测试）
 * 用法：node tests/balance-report.cjs [种子数=4]
 * ------------------------------------------------------------------
 * 用真实引擎（Game.engine）打满 4 年 448 槽，模拟 11 套「目标明确」的玩法策略
 * 和 1 套「不看收益随机点」的对照策略：
 *   - 11 套策略各自对应 11 条结局之一，验证「四年内可达成」；
 *   - 随机乱点只能拿到保底类结局，验证「不轻松」；
 *   - 同一策略、同一套种子可复现，方便改数值后回归。
 *
 * 策略只决定「每个时间槽选哪个活动、事件选哪个选项」，全部走真实规则：
 *   - 属性夹取 / 绩点递减 / 社交递减 / 进度边际递减 / 日结周结学期结算
 *   - 事件触发与选项结算 / 去向分流 / 毕业结局判定
 */
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
global.window = global;

// Node 端 localStorage 垫片（SaveSystem 初始化需要）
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
  'js/core/ns.js', 'js/config/colleges.js', 'js/config/dorms.js', 'js/config/mapData.js',
  'js/config/activities.js', 'js/config/events.js', 'js/config/npcs.js', 'js/config/academics.js', 'js/config/career.js', 'js/config/timeline.js', 'js/config/campusLife.js',
  'js/systems/dormSystem.js', 'js/systems/mapSystem.js', 'js/systems/moveSystem.js',
  'js/systems/settlementSystem.js', 'js/systems/timeSystem.js', 'js/systems/activitySystem.js',
  'js/systems/npcSystem.js', 'js/systems/eventSystem.js', 'js/systems/saveSystem.js',
  'js/systems/assignSystem.js', 'js/game/state.js', 'js/systems/academicSystem.js', 'js/systems/careerSystem.js', 'js/systems/campusLifeSystem.js', 'js/game/game.js',
  'js/config/campusMap.js', 'js/systems/campusMapSystem.js',
  'js/config/phoneData.js', 'js/systems/phoneSystem.js',
  'js/config/mobility.js', 'js/systems/mobilitySystem.js'
].forEach(function (f) { require(path.join(ROOT, f)); });

const NLGG = global.NLGG;
const S = NLGG.systems;
const T = NLGG.data.timeline;

const KEYS = ['gpa', 'energy', 'mood', 'money', 'social', 'fitness', 'cert', 'internship', 'kaoyan', 'job', 'civil', 'startup', 'thesis'];

function setup() {
  S.dorm.init(NLGG.data.dorms);
  S.map.initData(NLGG.data.mapData);
  S.move.init();
  S.phone.init(NLGG.data.phone);
  S.assign.init();
  S.activity.init(NLGG.data.activities);
  S.settlement.init(NLGG.data.timeline, NLGG.data.colleges);
  S.npc.init(NLGG.data.npcs);
  S.event.init(NLGG.data.events);
  S.save.init({ prefix: 'nlgg_bal_slot_', version: 2 });
}

/** 给一个活动打分：按属性权重 × 实际生效的增减（含绩点/社交/进度递减、精力与金钱消耗） */
function scoreAct(profile, act, st, ctx) {
  const w = profile.w;
  const at = st.attrs, b = S.settlement.bounds();
  const cost = act.cost || {}, eff = act.effects || {};
  let score = 0;
  KEYS.forEach(function (k) {
    if (profile.caps && profile.caps[k] != null && (at[k] || 0) >= profile.caps[k]) return;
    let d = 0;
    if (eff[k]) {
      let v = eff[k];
      if (k === 'gpa' && v > 0) v = v * S.settlement.gpaFactor(at.gpa);
      if (k === 'social' && v > 0) v = v * S.settlement.socialFactor(at.social);
      if (k === 'cert' || k === 'internship' || k === 'kaoyan' || k === 'job' || k === 'civil' || k === 'startup' || k === 'thesis') {
        if (v > 0) v = v * S.settlement.progressFactor(k, at[k] || 0);
      }
      d += v;
    }
    if (k === 'energy') d -= (cost.energy || 0);
    if (k === 'money') d -= (cost.money || 0);
    const cur = at[k] || 0;
    const after = Math.min(b[k].max, Math.max(b[k].min, cur + d));
    score += (w[k] || 0) * (after - cur);
  });
  // 不吃坏肚子：当天还没吃饭就先吃
  if (profile.meal !== false && !st.dayStats.meals && ctx.slot !== 'weekend' && (act.id === 'act_meal' || act.id === 'act_breakfast')) score += 22;
  // 保底到课：本周上课次数不足就优先上课
  if (profile.classes !== false && st.weekStats.classes < (profile.classMin || 2) && act.id === 'act_class') score += 10;
  return score;
}

// 只缓存策略选址的静态路网距离，真实移动仍逐次计算天气、耗时、消耗。
const distances = new Map();
function distance(from, to) {
  const key = from + '>' + to;
  if (!distances.has(key)) {
    const tc = S.move.travelCost(from, to);
    distances.set(key, tc ? tc.cost : 999);
  }
  return distances.get(key);
}

/** 选一个当前可执行的最高分活动；先挑离得最近的可执行地点 */
function chooseAct(profile, en) {
  const st = en.state(), ctx = en.context();
  const actSys = S.activity;
  const cands = [];
  actSys.list().forEach(function (act) {
    const locs = act.id === 'act_class' && ctx.scheduledClass !== undefined
      ? (ctx.scheduledClass ? [ctx.scheduledClass.nodeId] : []) : actSys.locationsOf(act.id, ctx);
    if (!locs.length) return;
    let target = null, best = Infinity;
    locs.forEach(function (id) {
      let c = 0;
      if (id !== st.nodeId) {
        c = distance(st.nodeId, id);
      }
      if (c < best) { best = c; target = id; }
    });
    if (!target) return;
    const ev = actSys.evaluate(act, Object.assign({}, ctx, { nodeId: target }));
    if (!ev.ok) return;
    if (!en.timeBudget(actSys.timeCost(act)).ok) return;
    let score;
    if (profile.random) {
      score = NLGG.util.mulberry32(String(st.seed) + '|rand|' + st.timeIndex + '|' + act.id)();
    } else {
      score = scoreAct(profile, act, st, ctx);
    }
    if (score > 0 || profile.random) cands.push({ act: act, target: target, score: score });
  });
  if (!cands.length) return null;
  cands.sort(function (a, b) {
    if (b.score !== a.score) return b.score - a.score;
    return a.act.id < b.act.id ? -1 : 1;
  });
  return cands[0];
}

/** 事件选项：分流事件按策略选的去向；其它事件选第一个可选项 */
function chooseEvent(profile, ev, st) {
  const es = S.event;
  const want = profile.plan ? T.plans.find(function (p) { return p.id === profile.plan; }) : null;
  if (ev.id === 'ev_g3_branch' && want) {
    for (let i = 0; i < ev.choices.length; i++) {
      if ((ev.choices[i].flags || []).indexOf(want.flag) >= 0 && es.choiceAvailable(ev.choices[i], st, {})) return i;
    }
  }
  return es.firstAvailableChoice(ev.id, st, {});
}

function run(profile, seed) {
  setup();
  const en = NLGG.game.engine;
  const r = en.start({ collegeId: profile.college || 'cs', majorId: profile.major || 'm_cs', gender: profile.gender || '男', seed: String(seed) });
  if (!r.ok) throw new Error('start failed ' + r.error);
  en.setAutoEvents(false);
  const st = en.state();
  let events = 0, guard = 0;
  while (!st.ended && guard < 5000) {
    guard++;
    const pend = en.pendingEvent();
    if (pend) {
      const ev = S.event.get(pend.eventId);
      const idx = chooseEvent(profile, ev, st);
      const rr = en.resolveEvent(idx);
      if (!rr.ok) throw new Error('event resolve failed: ' + pend.eventId + ' -> ' + rr.reason);
      events++;
      continue;
    }
    const task=S.career.status(st);
    const focus=task?.ready && st.attrs.energy>=20 && (!task.finished || (profile.plan==='teacher' && task.value<task.target));
    const pick = focus ? {act:S.activity.get(task.actionId),target:task.nodeId} : chooseAct(profile, en);
    if (pick) {
      if (pick.target !== st.nodeId) en.moveTo(pick.target);
      const res = en.act(pick.act.id);
      if (!res.ok) en.wait();
    } else {
      en.wait();
    }
  }
  return {
    ended: st.ended,
    ending: st.ending ? st.ending.id : null,
    endingName: st.ending ? st.ending.name : null,
    attrs: st.attrs,
    events: events
  };
}

/**
 * 11 套目标明确的策略 + 1 套随机乱点对照
 * expect：该策略瞄准的结局 id；核心属性用于输出「难度证据」
 */
const PROFILES = [
  { key: 'kaoyan', label: '学霸 · 图书馆', expect: 'end_kaoyan_top', core: ['kaoyan', 'thesis'],
    plan: 'kaoyan', w: { gpa: 2.2, kaoyan: 6.0, energy: 0.12, mood: 0.2, money: 0.008, thesis: 3.0, cert: 0.3 } },
  { key: 'kaoyan_mid', label: '中等绩点 · 只刷考研', expect: 'end_kaoyan', core: ['kaoyan', 'thesis'],
    plan: 'kaoyan', classMin: 1, w: { gpa: 0.2, kaoyan: 8.0, energy: 0.1, mood: 0.2, money: 0.008, thesis: 1.0 } },
  { key: 'social', label: '社团达人', expect: 'end_social', core: ['social', 'mood'],
    plan: 'undecided', w: { social: 8.0, mood: 0.6, fitness: 0.4, gpa: 0.3, energy: 0.03, money: 0.01 } },
  { key: 'startup', label: '创业 · 自由职业', expect: 'end_startup', core: ['startup', 'thesis'],
    plan: 'startup', w: { startup: 6.0, gpa: 0.8, mood: 0.4, energy: 0.12, money: 0.01, social: 0.5, thesis: 2.0 } },
  { key: 'civil', label: '考公 · 体制内', expect: 'end_civil', core: ['civil', 'thesis'],
    plan: 'civil', w: { civil: 6.0, gpa: 1.2, mood: 0.3, energy: 0.12, money: 0.008, thesis: 2.0 } },
  { key: 'hustler', label: '证书 + 兼职', expect: 'end_hustler', core: ['cert', 'job'],
    plan: 'job', w: { cert: 12.0, money: 0.08, gpa: 0.4, energy: 0.15, mood: 0.3 } },
  { key: 'bigtech', label: '实习 + 项目（证书≤40）', expect: 'end_bigtech', core: ['job', 'cert'],
    plan: 'job', caps: { cert: 40 }, w: { job: 5.5, cert: 2.5, internship: 3.0, gpa: 1.0, mood: 0.3, energy: 0.12, money: 0.01 } },
  { key: 'job', label: '校招 · 直接就业', expect: 'end_job', core: ['job', 'cert'],
    plan: 'job', w: { job: 6.0, gpa: 0.8, mood: 0.4, energy: 0.12, money: 0.008, social: 0.8, cert: 0.5 } },
  { key: 'slacker', label: '摆烂 · 不挂科就行', expect: 'end_slacker', core: ['social', 'fitness'],
    plan: 'undecided', classes: false, w: { mood: 1.2, energy: 0.05, gpa: -1.0, social: -0.3, fitness: -0.3, money: 0.01 } },
  { key: 'balanced', label: '均衡发展', expect: 'end_balanced', core: ['cert', 'social', 'thesis'],
    plan: 'undecided', w: { gpa: 1.8, social: 1.0, fitness: 1.2, mood: 0.8, energy: 0.12, money: 0.01, cert: 1.2, thesis: 2.0, job: 0.8 } },
  { key:'teacher', label:'教资 · 试讲', expect:'end_teacher', core:['teacher','cert'],
    plan:'teacher', w:{gpa:1.1,energy:0.15,mood:0.2,cert:1.0,thesis:2.0} },
  { key: 'random', label: '对照：不看收益随机点', expect: null, core: ['job', 'cert', 'social'],
    plan: 'undecided', random: true }
];

// 高门槛结局：随机乱点不应该稳定拿到（用来证明「不轻松」）
const HIGH_TIER = ['end_teacher', 'end_kaoyan_top', 'end_kaoyan', 'end_social', 'end_startup', 'end_civil', 'end_hustler', 'end_bigtech'];

const seedCount = Math.max(1, parseInt(process.argv[2] || '4', 10) || 4);
const seeds = [];
for (let i = 0; i < seedCount; i++) seeds.push(2026 + i);

console.log('阶段6 · 数值平衡复现（真实引擎 · ' + seedCount + ' 个种子/策略 · 种子 ' + seeds[0] + '~' + seeds[seeds.length - 1] + '）');
console.log('每个策略打满 4 年 448 槽；随机策略用时间槽哈希做确定性随机，不读任何收益权重。\n');

const allRows = [];
const covered = {};
const failed = [];

PROFILES.forEach(function (p) {
  const rows = [];
  for (let i = 0; i < seeds.length; i++) {
    try {
      const one = run(p, seeds[i]);
      rows.push(one);
      allRows.push({ profile: p.key, seed: seeds[i], ending: one.ending });
      if (one.ending) covered[one.ending] = true;
    } catch (e) {
      failed.push(p.key + ' seed ' + seeds[i] + ' 运行异常：' + e.message);
    }
  }
  if (!rows.length) return;
  const tally = {};
  rows.forEach(function (x) { tally[x.ending] = (tally[x.ending] || 0) + 1; });
  const avg = function (k) {
    return Math.round(rows.reduce(function (a, x) { return a + (x.attrs[k] || 0); }, 0) / rows.length * 10) / 10;
  };
  const dist = Object.keys(tally).sort(function (a, b) { return tally[b] - tally[a]; })
    .map(function (id) {
      const name = rows.find(function (x) { return x.ending === id; }).endingName || id;
      return name + ' ' + tally[id] + '/' + rows.length;
    }).join('、');
  const core = p.core.map(function (k) {
    const label = NLGG.ATTR_LABELS[k] || k;
    return label + ' ' + avg(k);
  }).join(' / ');
  if (p.expect) {
    const hit = tally[p.expect] || 0;
    const need = Math.ceil(rows.length * 0.75);
    if (hit < need) failed.push(p.key + ' 预期 ' + p.expect + '，实际 ' + dist);
    if (!rows.every(function (x) { return x.ended; })) failed.push(p.key + ' 存在未跑完 448 槽的对局');
  } else {
    const high = rows.filter(function (x) { return HIGH_TIER.indexOf(x.ending) >= 0; }).length;
    console.log('   随机对照：' + dist + '（高门槛结局 ' + high + '/' + rows.length + '）');
  }
  console.log((p.key + '            ').slice(0, 12) + ' ' + p.label);
  console.log('    结局：' + dist);
  console.log('    均值：绩点 ' + avg('gpa') + ' · ' + core + ' · 金钱 ' + avg('money') + ' · 事件 ' +
    Math.round(rows.reduce(function (a, x) { return a + x.events; }, 0) / rows.length));
});

const allEndings = T.endings.map(function (e) { return e.id; });
const missing = allEndings.filter(function (id) { return !covered[id]; });
console.log('\n结局覆盖：' + (allEndings.length - missing.length) + '/' + allEndings.length +
  (missing.length ? '（未覆盖：' + missing.join(', ') + '）' : '（11 条结局全部由对应路线在四年内达成）'));
if (failed.length) {
  console.log('未达标：\n  - ' + failed.join('\n  - '));
} else {
  console.log('结论：PASS —— 11 条结局各有一条路线稳定达成（≥75% 种子）。随机对照见上表。');
}
process.exit(failed.length || missing.length ? 1 : 0);
