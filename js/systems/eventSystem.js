/**
 * 系统：事件系统（EventSystem · 阶段4 重写）
 * ------------------------------------------------------------------
 * 负责「什么时候会遇到什么事、选了之后发生什么」：
 *   1) 条件匹配 matches：年级 / 学期 / 代表周 / 时段 / 地点 / 属性 / 学院 / 性别 /
 *      剧情 flags / 好感 / 迟到次数 / 前置事件 preEvents
 *   2) 次数与冷却 canFire：once / maxTimes / cooldownSlots，杜绝同一事件无限触发
 *   3) 触发顺序 trigger：
 *        关键事件 key（按 timeline.terms[].keyEventIds，学期/周窗口严格匹配；
 *          周内未在指定地点/时段遇到时，在该周最后一个周末槽补触发，保证主线不卡死）
 *        → 链式事件 chain（前置事件 + flag 满足后出现）
 *        → 随机事件 random（条件 + 概率 chance + 每周上限 maxRandomPerWeek）
 *      每个时间槽最多触发 1 个事件
 *   4) 结果落账 resolve：属性走 SettlementSystem.applyDeltas（自动上下限），
 *      好感走 NpcSystem.addFavor，写入 flags、state.firedEvents、state.eventHistory
 *   5) 手动模式 pending：引擎可把触发的事件挂到 state.pendingEvent，等玩家选择；
 *      自动模式则直接按第一个可用选项结算（无头测试 / 自动对局用）
 *
 * 依赖：
 *   NLGG.systems.settlement.applyDeltas（属性）
 *   NLGG.systems.npc.addFavor（好感，可选）
 *
 * 对外接口（NLGG.systems.event）：
 *   init(events)
 *   list() / get(id) / types() / defaults()
 *   ensureState(state)
 *   firedInfo(state,id) / firedCount(state,id) / hasFired(state,id)
 *   maxTimesOf(ev) / cooldownOf(ev) / chanceOf(ev)
 *   matches(ev, ctx, state, opts)          条件是否满足（opts.recap 校验主线补触发窗口）
 *   canFire(ev, ctx, state, opts)          → { ok, reason }
 *   chancePass(ev, state, ctx)             概率判定（确定性，同种子同槽同结果）
 *   candidates(ctx, state)                 所有条件满足且可触发的事件
 *   keyEventsFor(ctx, state)               当前学期/周窗口内的关键事件（未触发）
 *   randomPool(ctx, state)                 当前可参与抽取的随机事件
 *   randomCountThisWeek(state, ctx)
 *   rollRandom(ctx, state)                 抽一个随机事件（不落账）
 *   trigger(state, ctx)                    → { event, forced, kind } | null
 *   previewChoice(eventId, index)          选项纯预览
 *   choiceAvailable(choice, state, ctx) / choiceReason(...)
 *   firstAvailableChoice(eventId, state, ctx)
 *   resolve(eventId, index, state, ctx)    → { ok, event, choice, record, deltas, attrs, favorChanges, flags, result }
 *   resolvePending(state, index)           处理 state.pendingEvent
 *   stats(state) / history(state)
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const EventSystem = (function () {
    let cfg = null;

    function defaults() {
      return (cfg && cfg.meta && cfg.meta.defaults) || {};
    }

    function settlement() {
      return NLGG.systems && NLGG.systems.settlement;
    }

    function npcSys() {
      return NLGG.systems && NLGG.systems.npc;
    }

    function inRange(v, range) {
      if (!range) return true;
      return v >= range[0] && v <= range[1];
    }

    const api = {
      init: function (events) {
        cfg = events || null;
        return !!cfg;
      },

      list: function () { return cfg && cfg.list ? cfg.list.slice() : []; },

      get: function (id,college) {
        if (!cfg || !cfg.list) return null;
        const ev = cfg.list.find(function (e) { return e.id === id; }) || NLGG.systems.academics?.eventById(id,college) || null;
        if (!ev) return null;
        // 旧版五个选项保留原索引，教资追加在末尾。
        const start = ev.choices.findIndex(ch => ch.options);
        if (start < 0) return ev;
        return Object.assign({}, ev, {
          choices:ev.choices.flatMap(ch => ch.options || [ch]),
          more:{start, text:ev.choices[start].text}
        });
      },

      types: function () { return (cfg && cfg.types) || {}; },

      defaults: defaults,

      /** 补齐运行档案里的事件字段（兼容阶段3 旧档案） */
      ensureState: function (state) {
        if (!state) return null;
        if (!state.firedEvents || typeof state.firedEvents !== 'object') state.firedEvents = {};
        if (!Array.isArray(state.eventHistory)) state.eventHistory = [];
        if (!state.eventWeek || typeof state.eventWeek !== 'object') {
          state.eventWeek = { key: '', total: 0, random: 0, chain: 0 };
        }
        if (state.pendingEvent === undefined) state.pendingEvent = null;
        if (!Array.isArray(state.flags)) state.flags = [];
        return state;
      },

      firedInfo: function (state, id) {
        if (!state || !state.firedEvents) return null;
        const v = state.firedEvents[id];
        if (!v) return null;
        if (typeof v === 'number') return { count: v, firstSlot: null, lastSlot: null, lastChoice: null };
        return v;
      },

      firedCount: function (state, id) {
        const info = this.firedInfo(state, id);
        return info ? (info.count || 0) : 0;
      },

      hasFired: function (state, id) {
        return this.firedCount(state, id) > 0;
      },

      /**
       * 阶段5：把 flags 里的 plan_* 同步成 state.plan（考研/就业/考公/创业/未定）
       * 分流事件选完、读旧存档、结算前都会调用；没有分流记录时返回 null。
       */
      syncPlan: function (state) {
        if (!state) return null;
        if (!Array.isArray(state.flags)) state.flags = [];
        const plans = (NLGG.data && NLGG.data.timeline && NLGG.data.timeline.plans) || [];
        for (let i = 0; i < plans.length; i++) {
          if (state.flags.indexOf(plans[i].flag) >= 0) {
            state.plan = plans[i].id;
            return state.plan;
          }
        }
        if (!state.plan) state.plan = null;
        return state.plan;
      },

      /** 最大触发次数：once=true → 1；否则 maxTimes；随机默认 2，链式默认 1 */
      maxTimesOf: function (ev) {
        if (!ev) return 1;
        if (ev.once) return 1;
        if (typeof ev.maxTimes === 'number') return ev.maxTimes;
        const d = defaults();
        if (ev.type === 'random') return d.randomMaxTimes != null ? d.randomMaxTimes : 2;
        if (ev.type === 'chain') return d.chainMaxTimes != null ? d.chainMaxTimes : 1;
        return 1;
      },

      cooldownOf: function (ev) {
        if (!ev) return 0;
        if (typeof ev.cooldownSlots === 'number') return ev.cooldownSlots;
        const d = defaults();
        if (ev.type === 'random') return d.randomCooldownSlots != null ? d.randomCooldownSlots : 32;
        if (ev.type === 'chain') return d.chainCooldownSlots != null ? d.chainCooldownSlots : 16;
        return 0;
      },

      chanceOf: function (ev) {
        if (!ev) return 0;
        if (typeof ev.chance === 'number') return ev.chance;
        if (ev.type === 'key') return 1;
        if (ev.type === 'chain') return 1;
        const d = defaults();
        return d.randomChance != null ? d.randomChance : 0.35;
      },

      /**
       * 条件匹配：不修改任何状态
       * @param {object} ev
       * @param {object} ctx  引擎上下文（grade, termIndex, weekIndex, slot, nodeId, dormNodeId, attrs, flags, position, ...）
       * @param {object} state 运行档案（preEvents / 计数需要）
       * @param {{recap?:boolean}} opts recap 用于主线补触发
       */
      matches: function (ev, ctx, state, opts) {
        if (!ev || !ctx) return false;
        const c = ctx;
        if (ev.story && !NLGG.systems.academics?.eligible(state,c,ev)) return false;
        const gate = opts && opts.recap ? ev.recap : ev;
        if (!gate) return false;

        // 年级 / 学期 / 周窗口：严格匹配，跨学年不会串
        // 阶段6：ctx 缺 grade / termIndex 时回退到 state 上的当前年级/学期，
        // 避免调试台或旧调用方只传了部分上下文时，低年级把高年级事件抽出来
        const cGrade = c.grade != null ? c.grade : (state && state.grade != null ? state.grade : null);
        const cTerm = c.termIndex != null ? c.termIndex : (state && state.termIndex != null ? state.termIndex : null);
        if (ev.grade != null && ev.grade !== cGrade) return false;
        if (ev.term != null && ev.term !== cTerm) return false;
        const week = c.weekIndex ?? state?.weekIndex;
        if (ev.weekRange && (!Number.isInteger(week) || !inRange(week, ev.weekRange))) return false;
        const slot = c.slot ?? state?.slotKey;
        const node = c.nodeId ?? state?.nodeId;
        if (gate.slots?.length && !gate.slots.includes(slot)) return false;
        if (gate.locationIds?.length) {
          const dormNode = c.dormNodeId || state?.dorm;
          if (!node || !gate.locationIds.some(id => {
            if (id === '@campus') return NLGG.data.mapData.nodes.some(n => n.id === node && n.campus);
            return (id === '@dorm' ? dormNode : id) === node;
          })) return false;
        }

        const req = ev.require || {};
        if (req.colleges && req.colleges.length) {
          if (!c.collegeId || req.colleges.indexOf(c.collegeId) < 0) return false;
        }
        if (req.gender && req.gender !== (c.gender || state?.gender)) return false;
        if (req.minWork && (state?.termStats?.parttime || 0) < req.minWork) return false;

        const attrs = c.attrs || (state && state.attrs) || {};
        const mins = req.minAttrs || {};
        for (const k in mins) {
          if ((attrs[k] || 0) < mins[k]) return false;
        }
        const maxs = req.maxAttrs || {};
        for (const k2 in maxs) {
          if ((attrs[k2] || 0) > maxs[k2]) return false;
        }

        const flags = c.flags || (state && state.flags) || [];
        if ((req.flags || []).some(function (f) { return flags.indexOf(f) < 0; })) return false;
        if ((req.notFlags || []).some(function (f) { return flags.indexOf(f) >= 0; })) return false;

        // 前置事件 / 禁止事件
        if (req.preEvents && req.preEvents.length) {
          if (!state) return false;
          for (let i = 0; i < req.preEvents.length; i++) {
            const info = api.firedInfo(state, req.preEvents[i]);
            if (!info || !info.count) return false;
            if (req.minGap && (info.lastSlot == null ||
                (c.position ?? state.timeIndex ?? -1) - info.lastSlot < req.minGap)) return false;
          }
        }
        if (req.notEvents && req.notEvents.length) {
          for (let j = 0; j < req.notEvents.length; j++) {
            if (state && api.hasFired(state, req.notEvents[j])) return false;
          }
        }

        // 好感门槛
        if (req.minFavor) {
          const favor = c.npcFavor || (state && state.npcFavor) || {};
          for (const nid in req.minFavor) {
            if ((favor[nid] || 0) < req.minFavor[nid]) return false;
          }
        }
        if (req.maxFavor) {
          const favor2 = c.npcFavor || (state && state.npcFavor) || {};
          for (const nid2 in req.maxFavor) {
            if ((favor2[nid2] || 0) > req.maxFavor[nid2]) return false;
          }
        }

        // 迟到次数门槛（早八迟到事件用）
        if (typeof req.minLate === 'number') {
          const late = c.lateCount != null ? c.lateCount : ((state && state.lateCount) || 0);
          if (late < req.minLate) return false;
        }
        if (typeof req.maxLate === 'number') {
          const late2 = c.lateCount != null ? c.lateCount : ((state && state.lateCount) || 0);
          if (late2 > req.maxLate) return false;
        }

        return true;
      },

      /** 是否还能触发（条件 + 次数上限 + 冷却） */
      canFire: function (ev, ctx, state, opts) {
        if (!this.matches(ev, ctx, state, opts)) return { ok: false, reason: '条件不满足' };
        if (ctx && ctx.firedIds && ctx.firedIds[ev.id]) return { ok: false, reason: '已触发过' };
        const info = this.firedInfo(state, ev.id);
        if (info && (info.count || 0) >= this.maxTimesOf(ev)) {
          return { ok: false, reason: '触发次数已达上限（' + this.maxTimesOf(ev) + '）' };
        }
        const cd = this.cooldownOf(ev);
        const pos = ctx && ctx.position != null ? ctx.position : (state && state.timeIndex != null ? state.timeIndex : null);
        if (info && info.lastSlot != null && pos != null && cd > 0 && (pos - info.lastSlot) < cd) {
          return { ok: false, reason: '冷却中（还需 ' + (cd - (pos - info.lastSlot)) + ' 个时段）' };
        }
        return { ok: true };
      },

      /** 概率判定：种子 = seed + 事件 id + 时间槽下标，同状态重算结果一致 */
      chancePass: function (ev, state, ctx) {
        const chance = this.chanceOf(ev);
        if (chance >= 1) return true;
        if (chance <= 0) return false;
        const pos = ctx && ctx.position != null ? ctx.position : ((state && state.timeIndex) || 0);
        const seed = String((state && state.seed) || 'seed') + '|chance|' + ev.id + '|' + pos;
        return NLGG.util.mulberry32(seed)() < chance;
      },

      /** 所有条件满足且未达上限/冷却的事件（不掷概率） */
      candidates: function (ctx, state) {
        if (!cfg || !ctx) return [];
        const self = this;
        return cfg.list.filter(function (ev) {
          return self.canFire(ev, ctx, state).ok;
        });
      },

      /** 当前学期 / 周窗口内尚未触发的关键事件（含周窗口判断） */
      keyEventsFor: function (ctx, state) {
        const tl = NLGG.data.timeline;
        if (!cfg || !tl || !ctx) return [];
        const term = tl.terms.find(function (t) { return t.index === ctx.termIndex; }) ||
          tl.terms[(ctx.termIndex || 1) - 1];
        if (!term) return [];
        const self = this;
        return (term.keyEventIds || []).map(function (id) { return self.get(id); })
          .filter(function (ev) {
            if (!ev || ev.type !== 'key') return false;
            if (ev.weekRange && ctx.weekIndex != null && !inRange(ctx.weekIndex, ev.weekRange)) return false;
            return self.canFire(ev, ctx, state).ok;
          });
      },

      /** 当前可参与抽取的随机事件池（含条件、上限、冷却，不含概率） */
      randomPool: function (ctx, state) {
        if (!cfg || !ctx) return [];
        const self = this;
        return cfg.list.filter(function (ev) {
          if (ev.type !== 'random') return false;
          return self.canFire(ev, ctx, state).ok;
        });
      },

      randomCountThisWeek: function (state, ctx) {
        this.ensureState(state);
        if (!ctx) return 0;
        const key = ctx.termIndex + '-' + ctx.weekIndex;
        if (!state.eventWeek || state.eventWeek.key !== key) return 0;
        return state.eventWeek.random || 0;
      },

      /** 按权重抽一个随机事件（纯函数，不落账；未通过概率返回 null） */
      rollRandom: function (ctx, state) {
        if (!cfg || !ctx) return null;
        const self = this;
        const eligible = this.randomPool(ctx, state).filter(function (ev) {
          return self.chancePass(ev, state, ctx);
        });
        if (!eligible.length) return null;
        const pos = ctx.position != null ? ctx.position : ((state && state.timeIndex) || 0);
        const seed = String((state && state.seed) || 'seed') + '|random|' + pos;
        const rng = NLGG.util.mulberry32(seed);
        return NLGG.util.pickWeighted(eligible.map(function (ev) {
          return { id: ev.id, weight: ev.weight || 1, event: ev };
        }), rng).event;
      },

      /**
       * 第一步：当前槽应触发哪个关键事件
       * - 严格匹配（时段/地点/属性/flags 全满足）优先触发；
       * - 若本周剩余时间槽放不下所有待触发关键事件（例如同一周有 2 个），
       *   则提前补触发（改用 recap 时段和地点，仍校验其他门槛），保证主线不卡死。
       */
      _firstDueKey: function (state, ctx) {
        const tl = NLGG.data.timeline;
        if (!tl || !ctx) return null;
        const term = tl.terms.find(function (t) { return t.index === ctx.termIndex; });
        if (!term) return null;
        const self = this;
        const dueBase = [];
        for (let i = 0; i < (term.keyEventIds || []).length; i++) {
          const ev = this.get(term.keyEventIds[i]);
          if (!ev || ev.type !== 'key') continue;
          if (ev.weekRange && ctx.weekIndex != null && !inRange(ctx.weekIndex, ev.weekRange)) continue;
          if (!self.chancePass(ev, state, ctx)) continue;
          if (self.canFire(ev, ctx, state).ok) return { event: ev, forced: false };
          if (self.canFire(ev, ctx, state, { recap: true }).ok) dueBase.push(ev);
        }
        if (!dueBase.length) return null;
        const avail = ctx.futureSlotsInWeek != null ? (ctx.futureSlotsInWeek + 1) : (ctx.isWeekEnd || ctx.slot === 'weekend' ? 1 : Infinity);
        if (dueBase.length >= avail) return { event: dueBase[0], forced: true };
        return null;
      },

      _pickChain: function (state, ctx) {
        if (!cfg || !ctx) return null;
        const self = this;
        const eligible = cfg.list.filter(function (ev) {
          if (ev.type !== 'chain') return false;
          if (!self.canFire(ev, ctx, state).ok) return false;
          return self.chancePass(ev, state, ctx);
        });
        if (!eligible.length) return null;
        const pos = ctx.position != null ? ctx.position : ((state && state.timeIndex) || 0);
        const rng = NLGG.util.mulberry32(String((state && state.seed) || 'seed') + '|chain|' + pos);
        return NLGG.util.pickWeighted(eligible.map(function (ev) {
          return { id: ev.id, weight: ev.weight || 1, event: ev };
        }), rng).event;
      },

      /**
       * 触发判定入口（不落账，只决定哪个事件发生）
       * 顺序：关键事件 → 链式事件 → 随机事件；每槽最多 1 个；随机受每周上限约束
       * @returns {{event:object, forced:boolean, kind:'key'|'chain'|'random'}|null}
       */
      trigger: function (state, ctx) {
        if (!cfg || !state || !ctx) return null;
        this.ensureState(state);
        if (state.pendingEvent || state.ended) return null;
        // 实际抽取以存档为准，拒绝串用其他学期的上下文。离线预览仍可单独调用 matches。
        ctx = Object.assign({}, ctx);
        for (const k of ['grade','termIndex','weekIndex']) {
          if (ctx[k] == null) ctx[k] = state[k];
          if (state[k] != null && ctx[k] !== state[k]) return null;
        }
        ctx.position = ctx.position ?? state.timeIndex;
        if (!Number.isInteger(ctx.position) || ctx.position < 0) return null;
        const last = state.eventHistory[state.eventHistory.length-1];
        if (last && last.position === ctx.position) return null;
        const d = defaults();
        if ((d.maxEventsPerSlot != null ? d.maxEventsPerSlot : 1) <= 0) return null;

        const key = this._firstDueKey(state, ctx);
        if (key) return { event: key.event, forced: key.forced, kind: 'key' };

        const practice = NLGG.systems.academics?.eventFor(state,ctx);
        if (practice && this.canFire(practice,ctx,state).ok) return {event:practice,forced:false,kind:'chain'};
        const chain = this._pickChain(state, ctx);
        if (chain) return { event: chain, forced: false, kind: 'chain' };

        const limit = d.maxRandomPerWeek != null ? d.maxRandomPerWeek : 1;
        if (this.randomCountThisWeek(state, ctx) >= limit) return null;
        const rand = this.rollRandom(ctx, state);
        if (rand) return { event: rand, forced: false, kind: 'random' };
        return null;
      },

      /** 选项纯预览（不改状态） */
      previewChoice: function (eventId, index) {
        const ev = this.get(eventId);
        if (!ev || !ev.choices || !ev.choices[index]) return null;
        const ch = ev.choices[index];
        return {
          text: ch.text,
          effects: Object.assign({}, ch.effects || {}),
          favor: Object.assign({}, ch.favor || {}),
          flags: (ch.flags || []).slice(),
          result: ch.result || '',
          require: ch.require || null
        };
      },

      /** 选项可用性：主要检查 require.minAttrs / flags（如「报辅导班」要 ¥300） */
      choiceReason: function (choice, state, ctx) {
        if (!choice) return '选项不存在';
        if(NLGG.data.economy && choice.effects?.money<0 && state?.attrs.money < -choice.effects.money)
          return '金钱不足（需要 ¥'+(-choice.effects.money)+'），请选择省钱选项。';
        const req = choice.require;
        if (!req) return '';
        const attrs = (state && state.attrs) || (ctx && ctx.attrs) || {};
        const flags = (state && state.flags) || (ctx && ctx.flags) || [];
        for (const k in (req.minAttrs || {})) {
          if ((attrs[k] || 0) < req.minAttrs[k]) {
            const label = (NLGG.ATTR_LABELS && NLGG.ATTR_LABELS[k]) || k;
            const need = req.minAttrs[k];
            const cur = attrs[k] || 0;
            const fmt = k === 'money' ? ('¥' + need + '，当前 ¥' + Math.round(cur)) : (label + ' ' + need + '，当前 ' + cur);
            return (k === 'money' ? '金钱不足（需要 ' : '属性不足（需要 ') + fmt + '）';
          }
        }
        for (const k2 in (req.maxAttrs || {})) {
          if ((attrs[k2] || 0) > req.maxAttrs[k2]) {
            const label2 = (NLGG.ATTR_LABELS && NLGG.ATTR_LABELS[k2]) || k2;
            return label2 + '过高（需 ≤ ' + req.maxAttrs[k2] + '）';
          }
        }
        const needFlags = req.flags || [];
        for (let i = 0; i < needFlags.length; i++) {
          if (flags.indexOf(needFlags[i]) < 0) return '尚未满足前置标记（' + needFlags[i] + '）';
        }
        const noFlags = req.notFlags || [];
        for (let j = 0; j < noFlags.length; j++) {
          if (flags.indexOf(noFlags[j]) >= 0) return '已选择过其他分支（' + noFlags[j] + '）';
        }
        return '';
      },

      choiceAvailable: function (choice, state, ctx) {
        return this.choiceReason(choice, state, ctx) === '';
      },

      /** 第一个可用选项（自动结算 / 默认按钮用，保证永远有选项可点） */
      firstAvailableChoice: function (eventId, state, ctx) {
        const ev = this.get(eventId);
        if (!ev || !ev.choices || !ev.choices.length) return 0;
        for (let i = 0; i < ev.choices.length; i++) {
          if (this.choiceAvailable(ev.choices[i], state, ctx)) return i;
        }
        return 0;
      },

      /**
       * 选项结算：属性 / 好感 / flags / 触发次数 / 事件历史
       * @param {string} eventId
       * @param {number} index
       * @param {object} state
       * @param {object} ctx
       */
      resolve: function (eventId, index, state, ctx) {
        if (!cfg) return { ok: false, reason: '事件系统尚未初始化' };
        if (!state) return { ok: false, reason: '缺少运行档案' };
        const ev = this.get(eventId,state.college);
        if (!ev) return { ok: false, reason: '事件不存在：' + eventId };
        this.ensureState(state);

        const infoBefore = this.firedInfo(state, eventId);
        if (infoBefore && (infoBefore.count || 0) >= this.maxTimesOf(ev)) {
          return { ok: false, reason: '事件「' + ev.title + '」已达触发上限' };
        }
        if (ev.story && !this.matches(ev,ctx,state)) return {ok:false,reason:'未满足专业实践条件'};
        const chosenAt = ctx?.position ?? state.timeIndex;
        if (infoBefore?.lastSlot != null && chosenAt - infoBefore.lastSlot < this.cooldownOf(ev)) {
          return { ok:false, reason:'事件仍在冷却中' };
        }
        // 挂起事件可跨学期读档，按触发时冻结的上下文校验。
        if (ev.grade !== (ctx?.grade ?? state.grade) || ev.term !== (ctx?.termIndex ?? state.termIndex)) {
          return { ok:false, reason:'非本学年或学期事件' };
        }
        const base = ev.choices && ev.choices[index];
        const adjusted=NLGG.systems.life?.choice(ev,base,state)||base;
        const personal=NLGG.systems.economy?.choice(state,ev,adjusted)||adjusted;
        const ch=NLGG.data.theatre?.choice(ev,personal,ctx)||personal;
        if (!ch) return { ok: false, reason: '选项不存在：' + index };
        const reason = this.choiceReason(ch, state, ctx);
        if (reason) return { ok: false, reason: reason };

        // 1) 属性（自动上下限）
        const eff = Object.assign({}, ch.effects || {});
        const stl = settlement();
        let applied;
        if (stl && stl.applyDeltas) {
          applied = stl.applyDeltas(state.attrs, eff);
          state.attrs = applied.attrs;
        } else {
          state.attrs = state.attrs || {};
          Object.keys(eff).forEach(function (k) { state.attrs[k] = (state.attrs[k] || 0) + eff[k]; });
          applied = { attrs: state.attrs, deltas: eff, clamped: [] };
        }

        // 2) 好感
        const favorChanges = [];
        if (ch.favor && npcSys() && npcSys().addFavor) {
          const list = npcSys().addFavorMap(state, ch.favor);
          list.forEach(function (f) { favorChanges.push(f); });
        }

        // 3) 剧情标记
        const newFlags = [];
        (ch.flags || []).forEach(function (f) {
          if (state.flags.indexOf(f) < 0) {
            state.flags.push(f);
            newFlags.push(f);
          }
        });
        // 阶段5：去向分流标记 → state.plan（考研 / 就业 / 考公 / 创业 / 未定）
        api.syncPlan(state);

        // 4) 触发记录
        const pos = ctx && ctx.position != null ? ctx.position : (state.timeIndex || 0);
        const prev = infoBefore || { count: 0, firstSlot: pos, lastSlot: null, lastChoice: null };
        state.firedEvents[eventId] = {
          count: (prev.count || 0) + 1,
          firstSlot: prev.firstSlot != null ? prev.firstSlot : pos,
          lastSlot: pos,
          lastChoice: index,
          lastTerm: ctx && ctx.termIndex,
          lastWeek: ctx && ctx.weekIndex
        };

        // 5) 事件历史（可追踪：时间、地点、选项、结果、实际属性增减、好感变化、flags）
        const record = {
          id: ev.id,
          title: ev.title,
          type: ev.type,
          grade: ev.grade,
          termIndex: ctx && ctx.termIndex != null ? ctx.termIndex : null,
          termLabel: ctx && ctx.termLabel ? ctx.termLabel : '',
          weekIndex: ctx && ctx.weekIndex != null ? ctx.weekIndex : null,
          slot: ctx && ctx.slot ? ctx.slot : '',
          nodeId: ctx && ctx.nodeId ? ctx.nodeId : null,
          position: pos,
          choiceIndex: index,
          choiceText: ch.text,
          result: ch.result || '',
          effects: Object.assign({}, applied.deltas || {}),
          requested: eff,
          clamped: applied.clamped || [],
          favor: favorChanges.map(function (f) {
            return { id: f.id, name: f.name, delta: f.delta, before: f.before, after: f.after, tierChanged: f.tierChanged };
          }),
          flags: newFlags,
          forced: !!(ctx && ctx.forced),
          npc: ev.npc || null
        };
        state.eventHistory.push(record);
        NLGG.systems.career?.onEvent(state,record);
        NLGG.systems.life?.onEvent(state,record);
        if (state.eventHistory.length > 120) state.eventHistory.shift();

        // 6) 本周事件计数（防刷屏：随机事件每周上限）
        const weekKey = (ctx && ctx.termIndex) + '-' + (ctx && ctx.weekIndex);
        if (!state.eventWeek || state.eventWeek.key !== weekKey) {
          state.eventWeek = { key: weekKey, total: 0, random: 0, chain: 0 };
        }
        state.eventWeek.total = (state.eventWeek.total || 0) + 1;
        if (ev.type === 'random') state.eventWeek.random = (state.eventWeek.random || 0) + 1;
        if (ev.type === 'chain') state.eventWeek.chain = (state.eventWeek.chain || 0) + 1;

        return {
          ok: true,
          event: ev,
          choice: ch,
          choiceIndex: index,
          record: record,
          deltas: record.effects,
          attrs: state.attrs,
          favorChanges: favorChanges,
          flags: newFlags,
          result: ch.result || ''
        };
      },

      /** 处理当前挂起事件（手动选择）：成功后清空 state.pendingEvent */
      resolvePending: function (state, index) {
        if (!state) return { ok: false, reason: '缺少运行档案' };
        this.ensureState(state);
        const p = state.pendingEvent;
        if (!p) return { ok: false, reason: '当前没有待处理事件' };
        const ctx = p.ctx || {};
        let idx = index;
        if (idx == null) idx = this.firstAvailableChoice(p.eventId, state, ctx);
        const res = this.resolve(p.eventId, idx, state, ctx);
        if (!res.ok) return res;
        state.pendingEvent = null;
        return res;
      },

      history: function (state) {
        return (state && state.eventHistory) ? state.eventHistory.slice() : [];
      },

      stats: function (state) {
        const hist = this.history(state);
        const byType = { key: 0, random: 0, chain: 0 };
        const ids = {};
        hist.forEach(function (h) {
          byType[h.type] = (byType[h.type] || 0) + 1;
          ids[h.id] = (ids[h.id] || 0) + 1;
        });
        return {
          total: hist.length,
          byType: byType,
          unique: Object.keys(ids).length,
          pending: !!(state && state.pendingEvent)
        };
      }
    };

    return api;
  })();

  NLGG.systems.event = EventSystem;
})(window);
