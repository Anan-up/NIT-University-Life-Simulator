/**
 * 开发工具：数据校验器（validator.js）
 * ------------------------------------------------------------------
 * 阶段0 的「质量闸门」：不渲染任何 UI，只检查 7 个配置文件之间的引用是否自洽。
 * 每次改配置后点一下「重新自检」，比在游戏里踩空指针快得多。
 *
 * 用法：
 *   const report = NLGG.dev.validator.run();
 *   report.ok        // 有没有 error
 *   report.errors    // 必须修
 *   report.warnings  // 建议修
 *   report.summary   // 各项数量统计
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const validator = {
    run: function () {
      const errors = [];
      const warnings = [];
      const summary = {};

      const D = NLGG.data;
      const ATTRS = NLGG.ATTR_KEYS;
      const need = ['colleges', 'dorms', 'mapData', 'activities', 'events', 'npcs', 'timeline'];
      need.forEach(function (k) {
        if (!D[k]) errors.push('缺少配置：' + k);
      });
      if (errors.length) return { ok: false, errors: errors, warnings: warnings, summary: summary };

      const C = D.colleges, DR = D.dorms, M = D.mapData, A = D.activities, E = D.events, N = D.npcs, T = D.timeline;

      // 所有学期 unlock 的并集（活动 require.unlock 的合法值域）
      const allUnlocks = {};
      (T.terms || []).forEach(function (term) {
        (term.unlock || []).forEach(function (k) { allUnlocks[k] = true; });
      });

      // ————— 1. 学院与专业 —————
      const collegeIds = {};
      C.colleges.forEach(function (c) {
        if (collegeIds[c.id]) errors.push('学院 id 重复：' + c.id);
        collegeIds[c.id] = c;
        if (!C.majors.some(m => m.collegeId === c.id && !m.legacyOnly)) errors.push('学院「' + c.name + '」没有可供新生选择的专业');
      });
      const majorIds = {};
      const codes = new Set();
      C.majors.forEach(function (m) {
        if (majorIds[m.id]) errors.push('专业 id 重复：' + m.id);
        majorIds[m.id] = m;
        if (!m.legacyOnly) {
          if (!/^\d{6}[A-Z]*$/.test(m.code) || codes.has(m.code)) errors.push('专业代码缺失或重复：' + m.name);
          codes.add(m.code);
        }
        if (m.previousCollegeId && !collegeIds[m.previousCollegeId]) errors.push('历史存档学院不存在：' + m.name);
        if (m.legacyCollegeId && !collegeIds[m.legacyCollegeId]) errors.push('旧版学院不存在：' + m.name);
        if (!collegeIds[m.collegeId]?.majorIds.includes(m.id)) errors.push('学院未列出专业：' + m.name);
        if (!collegeIds[m.collegeId]) errors.push('专业「' + m.name + '」引用了不存在的学院：' + m.collegeId);
        if (m.durationYears !== 4) warnings.push('专业「' + m.name + '」是 ' + m.durationYears + ' 年制，主线仍按 4 年 8 学期结算');
      });
      C.colleges.forEach(function (c) {
        (c.majorIds || []).forEach(function (id) {
          if (!majorIds[id]) errors.push('学院「' + c.name + '」的 majorIds 引用了不存在的专业：' + id);
          else if (majorIds[id].collegeId !== c.id && majorIds[id].legacyCollegeId !== c.id) errors.push('专业「' + id + '」的 collegeId 与所属学院不一致');
        });
      });
      summary.colleges = C.colleges.length;
      summary.majors = C.majors.length;
      summary.undergraduate = codes.size;

      // 阶段3：属性基线 / 上下限必须覆盖 NLGG.ATTR_KEYS 的全部键
      ATTRS.forEach(function (k) {
        if (!C.attributeBounds || !C.attributeBounds[k]) errors.push('colleges.attributeBounds 缺少属性：' + k);
        if (!C.baseAttributes || typeof C.baseAttributes[k] !== 'number') errors.push('colleges.baseAttributes 缺少属性：' + k);
      });
      Object.keys(C.baseAttributes || {}).forEach(function (k) {
        if (ATTRS.indexOf(k) < 0) errors.push('baseAttributes 含未知属性：' + k);
        const b = (C.attributeBounds || {})[k];
        if (b && (C.baseAttributes[k] < b.min || C.baseAttributes[k] > b.max)) {
          errors.push('baseAttributes.' + k + ' 超出上下限');
        }
      });

      // ————— 2. 宿舍 —————
      summary.dorms = DR.list.length;
      if (DR.list.length !== 25) errors.push('宿舍楼应为 25 栋（1#-25#），当前 ' + DR.list.length + ' 栋');
      const dormIndex = {};
      const campusCount = { nw: 0, se: 0, e: 0 };
      DR.list.forEach(function (d) {
        if (dormIndex[d.id]) errors.push('宿舍 id 重复：' + d.id);
        dormIndex[d.id] = d;
        campusCount[d.campus] = (campusCount[d.campus] || 0) + 1;
        if (['男', '女'].indexOf(d.gender) < 0) errors.push('宿舍 ' + d.id + ' 的 gender 非法：' + d.gender);
        if ([4, 6].indexOf(d.capacity) < 0) errors.push('宿舍 ' + d.id + ' 的 capacity 只能是 4 或 6');
        if (!DR.circles[d.circle]) errors.push('宿舍 ' + d.id + ' 引用了不存在的活动圈：' + d.circle);
        if (!DR.roommateProfiles[d.profile]) errors.push('宿舍 ' + d.id + ' 引用了不存在的室友性格：' + d.profile);
        if (DR.campuses[d.campus] && d.id !== 'd' + d.no) errors.push('宿舍 ' + d.id + ' 与楼号 ' + d.no + ' 不匹配');
      });
      if (campusCount.nw !== 10) errors.push('西北校区应为 1#-10# 共 10 栋，当前 ' + campusCount.nw);
      if (campusCount.se !== 11) errors.push('东南校区应为 11#-21# 共 11 栋，当前 ' + campusCount.se);
      if (campusCount.e !== 4) errors.push('东校区应为 22#-25# 共 4 栋，当前 ' + campusCount.e);

      // 楼号 → 校区区间：必须覆盖 1#-25#，不重不漏，并与每栋楼的 campus 字段一致
      if (!DR.campusRanges || !DR.campusRanges.length) {
        errors.push('dorms.campusRanges 缺失（楼号 → 校区映射）');
      } else {
        const covered = {};
        DR.campusRanges.forEach(function (r) {
          if (!DR.campuses[r.campus]) errors.push('campusRanges 引用了不存在的校区：' + r.campus);
          for (let n = r.from; n <= r.to; n++) {
            if (covered[n]) errors.push('campusRanges 楼号重叠：' + n + '#');
            covered[n] = r.campus;
          }
        });
        DR.list.forEach(function (d) {
          if (covered[d.no] !== d.campus) {
            errors.push('宿舍 ' + d.id + ' 的 campus=' + d.campus + ' 与楼号区间映射=' + covered[d.no] + ' 不一致');
          }
        });
        if (Object.keys(covered).length !== 25) errors.push('campusRanges 应覆盖 1#-25# 共 25 个楼号');
      }

      // 分配表：每个学院都要有；primary 为主表楼号池，compat 为辅表兼容池
      const allocByCollege = {};
      const usedDorm = {};
      let compatPairs = 0;
      DR.allocation.forEach(function (a) {
        if (!collegeIds[a.collegeId]) errors.push('宿舍分配表引用了不存在的学院：' + a.collegeId);
        if (allocByCollege[a.collegeId]) errors.push('宿舍分配表学院重复：' + a.collegeId);
        allocByCollege[a.collegeId] = a;

        ['male', 'female'].forEach(function (g) {
          const grp = a[g];
          const expect = g === 'male' ? '男' : '女';
          if (!grp || !grp.primary || !grp.primary.length) {
            errors.push('分配表 ' + a.collegeId + '.' + g + ' 缺少 primary 楼号池');
            return;
          }

          function checkDorm(id, tag) {
            const dorm = dormIndex[id];
            if (!dorm) { errors.push('分配表 ' + a.collegeId + '.' + g + '.' + tag + ' 引用了不存在的宿舍：' + id); return; }
            usedDorm[id] = true;
            if (dorm.gender !== expect) {
              errors.push('分配表性别冲突：' + a.collegeId + '.' + g + '.' + tag + ' → ' + id + '（' + dorm.gender + ' 生楼）');
            }
          }

          grp.primary.forEach(function (id) { checkDorm(id, 'primary'); });
          (grp.compat || []).forEach(function (id) {
            if (grp.primary.indexOf(id) >= 0) errors.push('分配表 ' + a.collegeId + '.' + g + ' 的 compat 与 primary 重复：' + id);
            checkDorm(id, 'compat');
          });

          // 兼容池不能引入主池没有的校区（否则 union 模式会改变「可能落在哪些校区」）
          // 注意：主池本身可能跨校区（如土木男生 1# 西北 / 21# 东南），这里按校区集合比较
          if ((grp.compat || []).length) {
            const primaryCampuses = {};
            grp.primary.forEach(function (id) {
              if (dormIndex[id]) primaryCampuses[dormIndex[id].campus] = true;
            });
            grp.compat.forEach(function (id) {
              const d = dormIndex[id];
              if (d && !primaryCampuses[d.campus]) {
                warnings.push('兼容池引入了主池之外的校区：' + a.collegeId + '.' + g + ' → ' + id);
              }
            });
            compatPairs++;
          }

          // 被丢弃的辅表楼号也要保证引用的楼栋存在，便于文档追溯
          (grp.dropped || []).forEach(function (x) {
            if (!dormIndex[x.dormId]) errors.push('分配表 dropped 引用了不存在的宿舍：' + x.dormId);
          });
        });

        if (a.moveAtGrade2) {
          ['male', 'female'].forEach(function (g) {
            (a.moveAtGrade2[g] || []).forEach(function (id) {
              if (!dormIndex[id]) errors.push('moveAtGrade2 引用了不存在的宿舍：' + id);
            });
          });
        }
      });
      C.colleges.forEach(function (c) {
        if (!allocByCollege[c.id]) errors.push('学院「' + c.name + '」没有宿舍分配规则');
      });
      DR.list.forEach(function (d) {
        if (d.referenceOnly && usedDorm[d.id]) errors.push('仅作历史参考的楼栋参与了分配：' + d.id);
        if (!usedDorm[d.id] && !d.referenceOnly) warnings.push('宿舍 ' + d.id + ' 未被任何学院的分配表引用');
      });
      summary.dormCompatPairs = compatPairs;

      // ————— 3. 地图 —————
      const nodeIndex = {};
      M.nodes.forEach(function (n) {
        if (nodeIndex[n.id]) errors.push('地图节点 id 重复：' + n.id);
        nodeIndex[n.id] = n;
        if (n.x < 0 || n.x > M.canvas.width || n.y < 0 || n.y > M.canvas.height) {
          errors.push('节点越界：' + n.id + ' (' + n.x + ',' + n.y + ')');
        }
        if (!M.nodeTypes[n.type]) errors.push('节点 ' + n.id + ' 的类型未定义：' + n.type);
      });
      // 节点重叠（太近会导致点不中）
      for (let i = 0; i < M.nodes.length; i++) {
        for (let j = i + 1; j < M.nodes.length; j++) {
          const a = M.nodes[i], b = M.nodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 30) warnings.push('节点过近：' + a.id + ' 与 ' + b.id + '（' + Math.round(d) + ' 单位）');
        }
      }
      // 边
      const edgeSeen = {};
      M.edges.forEach(function (e) {
        if (!nodeIndex[e.a] || !nodeIndex[e.b]) {
          errors.push('道路引用了不存在的节点：' + e.a + ' - ' + e.b);
          return;
        }
        if (e.a === e.b) errors.push('道路自环：' + e.a);
        const k = [e.a, e.b].sort().join('~');
        if (edgeSeen[k]) warnings.push('重复道路：' + k);
        edgeSeen[k] = true;
      });
      // 连通性：手动复算一遍，避免 validator 依赖 MapSystem 是否初始化
      const adj = {};
      M.nodes.forEach(function (n) { adj[n.id] = []; });
      M.edges.forEach(function (e) { if (adj[e.a] && adj[e.b]) { adj[e.a].push(e.b); adj[e.b].push(e.a); } });
      const seen = {};
      let comps = 0;
      Object.keys(adj).forEach(function (start) {
        if (seen[start]) return;
        comps++;
        const stack = [start];
        seen[start] = true;
        while (stack.length) {
          const cur = stack.pop();
          adj[cur].forEach(function (to) { if (!seen[to]) { seen[to] = true; stack.push(to); } });
        }
      });
      if (comps !== 1) errors.push('地图不连通：共有 ' + comps + ' 个连通分量');

      // 每栋宿舍都要能在图上找到同名节点，且能走到教学楼 / 图书馆
      DR.list.forEach(function (d) {
        if (!nodeIndex[d.id]) errors.push('宿舍 ' + d.id + ' 在地图上没有对应节点');
      });
      const teachNodes = M.nodes.filter(function (n) { return n.type === 'teach'; }).map(function (n) { return n.id; });
      const libNodes = M.nodes.filter(function (n) { return n.type === 'lib'; }).map(function (n) { return n.id; });
      if (!teachNodes.length) errors.push('地图上没有任何教学楼节点');
      if (!libNodes.length) errors.push('地图上没有任何图书馆节点');

      // ————— 3.5 阶段2：道路 cost / 跨校区 / 核心地点 / 验收路线 —————
      const costRules = M.costRules || { walkMax: 6, roadMin: 10 };
      let roadEdges = 0, walkEdges = 0;
      M.edges.forEach(function (e) {
        const type = e.type || 'walk';
        const a = nodeIndex[e.a], b = nodeIndex[e.b];
        if (typeof e.cost !== 'number' || !isFinite(e.cost) || e.cost < 1) {
          errors.push('道路缺少通勤耗时 cost：' + e.a + ' - ' + e.b);
          return;
        }
        if (type === 'road') {
          roadEdges++;
          if (e.cost < costRules.roadMin) {
            errors.push('跨校区道路耗时过低：' + e.a + ' - ' + e.b + '（' + e.cost + ' 分钟，应 ≥ ' + costRules.roadMin + '）');
          }
          if (a && b && a.campus && b.campus && a.campus === b.campus) {
            errors.push('跨校区道路两端在同一校区：' + e.a + ' - ' + e.b);
          }
        } else {
          walkEdges++;
          if (e.cost > costRules.walkMax) {
            errors.push('同校区步道耗时过高：' + e.a + ' - ' + e.b + '（' + e.cost + ' 分钟，应 ≤ ' + costRules.walkMax + '）');
          }
          if (a && b && a.campus && b.campus && a.campus !== b.campus) {
            errors.push('跨校区道路没有标 type:road：' + e.a + ' - ' + e.b);
          }
        }
      });
      if (!roadEdges) errors.push('地图缺少跨校区道路（type: road）');

      // 每个校区都要凑齐核心地点五件套：宿舍 / 教学楼 / 图书馆 / 食堂 / 操场
      const coreTypes = M.coreTypes || ['dorm', 'teach', 'lib', 'canteen', 'field'];
      const coreNames = { dorm: '宿舍', teach: '教学楼', lib: '图书馆', canteen: '食堂', field: '操场' };
      ['nw', 'se', 'e'].forEach(function (cid) {
        coreTypes.forEach(function (type) {
          const has = M.nodes.some(function (n) { return n.campus === cid && n.type === type; });
          if (!has) errors.push('校区 ' + cid + ' 缺少核心地点：' + (coreNames[type] || type));
        });
      });

      // 按 cost 手动复算最短路（不依赖 MapSystem 是否初始化），用于验收断言
      const adjCost = {};
      M.nodes.forEach(function (n) { adjCost[n.id] = []; });
      M.edges.forEach(function (e) {
        if (!adjCost[e.a] || !adjCost[e.b]) return;
        const c = (typeof e.cost === 'number' && e.cost > 0) ? e.cost : 999;
        adjCost[e.a].push({ to: e.b, cost: c });
        adjCost[e.b].push({ to: e.a, cost: c });
      });
      function shortestCost(fromId, toId) {
        if (!adjCost[fromId] || !adjCost[toId]) return null;
        const dist = {}, done = {};
        Object.keys(adjCost).forEach(function (id) { dist[id] = Infinity; });
        dist[fromId] = 0;
        while (true) {
          let u = null, best = Infinity;
          for (const id in dist) {
            if (!done[id] && dist[id] < best) { best = dist[id]; u = id; }
          }
          if (u === null || u === toId) break;
          done[u] = true;
          adjCost[u].forEach(function (e2) {
            const nd = dist[u] + e2.cost;
            if (nd < dist[e2.to]) dist[e2.to] = nd;
          });
        }
        return dist[toId] === Infinity ? null : dist[toId];
      }
      function dormCost(fromId, toId) {
        const base = shortestCost(fromId, toId);
        if (base == null) return null;
        const dorm = dormIndex[fromId];
        return base + (dorm ? (dorm.commuteBias || 0) : 0);
      }

      const near19 = dormCost('d19', 'se_teach14');
      const same22 = dormCost('d22', 'e_teach5');
      const far22 = dormCost('d22', 'nw_teach1');
      const cross22 = dormCost('d22', 'se_lib');
      function costText(v) { return v == null ? '不可达' : v + ' 分钟'; }
      const expected19 = Math.ceil(M.pixelPath('d19','se_teach14').length/M.pixelsPerMinute) + dormIndex.d19.commuteBias;
      if (near19 !== expected19) errors.push('验收：19# 宿舍 → 14号教学楼 应按路长折算为 ' + costText(expected19) + '，当前 ' + costText(near19));
      if (same22 == null || same22 > 5) errors.push('验收：22# 宿舍 → 东区教学楼 应较近（≤ 5 分钟），当前 ' + costText(same22));
      if (far22 == null || far22 < 25) errors.push('验收：22#（东校区）→ 西北校区 1号教学楼 应明显更远（≥ 25 分钟），当前 ' + costText(far22));
      if (cross22 == null || cross22 < 12) errors.push('验收：22#（东校区）→ 东南校区图书馆 应为跨校区耗时（≥ 12 分钟），当前 ' + costText(cross22));
      if (far22 != null && same22 != null && far22 < same22 * 4) {
        errors.push('验收：跨校区与同校区耗时差距不够明显（' + far22 + ' vs ' + same22 + '）');
      }
      summary.mapRoadEdges = roadEdges;
      summary.mapWalkEdges = walkEdges;
      summary.mapChecks = {
        d19_to_teach14: near19,
        d22_to_e_teach5: same22,
        d22_to_nw_teach1: far22,
        d22_to_se_lib: cross22
      };

      summary.mapNodes = M.nodes.length;
      summary.mapEdges = M.edges.length;

      // ————— 4. 活动 —————
      const actIds = {};
      A.list.forEach(function (a) {
        if (actIds[a.id]) errors.push('活动 id 重复：' + a.id);
        actIds[a.id] = a;
        if (!A.categories[a.category]) errors.push('活动 ' + a.id + ' 的 category 非法：' + a.category);
        (a.locationIds || []).forEach(function (loc) {
          if (loc !== '@dorm' && !nodeIndex[loc]) errors.push('活动 ' + a.id + ' 引用了不存在的地点：' + loc);
        });
        (a.slots || []).forEach(function (s) {
          if (s !== 'weekend' && !A.slots[s]) errors.push('活动 ' + a.id + ' 的时段非法：' + s);
        });
        Object.keys(a.effects || {}).forEach(function (k) {
          if (ATTRS.indexOf(k) < 0) errors.push('活动 ' + a.id + ' 的 effects 含未知属性：' + k);
        });
        if (!a.grades || a.grades.length !== 2 || a.grades[0] > a.grades[1]) {
          errors.push('活动 ' + a.id + ' 的 grades 区间非法');
        }
        // 阶段3：学期门槛 / 时间花费 / 统计标记 / 消耗与锁定
        if (!a.terms || a.terms.length !== 2 || a.terms[0] < 1 || a.terms[1] > T.terms.length || a.terms[0] > a.terms[1]) {
          errors.push('活动 ' + a.id + ' 的 terms 学期区间非法');
        }
        const cst = a.cost || {};
        if (typeof cst.energy !== 'number' || cst.energy < 0) errors.push('活动 ' + a.id + ' 缺少合法的 cost.energy');
        if (typeof cst.money !== 'number' || cst.money < 0) errors.push('活动 ' + a.id + ' 缺少合法的 cost.money');
        if (typeof cst.time !== 'number' || cst.time < 1 || cst.time > 2) errors.push('活动 ' + a.id + ' 的 cost.time 只能是 1 或 2');
        if (a.mark && (A.marks || []).indexOf(a.mark) < 0) errors.push('活动 ' + a.id + ' 的 mark 非法：' + a.mark);
        if (a.require && a.require.unlock) {
          const need = Array.isArray(a.require.unlock) ? a.require.unlock : [a.require.unlock];
          need.forEach(function (u) {
            if (!allUnlocks[u]) errors.push('活动 ' + a.id + ' 的 require.unlock 引用了未在任何学期解锁的项：' + u);
          });
        }
      });
      summary.activities = A.list.length;
      if (A.list.length < 12) warnings.push('活动数量偏少（当前 ' + A.list.length + ' 条，建议 ≥ 12）');

      // 阶段3 必须覆盖的核心活动
      const coreActs = {
        上课: 'act_class', 自习: 'act_library', 吃饭: 'act_meal', 睡觉: 'act_early_sleep',
        跑步: 'act_run', 社团: 'act_club', 兼职: 'act_parttime', 实习: 'act_intern',
        备考: 'act_kaoyan', 毕设: 'act_thesis'
      };
      Object.keys(coreActs).forEach(function (label) {
        if (!actIds[coreActs[label]]) errors.push('阶段3 缺少核心活动「' + label + '」（' + coreActs[label] + '）');
      });

      // ————— 5. 事件 —————
      const evIds = {};
      const keyByGrade = { 1: 0, 2: 0, 3: 0, 4: 0 };
      const randByGrade = { 1: 0, 2: 0, 3: 0, 4: 0 };
      const chainByGrade = { 1: 0, 2: 0, 3: 0, 4: 0 };
      const evTypeNames = E.types || {};
      // 阶段4：概率 / 冷却 / 防刷屏默认参数
      const dft = E.meta && E.meta.defaults;
      if (!dft) {
        errors.push('events.meta.defaults 缺失（阶段4 的概率/冷却/每周上限默认值）');
      } else {
        ['randomChance', 'randomMaxTimes', 'randomCooldownSlots', 'maxRandomPerWeek'].forEach(function (k) {
          if (typeof dft[k] !== 'number') errors.push('events.meta.defaults.' + k + ' 应为数字');
        });
        if (dft.randomChance <= 0 || dft.randomChance > 1) errors.push('events.meta.defaults.randomChance 应在 0~1');
        if (dft.maxRandomPerWeek < 1) errors.push('events.meta.defaults.maxRandomPerWeek 应 ≥ 1');
      }
      E.list.forEach(function (ev) {
        if (evIds[ev.id]) errors.push('事件 id 重复：' + ev.id);
        evIds[ev.id] = ev;
      });
      // 引用完整索引，允许前置事件排在本条配置之后。
      E.list.forEach(function (ev) {
        if (!ev.id || !ev.title || !ev.desc || !ev.slots?.length || !ev.locationIds?.length)
          errors.push('事件 ' + ev.id + ' 缺少标题、正文、时段或地点');
        if (ev.phone && D.phone && !D.phone.apps.some(a => a.id === ev.phone.app))
          errors.push('事件 ' + ev.id + ' 通知应用不存在');
        if (ev.grade < 1 || ev.grade > 4) errors.push('事件 ' + ev.id + ' 的 grade 非法：' + ev.grade);
        if (!evTypeNames[ev.type]) errors.push('事件 ' + ev.id + ' 的 type 非法：' + ev.type);
        if (ev.type === 'key') keyByGrade[ev.grade] = (keyByGrade[ev.grade] || 0) + 1;
        if (ev.type === 'random') randByGrade[ev.grade] = (randByGrade[ev.grade] || 0) + 1;
        if (ev.type === 'chain') chainByGrade[ev.grade] = (chainByGrade[ev.grade] || 0) + 1;
        if (!ev.choices || ev.choices.length < 2) errors.push('事件 ' + ev.id + ' 至少需要 2 个选项');
        if (ev.choices && ev.choices.length > 3) errors.push('事件 ' + ev.id + ' 最多 3 个首层选项');
        (ev.choices || []).flatMap(ch => ch.options || [ch]).forEach(function (ch, i) {
          if (!ch.text || !ch.result) errors.push('事件 ' + ev.id + ' 缺少选项或结果文案');
          Object.keys(ch.effects || {}).forEach(function (k) {
            if (ATTRS.indexOf(k) < 0) errors.push('事件 ' + ev.id + ' 选项' + i + ' 的 effects 含未知属性：' + k);
          });
          Object.keys(ch.favor || {}).forEach(function (nid) {
            if (!(N.list || []).some(function (n2) { return n2.id === nid; })) {
              errors.push('事件 ' + ev.id + ' 选项' + i + ' 的 favor 引用了不存在的 NPC：' + nid);
            }
            if (typeof ch.favor[nid] !== 'number') errors.push('事件 ' + ev.id + ' 选项' + i + ' 的 favor 值应为数字');
          });
          Object.keys((ch.require || {}).minAttrs || {}).forEach(function (k) {
            if (ATTRS.indexOf(k) < 0) errors.push('事件 ' + ev.id + ' 选项' + i + ' 的 require.minAttrs 含未知属性：' + k);
          });
        });
        (ev.locationIds || []).forEach(function (loc) {
          if (loc !== '@dorm' && !nodeIndex[loc]) errors.push('事件 ' + ev.id + ' 引用了不存在的地点：' + loc);
        });
        // 阶段4：学年/学期一致性（跨学年不混乱）
        if (ev.term != null) {
          if (ev.term < 1 || ev.term > T.terms.length) {
            errors.push('事件 ' + ev.id + ' 的 term 越界：' + ev.term);
          } else if (T.terms[ev.term - 1].grade !== ev.grade) {
            errors.push('事件 ' + ev.id + ' 的 term=' + ev.term + ' 与 grade=' + ev.grade + ' 不一致（跨学年）');
          }
        }
        if (ev.weekRange) {
          if (!Array.isArray(ev.weekRange) || ev.weekRange.length !== 2 || ev.weekRange[0] > ev.weekRange[1] || ev.weekRange[0] < 1) {
            errors.push('事件 ' + ev.id + ' 的 weekRange 非法');
          } else {
            const termRef = ev.term ? T.terms[ev.term - 1] : null;
            const maxW = termRef ? termRef.weeks.length : Math.max.apply(null, T.terms.map(function (t) { return t.weeks.length; }));
            if (ev.weekRange[1] > maxW) {
              errors.push('事件 ' + ev.id + ' 的 weekRange 超出学期代表周数（最大 ' + maxW + '）');
            }
          }
        }
        if (ev.type === 'random') {
          if (typeof ev.chance !== 'number' || ev.chance <= 0 || ev.chance > 1) {
            errors.push('随机事件 ' + ev.id + ' 缺少合法概率 chance（0~1）');
          }
          if (!(ev.maxTimes >= 1) && !ev.once) {
            warnings.push('随机事件 ' + ev.id + ' 未写 maxTimes，将使用默认上限');
          }
        } else if (ev.chance != null && (ev.chance < 0 || ev.chance > 1)) {
          errors.push('事件 ' + ev.id + ' 的 chance 必须在 0~1');
        }
        if (ev.maxTimes != null && (typeof ev.maxTimes !== 'number' || ev.maxTimes < 1)) {
          errors.push('事件 ' + ev.id + ' 的 maxTimes 非法：' + ev.maxTimes);
        }
        if (ev.cooldownSlots != null && (typeof ev.cooldownSlots !== 'number' || ev.cooldownSlots < 0)) {
          errors.push('事件 ' + ev.id + ' 的 cooldownSlots 非法：' + ev.cooldownSlots);
        }
        const req = ev.require || {};
        ['preEvents', 'notEvents'].forEach(function (field) {
          (req[field] || []).forEach(function (pid) {
            if (!evIds[pid]) errors.push('事件 ' + ev.id + ' 的 ' + field + ' 引用了不存在的事件：' + pid);
            if (field === 'preEvents' && pid === ev.id) errors.push('事件 ' + ev.id + ' 的 preEvents 不能引用自己');
          });
        });
        Object.keys(req.minFavor || {}).forEach(function (nid) {
          if (!(N.list || []).some(function (n2) { return n2.id === nid; })) {
            errors.push('事件 ' + ev.id + ' 的 require.minFavor 引用了不存在的 NPC：' + nid);
          }
        });
        if (ev.npc && !(N.list || []).some(function (n2) { return n2.id === ev.npc; })) {
          errors.push('事件 ' + ev.id + ' 引用了不存在的 NPC：' + ev.npc);
        }
      });
      [1, 2, 3, 4].forEach(function (g) {
        if (keyByGrade[g] < 2) errors.push('大' + g + ' 的关键事件少于 2 个（当前 ' + keyByGrade[g] + '）');
      });
      // 阶段4：每学年代表事件（点名/突击小测/社团招新/室友借笔记/早八迟到 ...）
      const coreByGrade = (E.meta && E.meta.coreByGrade) || {};
      [1, 2, 3, 4].forEach(function (g) {
        const list = coreByGrade[g] || [];
        if (list.length < 4) errors.push('events.meta.coreByGrade[' + g + '] 少于 4 个代表事件');
        list.forEach(function (item) {
          const ev = evIds[item.id];
          if (!ev) errors.push('events.meta.coreByGrade[' + g + '] 引用了不存在的事件：' + item.id);
          else if (ev.grade !== g) errors.push('核心事件 ' + item.id + ' 的年级应为 ' + g + '，实际 ' + ev.grade);
          if (!item.topic) errors.push('events.meta.coreByGrade[' + g + '] 的 ' + item.id + ' 缺少 topic');
        });
      });
      // 阶段4：事件链（前置事件 → 后续事件）
      (E.chains || []).forEach(function (c) {
        const from = evIds[c.from], to = evIds[c.to];
        if (!from) errors.push('事件链 from 不存在：' + c.from);
        if (!to) errors.push('事件链 to 不存在：' + c.to);
        if (to) {
          const pre = (to.require && to.require.preEvents) || [];
          if (pre.indexOf(c.from) < 0) errors.push('事件链 ' + c.from + ' → ' + c.to + ' 的 to.require.preEvents 未包含 from');
          if (from && to.grade < from.grade) errors.push('事件链跨年级回退：' + c.from + ' → ' + c.to);
        }
      });
      // timeline.keyEventIds 引用检查
      T.terms.forEach(function (term) {
        (term.keyEventIds || []).forEach(function (id) {
          const ev = evIds[id];
          if (!ev) { errors.push('学期 ' + term.id + ' 的 keyEventIds 引用了不存在的事件：' + id); return; }
          if (ev.grade !== term.grade) errors.push('事件 ' + id + ' 的年级与学期 ' + term.id + ' 不一致');
          if (ev.type !== 'key') errors.push('学期 ' + term.id + ' 的 keyEventIds 引用了非关键事件：' + id + '（type=' + ev.type + '）');
        });
      });
      summary.events = E.list.length;
      summary.keyEvents = keyByGrade;
      summary.randomEvents = randByGrade;
      summary.chainEvents = chainByGrade;
      summary.eventChains = (E.chains || []).length;

      // ————— 6. NPC —————
      const npcIds = {};
      let permanent = 0;
      const roleKeys = {};
      if (!N.favorTiers || typeof N.favorTiers.mid !== 'number' || typeof N.favorTiers.high !== 'number') {
        errors.push('npcs.favorTiers 缺失（好感分档阈值）');
      }
      if (!N.interaction || typeof N.interaction.talkFavor !== 'number' || typeof N.interaction.talkCooldownSlots !== 'number') {
        errors.push('npcs.interaction 缺失（聊天好感 / 冷却）');
      }
      N.list.forEach(function (n) {
        if (npcIds[n.id]) errors.push('NPC id 重复：' + n.id);
        npcIds[n.id] = n;
        if (n.permanent) permanent++;
        if (n.permanent && n.roleKey) roleKeys[n.roleKey] = true;
        if (!n.role) errors.push('NPC ' + n.id + ' 缺少 role');
        if (['男', '女', 'any'].indexOf(n.gender) < 0) errors.push('NPC ' + n.id + ' 的 gender 非法：' + n.gender);
        if (!n.favor || typeof n.favor.initial !== 'number' || typeof n.favor.max !== 'number' ||
            n.favor.initial < 0 || n.favor.initial > n.favor.max) {
          errors.push('NPC ' + n.id + ' 的 favor { initial, max } 非法');
        }
        if (n.homeNodeId !== '@dorm' && !nodeIndex[n.homeNodeId]) errors.push('NPC ' + n.id + ' 的 homeNodeId 不存在：' + n.homeNodeId);
        if (!n.schedule || !n.schedule.length) errors.push('NPC ' + n.id + ' 缺少出现时间表 schedule');
        (n.schedule || []).forEach(function (s) {
          if (s.nodeId !== '@dorm' && !nodeIndex[s.nodeId]) errors.push('NPC ' + n.id + ' 的 schedule 引用了不存在的地点：' + s.nodeId);
          if (['weekday', 'weekend', 'any'].indexOf(s.days) < 0) errors.push('NPC ' + n.id + ' 的 schedule.days 非法：' + s.days);
          if (['morning', 'afternoon', 'evening', 'weekend', 'any'].indexOf(s.slot) < 0) errors.push('NPC ' + n.id + ' 的 schedule.slot 非法：' + s.slot);
        });
        (n.relatedEvents || []).forEach(function (id) {
          if (!evIds[id]) errors.push('NPC ' + n.id + ' 关联了不存在的事件：' + id);
        });
        if (n.collegeId && !collegeIds[n.collegeId]) errors.push('NPC ' + n.id + ' 引用了不存在的学院：' + n.collegeId);
        if (!n.dialogue || !n.dialogue.low || !n.dialogue.mid || !n.dialogue.high ||
            !n.dialogue.low.length || !n.dialogue.mid.length || !n.dialogue.high.length) {
          errors.push('NPC ' + n.id + ' 缺少三档对话（low/mid/high 均需非空）');
        }
        if (!n.avatar || !n.avatar.glyph) warnings.push('NPC ' + n.id + ' 缺少单字头像 avatar.glyph');
      });
      if (permanent < 3) errors.push('常驻 NPC 少于 3 个（当前 ' + permanent + '）');
      ['roommate', 'study', 'club'].forEach(function (rk) {
        if (!roleKeys[rk]) errors.push('缺少常驻核心 NPC 角色：' + rk + '（室友 / 学霸同学 / 社团学姐）');
      });
      DR.list.forEach(function (d) {
        (d.npcAnchors || []).forEach(function (id) {
          if (!npcIds[id]) errors.push('宿舍 ' + d.id + ' 的 npcAnchors 引用了不存在的 NPC：' + id);
        });
      });
      summary.npcs = N.list.length;
      summary.permanentNpcs = permanent;
      summary.npcRoles = Object.keys(roleKeys).join(',');

      // ————— 7. 时间轴与结局 —————
      summary.terms = T.terms.length;
      if (T.terms.length !== 8) errors.push('学期数应为 8，当前 ' + T.terms.length);
      let totalWeeks = 0, totalSlots = 0;
      T.terms.forEach(function (term, i) {
        if (term.index !== i + 1) errors.push('学期序号不连续：' + term.id);
        const w = (term.weeks || []).length;
        totalWeeks += w;
        if (w < 3 || w > 4) errors.push('学期 ' + term.id + ' 的代表周应为 3~4 周，当前 ' + w);
        if (term.examWeek && (term.examWeek < 1 || term.examWeek > w)) errors.push('学期 ' + term.id + ' 的 examWeek 越界');
        totalSlots += w * ((T.meta.weekdays.length * T.meta.slots.length) + (T.meta.weekendSettlement ? 1 : 0));
        if (term.grade < 1 || term.grade > 4) errors.push('学期 ' + term.id + ' 的 grade 非法');
      });
      summary.weeks = totalWeeks;
      summary.timeSlots = totalSlots;

      // 阶段3：每个学期至少有一个代表周当期末周；解锁项要有中文名
      T.terms.forEach(function (term) {
        (term.unlock || []).forEach(function (k) {
          if (!T.meta.unlockNames || !T.meta.unlockNames[k]) warnings.push('学期 ' + term.id + ' 的解锁项缺少中文名：' + k);
        });
      });
      (T.gradeNodes || []).forEach(function (gn) {
        if (gn.termIndex == null || gn.termIndex < 1 || gn.termIndex > 8) {
          errors.push('gradeNodes ' + gn.id + ' 的 termIndex 越界');
        }
      });

      // 阶段3：结算规则字段
      const st = T.settlement;
      if (!st) {
        errors.push('timeline.settlement 缺失（阶段3 结算规则）');
      } else {
        ['gpa', 'day', 'week', 'term', 'final'].forEach(function (sec) {
          if (!st[sec]) errors.push('timeline.settlement 缺少 ' + sec + ' 段');
        });
        const nums = {
          'gpa.softCapFrom': st.gpa && st.gpa.softCapFrom, 'gpa.span': st.gpa && st.gpa.span, 'gpa.minFactor': st.gpa && st.gpa.minFactor,
          'day.energyRest': st.day && st.day.energyRest, 'day.lowEnergy': st.day && st.day.lowEnergy,
          'week.allowance': st.week && st.week.allowance, 'week.minClasses': st.week && st.week.minClasses,
          'term.expectedClassesPerWeek': st.term && st.term.expectedClassesPerWeek,
          'term.failLine': st.term && st.term.failLine, 'final.thesisPass': st.final && st.final.thesisPass
        };
        Object.keys(nums).forEach(function (k) {
          if (typeof nums[k] !== 'number') errors.push('settlement.' + k + ' 应为数字');
        });
      }

      if (!T.endings || T.endings.length < 5) errors.push('结局少于 5 个');
      const hasFallback = (T.endings || []).some(function (e2) { return !e2.when || e2.when.length === 0; });
      if (!hasFallback) errors.push('结局表缺少兜底结局（when 为空的那条）');
      (T.endings || []).forEach(function (e2) {
        (e2.when || []).forEach(function (cond) {
          if (cond.attr && ATTRS.indexOf(cond.attr) < 0) {
            errors.push('结局 ' + e2.id + ' 引用了未知属性：' + cond.attr);
          }
        });
      });
      // priority 重复
      const prio = {};
      (T.endings || []).forEach(function (e2) {
        if (prio[e2.priority]) warnings.push('结局优先级重复：' + e2.priority);
        prio[e2.priority] = true;
      });

      // 阶段5：毕业去向（plans）与结局去向条件
      const plans = Array.isArray(T.plans) ? T.plans : [];
      if (plans.length < 5) errors.push('timeline.plans 缺失或不足 5 个去向（阶段5：考研 / 就业 / 考公 / 创业·自由 / 未定）');
      const planIds = {};
      const planFlagSet = {};
      plans.forEach(function (p) {
        if (!p.id || planIds[p.id]) errors.push('去向 plan 的 id 缺失或重复：' + p.id);
        planIds[p.id] = p;
        if (!p.label) errors.push('去向 ' + p.id + ' 缺少 label');
        if (!p.flag || planFlagSet[p.flag]) errors.push('去向 ' + p.id + ' 的 flag 缺失或重复：' + p.flag);
        planFlagSet[p.flag] = true;
        if (p.progress && ATTRS.indexOf(p.progress) < 0) errors.push('去向 ' + p.id + ' 的 progress 引用了未知属性：' + p.progress);
      });
      let planCondCount = 0;
      (T.endings || []).forEach(function (e2) {
        (e2.when || []).forEach(function (cond) {
          if (cond.plan) {
            planCondCount++;
            if (!planIds[cond.plan]) errors.push('结局 ' + e2.id + ' 引用了不存在的去向：' + cond.plan);
          }
        });
      });
      if (!planCondCount) errors.push('结局表没有引用去向（plan）的条件（阶段5：分流要影响结局）');
      const branchEv = evIds['ev_g3_branch'];
      if (!branchEv) {
        errors.push('缺少大三分流事件 ev_g3_branch');
      } else {
        const choiceFlags = {};
        (branchEv.choices || []).flatMap(ch => ch.options || [ch]).forEach(function (ch) { (ch.flags || []).forEach(function (f) { choiceFlags[f] = true; }); });
        plans.forEach(function (p) {
          if (!choiceFlags[p.flag]) errors.push('分流事件 ev_g3_branch 缺少去向选项：' + p.label + '（' + p.flag + '）');
        });
      }
      summary.plans = plans.length;
      summary.planFlags = Object.keys(planFlagSet).join(',');

      // ————— 阶段8：手机 / 通知配置（可选：未加载 phoneData 的旧页面自动跳过） —————
      if (D.phone) {
        const PH = D.phone;
        const appIds = {};
        (PH.apps || []).forEach(function (a) {
          if (!a.id || appIds[a.id]) errors.push('phone.apps 的 id 缺失或重复：' + a.id);
          appIds[a.id] = a;
          if (!a.name || !a.icon) errors.push('phone.app 缺少 name / icon：' + a.id);
        });
        if ((PH.apps || []).length < 6) errors.push('phone.apps 应至少 6 个（教务 / 微信群 / 表白墙集市 / 校园跑 / 外卖食堂 / 校园卡）');
        const gids = {};
        (PH.groups || []).forEach(function (g) {
          if (!g.id || gids[g.id]) errors.push('phone.groups 的 id 缺失或重复：' + g.id);
          gids[g.id] = g;
          if (!PH.groupSeed || !PH.groupSeed[g.id]) errors.push('phone.groupSeed 缺少群 ' + g.id + ' 的初始消息');
          if ((PH.apps || []).every(function (a) { return a.id !== 'wechat'; })) errors.push('phone.apps 缺少微信群 App');
        });
        if ((PH.groups || []).length < 4) errors.push('phone.groups 应至少 4 个群（班级 / 宿舍 / 社团 / 辅导员）');
        [1, 2, 3, 4].forEach(function (grade) {
          const grid = PH.timetable && PH.timetable[grade];
          if (!grid || grid.length !== 5) errors.push('phone.timetable.' + grade + ' 应为 5 天 × 3 时段');
          else grid.forEach(function (day, i) {
            if (!Array.isArray(day) || day.length !== 3) errors.push('phone.timetable.' + grade + ' 第 ' + (i + 1) + ' 天应为 3 个时段');
          });
        });
        if ((PH.courses || []).length < 8) warnings.push('phone.courses 选课池偏少（当前 ' + (PH.courses || []).length + ' 门）');
        const boards = {};
        (PH.wallBoards || []).forEach(function (b) { boards[b.id] = true; });
        (PH.wallPosts || []).forEach(function (p) {
          if (!boards[p.board]) errors.push('phone.wallPosts ' + p.id + ' 引用了不存在的板块：' + p.board);
          if (p.board === 'market' && !(p.price > 0)) errors.push('phone.wallPosts ' + p.id + ' 二手商品缺少 price');
        });
        const f = PH.food || {};
        if (!(f.canteens || []).length || !(f.deliveries || []).length) errors.push('phone.food 缺少食堂窗口或外卖商家');
        if (!PH.run || !(PH.run.weekTarget > 0)) errors.push('phone.run 配置缺失');
        summary.phoneApps = (PH.apps || []).length;
        summary.phoneGroups = (PH.groups || []).length;
        summary.phoneCourses = (PH.courses || []).length;
        summary.phoneWallPosts = (PH.wallPosts || []).length;
      }

      return { ok: errors.length === 0, errors: errors, warnings: warnings, summary: summary };
    }
  };

  if (!NLGG.dev) NLGG.dev = {};
  NLGG.dev.validator = validator;
})(window);
