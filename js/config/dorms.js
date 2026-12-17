/**
 * 配置：宿舍楼与宿舍分配表（dorms.js）
 * ------------------------------------------------------------------
 * 规则（需求）：
 *   西北校区 1#-10# ｜ 东南校区 11#-21# ｜ 东校区 22#-25#
 *
 * 阶段1 的数据来源（两张图）：
 *   主表《南阳理工学院2026级新生住宿分配一览表》（白底）—— 默认楼号池 primary
 *   辅表《校园平面示意图 · 各学院学生住宿分布》（黑底）—— 兼容楼号池 compat
 *   两表冲突时以主表为准；辅表多出来的楼号放进 compat，默认不参与随机，
 *   只有分配模式 mode='union' 时才并入随机池（自动去重）。
 *
 * 楼栋性别（gender）怎么来的：
 *   主表 15 个学院把 1#-25# 中的 21 栋写进了男生或女生楼号池，直接反推；
 *   没在 main 表出现的 2#/5#/15#/24# 按辅表位置补齐：
 *     2# 男（辅表智能男池）、5# 女（辅表生化女池；辅表土木男池也写了 5#，
 *     与生化女生冲突，按女生楼处理并丢弃土木男生的这条兼容）、
 *     15# 女（辅表范蠡/国医女池）、24# 女（辅表数理/外语/传媒/教师教育女池）。
 *   结果：男生楼 13 栋（1,2,3,4,6,11,12,13,14,17,20,21,22），
 *         女生楼 12 栋（5,7,8,9,10,15,16,18,19,23,24,25）。
 *
 * 关于真实度与脱敏：
 *   - 楼号区间、四人间/六人间、上床下桌/上下铺、独立卫浴/公共卫浴、
 *     是否配电梯、是否有自助洗衣等，参考学校公开的公寓介绍整理；
 *   - 具体哪栋楼住哪些学院、住男生还是女生，依据上述两张图整理，
 *     仅用于本作玩法，不代表学校最新正式安排；
 *   - 不包含任何个人姓名、房间号、监控/门禁点位信息。
 *
 * 引用关系：
 *   allocation[].male/female.primary/compat → list[].id
 *   list[].npcAnchors                       → npcs.list[].id
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const DORMS = {
    version: 2,

    /** 数据来源标注（UI 的「分配依据」处展示） */
    sources: {
      primary: {
        name: '南阳理工学院2026级新生住宿分配一览表',
        short: '2026 分配一览表（主表）',
        rule: '默认楼号池，primary 字段'
      },
      compat: {
        name: '校园平面示意图 · 各学院学生住宿分布',
        short: '各学院住宿分布（辅表）',
        rule: '两表冲突时以主表为准；辅表多出的楼号放 compat，mode=union 才启用'
      }
    },

    /** 本阶段的数据整理说明（UI 的「数据说明」区会读取） */
    sourceNotes: [
      '楼号 → 校区：1#-10# 西北校区，11#-21# 东南校区，22#-25# 东校区（两张图完全一致）。',
      '默认楼号池取《南阳理工学院2026级新生住宿分配一览表》（主表）；辅表《各学院学生住宿分布》与主表不一致的楼号放在 compat 兼容池，默认不参与随机。',
      '把分配模式切到「主池 + 兼容池」时，compat 会并入随机池（同校区内合并，去重后抽取）。',
      '主表没写到的 2#/5#/15#/24# 按辅表补性别：2# 男，5#/15#/24# 女。',
      '辅表土木男生写了 5#，但辅表生化女生也写了 5#；按女生楼处理，5# 只进生化女生兼容池，土木男生这条兼容丢弃（dorms.allocation.civil.male.dropped 有记录）。',
      'dormHistory 字段已预留：本阶段只写大一入学第 1 条，后续学年换宿舍由事件 push 新记录。'
    ],

    /** 楼号 → 校区 的区间定义（1#-10# 西北 / 11#-21# 东南 / 22#-25# 东） */
    campusRanges: [
      { campus: 'nw', from: 1, to: 10, label: '1#-10#' },
      { campus: 'se', from: 11, to: 21, label: '11#-21#' },
      { campus: 'e', from: 22, to: 25, label: '22#-25#' }
    ],

    /** 三个校区的展示信息（地图、UI 都用这里，避免重复写颜色和名字） */
    campuses: {
      nw: { id: 'nw', name: '西北校区', short: '西北', range: '1#-10#', color: '#2f6fed', soft: '#e6eefc' },
      se: { id: 'se', name: '东南校区', short: '东南', range: '11#-21#', color: '#2f9e6e', soft: '#e4f4ec' },
      e: { id: 'e', name: '东校区', short: '东区', range: '22#-25#', color: '#d9822b', soft: '#fbeee1' }
    },

    /**
     * 宿舍楼「活动圈」：决定舍友日常话题、随机事件池与活动权重
     * weights 的键必须落在 activities[].category 的枚举内
     */
    circles: {
      study: {
        name: '自习圈', motto: '图书馆—宿舍两点一线',
        weights: { study: 4, social: 1.2, sport: 0.8, rest: 1.2, parttime: 0.4, life: 1 }
      },
      social: {
        name: '社团圈', motto: '活动、聚餐、排练排到熄灯',
        weights: { study: 0.8, social: 4, sport: 1.2, rest: 1.4, parttime: 0.8, life: 1.2 }
      },
      sport: {
        name: '运动圈', motto: '操场、球场、夜跑三件套',
        weights: { study: 1, social: 1.6, sport: 4, rest: 1.2, parttime: 0.6, life: 1 }
      },
      gamer: {
        name: '开黑圈', motto: '五排上分，快乐且费精力',
        weights: { study: 0.9, social: 2, sport: 0.8, rest: 3.2, parttime: 0.6, life: 1.2 }
      },
      mixed: {
        name: '混合圈', motto: '干啥的都有，热闹不重样',
        weights: { study: 1.6, social: 1.6, sport: 1.4, rest: 1.6, parttime: 0.8, life: 1 }
      }
    },

    /**
     * 室友性格模板：DormSystem 生成室友时按此权重抽取
     * 数值会影响「室友带来的被动加成」，阶段0 只展示不结算
     */
    roommateProfiles: {
      study: { name: '考研型室友', desc: '六点半起床背单词，桌上永远摊着肖四', weight: 2, bonus: { gpa: 0.05, energy: -3 } },
      social: { name: '社牛型室友', desc: '认识半个学院的人，聚餐永远有他', weight: 2, bonus: { social: 6, money: -50 } },
      gamer: { name: '开黑型室友', desc: '键盘声到凌晨一点，但人很好', weight: 2, bonus: { mood: 6, energy: -5 } },
      sport: { name: '运动型室友', desc: '拉你夜跑，顺便监督你吃早饭', weight: 2, bonus: { fitness: 6, mood: 2 } },
      clean: { name: '洁癖型室友', desc: '查寝前会把你的被子叠成豆腐块', weight: 1, bonus: { mood: 3, social: -2 } },
      quiet: { name: '安静型室友', desc: '存在感极低，作息极其规律', weight: 1, bonus: { energy: 4, social: -3 } },
      mixed: { name: '混合型室友', desc: '性格均衡，啥都能聊两句，期末也能拉你一起复习', weight: 2, bonus: { mood: 2, gpa: 0.02 } }
    },

    /** 室友姓名池（虚构，与真实人物无关） */
    roommateNames: {
      男: ['陈牧', '许嘉树', '何一鸣', '梁斯年', '高远', '邵一帆', '秦朗', '孟川'],
      女: ['沈知微', '唐朵', '林初', '苏木', '安然', '柳岸', '余笙', '钟意']
    },

    /**
     * 宿舍楼列表（25 栋）
     * 字段说明：
     *   id / no         节点 id 与楼号，地图节点 id 与之一一对应（'d1' ↔ 1#）
     *   name            楼名（脱敏：只用「N号学生公寓」）
     *   campus          'nw' | 'se' | 'e'（必须与 campusRanges 一致）
     *   gender          '男' | '女'（按两张图的楼号池反推）
     *   capacity        4 | 6 人间
     *   bedType         '上床下桌' | '上下铺'
     *   bathroom         '独立卫浴' | '公共卫浴'
     *   floors / elevator 楼层数、是否有电梯
     *   commuteBias     通勤修正（分钟）：下楼、绕路、等电梯的额外损耗
     *   morningBias     早八迟到率修正（0.01 = 1 个百分点）
     *   circle          活动圈 id → circles
     *   profile         室友性格倾向 id → roommateProfiles
     *   facilities      楼内设施（生活化描述，不含任何安防信息）
     *   tags            玩法标签，供事件匹配
     *   npcAnchors      该楼容易遇到的常驻 NPC（已按新楼栋性别调整）
     */
    list: [
      // ——— 西北校区 1#-10#（男 1,2,3,4,6 ｜ 女 5,7,8,9,10）———
      { id: 'd1',  no: 1,  name: '1号学生公寓',  campus: 'nw', gender: '男', capacity: 4, bedType: '上床下桌', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 0, morningBias: -0.01, circle: 'study', profile: 'study',  facilities: ['自助洗衣', '直饮水', '通宵自习室', '空调'], tags: ['四人间', '离教学楼近'], npcAnchors: [] },
      { id: 'd2',  no: 2,  name: '2号学生公寓',  campus: 'nw', gender: '男', capacity: 4, bedType: '上床下桌', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 0, morningBias: -0.01, circle: 'study', profile: 'clean',  facilities: ['自助洗衣', '直饮水', '通宵自习室', '空调'], tags: ['四人间', '离教学楼近'], npcAnchors: [] },
      { id: 'd3',  no: 3,  name: '3号学生公寓',  campus: 'nw', gender: '男', capacity: 6, bedType: '上下铺', bathroom: '公共卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.01, circle: 'social', profile: 'gamer', facilities: ['楼层公共洗漱间', '自助饮水', '空调'], tags: ['六人间', '热闹'], npcAnchors: [] },
      { id: 'd4',  no: 4,  name: '4号学生公寓',  campus: 'nw', gender: '男', capacity: 6, bedType: '上下铺', bathroom: '公共卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.01, circle: 'gamer',  profile: 'gamer',  facilities: ['楼层公共洗漱间', '自助饮水', '空调'], tags: ['六人间', '开黑'], npcAnchors: ['npc_he'] },
      { id: 'd5',  no: 5,  name: '5号学生公寓',  campus: 'nw', gender: '女', capacity: 6, bedType: '上下铺', bathroom: '公共卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.01, circle: 'sport',  profile: 'sport',  facilities: ['楼层公共洗漱间', '自助饮水', '空调'], tags: ['六人间', '离操场近'], npcAnchors: [] },
      { id: 'd6',  no: 6,  name: '6号学生公寓',  campus: 'nw', gender: '男', capacity: 6, bedType: '上下铺', bathroom: '公共卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.01, circle: 'social', profile: 'social', facilities: ['楼层公共洗漱间', '自助饮水', '空调'], tags: ['六人间', '热闹'], npcAnchors: ['npc_zhou'] },
      { id: 'd7',  no: 7,  name: '7号学生公寓',  campus: 'nw', gender: '女', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.02, circle: 'mixed',  profile: 'study',  facilities: ['自助洗衣', '自助打印机', '楼层自习区', '空调'], tags: ['六人间', '有自习区'], npcAnchors: [] },
      { id: 'd8',  no: 8,  name: '8号学生公寓',  campus: 'nw', gender: '女', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.02, circle: 'mixed',  profile: 'mixed',  facilities: ['自助洗衣', '自助打印机', '楼层自习区', '空调'], tags: ['六人间', '有自习区'], npcAnchors: [] },
      { id: 'd9',  no: 9,  name: '9号学生公寓',  campus: 'nw', gender: '女', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.02, circle: 'study',  profile: 'study',  facilities: ['自助洗衣', '自助打印机', '楼层自习区', '空调'], tags: ['六人间', '考研氛围'], npcAnchors: ['npc_lin'] },
      { id: 'd10', no: 10, name: '10号学生公寓', campus: 'nw', gender: '女', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.02, circle: 'mixed',  profile: 'clean',  facilities: ['自助洗衣', '自助打印机', '楼层自习区', '空调'], tags: ['六人间'], npcAnchors: [] },

      // ——— 东南校区 11#-21#（男 11,12,13,14,17,20,21 ｜ 女 15,16,18,19）———
      { id: 'd11', no: 11, name: '11号学生公寓', campus: 'se', gender: '男', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.03, circle: 'gamer',  profile: 'gamer',  facilities: ['自助洗衣', '直饮水', '楼层自习室', '空调'], tags: ['六人间', '离食堂远'], npcAnchors: [] },
      { id: 'd12', no: 12, name: '12号学生公寓', campus: 'se', gender: '男', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.03, circle: 'mixed',  profile: 'mixed',  facilities: ['自助洗衣', '直饮水', '楼层自习室', '空调'], tags: ['六人间'], npcAnchors: ['npc_gu'] },
      { id: 'd13', no: 13, name: '13号学生公寓', campus: 'se', gender: '男', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.03, circle: 'social', profile: 'social', facilities: ['自助洗衣', '直饮水', '楼层自习室', '空调'], tags: ['六人间', '离食堂近'], npcAnchors: [] },
      { id: 'd14', no: 14, name: '14号学生公寓', campus: 'se', gender: '男', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.03, circle: 'sport',  profile: 'sport',  facilities: ['自助洗衣', '直饮水', '楼层自习室', '空调'], tags: ['六人间', '离教学区近'], npcAnchors: ['npc_he'] },
      { id: 'd15', no: 15, name: '15号学生公寓', campus: 'se', gender: '女', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.03, circle: 'study',  profile: 'study',  facilities: ['自助洗衣', '直饮水', '楼层自习室', '空调'], tags: ['六人间'], npcAnchors: [] },
      { id: 'd16', no: 16, name: '16号学生公寓', campus: 'se', gender: '女', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.03, circle: 'mixed',  profile: 'mixed',  facilities: ['自助洗衣', '直饮水', '楼层自习室', '空调'], tags: ['六人间'], npcAnchors: [] },
      { id: 'd17', no: 17, name: '17号学生公寓', campus: 'se', gender: '男', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.04, circle: 'social', profile: 'social', facilities: ['自助洗衣', '直饮水', '楼层自习室', '空调'], tags: ['六人间'], npcAnchors: ['npc_gu'] },
      { id: 'd18', no: 18, name: '18号学生公寓', campus: 'se', gender: '女', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.03, circle: 'sport',  profile: 'sport',  facilities: ['自助洗衣', '直饮水', '一层四人间', '空调'], tags: ['六人间', '一层四人间'], npcAnchors: [] },
      { id: 'd19', no: 19, name: '19号学生公寓', campus: 'se', gender: '女', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.04, circle: 'social', profile: 'social', facilities: ['自助洗衣', '直饮水', '落地窗', '空调'], tags: ['六人间', '有落地窗'], npcAnchors: ['npc_su'] },
      { id: 'd20', no: 20, name: '20号学生公寓', campus: 'se', gender: '男', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.04, circle: 'mixed',  profile: 'clean',  facilities: ['自助洗衣', '直饮水', '落地窗', '空调'], tags: ['六人间', '有落地窗'], npcAnchors: [] },
      { id: 'd21', no: 21, name: '21号学生公寓', campus: 'se', gender: '男', capacity: 6, bedType: '上下铺', bathroom: '独立卫浴', floors: 6, elevator: false, commuteBias: 1, morningBias: 0.04, circle: 'study',  profile: 'quiet',  facilities: ['自助洗衣', '直饮水', '落地窗', '空调'], tags: ['六人间', '有落地窗'], npcAnchors: [] },

      // ——— 东校区 22#-25#（男 22 ｜ 女 23,24,25；新公寓：上床下桌 + 可洗澡 + 电梯）———
      { id: 'd22', no: 22, name: '22号学生公寓', campus: 'e', gender: '男', capacity: 6, bedType: '上床下桌', bathroom: '独立卫浴', floors: 6, elevator: true, commuteBias: 0, morningBias: 0.03, circle: 'study', profile: 'study',  facilities: ['电梯', '自助打印', '自助洗衣', '直饮水', '空调'], tags: ['上床下桌', '可洗澡', '新宿舍'], npcAnchors: [] },
      { id: 'd23', no: 23, name: '23号学生公寓', campus: 'e', gender: '女', capacity: 6, bedType: '上床下桌', bathroom: '独立卫浴', floors: 6, elevator: true, commuteBias: 0, morningBias: 0.03, circle: 'mixed',  profile: 'mixed',  facilities: ['电梯', '自助打印', '自助洗衣', '直饮水', '空调'], tags: ['上床下桌', '可洗澡', '新宿舍'], npcAnchors: [] },
      { id: 'd24', no: 24, name: '24号学生公寓', campus: 'e', gender: '女', capacity: 6, bedType: '上床下桌', bathroom: '独立卫浴', floors: 6, elevator: true, commuteBias: 0, morningBias: 0.03, circle: 'study', profile: 'clean',  facilities: ['电梯', '自助打印', '自助洗衣', '直饮水', '空调'], tags: ['上床下桌', '可洗澡', '新宿舍'], npcAnchors: ['npc_yu'] },
      { id: 'd25', no: 25, name: '25号学生公寓', campus: 'e', gender: '女', capacity: 6, bedType: '上床下桌', bathroom: '独立卫浴', floors: 6, elevator: true, commuteBias: 0, morningBias: 0.03, circle: 'social', profile: 'social', facilities: ['电梯', '自助打印', '自助洗衣', '直饮水', '空调'], tags: ['上床下桌', '可洗澡', '新宿舍'], npcAnchors: [] }
    ],

    /**
     * 2026 级新生宿舍分配表（15 个学院）
     * 字段：
     *   collegeId      学院 id → colleges[].id
     *   male / female  { primary: [], compat: [] }
     *     primary  主表《2026级新生住宿分配一览表》给出的楼号池（默认启用，多栋则按 seed 随机）
     *     compat   辅表《各学院学生住宿分布》多出来的楼号（默认不启用，mode='union' 时并入）
     *   note           这一行的分配说明（UI 展示）
     *
     * 本阶段不写「大二回迁」规则：主表按 2026 级四/五年住宿直接给出，
     * 后续换宿舍统一记到输出的 dormHistory 字段里（阶段5 由事件触发）。
     */
    allocation: [
      {
        collegeId: 'cs',
        male:   { primary: ['d11', 'd12', 'd17'], compat: ['d13', 'd20'] },
        female: { primary: ['d19'], compat: [] },
        note: '主表：男 11#/12#/17#，女 19#；辅表计软男生另有 13#/20#，放入兼容池。'
      },
      {
        collegeId: 'ai',
        male:   { primary: ['d17'], compat: [] },
        female: { primary: ['d19'], compat: [] },
        note: '主表：男 17#，女 19#（与计软同楼）。辅表没有人工智能学院这一行。'
      },
      {
        collegeId: 'eea',
        male:   { primary: ['d3', 'd4'], compat: ['d2', 'd6'] },
        female: { primary: ['d10'], compat: ['d9'] },
        note: '主表：男 3#/4#，女 10#；辅表「智能」大类男生另含 2#/6#、女生另含 9#。'
      },
      {
        collegeId: 'biz',
        male:   { primary: ['d21'], compat: [] },
        female: { primary: ['d16'], compat: ['d15'] },
        note: '主表：男 21#，女 16#；辅表范蠡女生另含 15#。'
      },
      {
        collegeId: 'med',
        male:   { primary: ['d13'], compat: ['d14'] },
        female: { primary: ['d18'], compat: ['d15'] },
        note: '主表：男 13#，女 18#；辅表国医男生另含 14#、女生另含 15#。'
      },
      {
        collegeId: 'ime',
        male:   { primary: ['d6'], compat: ['d2', 'd3', 'd4'] },
        female: { primary: ['d10'], compat: ['d9'] },
        note: '主表：男 6#，女 10#；辅表「智能」大类男生另含 2#/3#/4#、女生另含 9#。'
      },
      {
        collegeId: 'ie',
        male:   { primary: ['d20'], compat: [] },
        female: { primary: ['d10'], compat: [] },
        note: '主表与辅表一致：男 20#，女 10#。'
      },
      {
        collegeId: 'chem',
        male:   { primary: ['d13', 'd14'], compat: ['d21'] },
        female: { primary: ['d9'], compat: ['d5', 'd10'] },
        note: '主表：男 13#/14#，女 9#；辅表生化男生另含 21#、女生为 5#/10#（与主表差 2 栋）。'
      },
      {
        collegeId: 'arch',
        male:   { primary: ['d17'], compat: [] },
        female: { primary: ['d8'], compat: [] },
        note: '主表与辅表一致：男 17#，女 8#。'
      },
      {
        collegeId: 'civil',
        male:   { primary: ['d1', 'd21'], compat: ['d6'], dropped: [{ dormId: 'd5', reason: '辅表土木男生写了 5#，但辅表生化女生也写了 5#，按女生楼处理并丢弃这条男生兼容' }] },
        female: { primary: ['d8'], compat: [] },
        note: '主表：男 1#/21#，女 8#；辅表土木男生还写了 5#/6#，其中 5# 辅表同时是生化女生楼，按女生楼处理并丢弃该条男生兼容。'
      },
      {
        collegeId: 'dma',
        male:   { primary: ['d14'], compat: [] },
        female: { primary: ['d7', 'd10'], compat: ['d8'] },
        note: '主表：男 14#，女 7#/10#；辅表数媒女生为 7#/8#（与主表互换 8#/10#）。'
      },
      {
        collegeId: 'sci',
        male:   { primary: ['d22'], compat: [] },
        female: { primary: ['d23', 'd25'], compat: ['d24'] },
        note: '主表：男 22#，女 23#/25#；辅表数理女生另含 24#。'
      },
      {
        collegeId: 'lang',
        male:   { primary: ['d22'], compat: [] },
        female: { primary: ['d23', 'd25'], compat: ['d24'] },
        note: '主表：男 22#，女 23#/25#；辅表外语女生另含 24#。'
      },
      {
        collegeId: 'comm',
        male:   { primary: ['d22'], compat: [] },
        female: { primary: ['d23', 'd25'], compat: ['d24'] },
        note: '主表：男 22#，女 23#/25#；辅表传媒女生另含 24#。'
      },
      {
        collegeId: 'edu',
        male:   { primary: ['d22'], compat: [] },
        female: { primary: ['d23', 'd25'], compat: ['d24'] },
        note: '主表：男 22#，女 23#/25#；辅表教师教育女生另含 24#。'
      }
    ],

    /** 每栋楼的容量上限（用于后续满员判定；阶段1 仅作展示，不参与分配） */
    capacityPerDorm: 240
  };

  NLGG.data.dorms = DORMS;
  NLGG.meta.loaded.push('dorms');
})(window);
