/**
 * 系统：存档系统（SaveSystem）
 * ------------------------------------------------------------------
 * 只做「把一个 state 对象安全地放进 localStorage 再拿出来」，
 * 不关心 state 里有什么（角色、时间、事件标记都由上层组装）。
 * 这样阶段1 定义好 Character 之后，SaveSystem 不需要改。
 *
 * 存档结构（key = 前缀 + slotId）：
 *   { version, savedAt, meta, state }
 *   version 用于后续迁移，meta 用于存档列表展示（学院、宿舍、进度等）
 *
 * 对外接口：
 *   init({ prefix, version })
 *   available()                      localStorage 是否可用（隐私模式/被禁用会返回 false）
 *   save(slotId, state, meta)        → { ok, key, bytes, savedAt } | { ok:false, error }
 *   load(slotId)                     → { ok, state, meta, savedAt } | { ok:false, error }
 *   remove(slotId) / has(slotId)
 *   list()                           → 按时间倒序的存档摘要数组
 *   latest()                         → 最近一次存档
 *   exportText(state) / importText(text)   导出/导入 JSON 文本（手动备份用）
 *   migrate(record)                  版本迁移（当前 v1 直通）
 *
 * 状态：阶段5 正式启用（localStorage 存档/读档/重开；v2 起迁移 plan 字段）
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const SaveSystem = (function () {
    let prefix = 'nlgg_v2_slot_';
    let version = 2;
    let memoryFallback = {};      // localStorage 不可用时的内存兜底（关掉页面即失效）

    function storage() {
      try {
        const s = global.localStorage;
        const k = '__nlgg_probe__';
        s.setItem(k, '1');
        s.removeItem(k);
        return s;
      } catch (e) {
        return null;
      }
    }

    function keyOf(slotId) { return prefix + slotId; }

    function readRaw(key) {
      const s = storage();
      if (s) return s.getItem(key);
      return Object.prototype.hasOwnProperty.call(memoryFallback, key) ? memoryFallback[key] : null;
    }

    function writeRaw(key, value) {
      const s = storage();
      if (s) { s.setItem(key, value); return true; }
      memoryFallback[key] = value;
      return false;
    }

    function removeRaw(key) {
      const s = storage();
      if (s) { s.removeItem(key); return; }
      delete memoryFallback[key];
    }

    function allKeys() {
      const s = storage();
      if (s) {
        const out = [];
        for (let i = 0; i < s.length; i++) {
          const k = s.key(i);
          if (k && k.indexOf(prefix) === 0) out.push(k);
        }
        return out;
      }
      return Object.keys(memoryFallback).filter(function (k) { return k.indexOf(prefix) === 0; });
    }

    const api = {
      init: function (options) {
        const o = options || {};
        if (o.prefix) prefix = o.prefix;
        if (o.version) version = o.version;
        return true;
      },

      available: function () { return !!storage(); },

      getPrefix: function () { return prefix; },

      save: function (slotId, state, meta) {
        try {
          const record = {
            version: version,
            savedAt: new Date().toISOString(),
            meta: meta || {},
            state: state
          };
          const text = JSON.stringify(record);
          const persisted = writeRaw(keyOf(slotId), text);
          return { ok: true, key: keyOf(slotId), bytes: text.length, savedAt: record.savedAt, persisted: persisted };
        } catch (e) {
          return { ok: false, error: '存档失败：' + (e && e.message ? e.message : e) };
        }
      },

      load: function (slotId) {
        try {
          const raw = readRaw(keyOf(slotId));
          if (!raw) return { ok: false, error: '没有找到存档：' + slotId };
          const parsed = JSON.parse(raw);
          const migrated = api.migrate(parsed);
          if (!migrated.state || typeof migrated.state !== 'object') return { ok: false, error: '存档损坏（缺少 state）' };
          return { ok: true, state: migrated.state, meta: migrated.meta || {}, savedAt: migrated.savedAt, version: migrated.version };
        } catch (e) {
          return { ok: false, error: '读档失败：' + (e && e.message ? e.message : e) };
        }
      },

      remove: function (slotId) {
        removeRaw(keyOf(slotId));
        return true;
      },

      has: function (slotId) { return readRaw(keyOf(slotId)) != null; },

      list: function () {
        const out = [];
        allKeys().forEach(function (k) {
          try {
            const parsed = JSON.parse(readRaw(k));
            out.push({
              slotId: k.slice(prefix.length),
              key: k,
              version: parsed.version,
              savedAt: parsed.savedAt,
              meta: parsed.meta || {},
              bytes: (readRaw(k) || '').length
            });
          } catch (e) { /* 损坏的存档跳过，不影响列表 */ }
        });
        out.sort(function (a, b) { return String(b.savedAt).localeCompare(String(a.savedAt)); });
        return out;
      },

      latest: function () {
        const l = this.list();
        return l.length ? this.load(l[0].slotId) : { ok: false, error: '暂无存档' };
      },

      /** 导出为可复制的 JSON 文本（手动备份） */
      exportText: function (state, meta) {
        return JSON.stringify({ version: version, exportedAt: new Date().toISOString(), meta: meta || {}, state: state }, null, 2);
      },

      /** 导入 JSON 文本：校验版本与内容后再返回 state */
      importText: function (text) {
        try {
          const parsed = JSON.parse(text);
          if (!parsed || typeof parsed !== 'object' || !parsed.state) {
            return { ok: false, error: '文本不是有效的存档（缺少 state）' };
          }
          const migrated = api.migrate(parsed);
          return { ok: true, state: migrated.state, meta: migrated.meta || {} };
        } catch (e) {
          return { ok: false, error: '解析失败：' + (e && e.message ? e.message : e) };
        }
      },

      /**
       * 版本迁移：以后加字段就在这里按 oldVersion 补默认值
       *   v1 → v2（阶段5）：补 state.plan（毕业去向），从 flags 里的 plan_* 反推；
       *                      其余缺失字段（startup 属性 / 事件与 NPC 追踪）由引擎 ensureStats 补齐
       */
      migrate: function (record) {
        const r = Object.assign({ version: 1, meta: {}, state: null }, record || {});
        if (r.version < 2) {
          if (r.state && typeof r.state === 'object') {
            if (r.state.plan === undefined) {
              const plans = (global.NLGG && NLGG.data && NLGG.data.timeline && NLGG.data.timeline.plans) || [];
              const flags = Array.isArray(r.state.flags) ? r.state.flags : [];
              let plan = null;
              for (let i = 0; i < plans.length; i++) {
                if (flags.indexOf(plans[i].flag) >= 0) { plan = plans[i].id; break; }
              }
              r.state.plan = plan;
            }
            if (!Array.isArray(r.state.flags)) r.state.flags = [];
          }
          r.version = 2;
        }
        return r;
      }
    };

    return api;
  })();

  NLGG.systems.save = SaveSystem;
})(window);
