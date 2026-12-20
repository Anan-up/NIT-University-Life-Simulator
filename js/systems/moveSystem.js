/**
 * 系统：通勤与移动（MoveSystem · 阶段2 新增）
 * ------------------------------------------------------------------
 * 负责「走多久、怎么消耗时间、早八会不会迟到、换宿舍后出生点怎么变」。
 * 它不画图（MapSystem 画），也不持有会话状态（game/state.js 持有）：
 *   - 通勤计算：最短路 cost + 出发宿舍的下楼/等电梯修正 commuteBias
 *   - 移动结算：修改 state.clock / state.nodeId / state.lastMove，返回结果
 *   - 时钟描述：把累计分钟换算出「周一 08:00 · 上午」与当前时段
 *   - 早八迟到：转发 DormSystem.morningLateRisk，并支持「指定教学楼」与确定性模拟
 *   - 换宿舍：更新 dorm / spawnNode / campus，push dormHistory，必要时把玩家挪到新宿舍
 *
 * 对外接口：
 *   init(deps?)                              绑定 map / dorm / mapData
 *   edgeCost(aId, bId)                       相邻节点的单边 cost（分钟）
 *   travelCost(fromId, toId)                 { path, base, bias, cost, crossCampus, fromCampus, toCampus }
 *   path(fromId, toId)                       最短路（透传 MapSystem）
 *   describeClock(totalMinutes)              { weekday, hhmm, slot, slotName, label }
 *   slotClock(slot, inSlotMinutes)           阶段3：按 448 时间槽 + 时段内已用分钟生成时钟
 *   slotOfHour(hour)                         'morning' | 'afternoon' | 'evening'
 *   nearestTeach(dormId)                     { nodeId, name, minutes } 最近教学楼（含宿舍修正）
 *   lateRiskDetail(dormId, teachNodeId?)     { risk, minutes, teachId, teachName, ... }
 *   rollLate({ dormId, teachNodeId?, seed }) 确定性掷骰：{ late, roll, risk, ... }
 *   move(state, toNodeId)                    结算一次移动（纯逻辑，直接修改 state）
 *   changeDorm(state, newDormId, opts?)      换宿舍 / 更新出生点 / push dormHistory
 *
 * 依赖：NLGG.systems.map 已 init、NLGG.systems.dorm 已 init、NLGG.data.mapData / dorms 已加载。
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const MoveSystem = (function () {
    let map = null;
    let dorm = null;
    let data = null;

    const SLOT_NAMES = { morning: '上午', afternoon: '下午', evening: '晚上' };

    function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
    function pad2(n) { return n < 10 ? '0' + n : String(n); }

    function ensure() {
      if (!map) map = NLGG.systems.map;
      if (!dorm) dorm = NLGG.systems.dorm;
      if (!data) data = NLGG.data.mapData;
    }

    function nodeOf(id) {
      ensure();
      return map && map.getNode ? map.getNode(id) : null;
    }

    function campusName(campusId) {
      const meta = NLGG.data.dorms && NLGG.data.dorms.campuses
        ? NLGG.data.dorms.campuses[campusId] : null;
      return meta ? meta.name : (campusId || '');
    }

    const api = {
      init: function (deps) {
        const d = deps || {};
        map = d.map || NLGG.systems.map;
        dorm = d.dorm || NLGG.systems.dorm;
        data = d.mapData || NLGG.data.mapData;
        return !!(map && dorm && data);
      },

      /** 相邻两节点的单边 cost（不是最短路）；不相邻返回 null */
      edgeCost: function (aId, bId) {
        ensure();
        if (!map || !map.isReady()) return null;
        return map.streetCost(aId, bId);
      },

      path: function (fromId, toId) {
        ensure();
        if (!map || !map.isReady()) return null;
        return map.path(fromId, toId);
      },

      /**
       * 通勤耗时（核心计算）
       * cost = 最短路 cost + 出发地如果是宿舍，再加该楼的 commuteBias（下楼/绕路/等电梯）
       * @returns {null | {from, to, path, base, bias, cost, crossCampus, fromCampus, toCampus}}
       */
      travelCost: function (fromId, toId) {
        ensure();
        if (!map || !map.isReady()) return null;
        const fromNode = nodeOf(fromId);
        const toNode = nodeOf(toId);
        if (!fromNode || !toNode) return null;
        fromId = fromNode.id;
        toId = toNode.id;
        const p = map.path(fromId, toId);
        if (!p) return null;
        const fromDorm = dorm ? dorm.get(fromId) : null;
        const bias = fromDorm ? (fromDorm.commuteBias || 0) : 0;
        return {
          ok: true,
          from: fromId,
          to: toId,
          path: p,
          base: p.minutes,                    // 地图路径耗时（边 cost 之和）
          bias: bias,                         // 宿舍下楼/等电梯修正
          cost: p.minutes + bias,             // 实际消耗的分钟
          crossCampus: !!p.crossCampus,
          crossCount: p.crossCount || 0,
          fromCampus: fromNode.campus || null,
          toCampus: toNode.campus || null
        };
      },

      /** 小时（0~23）→ 时段 id：06:00-11:59 上午，12:00-17:59 下午，其余晚上 */
      slotOfHour: function (hour) {
        if (hour >= 6 && hour < 12) return 'morning';
        if (hour >= 12 && hour < 18) return 'afternoon';
        return 'evening';
      },

      /**
       * 累计分钟 → 可读时钟
       * 从 mapData.clock.startMinute（默认 08:00，周一）起算；满 24 小时进入下一天，
       * 星期按 weekdayNames 循环（阶段3 由 TimeSystem 的 448 槽接管）。
       */
      describeClock: function (totalMinutes) {
        ensure();
        const cfg = (data && data.clock) || {};
        const start = typeof cfg.startMinute === 'number' ? cfg.startMinute : 8 * 60;
        const names = cfg.weekdayNames || ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
        const total = Math.max(0, Math.round(totalMinutes || 0));
        const abs = start + total;
        const dayOffset = Math.floor(abs / 1440);
        const minuteOfDay = ((abs % 1440) + 1440) % 1440;
        const hour = Math.floor(minuteOfDay / 60);
        const minute = minuteOfDay % 60;
        const weekday = names[dayOffset % names.length];
        const slot = api.slotOfHour(hour);
        const slotName = SLOT_NAMES[slot];
        return {
          total: total,
          dayOffset: dayOffset,
          weekday: weekday,
          hour: hour,
          minute: minute,
          hhmm: pad2(hour) + ':' + pad2(minute),
          slot: slot,
          slotName: slotName,
          label: weekday + ' ' + pad2(hour) + ':' + pad2(minute) + ' · ' + slotName
        };
      },

      /**
       * 阶段3 时钟：时间槽（哪一天/哪个时段）+ 该时段内已经走掉的分钟
       * 例：slot = { dayLabel:'周一', slot:'morning' }，inSlotMinutes = 8 → 周一 08:08 · 上午
       */
      slotClock: function (slot, inSlotMinutes) {
        ensure();
        const cfg = (data && data.clock) || {};
        const starts = cfg.slotStarts || { morning: 480, afternoon: 840, evening: 1140, weekend: 540 };
        const span = cfg.slotSpan || 240;
        const s = slot || { dayLabel: '周一', slot: 'morning' };
        const start = starts[s.slot] != null ? starts[s.slot] : 480;
        const extra = Math.max(0, Math.min(span - 1, Math.round(inSlotMinutes || 0)));
        const abs = start + extra;
        const hour = Math.floor(abs / 60);
        const minute = abs % 60;
        const day = s.kind === 'weekend' ? '周末' : (s.dayLabel || '');
        const slotName = SLOT_NAMES[s.slot] || '周末';
        return {
          total: extra,
          weekday: day,
          hour: hour,
          minute: minute,
          hhmm: pad2(hour) + ':' + pad2(minute),
          slot: s.slot,
          slotName: slotName,
          label: day + ' ' + pad2(hour) + ':' + pad2(minute) + ' · ' + slotName
        };
      },

      /** 最近教学楼（按通勤分钟，含宿舍修正） */
      nearestTeach: function (dormId) {
        ensure();
        if (!map || !map.isReady() || !dorm) return null;
        let best = null;
        map.getNodesByTypes(['teach']).forEach(function (n) {
          const m = dorm.commuteMinutes(dormId, n.id);
          if (m == null) return;
          if (!best || m < best.minutes) best = { nodeId: n.id, name: n.name, minutes: m };
        });
        return best;
      },

      /**
       * 早八迟到风险详情（数字口径与 DormSystem.morningLateRisk 完全一致）
       * @returns {null | {risk, minutes, teachId, teachName, dormId, bias}}
       */
      lateRiskDetail: function (dormId, teachNodeId) {
        ensure();
        if (!dorm || !map || !map.isReady()) return null;
        const d = dorm.get(dormId);
        if (!d) return null;

        let teachId = teachNodeId || null;
        let minutes = null;
        if (teachId) {
          const t = nodeOf(teachId);
          if (!t || t.type !== 'teach') return null;
          teachId = t.id;
          minutes = dorm.commuteMinutes(dormId, teachId);
        } else {
          const near = api.nearestTeach(dormId);
          if (!near) return null;
          teachId = near.nodeId;
          minutes = near.minutes;
        }
        if (minutes == null) return null;
        const risk = dorm.morningLateRisk(dormId, teachId);
        if (risk == null) return null;
        return {
          dormId: dormId,
          teachId: teachId,
          teachName: nodeOf(teachId) ? nodeOf(teachId).name : teachId,
          minutes: minutes,
          risk: risk,
          bias: d.morningBias || 0
        };
      },

      /**
       * 确定性掷骰：模拟「明早有早八，会不会迟到」
       * 同一 seed + 宿舍 → 同一结果，便于复现测试
       */
      rollLate: function (opts) {
        const o = opts || {};
        const detail = api.lateRiskDetail(o.dormId, o.teachNodeId);
        if (!detail) return null;
        if (o.state && NLGG.systems.mobility) Object.assign(detail, NLGG.systems.mobility.risk(o.state, detail));
        const seed = o.seed == null ? '0' : String(o.seed);
        const rng = NLGG.util.mulberry32(seed + '|late|' + o.dormId + '|' + detail.teachId);
        const roll = Math.round(rng() * 1000) / 1000;
        return {
          late: roll < detail.risk,
          roll: roll,
          risk: detail.risk,
          minutes: detail.minutes,
          teachId: detail.teachId,
          teachName: detail.teachName,
          dormId: o.dormId,
          seed: seed
        };
      },

      /**
       * 结算一次移动（纯逻辑）
       * 成功后直接修改 state：clock / nodeId / travelMinutes / steps / lastMove
       * @returns {{ok:boolean, code?:string, error?:string, ...}}
       */
      preview: function (state, toNodeId) {
        const route = api.travelCost(state.nodeId, toNodeId);
        return route && NLGG.systems.mobility ? NLGG.systems.mobility.quote(state, route) : route;
      },

      move: function (state, toNodeId) {
        ensure();
        if (!state) return { ok: false, code: 'no_state', error: '没有玩家状态，请先完成报到' };
        if (!map || !map.isReady()) return { ok: false, code: 'no_map', error: '地图尚未初始化' };
        if (!toNodeId) return { ok: false, code: 'no_target', error: '请选择目的地' };

        const toNode = nodeOf(toNodeId);
        if (!toNode) return { ok: false, code: 'no_node', error: '地点不存在：' + toNodeId };
        toNodeId = toNode.id;
        if (toNodeId === nodeOf(state.nodeId)?.id) {
          return { ok: false, code: 'same', error: '你已经在这里了' };
        }

        const tc = api.preview(state, toNodeId);
        if (!tc) return { ok: false, code: 'no_path', error: '走不到那里' };

        if (!tc.ok) return tc;
        const deltas = tc.mode ? NLGG.systems.mobility.payTravel(state, tc) : {};
        const fromNode = nodeOf(state.nodeId);
        const cost = tc.cost;
        state.clock = (state.clock || 0) + cost;
        // 阶段3：时段内累计分钟（只影响显示的钟点，不跨时段；跨时段由 Game 推进）
        if (typeof state.slotMinutes === 'number') {
          const span = (data && data.clock && data.clock.slotSpan) || 240;
          state.slotMinutes = Math.min(span - 1, state.slotMinutes + cost);
        }
        state.travelMinutes = (state.travelMinutes || 0) + cost;
        state.steps = (state.steps || 0) + 1;
        state.nodeId = toNodeId;
        const clock = api.describeClock(state.clock);
        state.lastMove = {
          from: tc.from,
          fromName: fromNode ? fromNode.name : tc.from,
          fromCampus: tc.fromCampus,
          to: toNodeId,
          toName: toNode.name,
          toCampus: tc.toCampus,
          nodes: tc.path.nodes.slice(),
          base: tc.base,
          bias: tc.bias,
          cost: cost,
          crossCampus: tc.crossCampus,
          at: state.clock,
          clockLabel: clock.label
        };

        if (tc.mode) Object.assign(state.lastMove, {
          mode:tc.mode, label:tc.label, fare:tc.fare, ride:tc.ride, wait:tc.wait, departure:tc.departure,
          ...(tc.warNote?{warNote:tc.warNote}:{}),
          weather:tc.weather, lateBonus:tc.lateBonus, slot:tc.slot, fallback:tc.fallback, deltas
        });
        return {
          ok: true,
          from: tc.from,
          to: toNodeId,
          node: toNode,
          path: tc.path,
          base: tc.base,
          bias: tc.bias,
          cost: cost,
          crossCampus: tc.crossCampus,
          crossCount: tc.crossCount,
          fromCampus: tc.fromCampus,
          toCampus: tc.toCampus,
          clock: clock,
          lastMove: state.lastMove
        };
      },

      /**
       * 换宿舍：更新 dorm / spawnNode / campus，push dormHistory
       * 如果玩家正站在旧宿舍节点，会跟着搬到新宿舍（出生点与当前位置一起变）；
       * 如果玩家在外面（比如图书馆），当前位置不变，只更新宿舍与出生点。
       * @param {object} state
       * @param {string} newDormId
       * @param {{grade?:number, termIndex?:number, termLabel?:string, reason?:string, reasonLabel?:string}} [opts]
       */
      changeDorm: function (state, newDormId, opts) {
        ensure();
        if (!state) return { ok: false, code: 'no_state', error: '没有玩家状态' };
        if (!dorm) return { ok: false, code: 'no_dorm', error: '宿舍系统未初始化' };
        const o = opts || {};
        const d = dorm.get(newDormId);
        if (!d) return { ok: false, code: 'no_dorm_node', error: '宿舍不存在：' + newDormId };
        if (state.dorm === newDormId) {
          return { ok: false, code: 'same', error: '你已经住在 ' + d.no + '# 了' };
        }

        const oldDormId = state.dorm;
        const oldDorm = dorm.get(oldDormId);
        const wasAtOldDorm = state.nodeId === oldDormId;
        const clock = api.describeClock(state.clock || 0);
        const meta = NLGG.data.dorms.campuses[d.campus] || {};

        const entry = {
          grade: o.grade != null ? o.grade : (state.grade || 1),
          termIndex: o.termIndex != null ? o.termIndex : (state.termIndex || 1),
          termLabel: o.termLabel || state.termLabel || '大一上',
          dormId: d.id,
          dormNo: d.no,
          campus: d.campus,
          campusName: meta.name || d.campus,
          reason: o.reason || 'manual_change',
          reasonLabel: o.reasonLabel || '测试：更换宿舍',
          seed: state.seed || '',
          at: state.clock || 0,
          clockLabel: clock.label
        };

        state.dormHistory = (state.dormHistory || []).concat([entry]);
        state.dorm = d.id;
        state.dormNo = d.no;
        state.dormName = d.name;
        state.spawnNode = d.id;                   // 需求 6：换宿舍后出生点同步更新
        state.campus = d.campus;                  // 与阶段1 输出语义一致：宿舍所在校区
        state.campusName = meta.name || d.campus;
        state.campusColor = meta.color || state.campusColor;
        state.campusSoft = meta.soft || state.campusSoft;
        if (wasAtOldDorm) state.nodeId = d.id;    // 人在宿舍 → 直接搬到新宿舍

        return {
          ok: true,
          from: oldDormId,
          fromNo: oldDorm ? oldDorm.no : null,
          to: d.id,
          dorm: d,
          moved: wasAtOldDorm,
          spawnNode: state.spawnNode,
          nodeId: state.nodeId,
          entry: entry,
          history: state.dormHistory.slice()
        };
      }
    };

    return api;
  })();

  NLGG.systems.move = MoveSystem;
})(window);
