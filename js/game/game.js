/**
 * 游戏引擎（game/game.js · 阶段3 新增）
 * ------------------------------------------------------------------
 * 把「时间槽 / 活动 / 属性 / 结算 / 地图移动」串成一个可循环的控制器。
 * 不依赖 DOM：界面（gameUI.js）与自动测试（dev/flowTests.js）共用同一套接口。
 *
 * 一轮循环：
 *   当前时间槽（上午/下午/晚上/周末）
 *     → 选择地点（移动只加分钟，不占时段）
 *     → 执行该地点的活动：ActivitySystem.execute 算属性 → 引擎落账
 *     → 消耗 1 个槽（cost.time=2 的活动连续消耗 2 个）
 *         · 工作日晚间结束 → 自动日结
 *         · 周末槽结束     → 自动周结；若为学期最后一周 → 自动学期结算
 *         · 第 8 学期结束  → 毕业结算 + 结局判定
 *     → 进入下一个槽（跨学期自动更新年级 / 累计解锁项）
 *
 * 对外接口（NLGG.game.engine）：
 *   init(state)                 绑定玩家档案（会初始化 TimeSystem 并同步学期/解锁）
 *   start(opts)                 一步到位：State.create + init
 *   state() / isReady()
 *   context()                   当前活动上下文（ActivitySystem 用）
 *   status()                    时间轴 / 进度 / 时钟等 HUD 数据
 *   optionsAt(nodeId?)          当前地点可做的活动（含不可用原因）
 *   timeBudget(n)               连续 n 个时段是否够（cost.time=2 的活动用）
 *   act(activityId)             执行活动 → {ok, deltas, late, reports, ended, ending}
 *   wait()                      跳过本时段
 *   moveTo(nodeId)              移动到某节点（消耗时段内分钟，不占时间槽）
 *   unlockedAt(termIndex)       某学期累计解锁项
 *   pause(reason) / resume(reason) / isPaused()   阶段8：手机打开时暂停时间推进（act / wait 被拒绝）
 *   （阶段8 手机状态由 NLGG.systems.phone 维护：事件触发推送 / 槽推进流转 / 存档随 state.phone 保存）
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;
  NLGG.game = NLGG.game || {};

  const Engine = (function () {
    let state = null;
    let inited = false;
    let autoEvents = true;   // 自动结算事件（无头测试/自动对局默认开）；界面会切到手动选择
    let paused = {};         // 阶段8：暂停原因集合（手机打开时由 phoneUI 调 pause('phone')）
    const LOG_MAX = 80;

    function time() { return NLGG.systems.time; }
    function settlement() { return NLGG.systems.settlement; }
    function activity() { return NLGG.systems.activity; }
    function event() { return NLGG.systems.event; }
    function npc() { return NLGG.systems.npc; }
    function phoneSys() { return NLGG.systems && NLGG.systems.phone; }
    function timeline() { return NLGG.data.timeline; }
    function saveSys() { return NLGG.systems.save; }

    function slotShort(slot) {
      if (!slot) return '';
      const meta = timeline() && timeline().meta;
      const names = (meta && meta.slotNames) || {};
      const slotName = slot.kind === 'weekend' ? '周末' : (names[slot.slot] || slot.slot);
      if (slot.kind === 'weekend') return slot.termLabel + ' 第' + slot.weekIndex + '周 · 周末';
      return slot.termLabel + ' 第' + slot.weekIndex + '周 ' + slot.dayLabel + ' · ' + slotName;
    }

    function fmtDeltas(deltas) {
      const parts = Object.keys(deltas || {}).filter(function (k) { return deltas[k]; }).map(function (k) {
        return settlement().describe(k, deltas[k]);
      });
      return parts.length ? parts.join(' · ') : '无属性变化';
    }

    /** 某学期为止的累计解锁项：把 terms[1..termIndex].unlock 取并集 */
    function unlockedAt(termIndex) {
      const tl = timeline();
      const out = [];
      if (!tl) return out;
      tl.terms.forEach(function (term) {
        if (term.index > termIndex) return;
        (term.unlock || []).forEach(function (k) {
          if (out.indexOf(k) < 0) out.push(k);
        });
      });
      return out;
    }

    function unlockNamesOf(keys) {
      const meta = (timeline() && timeline().meta) || {};
      const dict = meta.unlockNames || {};
      return keys.map(function (k) { return dict[k] || k; }).join('、');
    }

    function ensureStats(s) {
      const e = settlement().emptyStats();
      if (!s.dayStats) s.dayStats = Object.assign({}, e.day);
      if (!s.weekStats) s.weekStats = Object.assign({}, e.week);
      if (!s.termStats) s.termStats = Object.assign({}, e.term);
      s.dayStats = Object.assign({}, e.day, s.dayStats);
      s.weekStats = Object.assign({}, e.week, s.weekStats);
      s.termStats = Object.assign({}, e.term, s.termStats);
      if (!Array.isArray(s.flags)) s.flags = [];
      if (!Array.isArray(s.log)) s.log = [];
      if (!Array.isArray(s.recentReports)) s.recentReports = [];
      if (typeof s.slotMinutes !== 'number') s.slotMinutes = 0;
      if (typeof s.actionsDone !== 'number') s.actionsDone = 0;
      if (typeof s.lateCount !== 'number') s.lateCount = 0;
      if (typeof s.pendingFinal !== 'boolean') s.pendingFinal = false;
      // 阶段4：补齐 NPC 好感 / 事件追踪字段；坏掉的挂起事件直接丢弃，避免卡死
      if (npc() && npc().ensure) npc().ensure(s);
      if (event() && event().ensureState) event().ensureState(s);
      if (s.pendingEvent) {
        const p = s.pendingEvent, ev = event()?.get(p.eventId);
        const info = ev && event().firedInfo(s, ev.id);
        const at = p.ctx?.position ?? p.triggeredAt;
        // 按触发时的上下文判断，避免误删跨周、跨学期的正常待选事件。
        if (!ev || !p.ctx || (p.ctx.grade != null && p.ctx.grade !== ev.grade) ||
            (p.ctx.termIndex != null && p.ctx.termIndex !== ev.term) ||
            (info && (info.count >= event().maxTimesOf(ev) ||
              (info.lastSlot != null && at - info.lastSlot < event().cooldownOf(ev))))) {
          s.pendingEvent = null;
        }
      }
      // 阶段5：旧存档 / 缺字段时从 flags 反推毕业去向
      if (s.plan === undefined) s.plan = null;
      if (event() && event().syncPlan) event().syncPlan(s);
      NLGG.systems.career?.ensure(s);
      NLGG.systems.life?.ensure(s);
      // 阶段8：手机状态（消息 / 未读 / 已解锁 App / 各 App 互动数据），旧档缺省时补齐
      if (phoneSys() && phoneSys().ensure) phoneSys().ensure(s);
      if (NLGG.systems.mobility) NLGG.systems.mobility.ensure(s);
    }

    /** 阶段8：事件触发 → 推送到手机通知中心（无 phoneSystem 时静默跳过） */
    function notifyPhoneEvent(s, ev, trig, record) {
      NLGG.systems.economy?.milestone(s,ev.id);
      const ps = phoneSys();
      if (!ps || !ps.onEventTriggered) return;
      try { ps.onEventTriggered(s, ev, { record, forced: !!(trig && trig.forced) }); } catch (e) { /* 手机异常不影响主循环 */ }
    }

    /** 阶段8：时间槽推进后 → 订单流转 / 新学期提醒 / 跨周群消息（无 phoneSystem 时静默跳过） */
    function notifyPhoneSlot(s, prevSlot) {
      const ps = phoneSys();
      if (!ps || !ps.onSlotAdvance) return;
      try { ps.onSlotAdvance(s, prevSlot); } catch (e) { /* 手机异常不影响主循环 */ }
    }

    /** 事件上下文：冻结当前时间槽与地点（事件在槽结束时判定） */
    function makeEventContext(s, slot) {
      const perWeek = (timeline().meta && timeline().meta.slotsPerWeek) || 16;
      let weekIdx = perWeek - 1;
      if (slot.kind !== 'weekend') {
        const sIdx = slot.slot === 'morning' ? 0 : (slot.slot === 'afternoon' ? 1 : 2);
        weekIdx = (slot.dayIndex || 0) * 3 + sIdx;
      }
      return {
        grade: slot.grade,
        termIndex: slot.termIndex,
        termLabel: slot.termLabel,
        weekIndex: slot.weekIndex,
        dayIndex: slot.dayIndex,
        slot: slot.slot,
        kind: slot.kind,
        isWeekEnd: slot.kind === 'weekend' || slot.slot === 'weekend',
        futureSlotsInWeek: Math.max(0, perWeek - 1 - weekIdx),
        nodeId: s.nodeId,
        dormNodeId: s.dorm,
        attrs: s.attrs,
        flags: s.flags || [],
        collegeId: s.college,
        gender: s.gender,
        // 早八剧情仅在当天迟到时发生，累计值仍用于四年统计。
        lateCount: s.dayStats?.lates || 0,
        position: slot.position,
        npcFavor: s.npcFavor || {}
      };
    }

    function favorText(fcs) {
      return (fcs || []).filter(function (f) { return f.delta; }).map(function (f) {
        return f.name + ' 好感' + (f.delta > 0 ? '+' : '') + f.delta;
      }).join('、');
    }

    /**
     * 阶段6：事件结算后的世界状态联动
     * 目前只有「回迁通知」：写入 moved_dorm 后，若当前宿舍在东校区（22#~25#），
     * 按 seed 确定性地搬到一栋同性别东南校区宿舍，并同步 dormHistory / spawnNode / campus。
     */
    function applyEventFollowups(s, rr, ctx) {
      if (!rr || !rr.ok) return null;
      if(NLGG.systems.economy)NLGG.systems.economy.onEvent(s,rr,ctx);
      else NLGG.systems.collection?.spend(s,rr.deltas.money,ctx);
      NLGG.systems.challenge?.check(s,ctx);
      if ((rr.flags || []).indexOf('moved_dorm') < 0) return null;
      const dm = NLGG.systems.dorm;
      const mv = NLGG.systems.move;
      if (!dm || !mv || !dm.get) return null;
      const cur = dm.get(s.dorm);
      if (!cur || cur.campus !== 'e') return null;       // 不在东校区就不用搬
      const pool = dm.list({ campus: 'se', gender: cur.gender });
      if (!pool.length) return null;
      const rng = NLGG.util.mulberry32(String(s.seed || '0') + '|reentry|' + (s.college || ''));
      const target = pool[Math.floor(rng() * pool.length) % pool.length];
      const res = mv.changeDorm(s, target.id, {
        grade: ctx && ctx.grade != null ? ctx.grade : s.grade,
        termIndex: ctx && ctx.termIndex != null ? ctx.termIndex : s.termIndex,
        termLabel: ctx && ctx.termLabel ? ctx.termLabel : s.termLabel,
        reason: 'reentry',
        reasonLabel: '大二回迁：东校区 → 东南校区'
      });
      if (!res || !res.ok) return null;
      pushLog(s, {
        kind: 'dorm',
        text: '【宿舍】回迁：' + res.fromNo + '# → ' + res.dorm.no + '#（东南校区），宿舍与出生点已更新'
      });
      return res;
    }

    function pushEventLog(s, rr, forced) {
      let text = '【事件】' + rr.event.title + (forced ? '（周末补触发）' : '') +
        '：' + rr.choice.text + ' → ' + (rr.result || '');
      const d = fmtDeltas(rr.deltas);
      if (d && d !== '无属性变化') text += '｜' + d;
      const fv = favorText(rr.favorChanges);
      if (fv) text += '｜' + fv;
      pushLog(s, { kind: 'event', eventId: rr.event.id, text: text });
    }

    /**
     * 槽结束前的事件判定：关键 → 链式 → 随机
     * 自动模式直接按第一个可用选项结算；手动模式挂到 state.pendingEvent 等界面选择
     */
    function triggerEventForSlot(s, cur, out) {
      if (s.ended || s.pendingEvent) return;
      const es = event();
      if (!es) return;
      const ctx = makeEventContext(s, cur);
      const trig = es.trigger(s, ctx);
      if (!trig) return;
      ctx.forced = !!trig.forced;
      const ev = trig.event;
      if (autoEvents) {
        const idx = es.firstAvailableChoice(ev.id, s, ctx);
        const rr = es.resolve(ev.id, idx, s, ctx);
        if (!rr.ok) return;
        out.events.push({ event: ev, choiceIndex: idx, resolved: true, result: rr, forced: !!trig.forced });
        pushEventLog(s, rr, trig.forced);
        applyEventFollowups(s, rr, ctx);
        notifyPhoneEvent(s, ev, trig, rr.record);
      } else {
        s.pendingEvent = { eventId: ev.id, ctx: ctx, triggeredAt: cur.position, forced: !!trig.forced };
        out.events.push({ event: ev, pending: true, forced: !!trig.forced });
        pushLog(s, { kind: 'event', eventId: ev.id, text: '【事件】' + ev.title + '：等待你的选择…' });
        notifyPhoneEvent(s, ev, trig);      // 阶段8：挂起事件同样推送（未读 +1）
      }
    }

    function pushLog(s, entry) {
      const slot = time().now();
      const item = Object.assign({ t: slotShort(slot), kind: 'info' }, entry);
      s.log.unshift(item);
      if (s.log.length > LOG_MAX) s.log.length = LOG_MAX;
    }

    function addReport(s, rep) {
      s.recentReports.unshift(rep);
      if (s.recentReports.length > 16) s.recentReports.length = 16;
    }

    /** 把当前时间槽的学期 / 年级 / 解锁 / 主题同步到 state */
    function syncFromSlot(s) {
      const slot = time().now();
      if (!slot) return;
      s.timeIndex = slot.position;
      s.termIndex = slot.termIndex;
      s.termLabel = slot.termLabel;
      s.grade = slot.grade;
      s.unlocked = unlockedAt(slot.termIndex);
      s.weekTheme = slot.weekTheme || '';
      s.weekTag = slot.weekTag || '';
      s.weekIndex = slot.weekIndex;
      s.dayIndex = slot.kind === 'weekend' ? null : slot.dayIndex;
      s.dayLabel = slot.dayLabel;
      s.slotKey = slot.slot;
      NLGG.systems.academics?.ensure(s);
      if(s.cultivation?.enabled)NLGG.systems.factions?.ensure(s);
      NLGG.systems.pulse?.ensure(s);
      if (NLGG.systems.mobility) {
        NLGG.systems.mobility.syncWeather(s);
        // 主循环切学期即清零，无需等待手机界面第一次渲染。
        const run = s.phone.run;
        if (run.termKey !== s.termIndex) { run.termKey = s.termIndex; run.km = 0; }
      }
    }

    function gradeNodeOf(grade) {
      const tl = timeline();
      if (!tl) return null;
      return (tl.gradeNodes || []).find(function (g) { return g.grade === grade; }) || null;
    }

    /**
     * 消耗当前时间槽：事件判定 → 日结 / 周结 / 学期结算 / 毕业结算 → 进入下一格
     * @param {object} s
     * @param {{reports: object[], events: object[]}} out 收集本次产生的报告与事件
     */
    function finishSlot(s, out, actionId) {
      const t = time();
      const cur = t.now();
      if (!cur) return;
      if (!out.events) out.events = [];
      NLGG.systems.challenge?.slot(s,cur);

      // 0) 阶段4：槽结束前判定事件（属性已落账、迟到次数已更新）
      triggerEventForSlot(s, cur, out);
      const pulse=NLGG.systems.pulse;
      pulse?.slot(s,cur,actionId,!!out.events.length);

      // 1) 工作日晚上结束 → 日结
      if (cur.kind === 'action' && cur.slot === 'evening') {
        const rep = settlement().settleDay(s, cur);
        pulse?.paper(s,cur,rep);
        out.reports.push(rep);
        addReport(s, rep);
        pushLog(s, { kind: 'day', text: '【日结】' + rep.lines.join('；') });
      }

      // 2) 周末槽结束 → 周结；若是本学期最后一周 → 学期结算
      const term = t.termMeta(cur.termIndex);
      const isLastWeek = cur.kind === 'weekend' && !!term && cur.weekIndex === term.weeks.length;

      if (cur.kind === 'weekend') {
        const run = NLGG.systems.mobility && phoneSys().settleRun(s, isLastWeek);
        const low=NLGG.systems.economy?.closeMonth(s,cur);
        const repW = settlement().settleWeek(s, cur);
        NLGG.systems.economy?.week(s,repW);
        NLGG.systems.factions?.weekly(s,cur,repW);
        pulse?.paper(s,cur,repW);
        if(low)repW.lines.unshift(low);
        if (run) repW.lines.splice(1, 0, '校园跑 ' + run.weekCount + '/' + run.weekTarget + ' 次' +
          (run.weekCount >= run.weekTarget ? '（已达标）' : '（未达标）') +
          ' · 学期 ' + run.km + '/' + run.termTargetKm + ' km');
        out.reports.push(repW);
        addReport(s, repW);
        pushLog(s, {
          kind: 'week',
          text: '【周结】' + repW.title + '：' + repW.lines[0] + '；' + fmtDeltas(repW.deltas)
        });
      }
      if (isLastWeek) {
        const classes=s.termStats.classes;
        const repT = settlement().settleTerm(s, cur);
        NLGG.systems.economy?.term(s,classes,repT);
        pulse?.settle(s,repT);
        NLGG.systems.challenge?.check(s,cur);
        out.reports.push(repT);
        addReport(s, repT);
        pushLog(s, { kind: 'term', text: '【学期结算】' + repT.title + '：' + fmtDeltas(repT.deltas) });
      }

      // 3) 第 8 学期最后一周：手动模式若有挂起事件，先停在最后槽，选完再做毕业结算
      const isFinal = isLastWeek && cur.termIndex === timeline().terms.length;
      if (isFinal && s.pendingEvent) {
        s.pendingFinal = true;
        s.slotMinutes = 0;
        return;
      }

      // 4) 消耗时段，进入下一格
      s.slotMinutes = 0;
      const beforeUnlocked = (s.unlocked || []).slice();
      const beforeGrade = s.grade;
      t.next();
      notifyPhoneSlot(s, cur);              // 阶段8：订单流转 / 新学期提醒 / 跨周群消息

      // 5) 第 8 学期结束 → 毕业结算
      if (isFinal) {
        const repF = settlement().settleFinal(s);
        out.reports.push(repF);
        addReport(s, repF);
        pushLog(s, { kind: 'final', text: '【毕业结算】' + (repF.ending ? repF.ending.name : '未匹配结局') });
        s.ended = true;
        s.timeIndex = t.total();
        s.slotKey = 'graduated';
        return;
      }

      // 5) 正常进入下一格，处理跨学期 / 跨年级变化
      syncFromSlot(s);
      if (isLastWeek) {
        const newUnlocked = s.unlocked.filter(function (k) { return beforeUnlocked.indexOf(k) < 0; });
        const termNow = t.termMeta(s.termIndex);
        let text = '进入 ' + s.termLabel + '（' + (termNow ? termNow.theme : '') + '）';
        if (newUnlocked.length) text += ' · 解锁：' + unlockNamesOf(newUnlocked);
        pushLog(s, { kind: 'term', text: text });
        if (s.grade !== beforeGrade) {
          const gn = gradeNodeOf(s.grade);
          if (gn) pushLog(s, { kind: 'grade', text: '大' + s.grade + ' · ' + gn.title + '：' + gn.desc });
        }
      }
    }

    function bumpStats(s, act, slot, late) {
      const targets = slot.kind === 'weekend' ? [s.weekStats, s.termStats] : [s.dayStats, s.weekStats, s.termStats];
      targets.forEach(function (st) {
        if (!st) return;
        st.actions++;
        if (act.mark === 'class') st.classes++;
        if (act.mark === 'meal') st.meals++;
        if (act.mark === 'sport') st.sport++;
        if (act.mark === 'study') st.study++;
        if (act.mark === 'sleep') st.sleep++;
        if (act.mark === 'parttime' || act.mark === 'intern') st.parttime++;
        if (act.category === 'social' || (act.effects && act.effects.social > 0)) st.socialActs++;
        if (late && late.late) st.lates++;
      });
    }

    function apiPaused() { return Object.keys(paused).length > 0; }

    function timeBudget(n) {
      const t = time();
      const cur = t.now();
      if (!cur) return { ok: false, reason: '时间轴尚未初始化' };
      if (n <= 1) return { ok: true };
      for (let i = 0; i < n; i++) {
        const s = t.peek(i);
        if (!s || s.kind !== 'action' || s.termIndex !== cur.termIndex ||
            s.weekIndex !== cur.weekIndex || s.dayIndex !== cur.dayIndex) {
          return { ok: false, reason: '今天剩余时段不够（需要连续 ' + n + ' 个时段）' };
        }
      }
      return { ok: true };
    }

    const api = {
      init: function (s) {
        state = s || (NLGG.game.state && NLGG.game.state.current());
        if (!state) return null;
        if (!timeline()) { console.warn('[engine.init] 缺少 timeline 配置'); return null; }
        if (!NLGG.systems.settlement) { console.warn('[engine.init] 缺少 SettlementSystem'); return null; }
        if (!NLGG.systems.activity) { console.warn('[engine.init] 缺少 ActivitySystem'); return null; }
        if (!NLGG.systems.time) { console.warn('[engine.init] 缺少 TimeSystem'); return null; }

        // 阶段4：初始化 NPC 与事件系统（幂等，多次 start 也安全）
        if (npc() && NLGG.data.npcs) npc().init(NLGG.data.npcs);
        if (event() && NLGG.data.events) event().init(NLGG.data.events);
        autoEvents = true;
        paused = {};                       // 阶段8：重新 init（读档 / 重开）时清空暂停

        state.attrs = settlement().normalizeAttrs(state.attrs);
        // 旧档可能保留别名，地点活动与实际通勤统一使用地图主 ID。
        const canonical = id => NLGG.systems.map?.getNode(id)?.id || id;
        for (const k of ['nodeId','dorm','spawnNode']) {
          if (state[k]) state[k] = canonical(state[k]);
        }
        if (state.lastMove) {
          for (const k of ['from','to']) {
            if (state.lastMove[k]) state.lastMove[k] = canonical(state.lastMove[k]);
          }
        }
        ensureStats(state);
        NLGG.systems.economy?.ensure(state);
        NLGG.systems.challenge?.init(state);
        time().init(timeline());
        time().seek(state.ended ? time().total() : state.timeIndex || 0, !!state.ended);
        if (state.ended) {
          state.timeIndex = time().total();
          state.slotKey = 'graduated';
          NLGG.systems.academics?.ensure(state);
          NLGG.systems.career?.graduate(state,true);
        } else {
          syncFromSlot(state);
        }
        NLGG.systems.pulse?.ensure(state);
        NLGG.systems.collection?.init(state);
        inited = true;
        return state;
      },

      start: function (opts) {
        const r = NLGG.game.state.create(opts || {});
        if (!r.ok) return { ok: false, error: r.error };
        const s = this.init(r.state);
        if (!s) return { ok: false, error: '引擎初始化失败' };
        return { ok: true, state: s, result: r.result };
      },

      /** 阶段5：重开（同 start，但语义上用于「放弃当前进度重新开始」；界面会重新绑定档案） */
      restart: function (opts) {
        return this.start(opts || {});
      },

      /** 阶段5：当前档案的存档摘要（给存档列表展示） */
      saveMeta: function () {
        if (!inited || !state) return {};
        const stt = this.status();
        const plans = (timeline() && timeline().plans) || [];
        const pm = plans.find(function (p) { return p.id === state.plan; }) || null;
        const slotText = stt.ended
          ? ('已毕业 · ' + (state.ending ? state.ending.name : '—'))
          : (stt.isWeekend
              ? ('第' + stt.weekIndex + '周 · 周末')
              : ('第' + stt.weekIndex + '周 · ' + stt.dayLabel + ' · ' + stt.slotName));
        return {
          collegeId: state.college, majorId: state.major, gender: state.gender, seed: state.seed,
          collegeName: state.collegeName || state.college, collegeShort: state.collegeShort || '',
          majorName: state.majorName || state.major, dormNo: state.dormNo || '',
          challenge: NLGG.systems.challenge?.description(state)?.name || '',
          termIndex: state.termIndex, termLabel: state.termLabel,
          weekIndex: stt.weekIndex, weekTotal: stt.weekTotal,
          slotKey: stt.slotKey, slotText: slotText,
          position: stt.position, total: stt.total,
          progress: stt.position + ' / ' + stt.total,
          gpa: state.attrs ? state.attrs.gpa : 0,
          money: state.attrs ? state.attrs.money : 0,
          plan: state.plan || null, planLabel: pm ? pm.label : '未分流',
          ended: !!state.ended,
          endingId: state.ending ? state.ending.id : null,
          endingName: state.ending ? state.ending.name : null
        };
      },

      /** 阶段5：写存档（slotId: auto / slot1 / slot2 / slot3 …） */
      save: function (slotId) {
        if (!inited || !state) return { ok: false, error: '游戏尚未初始化' };
        const sv = saveSys();
        if (!sv) return { ok: false, error: '存档系统未加载' };
        return sv.save(slotId, state, this.saveMeta());
      },

      /** 阶段5：读档 → 绑定档案 → 初始化引擎（保留当前的事件结算模式） */
      load: function (slotId) {
        const sv = saveSys();
        if (!sv) return { ok: false, error: '存档系统未加载' };
        const r = sv.load(slotId);
        if (!r.ok) return r;
        if (!r.state) return { ok: false, error: '存档内容为空' };
        const keepAuto = autoEvents;
        const s = this.init(r.state);
        autoEvents = keepAuto;
        if (!s) return { ok: false, error: '读档后引擎初始化失败' };
        if (NLGG.game.state && NLGG.game.state.set) NLGG.game.state.set(s);
        return {
          ok: true, state: s, meta: r.meta || {}, savedAt: r.savedAt, version: r.version,
          ended: !!s.ended, ending: s.ending || null, pendingEvent: s.pendingEvent || null
        };
      },

      isReady: function () { return inited && !!state; },
      state: function () { return state; },

      /** 阶段8：暂停 / 恢复时间推进（手机打开时由界面 pause('phone')，收起后 resume('phone')） */
      pause: function (reason) {
        const key = String(reason || 'pause');
        paused[key] = true;
        return apiPaused();
      },
      resume: function (reason) {
        delete paused[String(reason || 'pause')];
        return apiPaused();
      },
      isPaused: function () { return apiPaused(); },
      pauseReason: function () { return Object.keys(paused); },

      // 与普通日志和通知共用容量、序号及存档格式，不保存计时器或计划。
      mischief: function(node,key,ally,live){
        if(!state||apiPaused())return null;
        const event=NLGG.systems.mischief.act(state,node,key,ally,live);
        if(event)pushLog(state,{kind:'info',text:'【'+event.title+'】'+event.text+' '+event.changes});
        return event;
      },
      recordUpdate: function (text) {
        if (!state || !text) return;
        pushLog(state, {kind:'info',text});
        phoneSys()?.push(state,{app:'system',kind:'digest',title:'校园动态',text,read:true});
      },

      unlockedAt: unlockedAt,

      context: function () {
        if (!state) return null;
        const slot = time().now();
        return {
          grade: slot ? slot.grade : state.grade,
          termIndex: slot ? slot.termIndex : state.termIndex,
          slot: slot ? slot.slot : 'morning',
          kind: slot ? slot.kind : 'action',
          nodeId: state.nodeId,
          dormNodeId: state.dorm,
          scheduledClass: NLGG.systems.academics?.current(state, slot),
          careerTask: NLGG.systems.career?.status(state)?.actionId,
          life: NLGG.systems.life?.summary(state),
          attrs: state.attrs,
          collegeId: state.college,
          gender: state.gender,
          flags: state.flags || [],
          unlocked: state.unlocked || [],
          weekIndex: slot ? slot.weekIndex : 1,
          termLabel: slot ? slot.termLabel : state.termLabel,
          position: slot ? slot.position : (state.timeIndex || 0),
          lateCount: state.lateCount || 0,
          npcFavor: state.npcFavor || {},
          plan: state.plan || null
        };
      },

      /** HUD 数据：当前时间槽 + 学期/周/年级节点 + 进度 */
      status: function () {
        if (!state) return null;
        const t = time();
        const slot = t.now();
        const term = t.termMeta(state.termIndex);
        const meta = timeline().meta || {};
        const slotName = slot ? (slot.kind === 'weekend' ? '周末' : (meta.slotNames[slot.slot] || slot.slot)) : '—';
        const gn = gradeNodeOf(state.grade);
        return {
          slot: slot,
          ended: !!state.ended,
          termIndex: state.termIndex,
          termLabel: state.termLabel,
          termTheme: term ? term.theme : '',
          termFocus: term ? term.focus : '',
          grade: state.grade,
          gradeNode: gn,
          weekIndex: slot ? slot.weekIndex : (term ? term.weeks.length : 1),
          weekTotal: term ? term.weeks.length : 0,
          weekTheme: slot ? slot.weekTheme : '',
          weekTag: slot ? slot.weekTag : '',
          dayLabel: slot ? slot.dayLabel : '',
          slotKey: slot ? slot.slot : '',
          slotName: slotName,
          isWeekend: !!(slot && slot.kind === 'weekend'),
          kind: slot ? slot.kind : 'action',
          clock: slot ? NLGG.systems.move.slotClock(slot, state.slotMinutes || 0) : null,
          progress: t.progress(),
          position: Math.min(state.timeIndex, t.total()),
          total: t.total(),
          weeksFinished: state.weeksFinished || 0,
          termsFinished: state.termsFinished || 0,
          daysFinished: state.daysFinished || 0,
          plan: state.plan || null,
          campusName: (NLGG.game.state && NLGG.game.state.currentCampusName) ? NLGG.game.state.currentCampusName() : '',
          ended: !!state.ended
        };
      },

      /** 当前地点（或指定地点）的活动评估列表：可做的排前面，不可用的带原因 */
      optionsAt: function (nodeId) {
        if (!state) return [];
        const target = NLGG.systems.map?.getNode(nodeId)?.id || nodeId || state.nodeId;
        const ctx = this.context();
        const ctxAt = Object.assign({}, ctx, { nodeId: target });
        const cur = time().now();
        const list = activity().list().filter(function (act) {
          return activity().locationsOf(act.id, ctxAt).indexOf(target) >= 0;
        });
        const out = list.map(function (act) {
          act = NLGG.systems.life?.adjust(act,ctxAt.life) || act;
          const ev = activity().evaluate(act, ctxAt);
          const reasons = ev.reasons.slice();
          const n = activity().timeCost(act);
          if (reasons.length === 0 && n > 1 && target === state.nodeId) {
            const tb = timeBudget(n);
            if (!tb.ok) reasons.push(tb.reason);
          }
          return {
            activity: act,
            ok: reasons.length === 0,
            reasons: reasons,
            timeCost: n,
            // 预览实际收益（用于卡片上的「预计」）
            preview: activity().preview(act.id, ctxAt)
          };
        });
        out.sort(function (a, b) {
          if (a.ok !== b.ok) return a.ok ? -1 : 1;
          return (b.activity.weight || 0) - (a.activity.weight || 0);
        });
        return out;
      },

      timeBudget: timeBudget,

      moveTo: function (nodeId) {
        if (!inited || !state) return { ok: false, error: '游戏尚未初始化' };
        if (state.ended) return { ok: false, error: '四年已经结束' };
        if (state.pendingEvent) return { ok: false, error: '有待处理的事件，请先做出选择', pendingEvent: state.pendingEvent };
        const move = NLGG.systems.move.move(state, nodeId);
        if (move.ok) NLGG.systems.factions?.travel(state,move);
        if (move.ok) NLGG.systems.challenge?.travel(state,move);
        if (move.ok) NLGG.systems.collection?.sync(state,{move});
        return move;
      },

      /** 阶段4：切换事件结算模式（true=自动选第一个可用项，false=挂起等玩家选择） */
      setAutoEvents: function (flag) {
        autoEvents = !!flag;
        return autoEvents;
      },

      isAutoEvents: function () { return autoEvents; },

      /** 当前挂起等待选择的事件（没有返回 null） */
      pendingEvent: function () {
        return state && state.pendingEvent ? state.pendingEvent : null;
      },

      /**
       * 处理挂起事件：把玩家选择落账（属性 / 好感 / flags / 事件历史 / 日志）
       * 若这是第 8 学期最后一个槽，还会在这里补做毕业结算并判定结局
       */
      resolveEvent: function (index) {
        if (!inited || !state) return { ok: false, reason: '游戏尚未初始化' };
        const es = event();
        if (!es) return { ok: false, reason: '事件系统未加载' };
        if (!state.pendingEvent) return { ok: false, reason: '当前没有待处理事件' };
        const p = state.pendingEvent;
        let idx = index;
        if (idx == null) idx = es.firstAvailableChoice(p.eventId, state, p.ctx);
        const res = es.resolve(p.eventId, idx, state, p.ctx);
        if (!res.ok) return res;
        state.pendingEvent = null;
        pushEventLog(state, res, p.forced);
        phoneSys()?.onEventResolved?.(state, res.record);
        NLGG.systems.pulse?.resolved(state,res.record);
        applyEventFollowups(state, res, p.ctx);

        const reports = [];
        if (state.pendingFinal) {
          state.pendingFinal = false;
          const t = time();
          // 周结和学期结算已完成，只补推进和最后到期的手机订单。
          const last = t.now();
          t.next();
          notifyPhoneSlot(state, last);
          const repF = settlement().settleFinal(state);
          reports.push(repF);
          addReport(state, repF);
          pushLog(state, { kind: 'final', text: '【毕业结算】' + (repF.ending ? repF.ending.name : '未匹配结局') });
          state.ended = true;
          state.timeIndex = t.total();
          state.slotKey = 'graduated';
        }
        NLGG.systems.collection?.sync(state,{slot:p.ctx,event:res.event,manual:true});
        return Object.assign({}, res, {
          reports: reports,
          pendingEvent: null,
          ended: !!state.ended,
          ending: state.ending || null
        });
      },

      /** 当前地点能遇到的 NPC（带好感 / 档位 / 台词 / 能否聊天） */
      presentNpcs: function () {
        if (!inited || !state || state.ended) return [];
        if (!npc()) return [];
        return npc().presentAt(state, this.context());
      },

      /** 人物志：所有 NPC 的好感与是否在场 */
      allNpcs: function () {
        if (!inited || !state || !npc()) return [];
        return npc().all(state, this.context());
      },

      /** 和当前地点的 NPC 聊两句：好感 + 少量心情，写入日志 */
      talkTo: function (npcId) {
        if (!inited || !state) return { ok: false, reason: '游戏尚未初始化' };
        if (state.ended) return { ok: false, reason: '四年已经结束' };
        if (state.pendingEvent) return { ok: false, reason: '有待处理的事件，请先做出选择' };
        if (!npc()) return { ok: false, reason: 'NPC 系统未加载' };
        const ctx = this.context();
        const r = npc().talk(state, npcId, ctx);
        if (!r.ok) return r;

        let deltas = {};
        if (r.moodDelta) {
          const ap = settlement().applyDeltas(state.attrs, { mood: r.moodDelta });
          state.attrs = ap.attrs;
          deltas = ap.deltas || {};
        }
        const quests=NLGG.systems.economy?.progress(state,'talk',npcId)||[];
        if(quests.length){
          r.favorAfter=state.npcFavor[npcId];r.delta=r.favorAfter-r.favorBefore;
          r.tier=npc().tierOf(r.favorAfter);r.tierChanged=r.tierBefore!==r.tier;
          Object.assign(r.favor,{after:r.favorAfter,delta:r.delta,tierAfter:r.tier,tierChanged:r.tierChanged});
          r.quest=quests[0].title;
          r.moodDelta=(deltas.mood||0)+(quests[0].reward.mood||0);
          deltas.mood=r.moodDelta;
        }
        const tierName = npc().tierName(r.tier);
        const favorDelta = r.delta > 0 ? ('+' + r.delta) : String(r.delta);
        pushLog(state, {
          kind: 'npc',
          npcId: npcId,
          text: '和' + r.npc.name + '（' + r.npc.role + '）聊了两句：' + r.line +
            '｜好感 ' + favorDelta + '（' + r.favorBefore + ' → ' + r.favorAfter + '，' + tierName + '）'
        });
        NLGG.systems.collection?.sync(state);
        return Object.assign({}, r, { attrs: state.attrs, deltas: deltas });
      },

      /**
       * 执行活动（核心入口）
       * @param {string} activityId
       * @returns {{ok:boolean, reasons?:string[], activity?:object, deltas?:object, attrs?:object,
       *            late?:object|null, reports?:object[], ended?:boolean, ending?:object}}
       */
      act: function (activityId) {
        if (!inited || !state) return { ok: false, reasons: ['游戏尚未初始化'] };
        if (apiPaused()) return { ok: false, paused: true, reasons: ['手机打开中，时间已暂停（先收起手机）'] };
        if (state.ended) return { ok: false, reasons: ['四年已经结束，点「再来四年」重新开始'] };
        if (state.pendingEvent) return { ok: false, reasons: ['有待处理的事件，请先做出选择'], pendingEvent: state.pendingEvent };
        const t = time();
        const cur = t.now();
        if (!cur) return { ok: false, reasons: ['时间轴尚未初始化'] };

        let act = activity().get(activityId);
        if (!act) return { ok: false, reasons: ['活动不存在：' + activityId] };

        const n = activity().timeCost(act);
        const tb = timeBudget(n);
        if (!tb.ok) return { ok: false, reasons: [tb.reason], activity: act };

        const ex = activity().execute(activityId, this.context());
        if (!ex.ok) return { ok: false, reasons: ex.reasons, activity: act };

        act = ex.activity;
        let attrs = ex.attrs;
        const deltas = Object.assign({}, ex.deltas);
        let late = null;

        // 早八迟到：上午第一节课，按宿舍→当前教学楼通勤时间掷骰
        if (act.id === 'act_class' && cur.kind === 'action' && cur.slot === 'morning') {
          const roll = NLGG.systems.move.rollLate({
            state: state,
            dormId: state.dorm,
            teachNodeId: state.nodeId,
            seed: state.seed + '|late|' + cur.termIndex + '-' + cur.weekIndex + '-' + cur.dayIndex
          });
          if (roll) {
            late = roll;
            if (roll.late) {
              const pen = settlement().applyDeltas(attrs, { gpa: -0.03, mood: -2 });
              attrs = pen.attrs;
              Object.keys(pen.deltas).forEach(function (k) {
                deltas[k] = Math.round(((deltas[k] || 0) + pen.deltas[k]) * 1000) / 1000;
              });
              late.penalty = { gpa: -0.03, mood: -2 };
            }
          }
        }

        state.attrs = attrs;
        state.actionsDone = (state.actionsDone || 0) + 1;
        if (late && late.late) state.lateCount = (state.lateCount || 0) + 1;
        bumpStats(state, act, cur, late);
        NLGG.systems.career?.record(state,cur,act.id);
        NLGG.systems.life?.onActivity(state,act.id);
        const course = act.id === 'act_class' ? NLGG.systems.academics?.attend(state,cur,late) : null;

        let text = slotShort(cur) + ' · ' + (course ? course.name + ' · ' + course.place : act.name) + '：' + fmtDeltas(deltas);
        if (late && late.late) {
          text += '｜早八迟到（概率 ' + Math.round(late.risk * 100) + '%，掷点 ' + late.roll.toFixed(3) + '）';
        }
        pushLog(state, { kind: 'act', activityId: act.id, late: !!(late && late.late), text: text });

        const out = { reports: [], events: [] };
        if(deltas.money&&NLGG.systems.economy)phoneSys().cardLog(state,act.name,deltas.money);
        else NLGG.systems.collection?.spend(state,deltas.money);
        // 正常模式不分配流派状态，也不抽取额外随机数。
        if(act.mark==='meal'){
          const meal=NLGG.systems.factions?.meal(state,state.nodeId,cur.position);
          if(meal){
            for(const [k,v] of Object.entries(meal.delta))deltas[k]=Math.round(((deltas[k]||0)+v)*1000)/1000;
            pushLog(state,{kind:'info',text:meal.text+' '+fmtDeltas(meal.delta)});
          }
        }
        let skill;
        if(state.cultivation?.enabled){
          skill=NLGG.systems.cultivation?.onAction(state,cur);
          if(skill){
            for(const [k,v] of Object.entries(skill.delta))deltas[k]=Math.round(((deltas[k]||0)+v)*1000)/1000;
            pushLog(state,{kind:'info',text:'【'+skill.title+'】'+skill.result+' '+fmtDeltas(skill.delta)});
          }
        }
        NLGG.systems.economy?.progress(state,act.id);
        for (let i = 0; i < n; i++) finishSlot(state, out, i===0?act.id:null);
        NLGG.systems.collection?.sync(state,{slot:cur,action:act.id,course,late,events:out.events});

        return {
          ok: true,
          activity: act,
          ...(skill?.result?{skill}:{}),
          deltas: deltas,
          attrs: state.attrs,
          late: late,
          course: course,
          reports: out.reports,
          events: out.events,
          pendingEvent: state.pendingEvent || null,
          ended: !!state.ended,
          ending: state.ending || null
        };
      },

      /** 跳过本时段（什么都不做，时间照常前进并触发对应结算） */
      wait: function () {
        if (!inited || !state) return { ok: false, reasons: ['游戏尚未初始化'] };
        if (apiPaused()) return { ok: false, paused: true, reasons: ['手机打开中，时间已暂停（先收起手机）'] };
        if (state.ended) return { ok: false, reasons: ['四年已经结束'] };
        if (state.pendingEvent) return { ok: false, reasons: ['有待处理的事件，请先做出选择'], pendingEvent: state.pendingEvent };
        const cur = time().now();
        if (!cur) return { ok: false, reasons: ['时间轴尚未初始化'] };
        const proxy=NLGG.systems.factions?.proxy(state,cur);
        const course=proxy&&!proxy.caught?NLGG.systems.academics.attend(state,cur,null,true):null;
        if(course){
          for(const stats of [state.dayStats,state.weekStats,state.termStats])stats.classes++;
        }
        pushLog(state, { kind: 'wait', text: slotShort(cur) + ' · '+(proxy?.text||'跳过本时段（什么都没做）') });
        const out = { reports: [], events: [] };
        finishSlot(state, out);
        NLGG.systems.collection?.sync(state,{slot:cur,wait:!course,action:course?'act_class':undefined,course,events:out.events});
        return {
          ok: true,
          waited: true,
          ...(proxy?{proxy}:{}),
          reports: out.reports,
          events: out.events,
          pendingEvent: state.pendingEvent || null,
          ended: !!state.ended,
          ending: state.ending || null
        };
      },

      /** 毕业结局（未结束时返回 null） */
      ending: function () {
        return state && state.ended ? state.ending : null;
      }
    };

    return api;
  })();

  NLGG.game.engine = Engine;
})(window);
