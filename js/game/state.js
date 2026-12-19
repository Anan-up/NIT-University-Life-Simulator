/**
 * 会话状态：玩家档案（game/state.js · 阶段2 新增）
 * ------------------------------------------------------------------
 * 把阶段1 的分配结果（{college, major, gender, dorm, campus, spawnNode, seed, dormHistory}）
 * 升级成「可移动、可换宿舍」的运行时档案，供阶段2 界面和后续阶段共用。
 *
 * 字段约定（重要）：
 *   state.campus     宿舍所在校区（与阶段1 输出语义一致；换宿舍时同步更新）
 *   state.nodeId     玩家「当前所在」的地图节点（移动会改它，可能跨校区）
 *   state.clock      从 0 开始的累计通勤分钟（阶段2 的极简时钟；阶段3 由 TimeSystem 的 448 槽接管）
 *   state.timeIndex  当前时间槽下标（0~447，阶段3）
 *   state.slotMinutes 当前时段内已走掉的分钟（阶段3 显示钟点用，跨时段清零）
 *   state.dormHistory 换宿舍记录，初始 1 条（新生报到），每次换宿舍 push 1 条
 *
 * 对外接口：
 *   create(opts)            调 AssignSystem.assign 并创建档案 → {ok, state, result}
 *   adopt(result)           直接用 assign 结果创建档案
 *   current() / set(state)
 *   node() / nodeName()     当前节点
 *   currentCampus()         当前所在校区（由 nodeId 推导；通道节点为 null）
 *   currentCampusName()     '东南校区' / '校区通道'
 *   dormLabel()             '19#'
 *   clock()                 当前时钟（MoveSystem.describeClock）
 *   moveTo(nodeId)          调 MoveSystem.move（动画结束后调用）
 *   changeDorm(dormId, opts)调 MoveSystem.changeDorm
 *   activityContext()       组装 ActivitySystem 需要的 ctx
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;
  NLGG.game = NLGG.game || {};

  const State = (function () {
    let player = null;

    function campusNameOf(campusId) {
      if (!campusId) return '校区通道';
      const meta = NLGG.data.dorms && NLGG.data.dorms.campuses
        ? NLGG.data.dorms.campuses[campusId] : null;
      return meta ? meta.name : campusId;
    }

    /** 阶段1 assign 结果 → 阶段2 运行档案 */
    function makeRuntime(result) {
      const base = NLGG.data.colleges.baseAttributes || {};
      const attrs = Object.assign({}, base);
      const college = ((NLGG.data.colleges.colleges) || []).find(function (c) {
        return c.id === result.college;
      });
      if (college && college.startBonus) {
        Object.keys(college.startBonus).forEach(function (k) {
          if (typeof attrs[k] === 'number') attrs[k] += college.startBonus[k];
        });
      }
      if (typeof attrs.gpa === 'number') attrs.gpa = Math.round(attrs.gpa * 100) / 100;

      return {
        // —— 阶段1 的 6 个核心字段 + seed + dormHistory ——
        college: result.college,
        major: result.major,
        gender: result.gender,
        dorm: result.dorm,
        campus: result.campus,
        spawnNode: result.spawnNode,
        seed: result.seed,
        dormHistory: (result.dormHistory || []).map(function (h) { return Object.assign({}, h); }),

        // —— 展示用字段 ——
        collegeName: result.collegeName,
        collegeShort: result.collegeShort,
        majorName: result.majorName,
        majorDegree: result.majorDegree,
        majorYears: result.majorYears,
        dormNo: result.dormNo,
        dormName: result.dormName,
        campusName: result.campusName,
        campusColor: result.campusColor,
        campusSoft: result.campusSoft,
        poolMode: result.poolMode,
        poolSource: result.poolSource,

        // —— 运行时字段（阶段2）——
        nodeId: result.spawnNode,      // 玩家当前位置 = 出生点（宿舍节点）
        clock: 0,                      // 累计通勤分钟（阶段3 仅作统计，不再当时钟）
        travelMinutes: 0,              // 累计在路上花掉的时间
        steps: 0,                      // 移动次数
        lastMove: null,

        // —— 阶段3：时间槽 / 属性 / 结算 ——
        timeIndex: 0,                  // 当前时间槽（0~447）
        termIndex: 1,                  // 当前学期 1~8
        termLabel: '大一上',
        grade: 1,                      // 当前年级 1~4
        slotMinutes: 0,                // 当前时段内已用分钟（0~239）
        unlocked: [],                  // 已解锁项（引擎按学期累计）
        attrs: attrs,
        flags: [],
        plan: null,                   // 阶段5：毕业去向（kaoyan / job / civil / startup / undecided / teacher）
        // —— 阶段4：NPC 好感 / 事件追踪 ——
        npcFavor: {},                  // npcId → 好感 0~max（NpcSystem.ensure 补齐初始值）
        npcTalked: {},                 // npcId → 上次聊天所在时间槽下标（聊天冷却）
        firedEvents: {},               // eventId → { count, firstSlot, lastSlot, lastChoice, lastTerm, lastWeek }
        eventHistory: [],              // 事件结果历史（可追踪：时间/选项/属性/好感/flags/文案）
        eventWeek: { key: '', total: 0, random: 0, chain: 0 }, // 本周事件计数（随机事件每周上限）
        pendingEvent: null,            // 手动模式下挂起等待选择的事件
        pendingFinal: false,           // 最后一个槽有挂起事件时，毕业结算延后到选择完成
        dayStats: null,
        weekStats: null,
        termStats: null,
        actionsDone: 0,
        lateCount: 0,
        daysFinished: 0,
        weeksFinished: 0,
        termsFinished: 0,
        log: [],                       // 最近动态（最多保留 80 条）
        recentReports: [],             // 最近的日/周/学期结算报告
        // —— 阶段8：游戏内手机（由 PhoneSystem.ensure 补齐结构：消息 / 未读 / 已解锁 App / 各 App 互动数据）——
        phone: null,
        ended: false,
        ending: null
      };
    }

    return {
      /** 直接采用 AssignSystem.assign 的结果 */
      adopt: function (result) {
        if (!result || !result.ok) return null;
        player = makeRuntime(result);
        return player;
      },

      /** 一步到位：选学院/专业/性别/seed → 分配 → 创建档案 */
      create: function (opts) {
        if (!NLGG.systems.assign) return { ok: false, error: 'AssignSystem 未加载' };
        const r = NLGG.systems.assign.assign(opts || {});
        if (!r.ok) return { ok: false, error: r.error, result: r };
        const state = makeRuntime(r);
        state.challenge = NLGG.systems.challenge?.create(opts?.challengeId) || null;
        player = state;
        return { ok: true, state: state, result: r };
      },

      current: function () { return player; },
      set: function (s) { player = s; return player; },

      node: function () {
        if (!player) return null;
        return NLGG.systems.map.getNode(player.nodeId);
      },

      nodeName: function () {
        const n = this.node();
        return n ? n.name : (player ? player.nodeId : '');
      },

      /** 当前所在校区 id（由 nodeId 推导；校区通道返回 null） */
      currentCampus: function () {
        const n = this.node();
        return n ? (n.campus || null) : null;
      },

      currentCampusName: function () {
        return campusNameOf(this.currentCampus());
      },

      dormLabel: function () {
        if (!player) return '';
        const d = NLGG.systems.dorm.get(player.dorm);
        return d ? d.no + '#' : player.dorm;
      },

      /**
       * 显示用时钟：
       *   阶段3（TimeSystem 已初始化）→ 时间槽 + 时段内分钟，例「周一 08:08 · 上午」
       *   阶段2（map.html 未初始化 TimeSystem）→ 旧的累计分钟时钟
       */
      clock: function () {
        const t = NLGG.systems.time;
        if (t && t.isReady && t.isReady()) {
          return NLGG.systems.move.slotClock(t.now(), player ? player.slotMinutes || 0 : 0);
        }
        return NLGG.systems.move.describeClock(player ? player.clock || 0 : 0);
      },

      /** 移动（调用前 UI 可先用 MoveSystem.travelCost 预览） */
      moveTo: function (nodeId) {
        if (!player) return { ok: false, code: 'no_state', error: '没有玩家档案' };
        return NLGG.systems.move.move(player, nodeId);
      },

      /** 换宿舍（阶段5 事件会复用同一个入口） */
      changeDorm: function (dormId, opts) {
        if (!player) return { ok: false, code: 'no_state', error: '没有玩家档案' };
        return NLGG.systems.move.changeDorm(player, dormId, opts);
      },

      /** 组装 ActivitySystem.evaluate / available 需要的上下文 */
      activityContext: function () {
        if (!player) return null;
        const t = NLGG.systems.time;
        const useSlots = !!(t && t.isReady && t.isReady());
        const slot = useSlots ? t.now() : null;
        const c = useSlots ? null : this.clock();
        return {
          grade: player.grade || 1,
          termIndex: player.termIndex || 1,
          slot: slot ? slot.slot : c.slot,
          nodeId: player.nodeId,
          dormNodeId: player.dorm,
          attrs: player.attrs || {},
          collegeId: player.college,
          flags: player.flags || [],
          unlocked: player.unlocked || []
        };
      }
    };
  })();

  NLGG.game.state = State;
})(window);
