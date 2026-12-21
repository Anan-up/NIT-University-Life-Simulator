/**
 * NIT 四年：大学生活模拟器 —— 命名空间与工具函数
 * ------------------------------------------------------------------
 * 为什么不用 ES Module？
 *   本作要求「双击 index.html 即可运行」。浏览器在 file:// 协议下
 *   会拦截 <script type="module"> 的跨文件加载（CORS），
 *   因此全部采用经典脚本 + 单一全局命名空间 NLGG。
 *   加载顺序由 index.html 里的 <script> 顺序保证：
 *     1) core/ns.js
 *     2) config/*.js（纯数据，挂到 NLGG.data.*）
 *     3) systems/*.js（逻辑，挂到 NLGG.systems.*）
 *     4) dev/*.js（阶段0 的自检与调试台）
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG || (global.NLGG = {});

  NLGG.data = NLGG.data || {};
  NLGG.systems = NLGG.systems || {};

  // 构建信息：阶段 0 只暴露版本号与加载清单，方便控制台排查
  NLGG.meta = {
    name: 'NIT 四年：大学生活模拟器',
    version: '0.40.0',
    phase: 'UI',
    builtAt: '2026-12-21',
    loaded: []   // 每个配置文件加载后会 push 自己的名字
  };

  // 所有网页共用外观偏好。离线自检也会加载这个文件，允许无 DOM 环境。
  if (global.document?.documentElement) {
    const root = global.document.documentElement;
    const key = 'nit_cursor_v1';
    const apply = value => { root.dataset.cursorTheme = value === 'naiwa' ? 'naiwa' : 'w11'; };
    function restoreCursor() {
      try { apply(global.localStorage.getItem(key)); }
      catch { if (!root.dataset.cursorTheme) apply('w11'); }
    }
    restoreCursor();
    global.addEventListener('pageshow', e => { if (e.persisted) restoreCursor(); });
    global.addEventListener('storage', e => {
      if (e.key === key || e.key === null) restoreCursor();
    });
    NLGG.cursors = {
      get theme() { return root.dataset.cursorTheme; },
      select(value) {
        apply(value);
        try { global.localStorage.setItem(key, this.theme); return true; }
        catch { return false; }
      }
    };
  }

  const util = {
    // 旧档中的通知、成就快照和报告只在展示时统一用名，不回写存档。
    displayText(value) {
      return String(value ?? '').replace(/\u5357\u9633\u7406\u5de5(?:\u5b66\u9662)?|\u5357\u7406\u5de5?|\u5357\u5de5(?:\u9662)?|\bNYIST\b|Nanyang\s+Institute\s+of\s+Technology/gi,'NIT');
    },
    // 只在主动点击生成时取随机字节。游戏内各序列仍由固定种子派生。
    newSeed() {
      const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const bytes=global.crypto.getRandomValues(new Uint8Array(4));
      return 'NIT-2026-'+Array.from(bytes,b=>alphabet[b%32]).join('');
    },
    /** 限制数值到 [min, max] */
    clamp(v, min, max) {
      return Math.min(max, Math.max(min, v));
    },

    /** 保留一位小数 */
    round1(v) {
      return Math.round(v * 10) / 10;
    },

    /** 字符串 → 32 位整数哈希，用于「同一种子必得同一结果」的确定性抽取 */
    hashString(str) {
      let h = 2166136261;
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return h >>> 0;
    },

    /** 可复现随机数发生器（mulberry32）：存档读回后随机结果保持一致 */
    mulberry32(seed) {
      let a = (typeof seed === 'number' ? seed : util.hashString(String(seed))) >>> 0;
      return function () {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },

    /** 从数组里取一个元素（rng 可传入，保证可复现） */
    pick(arr, rng) {
      if (!arr || !arr.length) return null;
      const r = typeof rng === 'function' ? rng() : Math.random();
      return arr[Math.floor(r * arr.length) % arr.length];
    },

    /** 按权重抽取：items = [{ weight: 1, ... }] */
    pickWeighted(items, rng) {
      if (!items || !items.length) return null;
      const total = items.reduce((s, it) => s + (it.weight || 1), 0);
      let r = (typeof rng === 'function' ? rng() : Math.random()) * total;
      for (const it of items) {
        r -= (it.weight || 1);
        if (r <= 0) return it;
      }
      return items[items.length - 1];
    },

    /** 分钟数 → 「12 分钟」/「1 小时 5 分」 */
    formatMinutes(min) {
      if (min < 60) return min + ' 分钟';
      const h = Math.floor(min / 60);
      const m = min % 60;
      return m === 0 ? h + ' 小时' : h + ' 小时 ' + m + ' 分';
    },

    /** 深拷贝（配置只读，用于防止调试台误改数据源） */
    deepClone(obj) {
      return JSON.parse(JSON.stringify(obj));
    },

    /** 数值安全加法，自动 clamp，供属性结算使用（阶段3 会用到） */
    addClamped(base, delta, min, max) {
      return util.clamp(base + delta, min, max);
    }
  };

  NLGG.util = util;

  // 属性白名单：所有配置里的 effects 只能使用这些键，校验器会检查
  NLGG.ATTR_KEYS = [
    'gpa', 'energy', 'mood', 'money', 'social', 'fitness',
    // 扩展项（阶段3 起结算；阶段5 去向系统继续使用）
    'cert', 'internship', 'kaoyan', 'job', 'civil', 'startup', 'teacher', 'thesis'
  ];

  // 属性中文名：结算报告 / 界面 / 测试统一从这里取，避免各处写错
  NLGG.ATTR_LABELS = {
    gpa: '绩点', energy: '精力', mood: '心情', money: '金钱', social: '社交', fitness: '体质',
    cert: '证书', internship: '实习', kaoyan: '考研', job: '就业', civil: '考公', startup: '创业', teacher: '教资', thesis: '毕设'
  };
})(window);
