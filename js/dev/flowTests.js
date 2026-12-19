/**
 * 开发工具：阶段3 流程测试（dev/flowTests.js）
 * ------------------------------------------------------------------
 * 三个用例，覆盖「1 天 / 1 学期 / 8 学期」：
 *   1) 一天：出生 → 禁止毕设 → 移动到教学楼 → 上课 → 吃饭 → 夜跑 → 日结 → 次日；
 *      并验证精力不足 / 金钱不足的拦截
 *   2) 一学期：自动打完大一上（4 个代表周），验证 20 次日结 / 4 次周结 / 1 次学期结算、
 *      进入大一下、解锁项更新、属性不越界
 *   3) 八学期：5 种玩法策略（学霸 / 社牛 / 打工 / 摆烂 / 均衡）各打满 4 年 448 个槽，
 *      验证 140 日结 / 28 周结 / 8 学期结算 / 1 次毕业结算、结局匹配、学期门槛（大一不做毕设）
 *
 * 用法：
 *   浏览器：打开 test.html（自动运行并展示）
 *   Node：  node tests/flow-test.cjs
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  function check(list, ok, text) {
    list.push({ ok: !!ok, text: text });
    return !!ok;
  }

  function pctText(v) { return Math.round(v * 100) + '%'; }

  function setup() {
    NLGG.systems.dorm.init(NLGG.data.dorms);
    NLGG.systems.map.initData(NLGG.data.mapData);
    NLGG.systems.move.init();
    NLGG.systems.assign.init();
    NLGG.systems.activity.init(NLGG.data.activities);
    NLGG.systems.settlement.init(NLGG.data.timeline, NLGG.data.colleges);
    NLGG.systems.npc.init(NLGG.data.npcs);
    NLGG.systems.event.init(NLGG.data.events);
    NLGG.systems.save.init({ prefix: 'nlgg_test_slot_', version: 2 });
  }

  function startPlayer() {
    setup();
    return NLGG.game.engine.start({ collegeId: 'cs', majorId: 'm_cs', gender: '男', seed: '2026' });
  }

  // —————————————————— 策略评分 ——————————————————
  // 每个策略只依据「当前可见状态」（属性 / 学期 / 时段 / 当日统计）打分，
  // 不预先知道随机数，方便复现与调平衡。

  function noMealToday(st) {
    return !st.dayStats || st.dayStats.meals === 0;
  }

  function scoreStudy(c, st, ctx) {
    const id = c.act.id, s = ctx.slot, at = st.attrs, t = st.termIndex;
    const low = at.energy < 36, noM = noMealToday(st) && s !== 'weekend';
    if (s === 'morning') {
      if (id === 'act_breakfast') return noM && at.energy < 70 ? 42 : 6;
      if (id === 'act_class') return low ? 12 : 55;
      if (id === 'act_kaoyan') return t >= 5 ? 60 : 0;
      if (id === 'act_sleep_in') return low ? 30 : 0;
      if (id === 'act_morning_run') return at.energy > 75 ? 10 : 0;
      return 1;
    }
    if (s === 'afternoon') {
      if (id === 'act_meal') return noM ? 50 : 4;
      if (id === 'act_library') return 48;
      if (id === 'act_kaoyan') return t >= 5 ? 58 : 0;
      if (id === 'act_thesis') return 62;
      if (id === 'act_lab') return 20;
      if (id === 'act_cert') return t >= 2 && at.cert < 60 ? 18 : 0;
      if (id === 'act_nap') return low ? 38 : 0;
      if (id === 'act_class') return 18;
      return 1;
    }
    if (s === 'evening') {
      if (id === 'act_meal') return noM ? 52 : (at.energy < 45 ? 28 : 3);
      if (id === 'act_library') return at.energy > 42 ? 44 : 2;
      if (id === 'act_kaoyan') return t >= 5 ? 52 : 0;
      if (id === 'act_dorm_study') return 22;
      if (id === 'act_early_sleep') return low ? 56 : 5;
      if (id === 'act_thesis') return 64;
      if (id === 'act_club') return 10;
      if (id === 'act_room_game') return 1;
      return 1;
    }
    if (id === 'act_kaoyan') return t >= 5 ? 56 : 0;
    if (id === 'act_thesis') return 66;
    if (id === 'act_library') return 42;
    if (id === 'act_meal') return 36;
    if (id === 'act_club') return 16;
    if (id === 'act_cert') return t >= 2 && at.cert < 60 ? 20 : 0;
    if (id === 'act_run') return 8;
    return 2;
  }

  function scoreSocial(c, st, ctx) {
    const id = c.act.id, s = ctx.slot, at = st.attrs;
    const noM = noMealToday(st) && s !== 'weekend';
    if (s === 'morning') {
      if (id === 'act_breakfast') return noM && at.energy < 62 ? 42 : 5;
      if (id === 'act_class') return 46;
      if (id === 'act_sleep_in') return at.energy < 30 ? 26 : 0;
      if (id === 'act_morning_run') return at.energy > 80 ? 6 : 0;
      return 1;
    }
    if (s === 'afternoon') {
      if (id === 'act_meal') return noM ? 48 : 3;
      if (id === 'act_ball') return 56;
      if (id === 'act_club') return 52;
      if (id === 'act_lab') return 8;
      if (id === 'act_class') return 12;
      if (id === 'act_nap') return at.energy < 25 ? 30 : 0;
      if (id === 'act_library') return 4;
      return 1;
    }
    if (s === 'evening') {
      if (id === 'act_meal') return noM ? (at.money >= 15 ? 54 : 0) : 2;
      if (id === 'act_party') return at.money >= 60 ? 56 : 0;
      if (id === 'act_club') return 52;
      if (id === 'act_date') return at.money >= 80 ? 44 : 0;
      if (id === 'act_run') return at.energy > 55 ? 12 : 0;
      if (id === 'act_early_sleep') return at.energy < 30 ? 40 : 0;
      if (id === 'act_drama') return 6;
      if (id === 'act_parttime') return at.money < 80 ? 55 : 0;
      return 1;
    }
    if (id === 'act_club') return 60;
    if (id === 'act_party') return at.money >= 60 ? 52 : 0;
    if (id === 'act_weekend_trip') return at.money >= 250 ? 42 : 0;
    if (id === 'act_ball') return 40;
    if (id === 'act_meal') return 38;
    if (id === 'act_parttime') return at.money < 150 ? 55 : 0;
    if (id === 'act_run') return 18;
    if (id === 'act_date') return at.money >= 80 ? 44 : 0;
    return 1;
  }

  function scoreWorker(c, st, ctx) {
    const id = c.act.id, s = ctx.slot, at = st.attrs, t = st.termIndex;
    const noM = noMealToday(st) && s !== 'weekend';
    if (s === 'morning') {
      if (id === 'act_intern') return t >= 5 && at.energy >= 40 ? 76 : 0;
      if (id === 'act_job_fair') return t >= 7 ? 72 : 0;
      if (id === 'act_breakfast') return noM && at.energy < 55 ? 42 : 6;
      if (id === 'act_class') return at.energy > 25 ? 48 : 0;
      if (id === 'act_sleep_in') return at.energy < 30 ? 32 : 0;
      return 1;
    }
    if (s === 'afternoon') {
      if (id === 'act_intern') return t >= 5 && at.energy >= 40 ? 78 : 0;
      if (id === 'act_job_fair') return t >= 7 ? 66 : 0;
      if (id === 'act_meal') return noM ? 50 : 3;
      if (id === 'act_cert') return t >= 2 && at.cert < 36 ? 40 : 0;
      if (id === 'act_contest') return at.cert < 36 ? 30 : 0;
      if (id === 'act_lab') return 22;
      if (id === 'act_library') return 14;
      if (id === 'act_nap') return at.energy < 30 ? 34 : 0;
      return 1;
    }
    if (s === 'evening') {
      if (id === 'act_parttime') return at.energy >= 22 ? 62 : 0;
      if (id === 'act_meal') return noM ? 54 : 4;
      if (id === 'act_cert') return t >= 2 && at.cert < 36 ? 36 : 0;
      if (id === 'act_early_sleep') return at.energy < 34 ? 50 : 0;
      if (id === 'act_library') return 8;
      if (id === 'act_room_game') return 2;
      return 1;
    }
    if (id === 'act_parttime') return at.energy >= 22 ? 64 : 0;
    if (id === 'act_meal') return 38;
    if (id === 'act_cert') return t >= 2 && at.cert < 36 ? 38 : 0;
    if (id === 'act_club') return 12;
    if (id === 'act_ball') return 10;
    if (id === 'act_drama') return 8;
    return 2;
  }

  function scoreSlacker(c, st, ctx) {
    const id = c.act.id, s = ctx.slot, at = st.attrs;
    const noM = noMealToday(st) && s !== 'weekend';
    if (s === 'morning') {
      if (id === 'act_sleep_in') return 72;
      if (id === 'act_breakfast') return noM && at.money >= 8 ? 24 : 0;
      if (id === 'act_class') return 0.5;
      return 0;
    }
    if (s === 'afternoon') {
      if (id === 'act_nap') return 58;
      if (id === 'act_meal') return noM ? 52 : 8;
      return 0.2;
    }
    if (s === 'evening') {
      if (id === 'act_drama') return 68;
      if (id === 'act_room_game') return 6;
      if (id === 'act_meal') return noM ? 50 : 5;
      if (id === 'act_early_sleep') return at.energy < 26 ? 40 : 0;
      if (id === 'act_parttime') return at.money < 30 ? 46 : 0;
      return 1;
    }
    if (id === 'act_drama') return 68;
    if (id === 'act_room_game') return 8;
    if (id === 'act_meal') return 42;
    if (id === 'act_parttime') return at.money < 30 ? 46 : 0;
    return 2;
  }

  function scoreBalanced(c, st, ctx) {
    const id = c.act.id, s = ctx.slot, at = st.attrs;
    const noM = noMealToday(st) && s !== 'weekend';
    if (s === 'morning') {
      if (id === 'act_breakfast') return noM && at.energy < 72 ? 44 : 6;
      if (id === 'act_class') return at.energy < 28 ? 12 : 52;
      if (id === 'act_sleep_in') return at.energy < 28 ? 34 : 0;
      if (id === 'act_morning_run') return at.energy > 80 ? 8 : 0;
      return 1;
    }
    if (s === 'afternoon') {
      if (id === 'act_meal') return noM ? 50 : 3;
      if (id === 'act_library') return 40;
      if (id === 'act_thesis') return 46;
      if (id === 'act_ball') return at.energy > 58 ? 24 : 0;
      if (id === 'act_lab') return 16;
      if (id === 'act_club') return 14;
      if (id === 'act_nap') return at.energy < 30 ? 34 : 0;
      if (id === 'act_class') return 14;
      return 1;
    }
    if (s === 'evening') {
      if (id === 'act_meal') return noM ? 54 : (at.energy < 45 ? 26 : 3);
      if (id === 'act_run') return at.energy > 48 ? 36 : 0;
      if (id === 'act_library') return at.energy > 40 ? 30 : 2;
      if (id === 'act_club') return 18;
      if (id === 'act_thesis') return 44;
      if (id === 'act_early_sleep') return at.energy < 38 ? 44 : 5;
      if (id === 'act_dorm_study') return 16;
      if (id === 'act_drama') return 4;
      return 1;
    }
    if (id === 'act_club') return 36;
    if (id === 'act_library') return 34;
    if (id === 'act_meal') return 36;
    if (id === 'act_ball') return 28;
    if (id === 'act_thesis') return 48;
    if (id === 'act_run') return 16;
    if (id === 'act_weekend_trip') return at.money > 600 ? 16 : 0;
    if (id === 'act_drama') return 8;
    return 2;
  }

  const STRATEGIES = {
    study: { label: '学霸', score: scoreStudy },
    social: { label: '社牛', score: scoreSocial },
    worker: { label: '打工', score: scoreWorker },
    slacker: { label: '摆烂', score: scoreSlacker },
    balanced: { label: '均衡', score: scoreBalanced }
  };

  /** 选出当前最优的可执行活动及其目标地点（离当前位置最近的一个合法地点） */
  function choose(strategy, en) {
    const st = en.state();
    const ctx = en.context();
    const task = NLGG.systems.career?.status(st);
    if (strategy==='study' && task?.ready && !task.finished && st.attrs.energy>=20)
      return {act:NLGG.systems.activity.get(task.actionId),target:task.nodeId};
    const actSys = NLGG.systems.activity;
    const cands = [];
    actSys.list().forEach(function (act) {
      const locs = act.id === 'act_class' && ctx.scheduledClass !== undefined
        ? (ctx.scheduledClass ? [ctx.scheduledClass.nodeId] : []) : actSys.locationsOf(act.id, ctx);
      if (!locs.length) return;
      // 选离当前位置最近（按通勤分钟）的合法地点
      let target = null, bestCost = Infinity;
      locs.forEach(function (id) {
        let c = 0;
        if (id !== st.nodeId) {
          const tc = NLGG.systems.move.travelCost(st.nodeId, id);
          c = tc ? tc.cost : 999;
        }
        if (c < bestCost) { bestCost = c; target = id; }
      });
      if (!target) return;
      const ev = actSys.evaluate(act, Object.assign({}, ctx, { nodeId: target }));
      if (!ev.ok) return;
      const n = actSys.timeCost(act);
      if (!en.timeBudget(n).ok) return;
      const score = STRATEGIES[strategy].score({ act: act, target: target }, st, ctx);
      if (score > 0) cands.push({ act: act, target: target, score: score });
    });
    if (!cands.length) return null;
    cands.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.act.id < b.act.id ? -1 : 1;
    });
    return cands[0];
  }

  /**
   * 自动游玩：按策略选择活动 → 移动 → 执行/等待
   * @param {string} strategy
   * @param {{stopTerm?:number, stopAfterWeeks?:number, maxSteps?:number}} opts
   */
  function play(strategy, opts) {
    const o = opts || {};
    const en = NLGG.game.engine;
    const st = en.state();
    const counts = { day: 0, week: 0, term: 0, final: 0 };
    const order = [];
    const executed = [];
    const waits = [];
    const limit = o.maxSteps || 2000;
    let steps = 0;

    while (!st.ended && steps < limit) {
      if (o.stopTerm && st.termIndex >= o.stopTerm) break;
      if (o.stopAfterWeeks && (st.weeksFinished || 0) >= o.stopAfterWeeks) break;

      const termBefore = st.termIndex;
      const weekBefore = st.weekIndex;
      const slotBefore = en.status().slotKey;

      const pick = choose(strategy, en);
      let res;
      if (pick) {
        if (pick.target !== st.nodeId) en.moveTo(pick.target);
        res = en.act(pick.act.id);
        if (!res.ok) {
          waits.push({ term: termBefore, week: weekBefore, slot: slotBefore, reason: (res.reasons || []).join(';') });
          res = en.wait();
        } else {
          executed.push({ id: pick.act.id, term: termBefore, week: weekBefore });
        }
      } else {
        waits.push({ term: termBefore, week: weekBefore, slot: slotBefore, reason: '无可做活动' });
        res = en.wait();
      }

      (res.reports || []).forEach(function (r) {
        counts[r.type] = (counts[r.type] || 0) + 1;
        order.push(r.type);
      });
      steps++;
    }
    return { counts: counts, order: order, executed: executed, waits: waits, steps: steps };
  }

  function checkBounds(attrs) {
    const b = NLGG.systems.settlement.bounds();
    const bad = [];
    Object.keys(b).forEach(function (k) {
      const v = attrs[k];
      if (typeof v !== 'number' || !isFinite(v) || v < b[k].min - 1e-9 || v > b[k].max + 1e-9) bad.push(k + '=' + v);
    });
    return bad;
  }

  // —————————————————— 用例 1：一天 ——————————————————
  function runOneDay() {
    const checks = [];
    const r = startPlayer();
    const en = NLGG.game.engine;
    const st = en.state();
    const stt = en.status();

    check(checks, r.ok && en.isReady(), '引擎启动，玩家档案创建成功');
    check(checks, stt.termLabel === '大一上' && stt.weekIndex === 1 && stt.dayLabel === '周一' && stt.slotKey === 'morning',
      '初始时间 = 大一上 · 第1周 周一 · 上午');
    check(checks, st.dorm === 'd17' && st.nodeId === 'd17', '出生点 = 初始宿舍 17#（' + st.collegeName + ' / ' + st.majorName + '）');
    check(checks, st.attrs.gpa === 2.25 && st.attrs.energy === 75 && st.attrs.money === 1500,
      '初始属性：绩点 2.25 / 精力 75 / 金钱 1500（含计软学院开局修正）');

    // 学期门槛：大一不能做毕设
    const thesis = en.act('act_thesis');
    check(checks, !thesis.ok && thesis.reasons.some(function (t) { return t.indexOf('学期不符') >= 0; }),
      '大一禁止毕设：' + (thesis.reasons || []).slice(0, 2).join('；'));

    // 地点门槛
    const clsBlocked = en.act('act_class');
    check(checks, !clsBlocked.ok && clsBlocked.reasons.some(function (t) { return t.indexOf('地点不符') >= 0; }),
      '在宿舍不能上课：' + (clsBlocked.reasons || [])[0]);

    // 时段门槛：周一上午的宿舍里只有「睡懒觉」可做，其余宿舍活动全部被时段拦截
    const dormOpts = en.optionsAt();
    const okDorm = dormOpts.filter(function (o2) { return o2.ok; }).map(function (o2) { return o2.activity.id; });
    const blockedDorm = dormOpts.filter(function (o2) { return !o2.ok; });
    check(checks, okDorm.length === 1 && okDorm[0] === 'act_sleep_in' && blockedDorm.length >= 6,
      '周一上午在宿舍：只有「睡懒觉」可做，其余 ' + blockedDorm.length + ' 个被时段拦截（例：' + (blockedDorm[0] ? blockedDorm[0].reasons[0] : '') + '）');

    // 移动到教学楼
    const mv = en.moveTo(en.context().scheduledClass?.nodeId || 'se_teach3');
    check(checks, mv.ok && mv.cost > 0 && st.slotMinutes === mv.cost && en.status().slotKey === 'morning',
      '移动到 10# 教学楼：通勤 ' + mv.cost + ' 分钟，钟点变为 ' + mv.clock.hhmm + '，仍是上午');

    // 上课（含早八判定）
    const cls = en.act('act_class');
    check(checks, cls.ok && cls.deltas.gpa === (cls.late?.late ? -0.008 : 0.022) && cls.deltas.energy === -12,
      '上午上课：绩点变化 ' + cls.deltas.gpa + '、精力 -12' + (cls.late ? '（早八判定：' + (cls.late.late ? '迟到' : '赶上') + '，概率 ' + pctText(cls.late.risk) + '）' : ''));
    check(checks, en.status().slotKey === 'afternoon', '上课后时间推进到下午（' + en.status().slotName + '）');

    // 吃饭
    en.moveTo('se_canteen2');
    const meal = en.act('act_meal');
    check(checks, meal.ok && meal.deltas.money === -15 && meal.deltas.energy === 18,
      '下午食堂吃饭：金钱 -15、精力 +18');
    check(checks, en.status().slotKey === 'evening', '吃完饭后推进到晚上');

    // 夜跑 → 日结
    en.moveTo('se_stadium');
    const run = en.act('act_run');
    const dayRep = (run.reports || []).find(function (x) { return x.type === 'day'; });
    check(checks, run.ok && !!dayRep, '晚上操场夜跑，结束后自动触发日结');
    check(checks, dayRep && dayRep.stats.meals === 1 && dayRep.stats.classes === 1,
      '日结统计：' + (dayRep ? '1 顿饭 / 1 节课 / ' + dayRep.stats.actions + ' 个行动' : '缺失'));
    check(checks, dayRep && dayRep.lines.some(function (l) { return l.indexOf('夜间睡眠') >= 0; }),
      '日结内容：' + (dayRep ? dayRep.lines.join('；') : ''));
    check(checks, stt && en.status().dayLabel === '周二' && en.status().slotKey === 'morning',
      '日结后进入 周二 · 上午（' + en.status().clock.label + '）');

    // 精力不足：把精力压到 5，晨跑（需 10）应被拦截
    const keepE = st.attrs.energy;
    st.attrs.energy = 5;
    const noEnergy = en.act('act_morning_run');
    check(checks, !noEnergy.ok && noEnergy.reasons.some(function (t) { return t.indexOf('精力不足') >= 0; }),
      '精力不足拦截：' + (noEnergy.reasons || []).join('；'));
    st.attrs.energy = keepE;

    // 金钱不足：直接评估食堂吃饭
    const mealAct = NLGG.systems.activity.get('act_meal');
    const poorCtx = Object.assign(en.context(), { nodeId: 'se_canteen2', slot: 'afternoon', attrs: Object.assign({}, st.attrs, { money: 0 }) });
    const poorEv = NLGG.systems.activity.evaluate(mealAct, poorCtx);
    check(checks, !poorEv.ok && poorEv.reasons.some(function (t) { return t.indexOf('金钱不足') >= 0; }),
      '金钱不足拦截：' + poorEv.reasons.join('；'));

    // 走一整天后属性仍在上下限内
    const bad = checkBounds(st.attrs);
    check(checks, bad.length === 0, '属性上下限：' + (bad.length ? '越界 ' + bad.join(',') : '全部合法'));

    return summarize('1 天流程（出生 → 上课 → 吃饭 → 夜跑 → 日结）', checks);
  }

  // —————————————————— 用例 2：一个学期 ——————————————————
  function runOneTerm() {
    const checks = [];
    startPlayer();
    const en = NLGG.game.engine;
    const st = en.state();

    // 先验证「跳过本时段」
    const before = JSON.stringify(st.attrs);
    const w = en.wait();
    check(checks, w.ok && en.status().slotKey === 'afternoon' && JSON.stringify(st.attrs) === before,
      '跳过本时段：上午 → 下午，属性不变');

    const sim = play('balanced', { stopTerm: 2, maxSteps: 400 });

    check(checks, st.termIndex === 2 && st.termLabel === '大一下' && en.status().weekIndex === 1 && en.status().dayLabel === '周一' && en.status().slotKey === 'morning',
      '打满大一上后进入 大一下 · 第1周 周一 · 上午');
    check(checks, sim.counts.day === 20, '日结次数 = 20（4 周 × 5 个工作日），实际 ' + sim.counts.day);
    check(checks, sim.counts.week === 4, '周结次数 = 4（4 个代表周），实际 ' + sim.counts.week);
    check(checks, sim.counts.term === 1, '学期结算次数 = 1，实际 ' + sim.counts.term);
    check(checks, sim.counts.final === 0, '未触发毕业结算');

    const nonDay = sim.order.filter(function (t) { return t !== 'day'; });
    check(checks, nonDay[nonDay.length - 1] === 'term' && nonDay[nonDay.length - 2] === 'week',
      '结算顺序：最后一次周结后紧接学期结算（' + nonDay.join(' → ') + '）');

    check(checks, st.termsFinished === 1 && st.weeksFinished === 4 && st.daysFinished === 20,
      '计数器：1 学期 / 4 周 / 20 天');
    check(checks, st.grade === 1 && st.unlocked.indexOf('contest_basic') >= 0,
      '大一下解锁项已累计：' + st.unlocked.join('、'));

    const termRep = st.recentReports.find(function (x) { return x.type === 'term'; });
    const weekRep = st.recentReports.find(function (x) { return x.type === 'week'; });
    check(checks, !!termRep && termRep.termLabel === '大一上' && termRep.expectedClasses === 8,
      '学期结算报告：' + (termRep ? termRep.lines[0] : '缺失'));
    check(checks, !!weekRep && weekRep.lines.some(function (l) { return l.indexOf('生活费') >= 0; }),
      '周结报告含生活费：' + (weekRep ? weekRep.lines[2] : '缺失'));

    check(checks, st.attrs.gpa > 2.25 && st.attrs.gpa <= 4.0,
      '一学期后绩点上升：2.25 → ' + st.attrs.gpa);
    check(checks, st.attrs.money > 1500, '一学期后金钱：1500 → ' + st.attrs.money + '（含 4 次生活费）');
    check(checks, checkBounds(st.attrs).length === 0, '一学期后属性未越界');

    // 大一下第一节：毕设仍然禁止，四级相关活动仍未解锁
    const thesis = en.act('act_thesis');
    check(checks, !thesis.ok && thesis.reasons.some(function (t) { return t.indexOf('学期不符') >= 0; }),
      '大一下仍然禁止毕设');

    // 学期结算报告保留在 recentReports 里（界面直接读）
    const types = st.recentReports.map(function (x) { return x.type; });
    check(checks, types.indexOf('term') >= 0 && types.indexOf('week') >= 0, '结算报告缓存：' + types.join(' / '));

    return summarize('1 学期流程（大一上 4 个代表周 · 均衡策略）', checks);
  }

  // —————————————————— 用例 3：八个学期 ——————————————————
  function runEightTerms() {
    const checks = [];
    const results = [];
    const endingIds = [];

    Object.keys(STRATEGIES).forEach(function (key) {
      const info = STRATEGIES[key];
      const r = startPlayer();
      const en = NLGG.game.engine;
      const st = en.state();
      const sim = play(key, { maxSteps: 600 });
      const bad = checkBounds(st.attrs);

      check(checks, r.ok && st.ended, info.label + '：4 年打完（' + sim.steps + ' 步，等待 ' + sim.waits.length + ' 次）');
      check(checks, sim.counts.day === 140 && sim.counts.week === 28 && sim.counts.term === 8 && sim.counts.final === 1,
        info.label + '：结算次数 日结 ' + sim.counts.day + ' / 周结 ' + sim.counts.week + ' / 学期 ' + sim.counts.term + ' / 毕业 ' + sim.counts.final);
      check(checks, !!st.ending && !!st.ending.id, info.label + '：结局「' + (st.ending ? st.ending.name : '无') + '」');
      check(checks, st.plan === 'kaoyan' && st.flags.indexOf('plan_kaoyan') >= 0,
        info.label + '：去向分流已定（' + st.plan + '）');
      check(checks, bad.length === 0, info.label + '：属性未越界' + (bad.length ? '（' + bad.join(',') + '）' : ''));

      // 学期门槛：不该出现「大一做毕设 / 大三之前实习 / 秋招提前」
      const early = sim.executed.filter(function (e) {
        if (e.id === 'act_thesis' && e.term < 7) return true;
        if (e.id === 'act_intern' && e.term < 5) return true;
        if (e.id === 'act_kaoyan' && e.term < 5) return true;
        if (e.id === 'act_job_fair' && e.term < 7) return true;
        return false;
      });
      check(checks, early.length === 0, info.label + '：无跨学期越权活动' + (early.length ? '（' + early.map(function (e) { return e.id + '@t' + e.term; }).join(',') + '）' : ''));

      // —— 阶段4：事件与 NPC 追踪断言 ——
      const es = NLGG.systems.event;
      const ns = NLGG.systems.npc;
      const hist = st.eventHistory || [];
      const histBad = [];
      const firedCounts = {};
      const randomByWeek = {};
      hist.forEach(function (h) {
        const ev = es.get(h.id);
        if (!ev) { histBad.push(h.id + '不存在'); return; }
        if (ev.grade !== h.grade) histBad.push(h.id + '跨年级');
        if (ev.term != null && ev.term !== h.termIndex) histBad.push(h.id + '跨学期');
        if (ev.weekRange && (h.weekIndex < ev.weekRange[0] || h.weekIndex > ev.weekRange[1])) histBad.push(h.id + '跨周');
        if (!h.choiceText || !h.result) histBad.push(h.id + '缺结果');
        firedCounts[h.id] = (firedCounts[h.id] || 0) + 1;
        if (h.type === 'random') {
          const wk = h.termIndex + '-' + h.weekIndex;
          randomByWeek[wk] = (randomByWeek[wk] || 0) + 1;
        }
      });
      Object.keys(firedCounts).forEach(function (id) {
        const ev = es.get(id);
        if (ev && firedCounts[id] > es.maxTimesOf(ev)) {
          histBad.push(id + '超上限' + firedCounts[id] + '/' + es.maxTimesOf(ev));
        }
      });
      const maxRandomPerWeek = (NLGG.data.events.meta.defaults && NLGG.data.events.meta.defaults.maxRandomPerWeek) || 1;
      Object.keys(randomByWeek).forEach(function (wk) {
        if (randomByWeek[wk] > maxRandomPerWeek) histBad.push('随机刷屏' + wk + '=' + randomByWeek[wk]);
      });
      check(checks, !st.pendingEvent && hist.length > 0 && histBad.length === 0,
        info.label + '：事件记录可追踪（' + hist.length + ' 条，无挂起/跨学年/超次数/刷屏' +
        (histBad.length ? '：' + histBad.slice(0, 3).join('、') : '') + '）');

      const mustKeys = ['ev_g1_military', 'ev_g1_first8', 'ev_g1_club_fair', 'ev_g1_homesick',
        'ev_g2_major_hell', 'ev_g2_cet4', 'ev_g2_big_homework', 'ev_g2_club_election',
        'ev_g3_branch', 'ev_g3_intern', 'ev_g3_lab_recruit',
        'ev_g4_thesis', 'ev_g4_autumn', 'ev_g4_interview', 'ev_g4_defense', 'ev_g4_move_out',
        'ev_g4_spring','ev_g4_photo', 'ev_g4_farewell'];
      if(st.plan==='job') mustKeys.push('ev_g4_final_offer');
      const missingKeys = mustKeys.filter(function (id) { return !st.firedEvents || !st.firedEvents[id]; });
      const keyCnt = hist.filter(function (h) { return h.type === 'key'; }).length;
      check(checks, missingKeys.length === 0,
        info.label + '：主线关键事件全部触发（' + keyCnt + ' 个' +
        (missingKeys.length ? '，缺 ' + missingKeys.join(',') : '') + '）');

      const favorBad = Object.keys(st.npcFavor || {}).filter(function (nid) {
        const npc = ns.get(nid);
        const v = st.npcFavor[nid];
        return !npc || v < 0 || v > ((npc.favor && npc.favor.max) || 100);
      });
      const favorChanged = Object.keys(st.npcFavor || {}).filter(function (nid) {
        const npc = ns.get(nid);
        return npc && st.npcFavor[nid] !== (npc.favor ? npc.favor.initial : 0);
      });
      check(checks, favorBad.length === 0 && favorChanged.length > 0,
        info.label + '：NPC 好感边界正常（' + favorChanged.length + ' 位好感变化）');

      if (st.ending) endingIds.push(st.ending.id);
      results.push({
        key: key, label: info.label, ending: st.ending, attrs: Object.assign({}, st.attrs),
        steps: sim.steps, waits: sim.waits.length, counts: sim.counts
      });
    });

    const distinct = endingIds.filter(function (id, i) { return endingIds.indexOf(id) === i; });
    check(checks, distinct.length >= 4, '5 种策略打出 ' + distinct.length + ' 种不同结局：' + distinct.join(' / '));

    const summary = results.map(function (x) {
      const a = x.attrs;
      return x.label + ' → ' + (x.ending ? x.ending.name : '无结局') +
        '（绩点 ' + a.gpa + ' · 精力 ' + a.energy + ' · 心情 ' + a.mood + ' · 金钱 ' + a.money +
        ' · 社交 ' + a.social + ' · 体质 ' + a.fitness + ' · 考研 ' + a.kaoyan + ' · 就业 ' + a.job + ' · 证书 ' + a.cert + '）';
    }).join('\n');

    const res = summarize('8 学期流程（5 种策略 × 4 年 448 槽）', checks);
    res.results = results;
    res.summary = summary;
    return res;
  }

  // —————————————————— 用例 4：事件条件 / 防刷屏 / 手动挂起 ——————————————————
  function runEventRules() {
    const checks = [];
    const r = startPlayer();
    const es = NLGG.systems.event;
    const en = NLGG.game.engine;
    const st = en.state();

    check(checks, r.ok && !!st.npcFavor && st.npcFavor.npc_roommate === 25 && st.npcFavor.npc_lin === 15 && st.npcFavor.npc_su === 10,
      '事件/NPC 系统初始化：好感表已建立（室友 25 / 学霸同学 15 / 社团学姐 10）');
    check(checks, !!st.firedEvents && Array.isArray(st.eventHistory) && st.pendingEvent === null,
      '事件追踪字段就绪：firedEvents / eventHistory / pendingEvent');

    const base = en.context();
    function ctx(over) { return Object.assign({}, base, over); }
    const rollEv = es.get('ev_g1_rollcall');

    // —— 条件满足才触发：学期 / 学年 / 周 / 时段 / 地点 ——
    const okRoll = ctx({ grade: 1, termIndex: 1, weekIndex: 2, slot: 'morning', nodeId: 'se_teach3', position: 20 });
    check(checks, es.matches(rollEv, okRoll, st) && es.canFire(rollEv, okRoll, st).ok,
      '条件满足：大一上第2周上午在教学楼 → 「老师点名」可触发');
    check(checks, !es.matches(rollEv, ctx({ grade: 2, termIndex: 1, weekIndex: 2, slot: 'morning', nodeId: 'se_teach3' }), st),
      '年级不符（大二）→ 大一事件不触发');
    check(checks, !es.matches(rollEv, ctx({ grade: 1, termIndex: 2, weekIndex: 2, slot: 'morning', nodeId: 'se_teach3' }), st),
      '学期不符（大一下）→ 上学期事件不触发（跨学年不混乱）');
    check(checks, !es.matches(rollEv, ctx({ grade: 1, termIndex: 1, weekIndex: 1, slot: 'morning', nodeId: 'se_teach3' }), st),
      '周窗口不符（第1周）→ 第2~4周事件不触发');
    check(checks, !es.matches(rollEv, ctx({ grade: 1, termIndex: 1, weekIndex: 2, slot: 'evening', nodeId: 'se_teach3' }), st),
      '时段不符（晚上）→ 上午/下午事件不触发');
    check(checks, !es.matches(rollEv, ctx({ grade: 1, termIndex: 1, weekIndex: 2, slot: 'morning', nodeId: 'd17' }), st),
      '地点不符（宿舍）→ 教学楼事件不触发');

    // —— 属性门槛 ——
    const failEv = es.get('ev_g2_failing_edge');
    const ctxFailOk = ctx({ grade: 2, termIndex: 3, weekIndex: 2, slot: 'evening', nodeId: 'd17', dormNodeId: 'd17', attrs: Object.assign({}, st.attrs, { gpa: 2.0 }) });
    const ctxFailNo = ctx({ grade: 2, termIndex: 3, weekIndex: 2, slot: 'evening', nodeId: 'd17', dormNodeId: 'd17', attrs: Object.assign({}, st.attrs, { gpa: 3.0 }) });
    check(checks, es.matches(failEv, ctxFailOk, st) && !es.matches(failEv, ctxFailNo, st),
      '属性门槛：绩点 2.0（<2.4）满足「挂科边缘」，绩点 3.0 不触发');

    // —— 迟到次数门槛（早八迟到事件） ——
    const lateEv = es.get('ev_g1_late');
    const ctxLate0 = ctx({ grade: 1, termIndex: 1, weekIndex: 1, slot: 'morning', nodeId: 'se_teach3', lateCount: 0 });
    const ctxLate1 = ctx({ grade: 1, termIndex: 1, weekIndex: 1, slot: 'morning', nodeId: 'se_teach3', lateCount: 1 });
    check(checks, !es.matches(lateEv, ctxLate0, st) && es.matches(lateEv, ctxLate1, st),
      '迟到门槛：lateCount=0 不触发「早八迟到」，=1 后可触发');

    // —— 好感门槛（通用能力） ——
    check(checks, es.matches({ id: 'probe_favor', grade: 1, require: { minFavor: { npc_roommate: 30 } } }, ctx({ npcFavor: { npc_roommate: 25 } }), st) === false &&
      es.matches({ id: 'probe_favor', grade: 1, require: { minFavor: { npc_roommate: 30 } } }, ctx({ npcFavor: { npc_roommate: 35 } }), st) === true,
      '好感门槛：minFavor 25→不满足，35→满足');

    // —— 概率判定（同种子可复现） ——
    check(checks, es.chancePass({ id: 'p0', type: 'random', chance: 0 }, st, okRoll) === false &&
      es.chancePass({ id: 'p1', type: 'random', chance: 1 }, st, okRoll) === true,
      '概率边界：chance=0 必不触发，chance=1 必触发');
    const c1 = es.chancePass(rollEv, st, okRoll);
    const c2 = es.chancePass(rollEv, st, okRoll);
    check(checks, c1 === c2, '同一时间槽重复判定概率结果一致（cha' + (c1 ? '1' : '0') + '，可复现）');

    // —— 选项结算：属性 / 好感 / 历史 ——
    const ctxBorrow = ctx({ grade: 1, termIndex: 1, termLabel: '大一上', weekIndex: 2, slot: 'evening', nodeId: 'd17', dormNodeId: 'd17', position: 3 });
    const socialBefore = st.attrs.social;
    const favorBefore = st.npcFavor.npc_roommate;
    const r1 = es.resolve('ev_g1_borrow_notes', 0, st, ctxBorrow);
    check(checks, r1.ok && r1.deltas.social > 0 && st.attrs.social > socialBefore &&
      r1.favorChanges.length === 1 && r1.favorChanges[0].delta === 10 &&
      st.npcFavor.npc_roommate === favorBefore + 10,
      '事件结算：室友借笔记 → 社交 +、室友好感 ' + favorBefore + ' → ' + st.npcFavor.npc_roommate);
    check(checks, st.eventHistory.length === 1 && st.eventHistory[0].id === 'ev_g1_borrow_notes' &&
      !!st.eventHistory[0].result && !!st.eventHistory[0].choiceText &&
      st.eventHistory[0].effects.social > 0 && st.firedEvents.ev_g1_borrow_notes.count === 1,
      '事件结果可追踪：eventHistory 记录时间/选项/结果/属性/好感（' + st.eventHistory[0].choiceText + '）');

    // —— 前置事件：链式事件必须等前置事件触发 ——
    const chainEv = es.get('ev_chain_roommate_tea');
    check(checks, es.hasFired(st, 'ev_g1_borrow_notes') && es.canFire(chainEv, ctxBorrow, st).ok,
      '前置事件满足：借笔记已触发 → 后续事件「室友请喝奶茶」进入可触发状态');
    const r2 = es.resolve('ev_chain_roommate_tea', 0, st, ctxBorrow);
    check(checks, r2.ok && st.eventHistory.length === 2 && st.eventHistory[1].id === 'ev_chain_roommate_tea' &&
      st.firedEvents.ev_chain_roommate_tea.count === 1 && st.npcFavor.npc_roommate === favorBefore + 18,
      '链式事件结算：室友好感累计 +18（' + favorBefore + ' → ' + st.npcFavor.npc_roommate + '）');

    // 前置事件未触发时不满足
    const fresh = NLGG.game.state.create({ collegeId: 'cs', majorId: 'm_cs', gender: '男', seed: '2026' });
    check(checks, fresh.ok && !es.matches(chainEv, ctxBorrow, fresh.state),
      '前置事件未触发（新档案）→ 后续事件不满足触发条件');

    // —— 次数上限 / 冷却 ——
    const again = es.resolve('ev_g1_borrow_notes', 0, st, ctxBorrow);
    check(checks, !again.ok && again.reason.indexOf('上限') >= 0,
      '同一事件不能无限触发：借笔记第二次被拒（' + again.reason + '）');
    check(checks, es.firedCount(st, 'ev_g1_borrow_notes') === 1, '已触发次数保持 1，未被重复累加');

    st.firedEvents.ev_g1_rollcall = { count: 1, lastSlot: 5 };
    const cool = es.canFire(rollEv, Object.assign({}, okRoll, { position: 10 }), st);
    check(checks, !cool.ok && cool.reason.indexOf('冷却') >= 0,
      '冷却生效：点名在上次触发后 5 个槽（<24）被拦（' + cool.reason + '）');
    st.firedEvents.ev_g1_rollcall = { count: 2, lastSlot: 0 };
    const maxed = es.canFire(rollEv, Object.assign({}, okRoll, { position: 100 }), st);
    check(checks, !maxed.ok && maxed.reason.indexOf('上限') >= 0,
      '次数上限：点名触发 2 次（maxTimes=2）后不再触发（' + maxed.reason + '）');
    delete st.firedEvents.ev_g1_rollcall;

    // —— 每周随机上限 / 每槽最多 1 个事件 ——
    const weekKey = st.eventWeek.key;
    check(checks, weekKey === '1-2' && st.eventWeek.random === 1,
      '本周计数：第 1 学期第 2 周已触发 1 个随机事件（上限 ' + ((NLGG.data.events.meta.defaults && NLGG.data.events.meta.defaults.maxRandomPerWeek) || 1) + '）');
    const trigAtCap = es.trigger(st, Object.assign({}, ctxBorrow, { position: 12 }));
    check(checks, trigAtCap === null,
      '防刷屏：本周随机事件已达上限 → 同一周不再抽随机事件（trigger 返回 null）');

    // —— 手动模式：关键事件挂起 → 阻止行动 → 选择后恢复，不卡死 ——
    startPlayer();
    const en2 = NLGG.game.engine;
    const st2 = en2.state();
    en2.setAutoEvents(false);
    let guard = 0, lastRes = null;
    while (!st2.pendingEvent && guard < 40) {
      lastRes = en2.wait();
      guard++;
    }
    check(checks, !!st2.pendingEvent && st2.pendingEvent.eventId === 'ev_g1_military' && st2.pendingEvent.forced === true,
      '手动模式：第 1 周周末槽补触发关键事件「军训第一天」（' + guard + ' 个时段后挂起）');
    check(checks, !!(lastRes && !lastRes.pendingEvent === false) || !!(en2.pendingEvent()),
      '跳过时段返回 pendingEvent，供界面弹窗');

    const blockedAct = en2.act('act_class');
    const blockedWait = en2.wait();
    const blockedMove = en2.moveTo('se_teach3');
    check(checks, !blockedAct.ok && blockedAct.reasons.some(function (t) { return t.indexOf('先做出选择') >= 0; }) &&
      !blockedWait.ok && !blockedMove.ok,
      '挂起期间：活动 / 跳过 / 移动都被拦住并提示先处理事件');

    const fitBefore = st2.attrs.fitness;
    const rr = en2.resolveEvent(0);
    check(checks, rr.ok && st2.pendingEvent === null && st2.firedEvents.ev_g1_military.count === 1 &&
      st2.attrs.fitness > fitBefore && st2.eventHistory.length === 1,
      '选择后落账：军训「咬牙站到最后」→ 体质 ' + fitBefore + ' → ' + st2.attrs.fitness + '，挂起清空');
    check(checks, st2.log.length && st2.log[0].kind === 'event' && st2.log[0].text.indexOf('军训第一天') >= 0 &&
      st2.log[0].text.indexOf('咬牙站到最后') >= 0,
      '事件结果写入日志：' + (st2.log[0] ? st2.log[0].text.slice(0, 46) + '…' : ''));
    const afterWait = en2.wait();
    check(checks, afterWait.ok && en2.status().slotKey === 'afternoon',
      '挂起解除后时间继续推进（进入周二下午），不会卡死');

    return summarize('事件触发规则（条件 / 概率 / 前置 / 防刷屏 / 手动挂起）', checks);
  }

  // —————————————————— 用例 5：NPC 好感与在场 ——————————————————
  function runNpcFlow() {
    const checks = [];
    const r = startPlayer();
    const en = NLGG.game.engine;
    const st = en.state();
    const ns = NLGG.systems.npc;

    check(checks, r.ok && ns.list().length === 13 && ns.summary(st).permanent >= 3,
      'NPC 配置：共 ' + ns.list().length + ' 位，常驻 ' + ns.summary(st).permanent + ' 位（含室友 / 学霸同学 / 社团学姐）');
    const coreRoles = ['roommate', 'study', 'club'].map(function (rk) {
      return ns.list().find(function (n) { return n.permanent && n.roleKey === rk; });
    });
    check(checks, coreRoles.every(Boolean),
      '常驻核心 3 人到位：' + coreRoles.map(function (n) { return n ? n.name + '·' + n.role : '缺失'; }).join(' / '));
    check(checks, st.npcFavor.npc_roommate === 25 && st.npcFavor.npc_lin === 15 && st.npcFavor.npc_su === 10 &&
      st.npcFavor.npc_chen === 10 && st.npcFavor.npc_boss === 15,
      '初始好感：室友 25 / 学霸同学 15 / 社团学姐 10 / 辅导员 10 / 兼职老板 15');

    // 在场：开学周一上午在 17# 宿舍 → 室友在
    const present0 = en.presentNpcs();
    const room = present0.find(function (x) { return x.npc.id === 'npc_roommate'; });
    check(checks, !!room && room.favor === 25 && room.tier === 'low' && !!room.line && room.canTalk,
      '在场判定：周一上午宿舍遇到室友「' + (room ? room.npc.name : '—') + '」· 好感 25（' + (room ? room.tierName : '') + '）');

    // 聊天 + 冷却
    const t1 = en.talkTo('npc_roommate');
    check(checks, t1.ok && t1.favorBefore === 25 && t1.favorAfter === 27 && t1.favor.delta === 2 &&
      st.npcFavor.npc_roommate === 27 && !!t1.line,
      '聊两句：好感 25 → 27（+2），台词「' + (t1.line || '').slice(0, 16) + '…」');
    check(checks, st.log.length && st.log[0].kind === 'npc' && st.log[0].text.indexOf('聊了两句') >= 0,
      '聊天写入最近动态（kind=npc）');
    const t2 = en.talkTo('npc_roommate');
    check(checks, !t2.ok && t2.reason.indexOf('刚聊过') >= 0 && st.npcFavor.npc_roommate === 27,
      '聊天冷却：同一时段再次聊天被拒（' + t2.reason + '），好感不变');
    const pAfter = en.presentNpcs().find(function (x) { return x.npc.id === 'npc_roommate'; });
    check(checks, pAfter && pAfter.canTalk === false && pAfter.talkReason.indexOf('刚聊过') >= 0,
      '界面提示同步：室友卡片标记「刚聊过」（' + (pAfter ? pAfter.talkReason : '') + '）');

    // 冷却 3 个时间槽：morning → afternoon → evening → 次日 morning
    en.wait(); en.wait(); en.wait();
    const t3 = en.talkTo('npc_roommate');
    check(checks, t3.ok && t3.favorBefore === 27 && t3.favorAfter === 29 && en.status().slotKey === 'morning',
      '冷却结束：3 个时段后（次日周一上午）可再聊，好感 27 → 29');

    // 好感分档与上下限
    const f1 = ns.addFavor(st, 'npc_roommate', 15);
    check(checks, f1.delta === 15 && f1.after === 44 && f1.tierBefore === 'low' && f1.tierAfter === 'mid' && f1.tierChanged,
      '好感分档：29 + 15 = 44 → 陌生升为「' + ns.tierName(f1.tierAfter) + '」');
    const f2 = ns.addFavor(st, 'npc_roommate', 999);
    check(checks, f2.after === 100 && f2.tierAfter === 'high' && ns.tierName('high') === '铁杆',
      '好感上限：44 + 999 封顶 100（铁杆）');
    const f3 = ns.addFavor(st, 'npc_roommate', -999);
    check(checks, f3.after === 0 && f3.tierAfter === 'low' && f3.delta === -100,
      '好感下限：100 - 999 归零（陌生），未越界');

    // 时间表 / 地点 / 解锁年级
    function ctxAt(over) { return Object.assign({}, en.context(), over); }
    const idsAt = function (over) {
      return ns.presentAt(st, ctxAt(over)).map(function (x) { return x.npc.id; });
    };
    const clubIds = idsAt({ grade: 1, nodeId: 'nw_club', slot: 'afternoon', kind: 'action', weekIndex: 2, position: 18 });
    const libIds = idsAt({ grade: 1, nodeId: 'se_lib', slot: 'afternoon', kind: 'action', weekIndex: 2, position: 18 });
    const lab3 = idsAt({ grade: 3, nodeId: 'se_lab', slot: 'afternoon', kind: 'action', weekIndex: 2, position: 18 });
    const lab1 = idsAt({ grade: 1, nodeId: 'se_lab', slot: 'afternoon', kind: 'action', weekIndex: 2, position: 18 });
    check(checks, clubIds.indexOf('npc_su') >= 0 && libIds.indexOf('npc_lin') >= 0,
      '时间表：工作日下午活动中心遇到苏晴，图书馆遇到林知夏');
    check(checks, lab3.indexOf('npc_gu') >= 0 && lab3.indexOf('npc_mentor') >= 0 &&
      lab1.indexOf('npc_gu') < 0 && lab1.indexOf('npc_mentor') < 0,
      '解锁年级：计算中心下午，大三能遇到顾南/韩工，大一遇不到');

    // 陌生地点不出现
    check(checks, idsAt({ grade: 1, nodeId: 'e_field', slot: 'morning', kind: 'action' }).length === 0,
      '不在场：东区操场周一上午没有配置 NPC');

    // 人物志数据
    const all = en.allNpcs();
    check(checks, all.length === 13 && all.every(function (x) { return typeof x.favor === 'number' && !!x.tierName && !!x.line; }),
      '人物志：13 位 NPC 均有好感 / 档位 / 台词');

    return summarize('NPC 与好感（常驻核心 / 在场 / 聊天冷却 / 分档 / 上下限）', checks);
  }

