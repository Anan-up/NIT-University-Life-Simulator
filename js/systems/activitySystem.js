/**
 * 系统：活动系统（ActivitySystem · 阶段3 完整版）
 * ------------------------------------------------------------------
 * 负责「现在这个时间、这个地点，能做什么」以及「做了之后属性怎么变」：
 *   - 前置校验：学期区间 / 年级 / 时段 / 地点 / 剧情标记 / 解锁项 / 属性门槛 / 精力 / 金钱
 *   - 给出不可用原因（UI 与调试台都直接展示这些文案）
 *   - 执行结算：调用 SettlementSystem.applyActivity 返回新属性与实际增减（纯函数，不改 ctx.attrs）
 *   - 时间消耗与时间推进由 Game 引擎负责（引擎先做连续时段检查，再调用 execute）
 *
 * ctx 上下文对象（Game.engine.context() 组装）：
 *   {
 *     grade: 2,                 // 年级 1~4
 *     termIndex: 3,             // 学期 1~8
 *     slot: 'morning',          // 当前时段 morning / afternoon / evening / weekend
 *     nodeId: 'se_lib',         // 玩家所在地点
 *     dormNodeId: 'd17',        // 当前宿舍节点（解析 '@dorm'）
 *     attrs: { gpa, energy, ... },
 *     collegeId: 'cs',
 *     flags: [],
 *     unlocked: ['club', 'parttime', ...]   // 引擎按学期累计的解锁项
 *   }
 *
 * 对外接口：
 *   init(activities)
 *   list() / get(id) / categories() / locationsOf(activityId, ctx)
 *   timeCost(activity)                     占用几个连续时段（cost.time，默认 1）
 *   evaluate(activity, ctx)                → { ok, reasons[] }
 *   available(ctx, opts)                   → 可用活动数组；opts.explain=true 返回全部并带 reasons
 *   preview(activityId, ctx)               → { ok, cost, effects, timeCost, reasons[] }
 *   execute(activityId, ctx)               → { ok, activity, attrs(新), deltas, reasons[] }
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const ActivitySystem = (function () {
    let cfg = null;

    function inGrades(act, grade) {
      if (grade == null) return true;
      if (!act.grades) return true;
      return grade >= act.grades[0] && grade <= act.grades[1];
    }

    function inTerms(act, termIndex) {
      if (termIndex == null) return true;
      if (!act.terms) return true;
      return termIndex >= act.terms[0] && termIndex <= act.terms[1];
    }

    function slotMatches(act, slot) {
      if (!slot) return true;
      return (act.slots || []).indexOf(slot) >= 0;
    }

    function unlockListOf(req) {
      if (!req || !req.unlock) return [];
      return Array.isArray(req.unlock) ? req.unlock : [req.unlock];
    }

    const api = {
      init: function (activities) {
        cfg = activities;
        return !!activities;
      },

      list: function () { return cfg ? cfg.list.slice() : []; },

      get: function (id) {
        if (!cfg) return null;
        return cfg.list.find(function (a) { return a.id === id; }) || NLGG.systems.career?.action(id) || null;
      },

      categories: function () { return cfg ? cfg.categories : {}; },

      /** 占用几个连续时段（1 或 2） */
      timeCost: function (act) {
        return (act && act.cost && act.cost.time) || 1;
      },

      /** '@dorm' → 玩家当前宿舍节点 */
      locationsOf: function (activityId, ctx) {
        const act = this.get(activityId);
        if (!act) return [];
        const c = ctx || {};
        return (act.locationIds || []).map(function (id) {
          return id === '@dorm' ? c.dormNodeId : id;
        }).filter(Boolean);
      },

      /** 判断单个活动是否可用，并收集不可用原因（原因文案直接给 UI） */
      evaluate: function (act, ctx) {
        const reasons = [];
        const c = ctx || {};
        if (!act) return { ok: false, reasons: ['活动不存在'] };

        if (act.life) {
          const reason=NLGG.systems.life?.reason(act.id,c.life);
          if (reason) reasons.push(reason);
        }
        if (act.career && c.careerTask !== act.id) reasons.push('该生涯任务尚未开放或已完成');
        if (act.id === 'act_class' && c.scheduledClass !== undefined) {
          const course = c.scheduledClass;
          if (!course) reasons.push('本时段无课');
          else if (course.nodeId !== c.nodeId) reasons.push(course.name + '在' + course.place);
        }

        // 1) 学期门槛（优先）与年级门槛
        if (act.terms && c.termIndex != null && !inTerms(act, c.termIndex)) {
          reasons.push('学期不符（仅第 ' + act.terms[0] + '~' + act.terms[1] + ' 学期可做）');
        }
        if (!inGrades(act, c.grade)) {
          reasons.push('年级不符（仅 大' + act.grades[0] + (act.grades[1] > act.grades[0] ? '~大' + act.grades[1] : '') + ' 可做）');
        }

        // 2) 时段
        if (!slotMatches(act, c.slot)) {
          const names = { morning: '上午', afternoon: '下午', evening: '晚上', weekend: '周末' };
          const txt = (act.slots || []).map(function (s) { return names[s] || s; }).join(' / ');
          reasons.push('时段不符（仅 ' + txt + '）');
        }

        // 3) 地点
        if (c.nodeId) {
          const locs = this.locationsOf(act.id, c);
          if (locs.indexOf(c.nodeId) < 0) {
            reasons.push('地点不符（不在这里）');
          }
        }

        // 4) 解锁项（引擎按学期累计并集）
        const req = act.require || {};
        const needUnlock = unlockListOf(req);
        if (needUnlock.length) {
          const has = c.unlocked || [];
          const missing = needUnlock.filter(function (k) { return has.indexOf(k) < 0; });
          if (missing.length) {
            const names = (NLGG.data.timeline && NLGG.data.timeline.meta && NLGG.data.timeline.meta.unlockNames) || {};
            reasons.push('尚未解锁（' + missing.map(function (k) { return names[k] || k; }).join('、') + '）');
          }
        }

        // 5) 属性门槛
        if (req.minAttrs && c.attrs) {
          Object.keys(req.minAttrs).forEach(function (k) {
            const need = req.minAttrs[k];
            const have = c.attrs[k] == null ? 0 : c.attrs[k];
            if (have < need) {
              const label = (NLGG.ATTR_LABELS && NLGG.ATTR_LABELS[k]) || k;
              reasons.push(label + ' 不足（需要 ' + need + '，当前 ' + Math.round(have * 100) / 100 + '）');
            }
          });
        }

        // 6) 学院与剧情标记
        if (req.colleges && c.collegeId && req.colleges.indexOf(c.collegeId) < 0) {
          reasons.push('仅限 ' + req.colleges.join(' / ') + ' 学院');
        }
        if (req.flags && req.flags.length) {
          const flags = c.flags || [];
          req.flags.forEach(function (f) {
            if (flags.indexOf(f) < 0) reasons.push('缺少剧情标记：' + f);
          });
        }

        // 7) 消耗校验：精力 / 金钱
        const cost = act.cost || {};
        if (c.attrs) {
          if (cost.energy > 0 && c.attrs.energy < cost.energy) {
            reasons.push('精力不足（需要 ' + cost.energy + '，当前 ' + Math.round(c.attrs.energy) + '）');
          }
          if (cost.money > 0 && c.attrs.money < cost.money) {
            reasons.push('金钱不足（需要 ¥' + cost.money + '，当前 ¥' + Math.round(c.attrs.money) + '），可先兼职或选免费活动。');
          }
        }

        return { ok: reasons.length === 0, reasons: reasons };
      },

      /**
       * 可用活动列表
       * @param {object} ctx
       * @param {{explain?:boolean}} [opts] explain=true 时返回全部活动并带上 reasons，供界面/调试台展示
       */
      available: function (ctx, opts) {
        if (!cfg) return [];
        const explain = opts && opts.explain;
        const out = [];
        cfg.list.forEach(function (act) {
          const r = api.evaluate(act, ctx);
          if (r.ok || explain) {
            out.push({ activity: act, ok: r.ok, reasons: r.reasons });
          }
        });
        return out;
      },

      preview: function (activityId, ctx) {
        const base=this.get(activityId);
        const act = NLGG.systems.life?.adjust(base,ctx?.life) || base;
        if (!act) return { ok: false, reasons: ['活动不存在'] };
        const r = this.evaluate(act, ctx);
        return {
          ok: r.ok,
          reasons: r.reasons,
          cost: Object.assign({ time: 1 }, act.cost),
          effects: Object.assign({}, act.effects),
          timeCost: api.timeCost(act)
        };
      },

      /**
       * 执行活动（阶段3 实现）：只算属性变化，不推进时间、不写 state
       * @returns {{ok:boolean, reasons?:string[], activity?:object, attrs?:object, deltas?:object, clamped?:string[], before?:object}}
       */
      execute: function (activityId, ctx) {
        const base=this.get(activityId);
        const act = NLGG.systems.life?.adjust(base,ctx?.life) || base;
        if (!act) return { ok: false, reasons: ['活动不存在'] };
        const c = ctx || {};
        const ev = this.evaluate(act, c);
        if (!ev.ok) return { ok: false, reasons: ev.reasons, activity: act };
        if (!c.attrs) return { ok: false, reasons: ['缺少属性上下文'], activity: act };

        const res = NLGG.systems.settlement.applyActivity(c.attrs, act);
        return {
          ok: true,
          activity: act,
          before: res.before,
          attrs: res.attrs,
          deltas: res.deltas,
          requested: res.requested,
          clamped: res.clamped,
          cost: Object.assign({ time: 1 }, act.cost),
          effects: Object.assign({}, act.effects)
        };
      }
    };

    return api;
  })();

  NLGG.systems.activity = ActivitySystem;
})(window);
