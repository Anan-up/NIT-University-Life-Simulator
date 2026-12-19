/**
 * 系统：结算系统（SettlementSystem · 阶段3 新增）
 * ------------------------------------------------------------------
 * 负责「所有和数值有关的事」，不碰时间、不碰 DOM、不碰剧情：
 *   1) 属性上下限：clamp 到 colleges.attributeBounds（6 个基础属性 + 6 个扩展进度）
 *   2) 活动结算：cost（精力/金钱） + effects（含绩点边际递减）→ 返回新属性与实际增减
 *   3) 日结：每个工作日晚上（精力恢复、没吃饭/太累的惩罚）
 *   4) 周结：每个周末槽结束后（生活费、周末休整、缺课/不运动/不社交的衰减）
 *   5) 学期结算：期末（平时分、学业预警、假期休整）
 *   6) 毕业结算：按 timeline.endings 的 priority 判定结局
 *
 * 规则参数全部来自 timeline.settlement，改数值不用碰这里。
 *
 * 对外接口：
 *   init(timeline?, colleges?)              可选注入（默认取 NLGG.data.*）
 *   bounds() / clampAttr(key, value)
 *   normalizeAttrs(attrs)                   补齐缺失属性 + clamp
 *   applyDeltas(attrs, deltas)              → { attrs, deltas(实际生效), clamped[] }
 *   gpaFactor(gpa)                          绩点边际递减系数
 *   applyActivity(attrs, activity)          → { attrs, deltas, requested, clamped, before }
 *   settleDay(state, slot)                  → 日结报告
 *   settleWeek(state, slot)                 → 周结报告
 *   settleTerm(state, slot)                 → 学期结算报告
 *   settleFinal(state)                      → 毕业报告（含 ending）
 *   evaluateEndings(endings, attrs, extra)  → 命中的结局对象
 *   emptyStats() / describe(key, value)
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  /** 没有 timeline 时的兜底规则（map.html / dev.html 老页面不会加载 timeline） */
  const DEFAULT_RULES = {
    gpa: { softCapFrom: 2.5, span: 3.0, minFactor: 0.4 },
    social: { exponent: 1.2, floor: 0.05 },
    progress: { floor: 0.25 },
    day: { energyRest: 10, lowEnergy: 25, lowEnergyMood: -3, skipMealMood: -3, skipMealFitness: -1 },
    week: { energyRest: 15, moodRest: 4, allowance: 400, minClasses: 2, skipClassGpa: -0.04, sportDecay: -1, socialDecay: -1 },
    term: { vacationEnergy: 20, vacationMood: 8, expectedClassesPerWeek: 2, goodGpaBonus: 0.05, poorGpaPenalty: -0.05, failLine: 1.6, failMood: -6 },
    final: { thesisPass: 60 }
  };

  const DEFAULT_BOUNDS = {
    gpa: { min: 0, max: 4.0 }, energy: { min: 0, max: 100 }, mood: { min: 0, max: 100 },
    money: { min: 0, max: 99999 }, social: { min: 0, max: 100 }, fitness: { min: 0, max: 100 },
    cert: { min: 0, max: 100 }, internship: { min: 0, max: 100 }, kaoyan: { min: 0, max: 100 },
    job: { min: 0, max: 100 }, civil: { min: 0, max: 100 }, startup: { min: 0, max: 100 }, teacher: { min: 0, max: 100 }, thesis: { min: 0, max: 100 }
  };

  const SettlementSystem = (function () {
    let timelineOverride = null;
    let collegesOverride = null;

    function tl() {
      return timelineOverride || (NLGG.data && NLGG.data.timeline) || null;
    }
    function cl() {
      return collegesOverride || (NLGG.data && NLGG.data.colleges) || null;
    }
    function rules() {
      const t = tl();
      const r = (t && t.settlement) || {};
      return {
        gpa: Object.assign({}, DEFAULT_RULES.gpa, r.gpa),
        social: Object.assign({}, DEFAULT_RULES.social, r.social),
        progress: Object.assign({}, DEFAULT_RULES.progress, r.progress),
        day: Object.assign({}, DEFAULT_RULES.day, r.day),
        week: Object.assign({}, DEFAULT_RULES.week, r.week),
        term: Object.assign({}, DEFAULT_RULES.term, r.term),
        final: Object.assign({}, DEFAULT_RULES.final, r.final)
      };
    }
    function bounds() {
      const c = cl();
      return Object.assign({}, DEFAULT_BOUNDS, (c && c.attributeBounds) || {});
    }
    function clone(o) { return JSON.parse(JSON.stringify(o || {})); }

    function clampAttr(key, value) {
      const b = bounds()[key] || { min: -Infinity, max: Infinity };
      return Math.min(b.max, Math.max(b.min, value));
    }

    /** 展示与存储的精度：gpa 3 位小数，money 取整，其余 1 位小数 */
    function roundAttr(key, v) {
      if (key === 'gpa') return Math.round(v * 1000) / 1000;
      if (key === 'money') return Math.round(v);
      return Math.round(v * 10) / 10;
    }

    function normalizeAttrs(attrs) {
      const base = (cl() && cl().baseAttributes) || {};
      const out = {};
      NLGG.ATTR_KEYS.forEach(function (k) {
        const v = attrs && typeof attrs[k] === 'number' ? attrs[k] : (typeof base[k] === 'number' ? base[k] : 0);
        out[k] = roundAttr(k, clampAttr(k, v));
      });
      return out;
    }

    /**
     * 纯函数：把 deltas 加到 attrs 的副本上，逐项 clamp 并记录实际生效值
     * 例如精力只剩 4，却要 -12：实际只扣 4，deltas.energy 记 -4，clamped 记 'energy'
     */
    function applyDeltas(attrs, deltas) {
      const before = normalizeAttrs(attrs);
      const after = Object.assign({}, before);
      const actual = {};
      const clamped = [];
      Object.keys(deltas || {}).forEach(function (k) {
        if (NLGG.ATTR_KEYS.indexOf(k) < 0) return;
        const want = deltas[k];
        if (!want) return;
        const raw = before[k] + want;
        const c = clampAttr(k, raw);
        const applied = roundAttr(k, c) - before[k];
        after[k] = roundAttr(k, c);
        actual[k] = Math.round(applied * 1000) / 1000;
        if (Math.abs(c - raw) > 0.0001) clamped.push(k);
      });
      return { attrs: after, deltas: actual, clamped: clamped, before: before };
    }

    /** 绩点边际递减：越高越难涨（只作用于正收益） */
    function gpaFactor(gpa) {
      const g = rules().gpa;
      const cur = typeof gpa === 'number' ? gpa : 0;
      const f = 1 - (cur - g.softCapFrom) / g.span;
      return Math.max(g.minFactor, Math.min(1, f));
    }

    /** 社交边际递减：(1 - social/100)^exponent，越接近 100 越难涨 */
    function socialFactor(social) {
      const cfg = rules().social;
      const cur = typeof social === 'number' ? social : 0;
      const f = Math.pow(Math.max(0, 1 - cur / 100), cfg.exponent || 1.2);
      return Math.max(cfg.floor || 0.05, Math.min(1, f));
    }

    /** 进度属性（证书/实习/考研/就业/考公/创业/毕设）：0~100，越高越难涨 */
    const PROGRESS_KEYS = ['cert', 'internship', 'kaoyan', 'job', 'civil', 'startup', 'teacher', 'thesis'];

    /**
     * 进度边际递减（阶段6）：正收益按 max(floor, 1 - cur/100) 打折
     *   0 分时 ×1.0，50 分时 ×0.5，80 分时 ×0.25（下限）
     * 作用：随机乱点四年只能把就业/证书堆到 60~75，专注一条路才能冲到 90+
     */
    function progressFactor(key, cur) {
      if (PROGRESS_KEYS.indexOf(key) < 0) return 1;
      const cfg = rules().progress;
      const v = typeof cur === 'number' ? cur : 0;
      return Math.max(cfg.floor != null ? cfg.floor : 0.25, Math.min(1, 1 - v / 100));
    }

    /**
     * 活动结算（纯函数，不改入参）：
     *   先扣 cost.energy / cost.money，再加 effects；
     *   正绩点按 gpaFactor 打折，正社交按 socialFactor 打折，正进度按 progressFactor 打折
     */
    function applyActivity(attrs, act) {
      const before = normalizeAttrs(attrs);
      const requested = {};
      const cost = (act && act.cost) || {};
      if (cost.energy) requested.energy = (requested.energy || 0) - cost.energy;
      if (cost.money) requested.money = (requested.money || 0) - cost.money;

      const effects = (act && act.effects) || {};
      Object.keys(effects).forEach(function (k) {
        let v = effects[k];
        if (!v) return;
        if (k === 'gpa' && v > 0) v = Math.round(v * gpaFactor(before.gpa) * 1000) / 1000;
        if (k === 'social' && v > 0) v = Math.round(v * socialFactor(before.social) * 100) / 100;
        if (PROGRESS_KEYS.indexOf(k) >= 0 && v > 0) v = Math.round(v * progressFactor(k, before[k]) * 100) / 100;
        requested[k] = (requested[k] || 0) + v;
      });

      const res = applyDeltas(before, requested);
      return {
        attrs: res.attrs,
        deltas: res.deltas,
        requested: requested,
        clamped: res.clamped,
        before: before
      };
    }

    function emptyStats() {
      return {
        day: { actions: 0, meals: 0, classes: 0, lates: 0, study: 0, sport: 0, socialActs: 0, parttime: 0, sleep: 0 },
        week: { actions: 0, meals: 0, classes: 0, lates: 0, study: 0, sport: 0, socialActs: 0, parttime: 0, sleep: 0 },
        term: { actions: 0, meals: 0, classes: 0, lates: 0, study: 0, sport: 0, socialActs: 0, parttime: 0, sleep: 0 }
      };
    }

    function ensureStats(state) {
      const e = emptyStats();
      state.dayStats = Object.assign(e.day, state.dayStats || {});
      state.weekStats = Object.assign({}, e.week, state.weekStats || {});
      state.termStats = Object.assign({}, e.term, state.termStats || {});
    }

    function ensureFlags(state) {
      if (!Array.isArray(state.flags)) state.flags = [];
    }

    function sortLines(report) {
      return report;
    }

    /** 日结：工作日晚上调用 */
    function settleDay(state, slot) {
      ensureStats(state);
      const cfg = rules().day;
      const attrs = state.attrs;
      const stats = Object.assign({}, state.dayStats);
      const deltas = { energy: cfg.energyRest };
      const lines = ['夜间睡眠：精力 +' + cfg.energyRest];

      if (attrs.energy < cfg.lowEnergy) {
        deltas.mood = (deltas.mood || 0) + cfg.lowEnergyMood;
        lines.push('今天收尾时精力只剩 ' + Math.round(attrs.energy) + '（< ' + cfg.lowEnergy + '）：疲惫，心情 ' + cfg.lowEnergyMood);
      }
      if (!stats.meals) {
        deltas.mood = (deltas.mood || 0) + cfg.skipMealMood;
        deltas.fitness = (deltas.fitness || 0) + cfg.skipMealFitness;
        lines.push('今天没正经吃饭：心情 ' + cfg.skipMealMood + ' · 体质 ' + cfg.skipMealFitness);
      } else {
        lines.push('今天吃了 ' + stats.meals + ' 顿正餐');
      }

      const res = applyDeltas(attrs, deltas);
      state.attrs = res.attrs;
      state.dayStats = emptyStats().day;
      state.daysFinished = (state.daysFinished || 0) + 1;

      return sortLines({
        type: 'day',
        title: '日结 · ' + (slot ? slot.dayLabel : ''),
        dateLabel: slot ? (slot.termLabel + ' · 第' + slot.weekIndex + '周 ' + slot.dayLabel) : '',
        lines: lines,
        deltas: res.deltas,
        clamped: res.clamped,
        before: res.before,
        after: res.attrs,
        stats: stats
      });
    }

    /** 周结：周末槽结束后调用 */
    function settleWeek(state, slot) {
      ensureStats(state);
      const cfg = rules().week;
      const attrs = state.attrs;
      const stats = Object.assign({}, state.weekStats);
      const deltas = { energy: cfg.energyRest, mood: cfg.moodRest, money: cfg.allowance };
      const lines = [];

      lines.push('本周完成 ' + stats.actions + ' 个行动：上课 ' + stats.classes + ' 节 · 迟到 ' + stats.lates +
        ' 次 · 自习 ' + stats.study + ' 次 · 运动 ' + stats.sport + ' 次 · 社交 ' + stats.socialActs + ' 次');
      lines.push('周末休整：精力 +' + cfg.energyRest + ' · 心情 +' + cfg.moodRest);
      const allowanceLine=lines.length;

      if (stats.classes < cfg.minClasses) {
        deltas.gpa = (deltas.gpa || 0) + cfg.skipClassGpa;
        lines.push('本周只上了 ' + stats.classes + ' 节课（< ' + cfg.minClasses + ' 节）：平时分受影响，绩点 ' + cfg.skipClassGpa);
      }
      if (!stats.sport) {
        deltas.fitness = (deltas.fitness || 0) + cfg.sportDecay;
        lines.push('本周没运动：体质 ' + cfg.sportDecay);
      }
      if (!stats.socialActs) {
        deltas.social = (deltas.social || 0) + cfg.socialDecay;
        lines.push('一周没怎么和人社交：社交 ' + cfg.socialDecay);
      }

      const res = applyDeltas(attrs, deltas);
      state.attrs = res.attrs;
      lines.splice(allowanceLine,0,'家里打来生活费：¥+' + (res.deltas.money||0));
      state.weekStats = emptyStats().week;
      state.weeksFinished = (state.weeksFinished || 0) + 1;

      return sortLines({
        type: 'week',
        title: (slot ? '第' + slot.weekIndex + '周 · ' : '') + '周末结算',
        dateLabel: slot ? (slot.termLabel + ' · 第' + slot.weekIndex + '周 · ' + (slot.weekTheme || '')) : '',
        lines: lines,
        deltas: res.deltas,
        clamped: res.clamped,
        before: res.before,
        after: res.attrs,
        stats: stats
      });
    }

    /** 学期结算：期末/学期末调用（第 8 学期结束后还会接 settleFinal） */
    function settleTerm(state, slot) {
      ensureStats(state);
      ensureFlags(state);
      const cfg = rules().term;
      const t = tl();
      const termMeta = t && t.terms ? t.terms.find(function (x) { return x.index === (slot ? slot.termIndex : state.termIndex); }) : null;
      const weekCount = termMeta ? termMeta.weeks.length : 0;
      const attrs = state.attrs;
      const stats = Object.assign({}, state.termStats);
      const expected = weekCount * cfg.expectedClassesPerWeek;
      const deltas = { energy: cfg.vacationEnergy, mood: cfg.vacationMood };
      const lines = [];

      lines.push('本学期完成 ' + stats.actions + ' 个行动：上课 ' + stats.classes + ' 节（建议 ≥ ' + expected + ' 节）· 迟到 ' +
        stats.lates + ' 次 · 自习 ' + stats.study + ' 次 · 运动 ' + stats.sport + ' 次');
      lines.push('假期休整：精力 +' + cfg.vacationEnergy + ' · 心情 +' + cfg.vacationMood);

      if (stats.classes >= expected) {
        deltas.gpa = (deltas.gpa || 0) + cfg.goodGpaBonus;
        lines.push('平时分达标：绩点 +' + cfg.goodGpaBonus);
      } else if (stats.classes < expected * 0.5) {
        deltas.gpa = (deltas.gpa || 0) + cfg.poorGpaPenalty;
        lines.push('平时分偏低（不足建议的一半）：绩点 ' + cfg.poorGpaPenalty);
      } else {
        lines.push('平时分中规中矩，没有额外加减');
      }

      let res = applyDeltas(attrs, deltas);
      if (res.attrs.gpa < cfg.failLine) {
        const extra = applyDeltas(res.attrs, { mood: cfg.failMood });
        res = { attrs: extra.attrs, deltas: Object.assign({}, res.deltas, { mood: Math.round(((res.deltas.mood || 0) + extra.deltas.mood) * 10) / 10 }), clamped: res.clamped.concat(extra.clamped), before: attrs };
        if (state.flags.indexOf('学业预警') < 0) state.flags.push('学业预警');
        lines.push('绩点 ' + res.attrs.gpa + ' 低于 ' + cfg.failLine + '：收到学业预警，心情 ' + cfg.failMood);
      }

      state.attrs = res.attrs;
      state.termStats = emptyStats().term;
      state.termsFinished = (state.termsFinished || 0) + 1;

      return {
        type: 'term',
        termIndex: slot ? slot.termIndex : state.termIndex,
        termLabel: slot ? slot.termLabel : state.termLabel,
        title: (slot ? slot.termLabel : '') + ' · 学期结算',
        lines: lines,
        deltas: res.deltas,
        clamped: res.clamped,
        before: res.before,
        after: res.attrs,
        stats: stats,
        expectedClasses: expected
      };
    }

    /** 阶段5：从 flags 里反推毕业去向（旧存档 / 首次分流都可用） */
    function planFromFlags(flags) {
      const plans = (tl() && tl().plans) || [];
      const list = flags || [];
      for (let i = 0; i < plans.length; i++) {
        if (list.indexOf(plans[i].flag) >= 0) return plans[i].id;
      }
      return null;
    }

    function compare(val, op, target) {
      switch (op) {
        case '>=': return val >= target;
        case '>': return val > target;
        case '<=': return val <= target;
        case '<': return val < target;
        case '==': return val === target;
        case '!=': return val !== target;
        default: return false;
      }
    }

    /** 结局判定：priority 从高到低，when 全部满足才命中（空 when 为兜底，必命中） */
    function evaluateEndings(endings, attrs, extra) {
      const ex = extra || {};
      const list = (endings || []).slice().sort(function (a, b) { return (b.priority || 0) - (a.priority || 0); });
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        const conds = e.when || [];
        const ok = conds.every(function (c) {
          if (c.flag) return (ex.flags || []).indexOf(c.flag) >= 0;
          if (c.plan) return ex.plan === c.plan && ex.routeComplete !== false;
          if (c.attr) {
            const v = attrs && typeof attrs[c.attr] === 'number' ? attrs[c.attr] : 0;
            return compare(v, c.op || '>=', c.value);
          }
          return true;
        });
        if (ok) return e;
      }
      return null;
    }

    /** 毕业结算：判定结局、写最终报告（不修改属性，只记录） */
    function settleFinal(state) {
      ensureStats(state);
      ensureFlags(state);
      const cfg = rules().final;
      const t = tl();
      const endings = (t && t.endings) || [];
      const plan = state.plan || planFromFlags(state.flags);
      if (!state.plan && plan) state.plan = plan;
      const career = NLGG.systems.career;
      const ending = evaluateEndings(endings, state.attrs, { flags: state.flags || [], plan,
        routeComplete: career?.complete(state) });
      const thesis = state.attrs.thesis || 0;
      const lines = [];

      lines.push('四年共完成 ' + (state.actionsDone || 0) + ' 个行动 · 迟到 ' + (state.lateCount || 0) +
        ' 次 · 共 ' + (state.weeksFinished || 0) + ' 周 / ' + (state.termsFinished || 0) + ' 个学期');
      if (thesis >= cfg.thesisPass) {
        lines.push('毕业设计进度 ' + thesis + '（≥ ' + cfg.thesisPass + '）：答辩通过');
        if (state.flags.indexOf('毕设通过') < 0) state.flags.push('毕设通过');
      } else {
        lines.push('毕业设计进度 ' + thesis + '（< ' + cfg.thesisPass + '）：答辩前补了几天，勉强通过');
      }
      if (ending) lines.push('结局判定：' + ending.name + ' —— ' + ending.desc);
      else lines.push('结局判定：未匹配到任何结局（请检查 timeline.endings 兜底项）');

      state.ended = true;
      state.ending = ending;
      career?.graduate(state);

      return {
        type: 'final',
        title: '毕业结算',
        lines: lines,
        ending: ending,
        deltas: {},
        before: clone(state.attrs),
        after: clone(state.attrs),
        stats: {
          actions: state.actionsDone || 0,
          lates: state.lateCount || 0,
          weeks: state.weeksFinished || 0,
          terms: state.termsFinished || 0,
          days: state.daysFinished || 0
        }
      };
    }

    /** 报告里的增减值 → 可读文本：'+0.03' / '-12' / '¥+400' */
    function describe(key, value) {
      const label = (NLGG.ATTR_LABELS && NLGG.ATTR_LABELS[key]) || key;
      if (!value) return '';
      if (key === 'money') return '¥' + (value > 0 ? '+' : '') + value;
      const v = key === 'gpa' ? (Math.round(value * 1000) / 1000) : Math.round(value * 10) / 10;
      return label + ' ' + (v > 0 ? '+' : '') + v;
    }

    return {
      init: function (timeline, colleges) {
        timelineOverride = timeline || null;
        collegesOverride = colleges || null;
        return true;
      },
      bounds: bounds,
      clampAttr: clampAttr,
      normalizeAttrs: normalizeAttrs,
      applyDeltas: applyDeltas,
      gpaFactor: gpaFactor,
      socialFactor: socialFactor,
      progressFactor: progressFactor,
      applyActivity: applyActivity,
      settleDay: settleDay,
      settleWeek: settleWeek,
      settleTerm: settleTerm,
      settleFinal: settleFinal,
      evaluateEndings: evaluateEndings,
      planFromFlags: planFromFlags,
      emptyStats: emptyStats,
      describe: describe,
      rules: rules
    };
  })();

  NLGG.systems.settlement = SettlementSystem;
})(window);
