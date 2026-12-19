/**
 * 系统：时间系统（TimeSystem）
 * ------------------------------------------------------------------
 * 负责「什么时候」：把 timeline 摊平成一条可推进的时间槽流水线。
 *
 * 时间槽模型：
 *   每个学期 → 每个代表周 → 5 个工作日 × 3 个时段 → 1 个周末结算槽
 *   一次「推进」= 消耗一个槽；周末槽不是行动，而是结算 + 随机事件检查
 *
 * 对外接口：
 *   init(timeline)                 初始化并行时间轴（重复调用会重置）
 *   reset()                        回到第 1 个槽
 *   now()                          当前槽（含学期/周/天/时段的完整上下文）
 *   peek(offset)                   往后看 offset 个槽（不移动）
 *   next()                         推进 1 个槽，返回新的 now()；已到底返回 null
 *   isFinished()                   是否走到毕业
 *   isReady()                      是否已初始化
 *   termMeta(index)                取学期配置（主题 / weeks / unlock / examWeek）
 *   total()                        总槽数
 *   progress()                     0~1 进度
 *   stats()                        结构统计（供调试台/UI 显示）
 *   describe(slot)                 槽 → 中文描述
 *   on(event, handler)             监听 'change' / 'finish'
 *   toSnapshot() / fromSnapshot()  存档用
 *
 * 状态：已实现（阶段0 可直接调用，阶段1 会接上每日循环）
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const TimeSystem = (function () {
    let timeline = null;
    let slots = [];
    let index = 0;
    const listeners = { change: [], finish: [] };

    /** 把配置摊平成时间槽数组 */
    function buildSlots(tl) {
      const out = [];
      tl.terms.forEach(function (term) {
        term.weeks.forEach(function (week) {
          tl.meta.weekdays.forEach(function (dayLabel, dayIndex) {
            tl.meta.slots.forEach(function (slot) {
              out.push({
                index: out.length,
                kind: 'action',
                termIndex: term.index,
                termId: term.id,
                termLabel: term.label,
                grade: term.grade,
                weekIndex: week.index,
                weekId: week.id,
                weekTheme: week.theme,
                weekTag: week.tag,
                dayIndex: dayIndex,
                dayLabel: dayLabel,
                slot: slot
              });
            });
          });
          // 周末结算槽：没有具体时段，只用来触发结算与随机事件
          out.push({
            index: out.length,
            kind: 'weekend',
            termIndex: term.index,
            termId: term.id,
            termLabel: term.label,
            grade: term.grade,
            weekIndex: week.index,
            weekId: week.id,
            weekTheme: week.theme,
            weekTag: week.tag,
            dayIndex: null,
            dayLabel: '周末',
            slot: 'weekend'
          });
        });
      });
      return out;
    }

    function emit(event) {
      (listeners[event] || []).forEach(function (fn) {
        try { fn(TimeSystem.now()); } catch (e) { console.error('[TimeSystem] 监听器出错', e); }
      });
    }

    const TimeSystem = {
      init: function (tl) {
        if (!tl || !tl.terms || !tl.terms.length) {
          console.warn('[TimeSystem.init] timeline 配置为空');
          return false;
        }
        timeline = tl;
        slots = buildSlots(tl);
        index = 0;
        return true;
      },

      reset: function () {
        index = 0;
        emit('change');
      },

      getTimeline: function () { return timeline; },

      isReady: function () { return slots.length > 0; },

      termMeta: function (index) {
        if (!timeline) return null;
        return timeline.terms.find(function (t) { return t.index === index; }) || null;
      },

      total: function () { return slots.length; },

      isFinished: function () { return slots.length === 0 || index >= slots.length; },

      progress: function () {
        if (!slots.length) return 0;
        return Math.min(1, index / slots.length);
      },

      now: function () {
        if (!slots.length) return null;
        const s = slots[Math.min(index, slots.length - 1)];
        return Object.assign({}, s, {
          position: index,
          finished: index >= slots.length,
          progress: this.progress()
        });
      },

      peek: function (offset) {
        if (!slots.length) return null;
        const i = index + (offset || 0);
        if (i < 0 || i >= slots.length) return null;
        return Object.assign({}, slots[i]);
      },

      next: function () {
        if (this.isFinished()) return null;
        index += 1;
        emit('change');
        if (this.isFinished()) emit('finish');
        return this.now();
      },

      /** 跳到指定槽（调试 / 读档用） */
      seek: function (i, allowFinished = false) {
        const clamped = Math.max(0, Math.min(allowFinished ? slots.length : slots.length - 1, i | 0));
        index = clamped;
        emit('change');
        return this.now();
      },

      describe: function (slot) {
        if (!slot) return '—';
        if (!timeline) return slot.termLabel + ' · 第' + slot.weekIndex + '周 ' + slot.dayLabel;
        const slotName = timeline.meta.slotNames[slot.slot] || slot.slot;
        if (slot.kind === 'weekend') {
          return slot.termLabel + ' · 第' + slot.weekIndex + '周 · 周末结算';
        }
        return slot.termLabel + ' · 第' + slot.weekIndex + '周 ' + slot.dayLabel + ' · ' + slotName;
      },

      stats: function () {
        if (!slots.length) return { terms: 0, weeks: 0, actions: 0, weekends: 0, total: 0, perWeek: 0 };
        const actions = slots.filter(function (s) { return s.kind === 'action'; }).length;
        const weekends = slots.length - actions;
        const weeks = slots.filter(function (s) { return s.kind === 'weekend'; }).length;
        return {
          terms: timeline.terms.length,
          weeks: weeks,
          actions: actions,
          weekends: weekends,
          total: slots.length,
          perWeek: weeks ? Math.round(slots.length / weeks) : 0
        };
      },

      on: function (event, handler) {
        if (!listeners[event]) listeners[event] = [];
        listeners[event].push(handler);
        return function () {
          listeners[event] = listeners[event].filter(function (f) { return f !== handler; });
        };
      },

      toSnapshot: function () { return { index: index }; },

      fromSnapshot: function (snap) {
        if (!snap || typeof snap.index !== 'number') return false;
        index = Math.max(0, Math.min(slots.length - 1, snap.index));
        return true;
      }
    };

    return TimeSystem;
  })();

  NLGG.systems.time = TimeSystem;
})(window);