// —————————————————— 用例 6：阶段5 去向 / 结局 / 存档 ——————————————————
  function runStage5Flow() {
    const checks = [];
    const en = NLGG.game.engine;
    const es = NLGG.systems.event;
    const sv = NLGG.systems.save;
    const tl = NLGG.data.timeline;
    const stl = NLGG.systems.settlement;
    const actSys = NLGG.systems.activity;

    check(checks, !!sv, '存档系统已加载（localStorage / Node 内存兜底）');
    setup();

    // —— 去向分流配置与「选项 → state.plan」——
    const plans = tl.plans || [];
    check(checks, plans.map(function (p) { return p.id; }).join(',') === 'kaoyan,job,civil,startup,undecided,teacher',
      '去向分流：' + plans.map(function (p) { return p.label; }).join(' / '));
    const branch = es.get('ev_g3_branch');
    const branchFlags = {};
    (branch ? branch.choices : []).forEach(function (ch) { (ch.flags || []).forEach(function (f) { branchFlags[f] = true; }); });
    check(checks, !!branch && plans.every(function (p) { return branchFlags[p.flag]; }),
      '分流事件 ev_g3_branch 覆盖全部去选项（' + (branch ? branch.choices.length : 0) + ' 个选项）');

    const expectedPlans = ['kaoyan', 'job', 'civil', 'startup', 'undecided', 'teacher'];
    const gotPlans = [];
    expectedPlans.forEach(function (pid, i) {
      startPlayer();
      const st0 = en.state();
      const ctx = Object.assign({}, en.context(), {
        grade: 3, termIndex: 5, termLabel: '大三上', weekIndex: 1, slot: 'evening',
        nodeId: 'd17', dormNodeId: 'd17', position: 64
      });
      const r = es.resolve('ev_g3_branch', i, st0, ctx);
      gotPlans.push(r.ok ? st0.plan : 'ERR');
    });
    check(checks, gotPlans.join(',') === expectedPlans.join(','),
      '分流选项 → state.plan 同步：' + gotPlans.join(' / '));

    // —— 创业 / 自由：学期解锁与进度增长 ——
    startPlayer();
    let st = en.state();
    const startupAct = actSys.get('act_startup');
    check(checks, !!startupAct && startupAct.effects && startupAct.effects.startup > 0 &&
      startupAct.require && startupAct.require.unlock === 'startup',
      '创业 / 自由活动已配置：' + (startupAct ? startupAct.name : '缺失'));
    const early = actSys.evaluate(startupAct, Object.assign({}, en.context(), {
      grade: 1, termIndex: 1, slot: 'afternoon', nodeId: 'se_gate', unlocked: en.unlockedAt(1), attrs: st.attrs
    }));
    check(checks, !early.ok && early.reasons.some(function (t) { return t.indexOf('学期不符') >= 0 || t.indexOf('尚未解锁') >= 0; }),
      '大一不能做创业尝试（' + (early.reasons || []).slice(0, 2).join('；') + '）');
    const ctx5 = {
      grade: 3, termIndex: 5, slot: 'afternoon', nodeId: 'se_gate', dormNodeId: 'd17',
      attrs: Object.assign({}, st.attrs), collegeId: 'cs', flags: [], unlocked: en.unlockedAt(5)
    };
    const ev5 = actSys.evaluate(startupAct, ctx5);
    const ex5 = ev5.ok ? actSys.execute('act_startup', ctx5) : { ok: false };
    check(checks, ev5.ok && ex5.ok && ex5.attrs.startup > (st.attrs.startup || 0),
      '大三解锁创业尝试：创业进度 ' + (st.attrs.startup || 0) + ' → ' + (ex5.attrs ? ex5.attrs.startup : '—'));

    // —— 结局表逐条可达（含创业结局受去向约束）——
    const endings = tl.endings || [];
    check(checks, endings.length >= 10 && endings.some(function (e) { return e.id === 'end_startup'; }),
      '结局表共 ' + endings.length + ' 条（含「创业 / 自由人」）');
    const BASE = { gpa: 2.2, energy: 60, mood: 50, money: 1000, social: 40, fitness: 50, cert: 0, internship: 0, kaoyan: 0, job: 0, civil: 0, startup: 0, thesis: 0 };
    function buildFor(when) {
      const a = Object.assign({}, BASE);
      let flag = null, plan = null;
      (when || []).forEach(function (c) {
        if (c.flag) flag = c.flag;
        if (c.plan) plan = c.plan;
        if (c.attr) {
          const v = c.value;
          if (c.op === '>=' || c.op === '==') a[c.attr] = v;
          else if (c.op === '>') a[c.attr] = v + 0.1;
          else if (c.op === '<=') a[c.attr] = v;
          else if (c.op === '<') a[c.attr] = Math.max(0, v - 0.1);
        }
      });
      return { attrs: a, flags: flag ? [flag] : [], plan: plan };
    }
    const miss = [];
    endings.forEach(function (e) {
      const built = buildFor(e.when);
      const res = stl.evaluateEndings(endings, built.attrs, { flags: built.flags, plan: built.plan });
      if (!res || res.id !== e.id) miss.push(e.id + '→' + (res ? res.id : 'null'));
    });
    check(checks, miss.length === 0, '结局判定表逐条可达（' + endings.length + ' 条' + (miss.length ? '，异常 ' + miss.join(',') : '') + '）');
    const sHit = stl.evaluateEndings(endings, Object.assign({}, BASE, { startup: 80 }), { flags: ['plan_startup'], plan: 'startup' });
    const sMiss = stl.evaluateEndings(endings, Object.assign({}, BASE, { startup: 80 }), { flags: ['plan_job'], plan: 'job' });
    check(checks, !!sHit && sHit.id === 'end_startup' && sMiss.id !== 'end_startup',
      '创业结局受去向约束：plan=startup + 创业 80 → ' + (sHit ? sHit.name : '无') + '；plan=job 同属性 → ' + (sMiss ? sMiss.name : '无'));

    // —— 存档 / 读档：中途存档续玩 = 不中断结局（可复现）——
    ['case_slot', 'plan_slot', 'auto', 'slot1', 'slot2', 'slot3'].forEach(function (id) { sv.remove(id); });
    function favorStr(obj) {
      return JSON.stringify(Object.keys(obj || {}).sort().map(function (k) { return [k, obj[k]]; }));
    }
    startPlayer();
    st = en.state();
    play('balanced', { stopTerm: 3 });
    const snap = {
      termIndex: st.termIndex, timeIndex: st.timeIndex, gpa: st.attrs.gpa, money: st.attrs.money,
      social: st.attrs.social, eventCount: st.eventHistory.length, favor: favorStr(st.npcFavor),
      nodeId: st.nodeId
    };
    const saveRes = en.save('case_slot');
    check(checks, saveRes.ok && saveRes.bytes > 0 && !!saveRes.savedAt,
      '手动存档成功：' + (saveRes.ok ? (saveRes.bytes + ' 字节，' + (saveRes.persisted ? 'localStorage' : '内存兜底') + '') : saveRes.error) + '');
    const loadedMeta = saveRes.ok ? sv.load('case_slot').meta : {};
    check(checks, loadedMeta.majorName === '计算机科学与技术' && loadedMeta.termLabel === '大二上' && /^\d+ \/ 448$/.test(loadedMeta.progress || ''),
      '存档摘要：' + loadedMeta.majorName + ' · ' + loadedMeta.termLabel + ' · ' + loadedMeta.progress + ' · 绩点 ' + loadedMeta.gpa);

    play('balanced', { maxSteps: 2000 });
    const endingA = st.ending ? st.ending.id : null;
    const attrsA = { gpa: st.attrs.gpa, money: st.attrs.money, social: st.attrs.social, fitness: st.attrs.fitness, kaoyan: st.attrs.kaoyan, job: st.attrs.job };

    startPlayer();
    const ld = en.load('case_slot');
    st = en.state();
    check(checks, ld.ok && st.termIndex === snap.termIndex && st.timeIndex === snap.timeIndex,
      '读档恢复时间：' + st.termLabel + ' · 第 ' + st.timeIndex + ' 槽');
    check(checks, st.attrs.gpa === snap.gpa && st.attrs.money === snap.money && st.attrs.social === snap.social &&
      st.eventHistory.length === snap.eventCount && favorStr(st.npcFavor) === snap.favor,
      '读档恢复属性 / 事件历史 / 好感（事件 ' + st.eventHistory.length + ' 条）');
    check(checks, !!en.status() && en.status().position === snap.timeIndex && st.nodeId === snap.nodeId && !!en.status().campusName,
      '读档后 HUD 状态对齐：' + en.status().termLabel + ' · 第 ' + en.status().weekIndex + ' 周 · ' + en.status().campusName + ' · ' + st.nodeId);

    play('balanced', { maxSteps: 2000 });
    const endingB = st.ending ? st.ending.id : null;
    const attrsB = { gpa: st.attrs.gpa, money: st.attrs.money, social: st.attrs.social, fitness: st.attrs.fitness, kaoyan: st.attrs.kaoyan, job: st.attrs.job };
    check(checks, endingB === endingA && JSON.stringify(attrsB) === JSON.stringify(attrsA),
      '读档续玩结局一致：' + endingA + ' / ' + endingB + '（绩点 ' + attrsA.gpa + ' / ' + attrsB.gpa + ' · 金钱 ' + attrsA.money + ' / ' + attrsB.money + '）');

    // 同种子再打一遍 → 结局可复现
    startPlayer();
    play('balanced', { maxSteps: 2000 });
    st = en.state();
    check(checks, st.ending && st.ending.id === endingA && st.attrs.gpa === attrsA.gpa &&
      st.attrs.money === attrsA.money && st.attrs.social === attrsA.social,
      '同种子同策略结局可复现：' + (st.ending ? st.ending.id : '无') + '（绩点 ' + st.attrs.gpa + ' · 金钱 ' + st.attrs.money + '）');

    // —— 存档管理：覆盖 / 列表 / 删除 / 读取不存在 ——
    const overwrite = en.save('case_slot');
    const list = sv.list();
    const item = list.find(function (x) { return x.slotId === 'case_slot'; });
    check(checks, overwrite.ok && !!item && item.meta.endingName === (st.ending ? st.ending.name : null),
      '存档覆盖与列表：' + (item ? item.slotId + ' · ' + (item.meta.endingName || '—') : '缺失'));
    sv.remove('case_slot');
    check(checks, !sv.has('case_slot') && !en.load('case_slot').ok, '删除存档后无法读取（' + (en.load('case_slot').error || '') + '）');

    // —— 去向随存档保存；旧版本存档迁移 ——
    startPlayer();
    st = en.state();
    es.resolve('ev_g3_branch', 3, st, Object.assign({}, en.context(), {
      grade: 3, termIndex: 5, termLabel: '大三上', weekIndex: 1, slot: 'evening', nodeId: 'd17', dormNodeId: 'd17', position: 64
    }));
    const planSaved = en.save('plan_slot');
    startPlayer();
    const planLoaded = en.load('plan_slot');
    st = en.state();
    check(checks, planSaved.ok && planLoaded.ok && st.plan === 'startup' && st.flags.indexOf('plan_startup') >= 0,
      '去向写入存档并随读档恢复：plan=' + st.plan + '（' + (planLoaded.meta ? planLoaded.meta.planLabel : '—') + '）');
    const legacy = sv.migrate({ version: 1, savedAt: '2026-01-01T00:00:00.000Z', meta: {}, state: { flags: ['plan_civil'], attrs: {} } });
    check(checks, legacy.version === 2 && legacy.state.plan === 'civil',
      '旧版存档迁移：v1 → v' + legacy.version + '，从 flags 反推 plan=' + legacy.state.plan);

    // —— 重开：清空进度 / 事件 / 去向 / 结局 / 挂起 ——
    const re = en.restart({ collegeId: 'cs', majorId: 'm_cs', gender: '男', seed: '2026' });
    st = en.state();
    check(checks, re.ok && !st.ended && st.ending === null && st.timeIndex === 0 && st.plan === null && st.pendingEvent === null &&
      st.eventHistory.length === 0 && st.attrs.gpa === 2.25 && st.attrs.startup === 0,
      '重开本局：回到大一上第 1 周，属性 / 事件 / 去向 / 结局全部重置（绩点 ' + st.attrs.gpa + '，创业 ' + st.attrs.startup + '）');

    ['case_slot', 'plan_slot', 'auto', 'slot1', 'slot2', 'slot3'].forEach(function (id) { sv.remove(id); });

    return summarize('阶段5 去向 / 结局 / 存档（分流 / 10 结局 / 存读档 / 重开）', checks);
  }

    function summarize(name, checks) {
    const failed = checks.filter(function (c) { return !c.ok; });
    return {
      name: name,
      pass: failed.length === 0,
      checks: checks,
      failed: failed.length,
      info: checks.filter(function (c) { return c.ok; }).map(function (c) { return c.text; })
    };
  }

  function runAll() {
    const tests = [];
    [runOneDay, runOneTerm, runEightTerms, runEventRules, runNpcFlow, runStage5Flow].forEach(function (fn) {
      try {
        tests.push(fn());
      } catch (e) {
        tests.push({ name: fn.name, pass: false, checks: [], failed: 1, info: [], error: (e && e.stack) || String(e) });
      }
    });
    return {
      pass: tests.every(function (t) { return t.pass; }),
      tests: tests,
      at: new Date().toISOString()
    };
  }

  if (!NLGG.dev) NLGG.dev = {};
  NLGG.dev.flowTests = {
    runAll: runAll,
    runOneDay: runOneDay,
    runOneTerm: runOneTerm,
    runEightTerms: runEightTerms,
    runEventRules: runEventRules,
    runNpcFlow: runNpcFlow,
    runStage5Flow: runStage5Flow,
    play: play,
    choose: choose,
    strategies: STRATEGIES
  };
})(window);
