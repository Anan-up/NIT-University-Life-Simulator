/**
 * 系统：新生报到与初始分配（AssignSystem）
 * ------------------------------------------------------------------
 * 阶段1 的核心业务流程（需求第 5 条）：
 *   选学院 → 选专业 → 选性别 → 从对应楼号池随机/固定分配初始宿舍 → 自动映射校区
 *
 * 与 DormSystem 的分工：
 *   DormSystem   只负责「给定学院 + 性别 + seed，从楼号池抽一栋楼」的宿舍规则
 *   AssignSystem 负责整个新生报到：校验专业归属、拼装输出结构、生成 dormHistory、
 *                提供测试样例与两图冲突清单，UI / 存档 / 后续阶段都通过它取结果
 *
 * 对外接口：
 *   init(deps?)                          绑定 colleges / dorms（默认读 NLGG.data）
 *   getColleges()                        15 个学院
 *   getCollege(id)                       单个学院
 *   getMajors(collegeId)                 学院下的专业列表
 *   getMajor(id)                         单个专业
 *   getPools(collegeId)                  { male:{primary,compat,union}, female:{...} }
 *   getCampusMap()                       楼号 → 校区映射（含每栋楼性别）
 *   getConflicts()                       两图差异清单（主池 vs 兼容池）
 *   validateSelection({collegeId, majorId, gender})
 *   poolOf({collegeId, gender, mode})    本次可用的楼号池
 *   assign({collegeId, majorId, gender, seed, mode, fixedDormId})
 *   toOutput(result)                     对外输出（6 个核心字段 + seed + dormHistory）
 *   samples() / runSample(key) / runAllSamples()   3 个固定测试样例
 *
 * 输出结构（需求第 7 条）：
 *   { college, major, gender, dorm, campus, spawnNode }   // 值均为 id，dorm 与 spawnNode 相同
 *   另附 seed（需求第 6 条）与 dormHistory（需求第 8 条）
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const AssignSystem = (function () {
    let C = null;   // colleges 配置
    let DR = null;  // dorms 配置

    const DEFAULT_SEED = '2026';

    function getColleges() { return (C && C.colleges) || []; }
    function getMajors() { return (C && C.majors) || []; }

    function normalizeGender(g) {
      if (g === '女' || g === 'female' || g === 'F' || g === 'f') return '女';
      if (g === '男' || g === 'male' || g === 'M' || g === 'm') return '男';
      return null;
    }

    /** 种子归一化：允许数字/字符串，空值回落到默认种子 '2026' */
    function normalizeSeed(seed) {
      if (seed == null) return DEFAULT_SEED;
      const s = String(seed).trim();
      return s === '' ? DEFAULT_SEED : s;
    }

    function groupKeyOf(gender) { return gender === '女' ? 'female' : 'male'; }

    function dormLabel(dormId) {
      const d = DR ? DR.list.find(function (x) { return x.id === dormId; }) : null;
      return d ? d.no + '#' : dormId;
    }

    function campusNameOf(campusId) {
      const meta = DR && DR.campuses ? DR.campuses[campusId] : null;
      return meta ? meta.name : campusId;
    }

    function poolsFromRule(rule) {
      function conv(key) {
        const grp = (rule && rule[key]) || {};
        const primary = (grp.primary || []).slice();
        const compat = (grp.compat || []).filter(function (id) { return primary.indexOf(id) < 0; });
        return { primary: primary, compat: compat, union: primary.concat(compat) };
      }
      return { male: conv('male'), female: conv('female') };
    }

    const api = {
      DEFAULT_SEED: DEFAULT_SEED,

      init: function (deps) {
        const d = deps || {};
        C = d.colleges || NLGG.data.colleges || null;
        DR = d.dorms || NLGG.data.dorms || null;
        // AssignSystem 依赖 DormSystem 的分配器；调用方没初始化时这里兜底
        if (DR && NLGG.systems.dorm && typeof NLGG.systems.dorm.init === 'function') {
          NLGG.systems.dorm.init(DR);
        }
        return !!(C && DR);
      },

      getColleges: getColleges,

      getCollege: function (collegeId) {
        return getColleges().find(function (c) { return c.id === collegeId; }) || null;
      },

      getMajors: function (collegeId, includeLegacy = true) {
        const majors = getMajors();
        const current = majors.filter(m => m.collegeId === collegeId && !m.legacyOnly);
        if (!includeLegacy) return current;
        return current.concat(majors.filter(m =>
          (m.collegeId === collegeId && m.legacyOnly) || m.legacyCollegeId === collegeId));
      },

      getMajor: function (majorId) {
        return getMajors().find(function (m) { return m.id === majorId; }) || null;
      },

      /** 学院男女楼号池（主池 / 兼容池 / 并集） */
      getPools: function (collegeId) {
        if (!DR) return null;
        const rule = DR.allocation.find(function (a) { return a.collegeId === collegeId; });
        return rule ? poolsFromRule(rule) : null;
      },

      /** 楼号 → 校区映射（按 campusRanges 生成，每栋楼带性别） */
      getCampusMap: function () {
        if (!DR) return [];
        return (DR.campusRanges || []).map(function (r) {
          const meta = DR.campuses[r.campus] || {};
          const dorms = DR.list.filter(function (d) { return d.no >= r.from && d.no <= r.to; })
            .map(function (d) {
              return { id: d.id, no: d.no, gender: d.gender, campus: d.campus, name: d.name };
            });
          return {
            campus: r.campus, name: meta.name || r.campus, short: meta.short || '',
            color: meta.color || '#64748b', soft: meta.soft || '#f1f5f9',
            from: r.from, to: r.to, range: r.label || (r.from + '#-' + r.to + '#'),
            count: dorms.length, dorms: dorms
          };
        });
      },

      /** 两张图的差异清单：只列出 compat 非空的学院 · 性别组 */
      getConflicts: function () {
        if (!DR) return [];
        const out = [];
        DR.allocation.forEach(function (a) {
          const college = api.getCollege(a.collegeId);
          ['male', 'female'].forEach(function (g) {
            const grp = a[g] || {};
            const primary = grp.primary || [];
            const compat = (grp.compat || []).filter(function (id) { return primary.indexOf(id) < 0; });
            if (!compat.length) return;

            function brief(id) {
              const dorm = DR.list.find(function (d) { return d.id === id; });
              return {
                id: id,
                no: dorm ? dorm.no : null,
                label: dormLabel(id),
                campus: dorm ? dorm.campus : null,
                campusName: dorm ? campusNameOf(dorm.campus) : ''
              };
            }

            const pList = primary.map(brief);
            const cList = compat.map(brief);
            const pCampuses = {};
            pList.forEach(function (x) { pCampuses[x.campus] = true; });
            const crossCampus = cList.some(function (x) { return !pCampuses[x.campus]; });

            out.push({
              collegeId: a.collegeId,
              collegeName: college ? college.name : a.collegeId,
              collegeShort: college ? college.short : a.collegeId,
              gender: g === 'male' ? '男' : '女',
              primary: pList,
              compat: cList,
              primaryCampusName: [...new Set(pList.map(x=>x.campusName))].join(' / '),
              crossCampus: crossCampus
            });
          });
        });
        return out;
      },

      /** 校验「学院 + 专业 + 性别」是否构成一次合法的报到选择 */
      validateSelection: function (sel) {
        const s = sel || {};
        const errors = [];
        const college = api.getCollege(s.collegeId);
        if (!college) errors.push('请先选择学院');

        const major = s.majorId ? api.getMajor(s.majorId) : null;
        if (!major) {
          errors.push('请选择专业');
        } else if (college && major.collegeId !== college.id && major.legacyCollegeId !== college.id) {
          errors.push('专业「' + major.name + '」不属于' + college.name);
        }

        const gender = normalizeGender(s.gender);
        if (!gender) errors.push('性别只能选「男」或「女」');

        if (college) {
          const rule = DR ? DR.allocation.find(function (a) { return a.collegeId === college.id; }) : null;
          if (!rule) {
            errors.push('分配表缺少「' + college.name + '」的规则');
          } else if (gender) {
            const grp = rule[groupKeyOf(gender)];
            if (!grp || !grp.primary || !grp.primary.length) {
              errors.push('分配表缺少「' + college.name + ' · ' + gender + '生」的楼号池');
            }
          }
        }

        return { ok: errors.length === 0, errors: errors, college: college, major: major, gender: gender };
      },

      // 仅新开局时处理旧报到链接。恢复存档走原档案，不在这里改写。
      entryOptions: function (opts, restart = false) {
        const major = api.getMajor(opts.majorId);
        const moved = !!major?.previousCollegeId && major.previousCollegeId === opts.collegeId;
        if (!moved && !restart) return opts;
        const next = {...opts, collegeId:moved ? major.collegeId : opts.collegeId};
        if (next.fixedDormId && !api.poolOf(next)?.used.includes(next.fixedDormId)) next.fixedDormId = null;
        return next;
      },

      /** 当前可用的楼号池（mode='primary' 只用主表；'union' 合并兼容池） */
      poolOf: function (opts) {
        const o = opts || {};
        const gender = normalizeGender(o.gender) || '男';
        const mode = o.mode === 'union' ? 'union' : 'primary';
        const pools = api.getPools(o.collegeId);
        if (!pools) return null;
        const g = gender === '女' ? pools.female : pools.male;
        return {
          mode: mode,
          gender: gender,
          source: mode === 'union' ? 'union' : 'primary',
          primary: g.primary.slice(),
          compat: g.compat.slice(),
          used: (mode === 'union' ? g.union : g.primary).slice()
        };
      },

      /**
       * 新生报到主流程：学院 + 专业 + 性别 → 初始宿舍 → 校区 → 出生点
       * @param {{collegeId:string, majorId:string, gender:'男'|'女', seed?:string|number,
       *          mode?:'primary'|'union', fixedDormId?:string}} opts
       */
      assign: function (opts) {
        const o = api.entryOptions(opts || {});
        const sel = api.validateSelection(o);
        if (!sel.ok) return { ok: false, error: sel.errors[0], errors: sel.errors };

        const seed = normalizeSeed(o.seed);
        const mode = o.mode === 'union' ? 'union' : 'primary';
        const fixedDormId = o.fixedDormId ? String(o.fixedDormId) : null;

        const base = NLGG.systems.dorm.assign({
          collegeId: sel.college.id,
          gender: sel.gender,
          seed: seed,
          mode: mode,
          fixedDormId: fixedDormId
        });
        if (!base.ok) return base;

        const dorm = base.dorm;
        const campusMeta = DR.campuses[base.campus] || {};
        const college = sel.college;
        const major = sel.major;

        // 需求第 8 条：dormHistory 预留。本阶段只有大一入学的第一条，
        // 后续学年换宿舍（事件 / 回迁）只要 push 一条同结构记录即可。
        const dormHistory = [{
          grade: 1,
          termIndex: 1,
          termLabel: '大一上',
          dormId: dorm.id,
          dormNo: dorm.no,
          campus: base.campus,
          campusName: campusMeta.name || base.campusName,
          reason: base.poolSource === 'fixed' ? 'fixed_assign' : 'freshman_assign',
          reasonLabel: base.poolSource === 'fixed' ? '按指定楼栋固定分配' : '新生报到随机分配',
          seed: seed
        }];

        return {
          ok: true,

          // —— 需求第 7 条：6 个核心字段（值均为 id，可直接写档）——
          college: college.id,
          major: major.id,
          gender: sel.gender,
          dorm: dorm.id,
          campus: base.campus,
          spawnNode: base.spawnNode,

          // —— 需求第 6 条：seed 与本次分配方式，便于复现 ——
          seed: seed,
          poolMode: mode,
          poolSource: base.poolSource,       // 'random' | 'fixed'
          primaryPool: base.primaryPool,
          compatPool: base.compatPool,
          usedPool: base.pool,

          // —— 展示用名称与楼栋信息（UI 直接读，不用再查表）——
          collegeName: college.name,
          collegeShort: college.short,
          majorName: major.name,
          majorDegree: major.degree,
          majorYears: major.durationYears,
          dormNo: dorm.no,
          dormName: dorm.name,
          dormCapacity: dorm.capacity,
          dormBedType: dorm.bedType,
          dormBathroom: dorm.bathroom,
          dormElevator: !!dorm.elevator,
          campusName: campusMeta.name || base.campusName,
          campusColor: campusMeta.color || '#2563eb',
          campusSoft: campusMeta.soft || '#eef4ff',
          reason: base.reason,
          ruleNote: base.ruleNote || '',

          // —— 需求第 8 条：换宿舍历史（预留，可空数组可选）——
          dormHistory: dormHistory
        };
      },

      /** 只保留对外输出的字段：6 个核心字段 + seed + dormHistory */
      toOutput: function (result) {
        if (!result || !result.ok) return null;
        return {
          college: result.college,
          major: result.major,
          gender: result.gender,
          dorm: result.dorm,
          campus: result.campus,
          spawnNode: result.spawnNode,
          seed: result.seed,
          dormHistory: (result.dormHistory || []).map(function (h) {
            return Object.assign({}, h);
          })
        };
      },

      /** 3 个固定测试样例（seed 固定为 2026，结果可复现） */
      samples: function () {
        return [
          {
            key: 'cs_male', label: '计软男',
            desc: '计算机与软件学院 · 计算机科学与技术 · 男 · 3 栋随机池',
            input: { collegeId: 'cs', majorId: 'm_cs', gender: '男', seed: '2026' },
            expect: { campus: 'se', campusName: '东南校区', pool: ['d11', 'd12', 'd17'], note: '11#/12#/17# 三栋随机' }
          },
          {
            key: 'biz_female', label: '范蠡商女',
            desc: '范蠡商学院 · 财务管理 · 女 · 单楼号固定',
            input: { collegeId: 'biz', majorId: 'm_fin', gender: '女', seed: '2026' },
            expect: { campus: 'se', campusName: '东南校区', pool: ['d16'], note: '16# 单楼号' }
          },
          {
            key: 'comm_male', label: '传媒男',
            desc: '传媒学院 · 广播电视编导 · 男 · 单楼号固定',
            input: { collegeId: 'comm', majorId: 'm_bd', gender: '男', seed: '2026' },
            expect: { campus: 'e', campusName: '东校区', pool: ['d22'], note: '22# 单楼号' }
          }
        ];
      },

      /** 跑一个样例：返回 {input, expect, result, pass} */
      runSample: function (key) {
        const sample = api.samples().find(function (s) { return s.key === key; });
        if (!sample) return null;
        const result = api.assign(sample.input);
        const pass = !!(result.ok &&
          result.campus === sample.expect.campus &&
          sample.expect.pool.indexOf(result.dorm) >= 0 &&
          result.spawnNode === result.dorm);
        return {
          key: sample.key, label: sample.label, desc: sample.desc,
          input: sample.input, expect: sample.expect, result: result, pass: pass
        };
      },

      runAllSamples: function () {
        return api.samples().map(function (s) { return api.runSample(s.key); });
      }
    };

    return api;
  })();

  NLGG.systems.assign = AssignSystem;
})(window);
