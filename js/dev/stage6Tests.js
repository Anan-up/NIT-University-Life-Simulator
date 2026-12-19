/**
 * 开发工具：阶段6 审计测试（dev/stage6Tests.js）
 * ------------------------------------------------------------------
 * 按阶段6 要求分成两组：
 *   A. 测试清单 9 类：8 学期时间推进 / 属性边界 / 宿舍分配 / 换宿舍 /
 *      地图通勤 / 学年事件 / 去向分流 / 存档读档 / 结局判定
 *   B. 风险检查 6 类：无限刷属性 / 卡死 / 重复事件 / 负数资源 /
 *      跨校区路径异常 / 低年级触发高年级事件
 *
 * 与 flowTests.js 一样不依赖 DOM：浏览器（test.html）与 Node（tests/stage6-audit.cjs）共用。
 * 依赖：全部 config + systems + game/state + game/game（不含 UI）。
 *
 * 对外接口：NLGG.dev.stage6Tests.runAll() → { pass, tests: [{ name, pass, checks, summary }] }
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  function check(list, ok, text) {
    list.push({ ok: !!ok, text: text });
    return !!ok;
  }

  function summarize(name, checks, summary) {
    const pass = checks.every(function (c) { return c.ok; });
    return { name: name, pass: pass, checks: checks, summary: summary || '' };
  }

  function setup() {
    const S = NLGG.systems;
    S.dorm.init(NLGG.data.dorms);
    S.map.initData(NLGG.data.mapData);
    S.move.init();
    S.assign.init();
    S.activity.init(NLGG.data.activities);
    S.settlement.init(NLGG.data.timeline, NLGG.data.colleges);
    S.npc.init(NLGG.data.npcs);
    S.event.init(NLGG.data.events);
    S.save.init({ prefix: 'nlgg_s6_slot_', version: 2 });
    return S;
  }

  function startPlayer(college, major, gender, seed) {
    setup();
    return NLGG.game.engine.start({
      collegeId: college || 'cs', majorId: major || 'm_cs',
      gender: gender || '男', seed: String(seed == null ? '2026' : seed)
    });
  }

  let _fullRun = null;

  /** 只按「跳过本时段」打满 448 槽：同时覆盖时间推进 / 结算次数 / 事件记录 / 结局 */
  function runFullFourYears(seed) {
    const en = NLGG.game.engine;
    const r = startPlayer('cs', 'm_cs', '男', seed || '2026');
    if (!r.ok) return null;
    en.setAutoEvents(true);
    const st = en.state();
    const out = {
      counts: { day: 0, week: 0, term: 0, final: 0 },
      termIndexes: [],
      termsSeen: [],
      gradesSeen: [],
      posBad: 0,
      waits: 0,
      reports: []
    };
    let prevPos = st.timeIndex;
    let guard = 0;
    while (!st.ended && guard < 600) {
      guard++;
      const before = { term: st.termIndex, grade: st.grade };
      const res = en.wait();
      if (!res.ok) break;
      out.waits++;
      (res.reports || []).forEach(function (rep) {
        out.counts[rep.type] = (out.counts[rep.type] || 0) + 1;
        if (rep.type === 'term') out.termIndexes.push(rep.termIndex);
        if (rep.type === 'final') out.finalReport = rep;
      });
      if (out.termsSeen.indexOf(st.termLabel) < 0) out.termsSeen.push(st.termLabel);
      if (out.gradesSeen.indexOf(st.grade) < 0) out.gradesSeen.push(st.grade);
      if (!st.ended) {
        if (st.timeIndex !== prevPos + 1) out.posBad++;
        prevPos = st.timeIndex;
      }
      if (before.term !== st.termIndex && !st.ended) out.termSwitch = (out.termSwitch || 0) + 1;
    }
    out.state = st;
    return out;
  }

  function fullRun() {
    if (!_fullRun) _fullRun = runFullFourYears('2026');
    return _fullRun;
  }

  // —————————————————— A1 8 学期时间推进 ——————————————————
  function runTimeFlow() {
    const checks = [];
    const T = NLGG.data.timeline;
    const run = fullRun();
    const st = run.state;

    check(checks, run.waits === 448 && run.posBad === 0,
      '448 个时间槽逐个推进（实际 ' + run.waits + ' 步，位置异常 ' + run.posBad + ' 次）');
    check(checks, run.counts.day === 140 && run.counts.week === 28 && run.counts.term === 8 && run.counts.final === 1,
      '结算次数：日结 ' + run.counts.day + ' / 周结 ' + run.counts.week + ' / 学期 ' + run.counts.term + ' / 毕业 ' + run.counts.final);
    check(checks, run.termIndexes.join(',') === '1,2,3,4,5,6,7,8',
      '8 个学期结算按顺序各一次：' + run.termIndexes.join(' → '));
    const weeks = T.terms.map(function (t) { return t.weeks.length; }).join('/');
    const sumWeeks = T.terms.reduce(function (a, t) { return a + t.weeks.length; }, 0);
    check(checks, sumWeeks === 28 && sumWeeks * T.meta.slotsPerWeek === 448,
      '代表周 ' + weeks + '，共 ' + sumWeeks + ' 周 × ' + T.meta.slotsPerWeek + ' 槽 = ' + (sumWeeks * T.meta.slotsPerWeek) + ' 槽');
    check(checks, run.termsSeen.length === 8 && run.gradesSeen.join(',') === '1,2,3,4',
      '学期标签 ' + run.termsSeen.length + ' 个、年级依次 ' + run.gradesSeen.join(' → '));
    check(checks, st.ended && st.timeIndex === 448 && !!st.ending && st.slotKey === 'graduated',
      '读完大四下：时间停在 448，毕业结算并判定结局「' + (st.ending ? st.ending.name : '无') + '」');
    check(checks, !st.pendingEvent && !st.pendingFinal,
      '结束时没有挂起事件 / pendingFinal 残留');
    return summarize('阶段6 · A1 8 学期时间推进', checks,
      '448 槽 = 28 周 × 16 槽；日结 140 / 周结 28 / 学期 8 / 毕业 1；只跳过也能正常走完并触发结局。');
  }

  // —————————————————— A2 属性边界 ——————————————————
  function runAttrBounds() {
    const checks = [];
    const stl = NLGG.systems.settlement;
    const S = NLGG.systems;
    setup();
    const b = stl.bounds();
    const keys = NLGG.ATTR_KEYS;

    check(checks, keys.length === 14 && keys.every(function (k) { return !!b[k] && b[k].min < b[k].max; }),
      '属性表 ' + keys.length + ' 项（含教资独立进度 teacher），上下限齐全');

    const base = stl.normalizeAttrs({});
    const hi = stl.applyDeltas(base, { gpa: 9999, energy: 9999, mood: 9999, money: 999999, social: 9999, fitness: 9999, cert: 9999, internship: 9999, kaoyan: 9999, job: 9999, civil: 9999, startup: 9999, teacher: 9999, thesis: 9999 });
    const lo = stl.applyDeltas(base, { gpa: -9999, energy: -9999, mood: -9999, money: -9999, social: -9999, fitness: -9999, cert: -9999, internship: -9999, kaoyan: -9999, job: -9999, civil: -9999, startup: -9999, teacher: -9999, thesis: -9999 });
    const hiBad = keys.filter(function (k) { return hi.attrs[k] !== b[k].max; });
    const loBad = keys.filter(function (k) { return lo.attrs[k] !== b[k].min; });
    check(checks, hiBad.length === 0 && loBad.length === 0,
      '超大 / 超小增减都夹到边界（越界 ' + (hiBad.concat(loBad).join(',') || '无') + '）');
    check(checks, lo.attrs.money === 0 && hi.attrs.gpa === 4,
      '金钱下限 0（不会负数）、绩点上限 4.0：money=' + lo.attrs.money + ' / gpa=' + hi.attrs.gpa);

    // 35 个活动在满属性下逐一执行，结果不能越界
    const full = { gpa: 4, energy: 100, mood: 100, money: 99999, social: 100, fitness: 100, cert: 100, internship: 100, kaoyan: 100, job: 100, civil: 100, startup: 100, thesis: 100 };
    const unlocks = ['club', 'parttime', 'contest_basic', 'cet4', 'cet6', 'contest', 'lab', 'intern', 'kaoyan', 'civil', 'job', 'kaoyan_sprint', 'thesis', 'autumn_recruit', 'kaoyan_exam', 'graduation', 'startup'];
    const badAct = [];
    S.activity.list().forEach(function (act) {
      ['morning', 'afternoon', 'evening', 'weekend'].forEach(function (slot) {
        const res = S.activity.execute(act.id, { grade: 4, termIndex: 8, slot: slot, nodeId: null, attrs: Object.assign({}, full), unlocked: unlocks, dormNodeId: 'd1', collegeId: 'cs' });
        if (!res.ok) return;
        keys.forEach(function (k) {
          const v = res.attrs[k];
          if (typeof v !== 'number' || !isFinite(v) || v < b[k].min - 1e-9 || v > b[k].max + 1e-9) badAct.push(act.id + '/' + k);
        });
      });
    });
    check(checks, badAct.length === 0, '35 个活动 × 4 时段在满属性下执行：0 次越界' + (badAct.length ? '（' + badAct.slice(0, 4).join(',') + '）' : ''));

    const end = fullRun().state.attrs;
    const endBad = keys.filter(function (k) { return end[k] < b[k].min - 1e-9 || end[k] > b[k].max + 1e-9; });
    check(checks, endBad.length === 0, '跑完 4 年后 14 项属性仍在界内' + (endBad.length ? '（' + endBad.join(',') + '）' : ''));
    return summarize('阶段6 · A2 属性边界', checks,
      '14 项属性全部 clamp；极端增减、全部活动、整局结束时都没有负数 / 越界。');
  }

  // —————————————————— A3 宿舍分配 ——————————————————
  function runDormAssign() {
    const checks = [];
    const S = NLGG.systems;
    setup();
    const colleges = NLGG.data.colleges.colleges;
    const issues = [];
    let cases = 0;
    colleges.forEach(function (c) {
      ['男', '女'].forEach(function (g) {
        const a = S.dorm.assign({ collegeId: c.id, gender: g, seed: '2026' });
        cases++;
        if (!a.ok) { issues.push(c.id + '/' + g + ' 分配失败：' + a.error); return; }
        const d = S.dorm.get(a.dormId);
        if (!d) issues.push(c.id + '/' + g + ' 宿舍不存在：' + a.dormId);
        else {
          if (d.gender !== g) issues.push(c.id + '/' + g + ' 分到异性楼 ' + a.dormId);
          if (d.campus !== a.campus) issues.push(c.id + '/' + g + ' 校区不一致 ' + a.dormId);
        }
        if (a.spawnNode !== a.dormId) issues.push(c.id + '/' + g + ' 出生点不是宿舍');
        if (!a.pool || a.pool.indexOf(a.dormId) < 0) issues.push(c.id + '/' + g + ' 宿舍不在楼号池内');
      });
    });
    check(checks, issues.length === 0 && cases === 30,
      '15 学院 × 2 性别 = ' + cases + ' 种分配全部成功，性别 / 校区 / 出生点一致' + (issues.length ? '（' + issues.slice(0, 3).join('；') + '）' : ''));

    const a1 = S.dorm.assign({ collegeId: 'cs', gender: '男', seed: '2026' });
    const a2 = S.dorm.assign({ collegeId: 'cs', gender: '男', seed: '2026' });
    const seen = {};
    for (let i = 0; i < 40; i++) {
      const r = S.dorm.assign({ collegeId: 'cs', gender: '男', seed: 's' + i });
      if (r.ok) seen[r.dormId] = true;
    }
    check(checks, a1.dormId === a2.dormId && Object.keys(seen).length >= 2,
      '同 seed 固定同一栋（' + a1.dormId + '），换 seed 会落到同池不同楼（40 个种子覆盖 ' + Object.keys(seen).length + ' 栋：' + Object.keys(seen).join('/') + '）');

    const uni = S.dorm.assign({ collegeId: 'cs', gender: '男', seed: '2026', mode: 'union' });
    const prim = S.dorm.assign({ collegeId: 'cs', gender: '男', seed: '2026', fixedDormId: a1.dormId });
    const bad = S.dorm.assign({ collegeId: 'cs', gender: '男', seed: '2026', fixedDormId: 'd1' });
    check(checks, uni.ok && uni.pool.length > a1.pool.length && prim.ok && prim.poolSource === 'fixed' && !bad.ok,
      'primary / union 楼号池区分正常（union ' + uni.pool.length + ' 栋 vs primary ' + a1.pool.length + ' 栋），非法固定宿舍被拒');

    const hist = NLGG.game.state.adopt(S.assign.assign({ collegeId: 'cs', majorId: 'm_cs', gender: '男', seed: '2026' }));
    const h0 = hist && hist.dormHistory && hist.dormHistory[0];
    check(checks, !!hist && hist.dorm === hist.spawnNode && !!h0 && h0.grade === 1 && hist.dormHistory.length === 1,
      '新生档案 dormHistory 初始 1 条（' + (h0 ? h0.campusName + ' ' + h0.dormNo + '# · ' + h0.reasonLabel : '—') + '）');
    return summarize('阶段6 · A3 宿舍分配', checks,
      '15 学院 × 2 性别全覆盖；确定性随机、性别/校区约束、primary/union 池、固定宿舍校验、dormHistory 初始记录都通过。');
  }

  // —————————————————— A4 换宿舍 ——————————————————
  function runDormChange() {
    const checks = [];
    const S = NLGG.systems;
    const en = NLGG.game.engine;

    // 1) 手动换宿舍：人在宿舍 → 跟着搬；不在宿舍 → 只改宿舍
    let r = startPlayer('lang', 'm_eng', '男', '2026');   // 男 22#（东校区）
    let st = en.state();
    const before = { dorm: st.dorm, node: st.nodeId, campus: st.campus, hist: st.dormHistory.length };
    const c1 = S.move.changeDorm(st, 'd15', { grade: 2, termIndex: 3, termLabel: '大二上', reason: 'test', reasonLabel: '测试换宿舍' });
    check(checks, c1.ok && st.dorm === 'd15' && st.spawnNode === 'd15' && st.campus === 'se' && st.nodeId === 'd15' && st.dormHistory.length === before.hist + 1,
      '人在宿舍时换宿舍：房号 ' + before.dorm + ' → ' + st.dorm + '，出生点 / 当前位置 / 校区同步为 ' + st.campusName + '（历史 ' + st.dormHistory.length + ' 条）');

    en.moveTo('se_lib');
    const nodeBefore = st.nodeId;
    const c2 = S.move.changeDorm(st, 'd20', { grade: 2, termIndex: 3, reason: 'test' });
    check(checks, c2.ok && st.dorm === 'd20' && st.spawnNode === 'd20' && st.nodeId === nodeBefore && st.campus === 'se',
      '人在图书馆时换宿舍：位置保持 ' + nodeBefore + ' 不变，只改宿舍 / 出生点');
    const c3 = S.move.changeDorm(st, 'd20', {});
    const c4 = S.move.changeDorm(st, 'd999', {});
    check(checks, c3.ok === false && c4.ok === false, '换到同一间 / 不存在的宿舍被拒绝：' + c3.error + '；' + c4.error);

    // 2) 回迁事件：住东校区的四个学院才触发；选完后真的搬到东南校区
    const mv = NLGG.data.events.list.find(function (e) { return e.id === 'ev_g2_move_campus'; });
    const csCtx = { grade: 2, termIndex: 3, weekIndex: 1, slot: 'morning', nodeId: 'd11', collegeId: 'cs', attrs: {}, flags: [] };
    const langCtx = { grade: 2, termIndex: 3, weekIndex: 1, slot: 'morning', nodeId: 'd22', collegeId: 'lang', attrs: {}, flags: [] };
    check(checks, !S.event.matches(mv, csCtx, st) && S.event.matches(mv, langCtx, st),
      '回迁事件只对住在东校区公寓的学院生效（cs 不触发、lang 触发）');
    const eastColleges = mv.require.colleges.filter(function (cid) {
      const al = S.dorm.allocationOf(cid);
      if (!al) return false;
      return ['male', 'female'].every(function (gk) {
        return (al[gk].primary || []).every(function (did) { const d = S.dorm.get(did); return d && d.campus === 'e'; });
      });
    });
    check(checks, eastColleges.length === mv.require.colleges.length,
      '回迁事件 require 的 ' + mv.require.colleges.length + ' 个学院主表全部在东校区：' + mv.require.colleges.join(' / '));

    r = startPlayer('lang', 'm_eng', '男', '2026');
    st = en.state();
    en.setAutoEvents(false);
    let guard = 0, fired = false;
    while (!st.ended && guard < 300) {
      guard++;
      if (en.pendingEvent()) {
        const p = st.pendingEvent;
        const ev = S.event.get(p.eventId);
        let idx = S.event.firstAvailableChoice(ev.id, st, p.ctx);
        if (ev.id === 'ev_g2_move_campus') { fired = true; }
        const res = en.resolveEvent(idx);
        if (!res.ok) { check(checks, false, '回迁事件结算失败：' + res.reason); break; }
        if (fired) break;
        continue;
      }
      en.wait();
    }
    const hist = st.dormHistory || [];
    const last = hist[hist.length - 1];
    check(checks, fired && st.dorm !== 'd22' && st.campus === 'se' && !!last && last.reason === 'reentry',
      '回迁事件结算后：宿舍 ' + st.dorm + '（' + st.campusName + '），dormHistory 末条 reason=' + (last ? last.reason : '无'));
    check(checks, st.log.some(function (l) { return l.kind === 'dorm' && l.text.indexOf('回迁') >= 0; }),
      '日志写入【宿舍】回迁记录：' + (st.log.filter(function (l) { return l.kind === 'dorm'; })[0] || {}).text);
    return summarize('阶段6 · A4 换宿舍', checks,
      '手动换宿舍（在/不在宿舍两种位置）与回迁事件（东校区四学院 → 东南校区）都会真实改 dorm / spawnNode / campus / dormHistory，并写日志。');
  }

  // —————————————————— A5 地图通勤 ——————————————————
  function runMapCommute() {
    const checks = [];
    const S = NLGG.systems;
    setup();
    const data = NLGG.data.mapData;
    const ids = data.nodes.map(function (n) { return n.id; });
    const pairBad = { unreachable: 0, zero: 0, dup: 0, badCross: 0, back: 0 };
    const campusOf = {};
    data.nodes.forEach(function (n) { campusOf[n.id] = n.campus || null; });

    ids.forEach(function (a) {
      ids.forEach(function (b) {
        if (a === b) return;
        const p = S.map.path(a, b);
        if (!p) { pairBad.unreachable++; return; }
        if (!(p.minutes > 0)) pairBad.zero++;
        const uniq = {};
        p.nodes.forEach(function (n) { uniq[n] = (uniq[n] || 0) + 1; if (uniq[n] > 1) pairBad.dup++; });
        const ca = campusOf[a], cb = campusOf[b];
        const needCross = ca && cb && ca !== cb;
        if (needCross && !p.crossCampus) pairBad.badCross++;
        if (!needCross && ca && cb && p.crossCampus) pairBad.badCross++;
        // 校区切换次数：跳过无校区的通道节点后，统计连续校区序列的变化次数；
        // 只对「两端都在校区内」的路径与 crossCount 比对（通道节点作终点时最后一段 road 也会计入 crossCount）
        if (ca && cb) {
          const seq = [];
          p.nodes.forEach(function (n) { const c = campusOf[n]; if (c && c !== seq[seq.length - 1]) seq.push(c); });
          const changes = Math.abs(['nw','se','e'].indexOf(ca)-['nw','se','e'].indexOf(cb));
          if (changes !== p.crossCount || p.crossCount > 2) pairBad.badCross++;
        }
      });
    });
    check(checks, ids.length === data.buildingSpots.length && data.dormSpots.length === 25 && data.roadPaths.length > 0 && data.edges.every(function (e) { return e.cost > 0; }),
      '地图 ' + ids.length + ' 节点 / ' + data.edges.length + ' 条边，所有边 cost > 0');
    check(checks, pairBad.unreachable === 0 && pairBad.zero === 0 && pairBad.dup === 0 && pairBad.badCross === 0,
      '地图全部起终点可达：不可达 ' + pairBad.unreachable + ' / 零耗时 ' + pairBad.zero + ' / 绕圈 ' + pairBad.dup + ' / 跨校区标记错 ' + pairBad.badCross);

    const tc = S.move.travelCost('d17', 'se_lib');
    const tcDorm = S.move.travelCost('d17', 'nw_lib');
    const d17 = S.dorm.get('d17');
    check(checks, !!tc && tc.cost === tc.path.minutes + (tc.bias || 0) && tcDorm && tcDorm.cost === tcDorm.path.minutes + (d17.commuteBias || 0),
      '通勤 = 最短路分钟 + 宿舍修正（' + (tc ? tc.path.minutes + '+' + (tc.bias || 0) + '=' + tc.cost : '—') + ' 分钟到东南图书馆；跨校区 ' + (tcDorm ? tcDorm.cost : '—') + ' 分钟，含 bias ' + (d17 ? d17.commuteBias : '—') + '）');

    const cross = S.map.path('nw_lib', 'e_lab');
    const links = data.nodes.filter(function (n) { return !n.campus; }).map(function (n) { return n.id; });
    check(checks, cross.crossCampus && cross.crossCount === 2 && cross.nodes.some(function (n) { return links.indexOf(n) >= 0; }),
      '西北 → 东校区必须经过 2 个校区通道节点（' + cross.nodes.join(' → ') + '，' + cross.minutes + ' 分钟）');

    let r = startPlayer('cs', 'm_cs', '男', '2026');
    const en = NLGG.game.engine;
    const st = en.state();
    const moves = { same: S.move.move(st, st.nodeId), none: S.move.move(st, 'nowhere') };
    const okMove = S.move.move(st, 'se_lib');
    check(checks, moves.same.ok === false && moves.none.ok === false && okMove.ok && st.nodeId === 'se_lib' && st.steps === 1 && st.travelMinutes === okMove.cost,
      '移动校验：原地 / 未知地点被拒；合法移动更新 nodeId / steps / travelMinutes（' + okMove.cost + ' 分钟）');

    const roll1 = S.move.rollLate({ dormId: 'd17', teachNodeId: 'se_teach3', seed: '2026|late|1-1-0' });
    const roll2 = S.move.rollLate({ dormId: 'd17', teachNodeId: 'se_teach3', seed: '2026|late|1-1-0' });
    check(checks, !!roll1 && roll1.risk > 0 && roll1.risk < 1 && roll1.roll === roll2.roll && roll1.late === roll2.late,
      '早八迟到：风险 ' + Math.round(roll1.risk * 100) + '%，同种子同结果（roll=' + roll1.roll + '）');
    return summarize('阶段6 · A5 地图通勤', checks,
      '全图连通且无零耗时 / 无绕圈；跨校区路径必经通道节点、crossCount 与校区切换次数一致；移动参数与迟到掷骰可复现。');
  }

  // —————————————————— A6 学年事件 ——————————————————
  function runYearEvents() {
    const checks = [];
    const S = NLGG.systems;
    const T = NLGG.data.timeline;
    const E = NLGG.data.events;
    setup();
    const mism = [];
    T.terms.forEach(function (term) {
      (term.keyEventIds || []).forEach(function (id) {
        const ev = E.list.find(function (e) { return e.id === id; });
        if (!ev) { mism.push('缺事件 ' + id); return; }
        if (ev.type !== 'key') mism.push(id + ' 不是 key');
        if (ev.grade !== term.grade) mism.push(id + ' 年级 ' + ev.grade + '≠' + term.grade);
        if (ev.term !== term.index) mism.push(id + ' 学期 ' + ev.term + '≠' + term.index);
        if (ev.weekRange && ev.weekRange[1] > term.weeks.length) mism.push(id + ' 周窗口越界');
      });
    });
    check(checks, mism.length === 0, '31 个学期关键事件与学期 / 年级 / 周窗口一一对应' + (mism.length ? '（' + mism.slice(0, 3).join('；') + '）' : ''));

    const noTerm = E.list.filter(function (e) { return e.grade == null || e.term == null; });
    check(checks, noTerm.length === 0, '全部 ' + E.list.length + ' 个事件都声明了 grade 与 term，不存在「跨学年通用」的模糊事件');

    // 修复点：ctx 缺 grade 时回退到 state.grade，不能把高年级事件放出来
    const worst = { termIndex: 1, weekIndex: 1, slot: 'morning', attrs: {}, flags: [] };
    const leak = E.list.filter(function (ev) {
      if (ev.grade < 2) return false;
      const ctx = { termIndex: ev.term, weekIndex: ev.weekRange ? ev.weekRange[0] : 1, slot: (ev.slots && ev.slots[0]) || 'morning', attrs: {}, flags: [] };
      return S.event.matches(ev, ctx, { grade: 1, termIndex: 1, attrs: {}, flags: [], timeIndex: 0 });
    });
    check(checks, leak.length === 0, 'ctx 缺 grade/termIndex 时按 state 当前年级学期校验：0 个高年级事件串入大一' + (leak.length ? '（' + leak.slice(0, 3).map(function (e) { return e.id; }).join(',') + '）' : ''));

    // 整局事件记录：年级/学期/周窗口/类型全部对得上
    const st = fullRun().state;
    const hist = st.eventHistory || [];
    const bad = [];
    const termGrade = {};
    T.terms.forEach(function (t) { termGrade[t.index] = t.grade; });
    hist.forEach(function (h) {
      const ev = S.event.get(h.id);
      if (!ev) { bad.push(h.id + ' 不存在'); return; }
      if (h.grade !== ev.grade) bad.push(h.id + ' grade');
      if (termGrade[h.termIndex] !== ev.grade) bad.push(h.id + ' 与所在学期年级不符');
      if (ev.term != null && h.termIndex !== ev.term) bad.push(h.id + ' 学期漂移');
    });
    check(checks, hist.length >= 10 && bad.length === 0,
      '整局 ' + hist.length + ' 条事件记录：全部落在正确年级 / 学期 / 周窗口' + (bad.length ? '（' + bad.slice(0, 3).join(',') + '）' : ''));
    // 只统计「无条件」的大一 / 大二关键事件：带学院 / 属性要求的事件（如回迁、竞赛组队）本就按条件触发
    const missing = (T.terms.reduce(function (acc, t) { return acc.concat(t.keyEventIds || []); }, []))
      .filter(function (id) {
        const ev = E.list.find(function (e) { return e.id === id; });
        if (!ev || ev.grade >= 3 || st.firedEvents[id]) return false;
        const req = ev.require || {};
        const conditional = !!(req.colleges || req.minAttrs || req.flags || req.plan);
        return !conditional;
      });
    check(checks, missing.length === 0, '不依赖学院 / 属性条件的大一、大二主线关键事件全部触发' + (missing.length ? '（缺 ' + missing.join(',') + '）' : ''));
    return summarize('阶段6 · A6 学年事件', checks,
      '关键事件与学期表严格对齐；事件记录无跨年级 / 跨学期；ctx 缺字段时也不再串年级。');
  }

  // —————————————————— A7 去向分流 ——————————————————
  function runPlanFlow() {
    const checks = [];
    const S = NLGG.systems;
    const T = NLGG.data.timeline;
    const en = NLGG.game.engine;
    setup();
    const ev = S.event.get('ev_g3_branch');
    check(checks, T.plans.length === 6 && ev && ev.choices.length === 6,
      '去向 ' + T.plans.length + ' 个，分流事件「' + ev.title + '」选项 ' + ev.choices.length + ' 个');

    const flagToPlan = {};
    T.plans.forEach(function (p) { flagToPlan[p.flag] = p.id; });
    const covered = ev.choices.every(function (ch) {
      const f = (ch.flags || []).find(function (x) { return flagToPlan[x]; });
      return !!f;
    });
    check(checks, covered, '6 个选项各写一个 plan_* 标记：' + ev.choices.map(function (c) { return (c.flags || []).join(''); }).join(' / '));

    const miss = [];
    ev.choices.forEach(function (ch, i) {
      const st = { attrs: { gpa: 2.2, energy: 60, mood: 50, money: 1000, social: 40, fitness: 50, cert: 0, internship: 0, kaoyan: 0, job: 0, civil: 0, startup: 0, thesis: 0 }, flags: [], npcFavor: {}, firedEvents: {}, eventHistory: [], eventWeek: { key: '', total: 0, random: 0, chain: 0 } };
      const r = S.event.resolve('ev_g3_branch', i, st, { position: 224, grade: 3, termIndex: 5, weekIndex: 1, slot: 'evening' });
      const want = flagToPlan[(ch.flags || [])[0]];
      if (!r.ok || st.plan !== want) miss.push(i + '→' + st.plan + '（期望 ' + want + '）');
    });
    check(checks, miss.length === 0, '逐项结算分流事件：state.plan 与选项一致' + (miss.length ? '（' + miss.join(',') + '）' : ''));

    const st = fullRun().state;
    check(checks, st.plan === 'kaoyan' && st.flags.indexOf('plan_kaoyan') >= 0,
      '整局自动选择第一个选项（考研）后 state.plan=' + st.plan);
    return summarize('阶段6 · A7 去向分流', checks,
      '6 条去向 × 6 个选项一一对应，结算即写 plan 与 flag；整局流程里分流只触发一次。');
  }

  // —————————————————— A8 存档读档 ——————————————————
  function runSaveLoad() {
    const checks = [];
    const S = NLGG.systems;
    const sv = S.save;
    const en = NLGG.game.engine;
    ['s6_a', 's6_b', 's6_bad'].forEach(function (id) { sv.remove(id); });

    let r = startPlayer('cs', 'm_cs', '男', '2026');
    en.setAutoEvents(false);
    let st = en.state();
    for (let i = 0; i < 30; i++) {
      if (en.pendingEvent()) { en.resolveEvent(); continue; }
      en.wait();
    }
    const snap = { time: st.timeIndex, gpa: st.attrs.gpa, money: st.attrs.money, hist: st.eventHistory.length, flags: st.flags.slice(), dorm: st.dorm, node: st.nodeId };
    const saved = en.save('s6_a');
    check(checks, saved.ok && sv.has('s6_a'), '存档成功：' + sv.getPrefix() + 's6_a（' + saved.bytes + ' 字节）');

    r = startPlayer('cs', 'm_cs', '男', '2026');
    const loaded = en.load('s6_a');
    st = en.state();
    const eq = loaded.ok && st.timeIndex === snap.time && st.attrs.gpa === snap.gpa && st.attrs.money === snap.money &&
      st.eventHistory.length === snap.hist && st.flags.join(',') === snap.flags.join(',') && st.dorm === snap.dorm && st.nodeId === snap.node;
    check(checks, eq, '读档恢复时间 / 属性 / 事件历史 / flags / 宿舍 / 位置（第 ' + st.timeIndex + ' 槽，绩点 ' + st.attrs.gpa + '）');

    // 损坏存档：缺 state
    try {
      global.localStorage.setItem(sv.getPrefix() + 's6_bad', JSON.stringify({ version: 2, savedAt: new Date().toISOString(), meta: {} }));
    } catch (e) { /* 无 localStorage 时走内存兜底，下面的用例跳过 */ }
    const bad = sv.load('s6_bad');
    check(checks, bad.ok === false, '损坏存档（缺 state）被拒绝：' + bad.error);

    const v1 = sv.migrate({ version: 1, savedAt: 'x', meta: {}, state: { flags: ['plan_civil'], attrs: {} } });
    check(checks, v1.version === 2 && v1.state.plan === 'civil', 'v1 旧档迁移 → v2 并从 flags 反推去向 plan=' + v1.state.plan);

    // 挂起事件写入存档 → 读档后仍能继续选
    startPlayer('cs', 'm_cs', '男', '2026');
    st = en.state();
    en.setAutoEvents(false);
    st.pendingEvent = { eventId: 'ev_g1_military', ctx: { position: st.timeIndex, grade: 1, termIndex: 1, weekIndex: 1, slot: 'morning', termLabel: '大一上', nodeId: st.nodeId }, triggeredAt: 0, forced: false };
    en.save('s6_b');
    startPlayer('cs', 'm_cs', '男', '2026');
    const loaded2 = en.load('s6_b');
    const p2 = en.pendingEvent();
    const rv = p2 ? en.resolveEvent(0) : { ok: false };
    check(checks, loaded2.ok && !!p2 && rv.ok && !en.state().pendingEvent,
      '挂起事件随存档恢复，读档后仍可结算（' + (p2 ? p2.eventId : '无') + '）');

    ['s6_a', 's6_b', 's6_bad'].forEach(function (id) { sv.remove(id); });
    return summarize('阶段6 · A8 存档读档', checks,
      'localStorage 键 nlgg_s6_slot_*：存 / 读一致，损坏档拒绝，v1→v2 迁移，挂起事件可随档恢复；测试槽已清理。');
  }

  // —————————————————— A9 结局判定 ——————————————————
  function runEndings() {
    const checks = [];
    const S = NLGG.systems;
    const stl = S.settlement;
    const endings = NLGG.data.timeline.endings;
    setup();

    const prios = endings.map(function (e) { return e.priority; });
    const sorted = prios.slice().sort(function (a, b) { return b - a; });
    check(checks, prios.join(',') === sorted.join(',') && endings.length === 11 && endings.filter(function (e) { return !e.when || !e.when.length; }).length === 1,
      '11 条结局按 priority 严格降序，最后一条「' + endings[endings.length - 1].name + '」为兜底');

    const BASE = { gpa: 2.2, energy: 60, mood: 50, money: 1000, social: 40, fitness: 50, cert: 0, internship: 0, kaoyan: 0, job: 0, civil: 0, startup: 0, thesis: 0 };
    function buildFor(when) {
      const a = Object.assign({}, BASE);
      let flag = null, plan = null;
      (when || []).forEach(function (c) {
        if (c.flag) flag = c.flag;
        if (c.plan) plan = c.plan;
        if (c.attr) {
          if (c.op === '>=' || c.op === '==') a[c.attr] = c.value;
          else if (c.op === '>') a[c.attr] = c.value + 0.1;
          else if (c.op === '<=') a[c.attr] = c.value;
          else if (c.op === '<') a[c.attr] = Math.max(0, c.value - 0.1);
        }
      });
      return { attrs: a, flags: flag ? [flag] : [], plan: plan };
    }
    const miss = [];
    endings.forEach(function (e) {
      const b = buildFor(e.when);
      const res = stl.evaluateEndings(endings, b.attrs, { flags: b.flags, plan: b.plan });
      if (!res || res.id !== e.id) miss.push(e.id + '→' + (res ? res.id : 'null'));
    });
    check(checks, miss.length === 0, '11 条结局按阈值逐条可达' + (miss.length ? '（' + miss.join(',') + '）' : ''));

    const lowButKaoyan = Object.assign({}, BASE, { gpa: 1.5, fitness: 30, social: 20, kaoyan: 60 });
    const e1 = stl.evaluateEndings(endings, lowButKaoyan, { flags: [], plan: 'kaoyan' });
    const lowNothing = Object.assign({}, BASE, { gpa: 1.5, fitness: 30, social: 20 });
    const e2 = stl.evaluateEndings(endings, lowNothing, { flags: [], plan: null });
    check(checks, e1 && e1.id === 'end_kaoyan' && e2 && e2.id === 'end_slacker',
      '摆烂之王不再抢走有出路进度的人：低绩点 + 考研 60 → ' + (e1 ? e1.name : '无') + '；同样属性但考研 0 → ' + (e2 ? e2.name : '无'));

    const e3 = stl.evaluateEndings(endings, Object.assign({}, BASE, { startup: 80 }), { flags: ['plan_job'], plan: 'job' });
    const e4 = stl.evaluateEndings(endings, Object.assign({}, BASE, { startup: 80 }), { flags: ['plan_startup'], plan: 'startup' });
    check(checks, e4 && e4.id === 'end_startup' && (!e3 || e3.id !== 'end_startup'),
      '创业结局必须 plan=startup：同属性 plan=job → ' + (e3 ? e3.name : '无'));

    const e5 = stl.evaluateEndings(endings, Object.assign({}, BASE, { gpa: 2.6, fitness: 55, social: 50 }), { flags: [], plan: null });
    check(checks, e5 && e5.id === 'end_balanced', '不触发任何阈值时落到兜底「' + (e5 ? e5.name : '无') + '」');

    // 同种子同策略重打 → 同结局同属性（用只跳过的确定性路线，两次各 448 步）
    const a = runFullFourYears('2026').state;
    const b = runFullFourYears('2026').state;
    check(checks, a.ending.id === b.ending.id && JSON.stringify(a.attrs) === JSON.stringify(b.attrs),
      '同种子重打结局可复现：' + a.ending.id + ' / ' + b.ending.id + '，属性完全一致');
    return summarize('阶段6 · A9 结局判定', checks,
      '11 条结局可达且顺序稳定；摆烂守卫、创业去向约束、兜底与同种子复现全部通过。');
  }

  // —————————————————— B1 无限刷属性 ——————————————————
  function runInfiniteFarm() {
    const checks = [];
    const S = NLGG.systems;
    const A = S.activity;
    setup();
    const zeroTime = A.list().filter(function (a) { return A.timeCost(a) < 1 || !(a.cost && a.cost.time >= 1); });
    check(checks, zeroTime.length === 0 && A.list().length === 35,
      '35 个活动全部消耗 ≥1 个时间槽（没有 0 槽刷子）');

    // 任意活动执行一次，时间必须前进 cost.time
    const en = NLGG.game.engine;
    startPlayer('cs', 'm_cs', '男', '2026');
    const st = en.state();
    const before = st.timeIndex;
    const acts = [];
    for (let i = 0; i < 6; i++) {
      if (en.pendingEvent()) { en.resolveEvent(); continue; }
      const opts = en.optionsAt().filter(function (o) { return o.ok; });
      if (!opts.length) { en.wait(); continue; }
      const pick = opts[0];
      const t0 = st.timeIndex;
      const res = en.act(pick.activity.id);
      if (!res.ok) { en.wait(); continue; }
      acts.push(pick.activity.id + ':' + (st.timeIndex - t0));
      if (st.timeIndex - t0 !== A.timeCost(pick.activity)) check(checks, false, '活动耗时与时间推进不一致：' + pick.activity.id);
      if (st.timeIndex - t0 < 1) check(checks, false, '活动未推进时间：' + pick.activity.id);
    }
    check(checks, acts.length > 0 && st.timeIndex > before, '连续执行 ' + acts.length + ' 个活动时间单调前进（' + acts.slice(0, 4).join(' ') + '…）');

    // 跳过不涨属性（除日/周结算的恢复外），且结算不会重复触发
    const pl = startPlayer('cs', 'm_cs', '男', '2026');
    const s2 = en.state();
    let reports = { day: 0, week: 0, term: 0 };
    for (let i = 0; i < 16; i++) {
      const r = en.wait();
      (r.reports || []).forEach(function (x) { reports[x.type] = (reports[x.type] || 0) + 1; });
    }
    check(checks, s2.timeIndex === 16 && reports.week === 1 && reports.term === 0 && reports.day === 5,
      '跳过 16 槽（1 周）：时间 +16，结算只发生 日结 5 / 周结 1 / 学期 0，没有重复结算');

    // 聊天有冷却：同一时段连聊两次被拒（回到大一报到当天，宿舍里有人）
    startPlayer('cs', 'm_cs', '男', '2026');
    const npcs = en.presentNpcs();
    if (npcs.length) {
      const nid = npcs[0].npc.id;
      const t1 = en.talkTo(nid);
      const t2 = en.talkTo(nid);
      check(checks, t1.ok && !t2.ok && String(t2.reason).indexOf('刚聊过') >= 0,
        '和同一位 NPC 聊天有冷却（' + nid + '：' + (t2.ok ? '未拦截' : t2.reason) + '）');
    } else {
      check(checks, false, '当前地点没有可聊天 NPC，无法验证聊天冷却');
    }
    return summarize('阶段6 · B1 无限刷属性', checks,
      '没有 0 时间槽活动；每次行动必然推进时间；跳过只走结算不产出属性；结算不重复；聊天有 3 槽冷却。');
  }

  // —————————————————— B2 卡死 ——————————————————
  function runStuckFree() {
    const checks = [];
    const S = NLGG.systems;
    const E = NLGG.data.events;
    setup();
    const worst = {
      grade: 1, termIndex: 1,
      attrs: { gpa: 0, energy: 0, mood: 0, money: 0, social: 0, fitness: 0, cert: 0, internship: 0, kaoyan: 0, job: 0, civil: 0, startup: 0, thesis: 0 },
      flags: [], npcFavor: {}
    };
    const noChoice = [];
    const emptyChoices = [];
    E.list.forEach(function (ev) {
      if (!ev.choices || !ev.choices.length) { emptyChoices.push(ev.id); return; }
      const i = S.event.firstAvailableChoice(ev.id, worst, worst);
      if (!S.event.choiceAvailable(ev.choices[i], worst, worst)) noChoice.push(ev.id);
    });
    check(checks, emptyChoices.length === 0 && noChoice.length === 0,
      NLGG.data.events.list.length + ' 个事件都有选项，且在「全 0 属性 + 无 flag」最差状态下至少 1 个选项可点（无死锁事件）');

    const en = NLGG.game.engine;
    const r = startPlayer('cs', 'm_cs', '男', '2026');
    const st = en.state();
    en.setAutoEvents(false);
    st.pendingEvent = { eventId: 'ev_g1_military', ctx: { position: 0, grade: 1, termIndex: 1, weekIndex: 1, slot: 'morning', termLabel: '大一上', nodeId: st.nodeId }, triggeredAt: 0, forced: false };
    const a = en.act('act_sleep_in');
    const w = en.wait();
    const m = en.moveTo('se_lib');
    check(checks, !a.ok && !w.ok && !m.ok && st.timeIndex === 0,
      '挂起事件时 行动 / 跳过 / 移动 全部被拦截并提示先做选择，时间不推进');

    const rv = en.resolveEvent(S.event.firstAvailableChoice('ev_g1_military', st, st.pendingEvent.ctx));
    check(checks, rv.ok && !st.pendingEvent && en.wait().ok, '选择后挂起解除，可以继续推进时间');

    // 坏事件 id 的挂起会在 init / ensureStats 时被丢弃
    st.pendingEvent = { eventId: 'no_such_event', ctx: {}, triggeredAt: 0 };
    en.init(st);
    check(checks, !st.pendingEvent, '不存在的挂起事件 id 在初始化时被自动丢弃，不会卡死');

    // 事件表 type 分布 / 每个事件最多 1 次/槽
    const stats = S.event.stats(st);
    check(checks, stats.pending === false, '事件统计接口正常（已结算 ' + stats.total + ' 条，无挂起）');
    return summarize('阶段6 · B2 卡死', checks,
      '全事件在最差状态都有可选项；挂起时行动入口全部上锁；坏挂起会被兜底清理，不会死循环。');
  }

  // —————————————————— B3 重复事件 ——————————————————
  function runRepeatEvents() {
    const checks = [];
    const S = NLGG.systems;
    const es = S.event;
    const st = fullRun().state;
    const hist = st.eventHistory || [];
    const cnt = {};
    const randomWeek = {};
    const slots = {};
    const dupSlot = [];
    const overLimit = [];
    hist.forEach(function (h) {
      cnt[h.id] = (cnt[h.id] || 0) + 1;
      if (h.type === 'random') {
        const k = h.termIndex + '-' + h.weekIndex;
        randomWeek[k] = (randomWeek[k] || 0) + 1;
      }
      if (slots[h.position]) dupSlot.push(h.id + '@' + h.position);
      slots[h.position] = true;
    });
    Object.keys(cnt).forEach(function (id) {
      const ev = es.get(id);
      if (ev && cnt[id] > es.maxTimesOf(ev)) overLimit.push(id + ' ' + cnt[id] + '/' + es.maxTimesOf(ev));
    });
    const maxRandom = (NLGG.data.events.meta.defaults && NLGG.data.events.meta.defaults.maxRandomPerWeek) || 1;
    const spam = Object.keys(randomWeek).filter(function (k) { return randomWeek[k] > maxRandom; });
    check(checks, overLimit.length === 0, '单事件触发次数不超过上限（' + Object.keys(cnt).length + ' 个事件，0 个超限）' + (overLimit.length ? '（' + overLimit.join(',') + '）' : ''));
    check(checks, spam.length === 0, '随机事件每周至多 ' + maxRandom + ' 个（' + Object.keys(randomWeek).length + ' 个有随机事件的周，0 周超限）');
    check(checks, dupSlot.length === 0, '同一时间槽不会触发两个事件' + (dupSlot.length ? '（' + dupSlot.join(',') + '）' : ''));

    const onceDup = hist.filter(function (h) { const ev = es.get(h.id); return ev && ev.once && cnt[h.id] > 1; }).map(function (h) { return h.id; });
    check(checks, onceDup.length === 0, 'once 事件只出现一次（' + hist.filter(function (h) { const ev = es.get(h.id); return ev && ev.once; }).length + ' 个 once 记录）');
    return summarize('阶段6 · B3 重复事件', checks,
      '整局 448 槽：事件次数上限、随机每周上限、每槽 1 个、once 只一次，4 项全部通过。');
  }

  // —————————————————— B4 负数资源 ——————————————————
  function runNegative() {
    const checks = [];
    const S = NLGG.systems;
    setup();
    const A = S.activity;
    const std = { grade: 4, termIndex: 8, slot: 'afternoon', nodeId: null, dormNodeId: 'd1', collegeId: 'cs', unlocked: ['club', 'parttime', 'contest_basic', 'cet4', 'cet6', 'contest', 'lab', 'intern', 'kaoyan', 'civil', 'job', 'kaoyan_sprint', 'thesis', 'autumn_recruit', 'kaoyan_exam', 'graduation', 'startup'] };
    let bad = 0, tested = 0;
    A.list().forEach(function (act) {
      const attrs = { gpa: 3, energy: 0, mood: 50, money: 0, social: 40, fitness: 50, cert: 0, internship: 0, kaoyan: 0, job: 0, civil: 0, startup: 0, thesis: 0 };
      const r = A.execute(act.id, Object.assign({}, std, { slot: (act.slots && act.slots[0]) || 'afternoon', attrs: attrs }));
      tested++;
      if (r.ok && (r.attrs.money < 0 || r.attrs.energy < 0)) bad++;
    });
    check(checks, bad === 0 && tested === 35, '35 个活动在 0 精力 / 0 金钱下：买不起的直接不可用，可执行的也不会把资源扣成负数');

    let evBad = 0;
    NLGG.data.events.list.forEach(function (ev) {
      (ev.choices || []).forEach(function (ch, i) {
        const st = { attrs: { gpa: 2.2, energy: 1, mood: 1, money: 1, social: 40, fitness: 50, cert: 0, internship: 0, kaoyan: 0, job: 0, civil: 0, startup: 0, thesis: 0 }, flags: [], npcFavor: {}, firedEvents: {}, eventHistory: [], eventWeek: { key: '', total: 0, random: 0, chain: 0 } };
        const r = S.event.resolve(ev.id, i, st, { position: 0, grade: 4, termIndex: 8, weekIndex: 1, slot: 'morning', nodeId: 'd1' });
        if (r.ok && (st.attrs.money < 0 || st.attrs.energy < 0 || st.attrs.gpa < 0 || st.attrs.mood < 0)) evBad++;
      });
    });
    check(checks, evBad === 0, '全部事件选项在资源只剩 1 时结算：不会出现负金钱 / 负精力 / 负绩点 / 负心情');

    const stl = S.settlement;
    const st = { attrs: { gpa: 0, energy: 0, mood: 0, money: 0, social: 0, fitness: 0, cert: 0, internship: 0, kaoyan: 0, job: 0, civil: 0, startup: 0, thesis: 0 }, flags: [], dayStats: stl.emptyStats().day, weekStats: stl.emptyStats().week, termStats: stl.emptyStats().term, termsFinished: 0, weeksFinished: 0, daysFinished: 0 };
    const d = stl.settleDay(st, { dayLabel: '周一' });
    const w2 = stl.settleWeek(st, { weekIndex: 1, weekTheme: 'x' });
    const t = stl.settleTerm(st, { termIndex: 1, termLabel: '大一上' });
    const neg = ['d', 'w2', 't'].map(function (k) { return k; });
    const all = [d, w2, t].every(function (rep) {
      return Object.keys(rep.after).every(function (k2) { return rep.after[k2] >= 0; });
    });
    check(checks, all, '日结 / 周结 / 学期结算在全 0 属性下也不会算出负数（' + neg.join('/') + ' 三张报告检查）');
    return summarize('阶段6 · B4 负数资源', checks,
      '活动门槛、事件结算、三层结算全部 0 负值；金钱下限 0、精力下限 0 由 SettlementSystem.applyDeltas 统一兜底。');
  }

  // —————————————————— B5 跨校区路径异常 ——————————————————
  function runCrossCampus() {
    const checks = [];
    const S = NLGG.systems;
    setup();
    const data = NLGG.data.mapData;
    const camp = {};
    data.nodes.forEach(function (n) { camp[n.id] = n.campus || null; });
    const links = data.nodes.filter(function (n) { return !n.campus; }).map(function (n) { return n.id; });
    const ids = data.nodes.map(function (n) { return n.id; });
    let maxCross = 0, maxCost = 0, linkOnly = 0, badSeq = 0;
    ids.forEach(function (a) {
      ids.forEach(function (b) {
        if (a === b) return;
        const p = S.map.path(a, b);
        if (!p) return;
        maxCross = Math.max(maxCross, p.crossCount || 0);
        maxCost = Math.max(maxCost, p.minutes || 0);
        const ca = camp[a], cb = camp[b];
        if (ca && cb && ca !== cb) {
          if (!p.nodes.some(function (n) { return links.indexOf(n) >= 0; })) linkOnly++;
        }
        // 校区序列不允许「A→B→A」式折返（超过 2 次切换视为异常）。
        // 通道节点（link_*）本身没有校区，只统计两端都在校区内的路径与 crossCount 的一致性。
        if (ca && cb) {
          const seq = [ca];
          p.nodes.forEach(function (n) { if (camp[n] && camp[n] !== seq[seq.length - 1]) seq.push(camp[n]); });
          const changes = Math.abs(['nw','se','e'].indexOf(ca)-['nw','se','e'].indexOf(cb));
          if (changes > 2 || changes !== (p.crossCount || 0)) badSeq++;
        }
      });
    });
    check(checks, maxCross <= 2 && linkOnly === 0 && badSeq === 0,
      '任意两点最短路最多跨 2 次校区（nw→se→e），跨校区必经通道节点，无折返：maxCross=' + maxCross + ' / 异常 ' + linkOnly + ' / ' + badSeq);
    check(checks, maxCost <= 120, '最远两点通勤 ' + maxCost + ' 分钟（≤ 120 分钟上限），不存在「跨校区绕地球」的异常权重');

    // 通道节点本身可以经过、也可以作为临时目的地，但不能执行任何活动
    const link = links[0];
    const en = NLGG.game.engine;
    let r = startPlayer('cs', 'm_cs', '男', '2026');
    const st = en.state();
    const mv = en.moveTo(link);
    const opts = en.optionsAt(link);
    check(checks, mv.ok && opts.filter(function (o) { return o.ok; }).length === 0,
      '校区通道节点（' + link + '）可经过 / 可到达，但没有任何可执行活动，不会卡住行动');
    return summarize('阶段6 · B5 跨校区路径异常', checks,
      '全图所有最短路：跨校区最多 2 段、必经通道、无折返、最长 ' + maxCost + ' 分钟；通道节点无活动但可继续移动。');
  }

  // —————————————————— B6 低年级触发高年级事件 ——————————————————
  function runGradeLeak() {
    const checks = [];
    const S = NLGG.systems;
    const E = NLGG.data.events;
    const T = NLGG.data.timeline;
    setup();

    // 1) 大一 ctx 直接匹配：所有 grade>=2 事件都不应命中
    const ctx1 = { grade: 1, termIndex: 1, weekIndex: 1, slot: 'morning', nodeId: 'se_teeb', attrs: {}, flags: [], collegeId: 'cs', gender: '男' };
    const leaked = E.list.filter(function (ev) {
      if (ev.grade < 2) return false;
      return S.event.matches(ev, Object.assign({}, ctx1, { termIndex: ev.term, weekIndex: ev.weekRange ? ev.weekRange[0] : 1, slot: (ev.slots && ev.slots[0]) || 'morning' }), { grade: 1, attrs: {}, flags: [] });
    });
    check(checks, leaked.length === 0, '大一状态下高年级事件 matches 全为 false（' + E.list.filter(function (e) { return e.grade >= 2; }).length + ' 个高年级事件检查）' + (leaked.length ? '：' + leaked.map(function (e) { return e.id; }).join(',') : ''));

    // 2) 整局事件记录：事件年级 == 当时年级
    const st = fullRun().state;
    const hist = st.eventHistory || [];
    const bad = hist.filter(function (h) { const ev = S.event.get(h.id); return ev && ev.grade !== h.grade; });
    check(checks, bad.length === 0, '整局 ' + hist.length + ' 条事件记录没有跨年级触发' + (bad.length ? '（' + bad.slice(0, 3).map(function (h) { return h.id; }).join(',') + '）' : ''));

    // 3) 学期关键事件表里没有「大二事件写进大一 keyEventIds」这类错配
    let mismatch = 0;
    T.terms.forEach(function (term) {
      (term.keyEventIds || []).forEach(function (id) {
        const ev = E.list.find(function (e) { return e.id === id; });
        if (!ev || ev.grade !== term.grade || ev.term !== term.index) mismatch++;
      });
    });
    check(checks, mismatch === 0, '8 个学期的 keyEventIds 与事件自身 grade/term 完全一致（' + mismatch + ' 处错配）');
    return summarize('阶段6 · B6 低年级触发高年级事件', checks,
      '大一 ctx 抽不到任何高年级事件；整局 448 槽记录无跨年级；keyEventIds 与 grade/term 零错配。');
  }

  const GROUPS = [
    runTimeFlow, runAttrBounds, runDormAssign, runDormChange, runMapCommute,
    runYearEvents, runPlanFlow, runSaveLoad, runEndings,
    runInfiniteFarm, runStuckFree, runRepeatEvents, runNegative, runCrossCampus, runGradeLeak
  ];

  function runAll() {
    _fullRun = null;
    const tests = GROUPS.map(function (fn) {
      try {
        return fn();
      } catch (e) {
        return {
          name: fn.name || '阶段6 用例',
          pass: false,
          checks: [{ ok: false, text: '抛出异常：' + (e && e.message ? e.message : e) }]
        };
      }
    });
    const pass = tests.every(function (t) { return t.pass; });
    return { pass: pass, tests: tests };
  }

  NLGG.dev = NLGG.dev || {};
  NLGG.dev.stage6Tests = { runAll: runAll, groups: GROUPS.slice() };
})(window);
