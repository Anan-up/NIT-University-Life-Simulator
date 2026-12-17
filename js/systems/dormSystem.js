/**
 * 系统：宿舍系统（DormSystem）
 * ------------------------------------------------------------------
 * 负责「住哪儿、住得怎么样」：
 *   - 按学院 + 性别 → 分配表 → 楼号池（主池 primary / 兼容池 compat）→ 初始宿舍楼
 *   - 支持随机（seed 可复现）与固定楼号两种分配方式
 *   - 宿舍楼 → 出生点（宿舍 id 即地图节点 id）
 *   - 楼号 → 校区（1#-10# 西北 / 11#-21# 东南 / 22#-25# 东）
 *   - 宿舍楼 → 通勤时间（调 MapSystem 的最短路 + 宿舍修正）
 *   - 宿舍楼 → 早八迟到率
 *   - 宿舍楼 → 室友、活动圈
 *
 * 对外接口：
 *   init(dorms)                             挂配置
 *   get(dormId)                             取单栋楼数据
 *   list({ campus, gender })                筛选楼栋
 *   allocationOf(collegeId)                 取学院的分配行
 *   assign({ collegeId, gender, seed, mode, fixedDormId })  初始宿舍分配
 *   nodeIdOf(dormId)                        宿舍 → 地图出生节点
 *   parseRoomNo(roomNo)                      '11#' / '11' / 11 → 11
 *   campusOfRoomNo(roomNo)                   楼号 → 校区 id
 *   campusOfDorm(dormId)                     宿舍 id → 校区 id
 *   commuteMinutes(dormId, nodeId)           到某节点的通勤分钟（地图最短路 cost + 楼下楼修正）
 *   commuteSummary(dormId)                   到 教学/图书馆/食堂/操场 的最近距离
 *   morningLateRisk(dormId, teachNodeId?)    早八迟到率 0~1（可指定教学楼）
 *   roommates(dormId, seed, count)           生成室友（确定性）
 *   activityCircle(dormId)                   活动圈
 *   moveTargetOf(dormId, grade, collegeId)   大二回迁（2026 表无回迁规则，保留接口）
 *
 * 状态：核心方法已实现（阶段0/1/2 可演示），换宿舍的持久化在阶段5 接入
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const DormSystem = (function () {
    let cfg = null;

    function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

    /** 宿舍节点 id 与宿舍 id 相同（'d1' ↔ 1号公寓），这里留一个函数方便以后改 */
    function nodeIdOf(dormId) { return dormId; }

    /** '11#' / '11' / 11 → 11；解析不出来返回 null */
    function parseRoomNo(v) {
      if (typeof v === 'number' && isFinite(v)) return Math.floor(v);
      const m = String(v == null ? '' : v).match(/\d+/);
      return m ? parseInt(m[0], 10) : null;
    }

    /** 楼号标签：11 → '11#' */
    function roomLabel(no) {
      return no == null ? '' : no + '#';
    }

    const api = {
      init: function (dorms) {
        cfg = dorms;
        return !!dorms;
      },

      get: function (dormId) {
        if (!cfg) return null;
        return cfg.list.find(function (d) { return d.id === dormId; }) || null;
      },

      list: function (filter) {
        if (!cfg) return [];
        const f = filter || {};
        return cfg.list.filter(function (d) {
          if (f.campus && d.campus !== f.campus) return false;
          if (f.gender && d.gender !== f.gender) return false;
          return true;
        });
      },

      allocationOf: function (collegeId) {
        if (!cfg) return null;
        return cfg.allocation.find(function (a) { return a.collegeId === collegeId; }) || null;
      },

      parseRoomNo: parseRoomNo,

      /** 楼号（数字或 '11#' 字符串）→ 校区 id；越界返回 null */
      campusOfRoomNo: function (roomNo) {
        if (!cfg || !cfg.campusRanges) return null;
        const no = parseRoomNo(roomNo);
        if (no == null) return null;
        const hit = cfg.campusRanges.find(function (r) { return no >= r.from && no <= r.to; });
        return hit ? hit.campus : null;
      },

      /** 宿舍 id / 楼号 → 校区 id（先用楼栋自身字段，再用区间表兜底） */
      campusOfDorm: function (dormId) {
        const dorm = this.get(dormId);
        if (dorm) return dorm.campus;
        if (!cfg) return null;
        const no = parseRoomNo(String(dormId == null ? '' : dormId).replace(/^d/i, ''));
        if (no == null) return null;
        const range = (cfg.campusRanges || []).find(function (r) { return no >= r.from && no <= r.to; });
        return range ? range.campus : null;
      },

      /**
       * 初始宿舍分配（阶段1 升级版）
       * 规则：
       *   1. 学院 + 性别 → 分配表对应分组 → 楼号池
       *   2. mode='primary'（默认）只用主表 primary；mode='union' 把 compat 兼容池并入（去重）
       *   3. fixedDormId 指定固定楼栋时，必须落在当前楼号池内，否则报错
       *   4. 否则按 seed 确定性随机：同 seed + 学院 + 性别 → 同一栋楼（读档/复测不变化）
       *
       * @param {{collegeId:string, gender:'男'|'女', seed?:string|number,
       *          mode?:'primary'|'union', fixedDormId?:string}} opts
       * @returns {{ok:boolean, dormId?:string, dorm?:object, campus?:string, campusName?:string,
       *            spawnNode?:string, mode?:string, pool?:string[], primaryPool?:string[],
       *            compatPool?:string[], poolSource?:'random'|'fixed', reason?:string,
       *            ruleNote?:string, error?:string}}
       */
      assign: function (opts) {
        if (!cfg) return { ok: false, error: 'DormSystem 未初始化' };
        const o = opts || {};
        const rule = this.allocationOf(o.collegeId);
        if (!rule) return { ok: false, error: '分配表中没有该学院：' + o.collegeId };

        const gender = o.gender === '女' ? '女' : '男';
        const group = gender === '女' ? rule.female : rule.male;
        if (!group || !group.primary || !group.primary.length) {
          return { ok: false, error: '分配表缺少该性别的楼栋' };
        }

        const mode = o.mode === 'union' ? 'union' : 'primary';
        const primary = group.primary.slice();
        const compat = (group.compat || []).filter(function (id) { return primary.indexOf(id) < 0; });
        const pool = mode === 'union' ? primary.concat(compat) : primary;

        let dormId = null;
        let poolSource = 'random';
        if (o.fixedDormId) {
          if (pool.indexOf(o.fixedDormId) < 0) {
            return {
              ok: false,
              error: '固定宿舍不在当前楼号池内：' + o.fixedDormId + '（可选：' + pool.join(' / ') + '）'
            };
          }
          dormId = o.fixedDormId;
          poolSource = 'fixed';
        } else {
          // 确定性随机：同一学院 + 同一性别 + 同一种子 → 同一栋楼
          const rng = NLGG.util.mulberry32(String(o.seed != null ? o.seed : '0') + '|' + o.collegeId + '|' + gender);
          dormId = pool[Math.floor(rng() * pool.length) % pool.length];
        }

        const dorm = this.get(dormId);
        if (!dorm) return { ok: false, error: '分配表引用了不存在的宿舍：' + dormId };

        const campus = cfg.campuses[dorm.campus];
        const college = ((NLGG.data.colleges && NLGG.data.colleges.colleges) || []).find(function (c) {
          return c.id === o.collegeId;
        });
        const labels = pool.map(function (id) {
          const d = api.get(id);
          return d ? roomLabel(d.no) : id;
        });

        return {
          ok: true,
          dormId: dormId,
          dorm: dorm,
          campus: dorm.campus,
          campusName: campus ? campus.name : dorm.campus,
          spawnNode: nodeIdOf(dormId),
          mode: mode,
          pool: pool.slice(),
          primaryPool: primary,
          compatPool: compat,
          poolSource: poolSource,
          reason: (college ? college.name : o.collegeId) + ' · ' + gender + '生 → ' +
                  (campus ? campus.name : dorm.campus) + ' ' + labels.join(' / ') +
                  (poolSource === 'fixed' ? '（固定）' : '（随机）'),
          ruleNote: rule.note || ''
        };
      },

      nodeIdOf: nodeIdOf,

      /** 通勤分钟数 = 地图最短路时间 + 宿舍自身修正（下楼、绕路、等电梯） */
      commuteMinutes: function (dormId, nodeId) {
        const dorm = this.get(dormId);
        const map = NLGG.systems.map;
        if (!dorm || !map || !map.isReady()) return null;
        const base = map.pathMinutes(nodeIdOf(dormId), nodeId);
        if (base == null) return null;
        return base + (dorm.commuteBias || 0);
      },

      /** 到四类核心地点的最近距离（阶段3 的日程推荐会大量用到） */
      commuteSummary: function (dormId) {
        const dorm = this.get(dormId);
        const map = NLGG.systems.map;
        if (!dorm || !map || !map.isReady()) return null;

        const groups = [
          { key: 'teach', name: '教学楼', types: ['teach'] },
          { key: 'lib', name: '图书馆', types: ['lib'] },
          { key: 'canteen', name: '食堂', types: ['canteen'] },
          { key: 'field', name: '运动场', types: ['field'] }
        ];

        const out = {};
        groups.forEach(function (g) {
          let best = null;
          map.getNodesByTypes(g.types).forEach(function (n) {
            const m = NLGG.systems.dorm.commuteMinutes(dormId, n.id);
            if (m == null) return;
            if (!best || m < best.minutes) best = { nodeId: n.id, name: n.name, minutes: m };
          });
          out[g.key] = best;
        });
        if (out.teach) out.teach.lateRisk = api.morningLateRisk(dormId);
        return out;
      },

      /**
       * 早八迟到率（0~1）
       * 公式（阶段2 按「边 cost」重新标定）：
       *   risk = 0.02 + max(0, 通勤分钟 - 4) × 0.02 + 楼栋修正 morningBias
       *   4 分钟内算「正常起床就能赶上」；之后每多 1 分钟 +2 个百分点；上限 55%
       * @param {string} dormId
       * @param {string} [teachNodeId] 指定教学楼节点；不传则取「最近的教学楼」
       */
      morningLateRisk: function (dormId, teachNodeId) {
        const dorm = this.get(dormId);
        const map = NLGG.systems.map;
        if (!dorm || !map || !map.isReady()) return null;

        let walk = null;
        if (teachNodeId) {
          const target = map.getNode(teachNodeId);
          if (!target || target.type !== 'teach') return null;
          walk = this.commuteMinutes(dormId, teachNodeId);
        } else {
          map.getNodesByTypes(['teach']).forEach(function (n) {
            const m = NLGG.systems.dorm.commuteMinutes(dormId, n.id);
            if (m == null) return;
            if (walk == null || m < walk) walk = m;
          });
        }
        if (walk == null) return null;

        const risk = 0.02 + Math.max(0, walk - 4) * 0.02 + (dorm.morningBias || 0);
        return Math.round(clamp(risk, 0.02, 0.55) * 1000) / 1000;
      },

      /**
       * 室友生成（确定性）：第一位一定是本楼性格倾向，其余按性格权重抽
       * @returns {Array<{name:string, gender:string, profileId:string, profileName:string, desc:string, bonus:object}>}
       */
      roommates: function (dormId, seed, count) {
        const dorm = this.get(dormId);
        if (!dorm || !cfg) return [];
        const n = Math.max(0, (count == null ? 3 : count));
        const rng = NLGG.util.mulberry32((seed != null ? seed : 0) + '|room|' + dormId);

        // 姓名池洗牌
        const pool = (cfg.roommateNames[dorm.gender] || []).slice();
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
        }

        // 性格权重表
        const profiles = cfg.roommateProfiles;
        const ids = Object.keys(profiles);

        const out = [];
        const used = {};
        for (let i = 0; i < n; i++) {
          let pid;
          if (i === 0 && profiles[dorm.profile]) {
            pid = dorm.profile;
          } else {
            const weighted = ids.map(function (id) {
              return { id: id, weight: profiles[id].weight || 1 };
            });
            pid = NLGG.util.pickWeighted(weighted, rng).id;
          }
          const p = profiles[pid];
          let name = pool[i % pool.length] || ('室友' + (i + 1));
          while (used[name] && out.length < pool.length) {
            name = pool[Math.floor(rng() * pool.length)];
          }
          used[name] = true;
          out.push({
            name: name, gender: dorm.gender,
            profileId: pid, profileName: p.name, desc: p.desc, bonus: Object.assign({}, p.bonus)
          });
        }
        return out;
      },

      activityCircle: function (dormId) {
        const dorm = this.get(dormId);
        if (!dorm || !cfg) return null;
        const c = cfg.circles[dorm.circle];
        return c ? Object.assign({ id: dorm.circle }, c) : null;
      },

      /**
       * 大二回迁：2026 级主表没有回迁规则，正常情况下恒返回 null。
       * 保留接口给后续事件（阶段5）与旧调试台使用。
       * @param {string} dormId    当前宿舍
       * @param {number} grade     目标年级（>=2 才回迁）
       * @param {string} [collegeId] 玩家学院，传入后优先按学院匹配
       * @returns {string|null} 新宿舍 id
       */
      moveTargetOf: function (dormId, grade, collegeId) {
        const dorm = this.get(dormId);
        if (!dorm || !cfg) return null;
        if (grade != null && grade < 2) return null;
        const rules = cfg.allocation.filter(function (a) {
          if (collegeId && a.collegeId !== collegeId) return false;
          if (!a.moveAtGrade2) return false;
          const list = dorm.gender === '女' ? a.moveAtGrade2.female : a.moveAtGrade2.male;
          return !!list && list.indexOf(dormId) >= 0;
        });
        const rule = rules[0];
        if (!rule) return null;
        const list = (dorm.gender === '女' ? rule.moveAtGrade2.female : rule.moveAtGrade2.male) || [];
        return list.length ? list[0] : null;
      }
    };

    return api;
  })();

  NLGG.systems.dorm = DormSystem;
})(window);
