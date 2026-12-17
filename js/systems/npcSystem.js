/**
 * 系统：NPC 系统（NpcSystem · 阶段4 新增）
 * ------------------------------------------------------------------
 * 只做「人」的事：谁在哪儿出现、好感多少、处于哪一档、聊了什么。
 * 不碰时间推进、不碰事件抽取、不碰 DOM。
 *
 * 核心规则：
 *   1) 好感度存在 state.npcFavor[npcId]，初始值取 npcs.favor.initial，范围 0~max
 *   2) 好感分档：low < mid(40) <= mid < high(75) <= high，决定 dialogue 三档台词
 *   3) 在场判定：unlockGrade <= 当前年级，且 schedule 的 days/slot/nodeId 与当前上下文匹配
 *      - nodeId 为 '@dorm' 时解析为玩家当前宿舍（state.dorm），所以室友永远能在宿舍遇到
 *   4) 聊天互动：每次 +talkFavor 好感、+talkMood 心情；同一 NPC 两次聊天至少间隔
 *      interaction.talkCooldownSlots 个时间槽，防止原地反复刷好感
 *
 * 对外接口（NLGG.systems.npc）：
 *   init(npcs)                    注入配置
 *   list() / get(id)
 *   ensure(state)                 初始化 state.npcFavor / state.npcTalked（幂等）
 *   favorOf(state, npcId)         当前好感
 *   tierOf(favor)                 'low' | 'mid' | 'high'
 *   tierName(tier)                '陌生' | '熟络' | '铁杆'
 *   maxFavor(npc) / minFavor()
 *   addFavor(state, npcId, delta) → { id, name, delta, before, after, tierBefore, tierAfter, tierChanged }
 *   addFavorMap(state, map)       → 数组（事件选项的 favor 批量结算）
 *   isPresent(npc, state, ctx)    某个 NPC 此刻是否在玩家所在地点
 *   presentAt(state, ctx)         → [{ npc, favor, tier, tierName, line, canTalk, talkReason }]
 *   talk(state, npcId, ctx)       → { ok, npc, line, favor, delta, tier, tierChanged, moodDelta }
 *   all(state, ctx)               → 全部 NPC 的好感 / 是否在场（人物志用）
 *   summary(state)                → { total, permanent, met, high, mid }
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const NpcSystem = (function () {
    let cfg = null;

    function interaction() {
      return (cfg && cfg.interaction) || { talkFavor: 2, talkMood: 1, talkCooldownSlots: 3 };
    }

    function tierCfg() {
      return (cfg && cfg.favorTiers) || { low: 0, mid: 40, high: 75 };
    }

    function maxFavorOf(npc) {
      return (npc && npc.favor && typeof npc.favor.max === 'number') ? npc.favor.max : 100;
    }

    const api = {
      init: function (npcs) {
        cfg = npcs || null;
        return !!cfg;
      },

      list: function () { return cfg && cfg.list ? cfg.list.slice() : []; },

      get: function (id) {
        if (!cfg || !cfg.list) return null;
        return cfg.list.find(function (n) { return n.id === id; }) || null;
      },

      /** 初始化运行档案里的好感表与聊天记录（重复调用安全） */
      ensure: function (state) {
        if (!state) return null;
        if (!state.npcFavor || typeof state.npcFavor !== 'object') state.npcFavor = {};
        if (!state.npcTalked || typeof state.npcTalked !== 'object') state.npcTalked = {};
        this.list().forEach(function (npc) {
          if (typeof state.npcFavor[npc.id] !== 'number') {
            state.npcFavor[npc.id] = npc.favor && typeof npc.favor.initial === 'number' ? npc.favor.initial : 0;
          }
        });
        return state.npcFavor;
      },

      favorOf: function (state, npcId) {
        this.ensure(state);
        return (state && state.npcFavor && state.npcFavor[npcId]) || 0;
      },

      maxFavor: maxFavorOf,
      minFavor: function () { return 0; },

      tierOf: function (favor) {
        const t = tierCfg();
        const v = typeof favor === 'number' ? favor : 0;
        if (v >= t.high) return 'high';
        if (v >= t.mid) return 'mid';
        return 'low';
      },

      tierName: function (tier) {
        return { low: '陌生', mid: '熟络', high: '铁杆' }[tier] || '陌生';
      },

      /** 增减好感：自动 clamp 到 0~max，返回变化详情（事件历史与日志都用这个结构） */
      addFavor: function (state, npcId, delta) {
        const npc = this.get(npcId);
        if (!state || !npc || !delta) return null;
        this.ensure(state);
        const before = state.npcFavor[npcId] || 0;
        const after = Math.max(0, Math.min(maxFavorOf(npc), before + delta));
        const tierBefore = this.tierOf(before);
        const tierAfter = this.tierOf(after);
        state.npcFavor[npcId] = after;
        return {
          id: npcId,
          name: npc.name,
          role: npc.role,
          delta: Math.round((after - before) * 10) / 10,
          requested: delta,
          before: before,
          after: after,
          tierBefore: tierBefore,
          tierAfter: tierAfter,
          tierChanged: tierBefore !== tierAfter
        };
      },

      addFavorMap: function (state, map) {
        const out = [];
        if (!map) return out;
        const self = this;
        Object.keys(map).forEach(function (id) {
          const r = self.addFavor(state, id, map[id]);
          if (r) out.push(r);
        });
        return out;
      },

      /** 时间表里的地点：'@dorm' 解析为玩家当前宿舍 */
      scheduleNode: function (nodeId, state) {
        if (nodeId === '@dorm') return state ? state.dorm : null;
        return nodeId;
      },

      dayMatches: function (days, ctx) {
        if (!days || days === 'any') return true;
        const isWeekend = ctx && (ctx.slot === 'weekend' || ctx.kind === 'weekend');
        if (days === 'weekend') return !!isWeekend;
        if (days === 'weekday') return !isWeekend;
        return true;
      },

      /** 某个 NPC 此刻是否出现在玩家所在地点 */
      isPresent: function (npc, state, ctx) {
        if (!npc || !ctx) return false;
        if (npc.unlockGrade && (ctx.grade || 1) < npc.unlockGrade) return false;
        const list = npc.schedule || [];
        const self = this;
        return list.some(function (s) {
          if (!self.dayMatches(s.days, ctx)) return false;
          if (s.slot && s.slot !== 'any' && s.slot !== ctx.slot) return false;
          return self.scheduleNode(s.nodeId, state) === ctx.nodeId;
        });
      },

      /** 按好感档位挑一句台词（同种子可复现） */
      lineFor: function (npc, state, favor, ctx) {
        if (!npc || !npc.dialogue) return '……';
        const tier = this.tierOf(favor);
        const arr = npc.dialogue[tier] || npc.dialogue.low || ['……'];
        const pos = ctx && ctx.position != null ? ctx.position : 0;
        const seed = String((state && state.seed) || 'seed') + '|npc|' + npc.id + '|' + pos + '|' + Math.floor(favor || 0);
        const rng = NLGG.util.mulberry32(seed);
        return arr[Math.floor(rng() * arr.length) % arr.length];
      },

      /** 当前地点能遇到的 NPC 列表（界面右栏人物卡直接使用） */
      presentAt: function (state, ctx) {
        if (!state || !ctx) return [];
        this.ensure(state);
        const self = this;
        const inter = interaction();
        const cd = inter.talkCooldownSlots == null ? 3 : inter.talkCooldownSlots;
        const pos = ctx.position != null ? ctx.position : (state.timeIndex || 0);
        return this.list().filter(function (npc) {
          return self.isPresent(npc, state, ctx);
        }).map(function (npc) {
          const favor = state.npcFavor[npc.id] || 0;
          const tier = self.tierOf(favor);
          const last = state.npcTalked[npc.id];
          const gap = last == null ? null : pos - last;
          const ready = gap == null || gap >= cd;
          return {
            npc: npc,
            favor: favor,
            tier: tier,
            tierName: self.tierName(tier),
            line: self.lineFor(npc, state, favor, ctx),
            canTalk: ready,
            talkReason: ready ? '' : ('刚聊过，' + Math.max(0, cd - gap) + ' 个时段后再来'),
            lastTalk: last == null ? null : last
          };
        });
      },

      /**
       * 和当前地点的 NPC 聊两句：+好感 + 少量心情（心情由引擎落账）
       * 同一 NPC 在冷却时间内返回 { ok:false, reason }
       */
      talk: function (state, npcId, ctx) {
        const npc = this.get(npcId);
        if (!state || !npc) return { ok: false, reason: 'NPC 不存在：' + npcId };
        if (!ctx) return { ok: false, reason: '缺少当前上下文' };
        if (!this.isPresent(npc, state, ctx)) return { ok: false, reason: '对方现在不在这里' };
        this.ensure(state);

        const inter = interaction();
        const cd = inter.talkCooldownSlots == null ? 3 : inter.talkCooldownSlots;
        const pos = ctx.position != null ? ctx.position : (state.timeIndex || 0);
        const last = state.npcTalked[npcId];
        if (last != null && pos - last < cd) {
          return {
            ok: false,
            reason: '刚聊过，' + Math.max(0, cd - (pos - last)) + ' 个时段后再来',
            cooldownLeft: Math.max(0, cd - (pos - last))
          };
        }

        const gain = typeof inter.talkFavor === 'number' ? inter.talkFavor : 2;
        const favor = this.addFavor(state, npcId, gain);
        state.npcTalked[npcId] = pos;
        const line = this.lineFor(npc, state, favor.after, ctx);
        return {
          ok: true,
          npc: npc,
          line: line,
          favor: favor,
          delta: favor.delta,
          favorBefore: favor.before,
          favorAfter: favor.after,
          tier: favor.tierAfter,
          tierBefore: favor.tierBefore,
          tierChanged: favor.tierChanged,
          moodDelta: typeof inter.talkMood === 'number' ? inter.talkMood : 0
        };
      },

      /** 人物志：全部 NPC 的好感与是否在场 */
      all: function (state, ctx) {
        this.ensure(state);
        const self = this;
        return this.list().map(function (npc) {
          const favor = state.npcFavor[npc.id] || 0;
          const tier = self.tierOf(favor);
          return {
            npc: npc,
            favor: favor,
            tier: tier,
            tierName: self.tierName(tier),
            present: ctx ? self.isPresent(npc, state, ctx) : false,
            line: self.lineFor(npc, state, favor, ctx)
          };
        });
      },

      summary: function (state) {
        this.ensure(state);
        const self = this;
        let permanent = 0, met = 0, high = 0, mid = 0;
        this.list().forEach(function (npc) {
          if (npc.permanent) permanent++;
          const f = state.npcFavor[npc.id] || 0;
          const tier = self.tierOf(f);
          if (f > (npc.favor ? npc.favor.initial : 0)) met++;
          if (tier === 'high') high++;
          if (tier === 'mid') mid++;
        });
        return { total: this.list().length, permanent: permanent, met: met, high: high, mid: mid };
      }
    };

    return api;
  })();

  NLGG.systems.npc = NpcSystem;
})(window);
