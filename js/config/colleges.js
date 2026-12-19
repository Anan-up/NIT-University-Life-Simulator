/**
 * 配置：学院与专业（colleges.js）
 * ------------------------------------------------------------------
 * 本科目录 https://www.nyist.edu.cn/rcpy/bksjy.htm
 * 专业代码和名称核对 https://jwc.nyist.edu.cn/info/1051/10346.htm
 * code 保留前导零。legacyOnly 为旧版额外项，legacyCollegeId 供旧版选项使用，previousCollegeId 仅识别旧档与旧报到链接。
 * 住宿池及学院顺序继续使用原住宿分配表，模拟课程及难度均为游戏设定。
 *
 * 字段说明（colleges[]）：
 *   id          唯一标识
 *   name        学院全称
 *   short       UI 用简称
 *   tags        玩法标签（事件/活动权重会用）
 *   intro       一句话介绍
 *   majorIds    对应的专业 id 列表（包括旧版学院）
 *   startBonus  开局属性修正（在 baseAttributes 上叠加）
 *   注：不再维护「学院所在校区」字段——住宿校区由 dorms.allocation 决定，
 *       同一个学院男女可能住不同校区（如生化、建筑、数媒、信工）。
 *
 * 引用关系：
 *   dorms.allocation[].collegeId → colleges[].id
 *   events / npcs / timeline     → colleges[].id（阶段0 的 13 个旧 id 全部保留）
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const COLLEGES = {
    version: 2,

    /** 本阶段的数据来源与整理说明（UI 的「数据说明」区会读取） */
    sourceNotes: [
      '54 个本科专业按 2026 级住宿表的 15 个学院报到，学制和专业代码沿用 NIT 本科目录。',
      '勾选「显示旧版选项」可选原版额外专业与旧学院组合。已存档的角色保留原有学院和住宿。',
      '电气工程及其自动化、自动化归电气学院，机器人工程归智能制造学院，人工智能独立报到。五年制专业仍按四年八学期结算。'
    ],

    /** 新生的属性基线（阶段3 结算时使用） */
    baseAttributes: {
      gpa: 2.2,      // 绩点：0 ~ 4.0
      energy: 80,    // 精力：0 ~ 100
      mood: 70,      // 心情：0 ~ 100
      money: 1500,   // 金钱：元
      social: 40,    // 社交：0 ~ 100
      fitness: 60,   // 体质：0 ~ 100
      // 扩展进度（阶段3 结算，0 ~ 100）
      cert: 0,       // 证书 / 技能
      internship: 0, // 实习经历
      kaoyan: 0,     // 考研备考
      job: 0,        // 就业准备
      civil: 0,      // 考公备考
      startup: 0,    // 创业 / 自由职业进度（阶段5）
      teacher: 0,
      thesis: 0      // 毕业设计进度
    },

    /** 属性上下限，UI 与结算统一从这里取 */
    attributeBounds: {
      gpa: { min: 0, max: 4.0 },
      energy: { min: 0, max: 100 },
      mood: { min: 0, max: 100 },
      money: { min: 0, max: 99999 },
      social: { min: 0, max: 100 },
      fitness: { min: 0, max: 100 },
      // 扩展进度：0 ~ 100，由 SettlementSystem 统一 clamp
      cert: { min: 0, max: 100 },
      internship: { min: 0, max: 100 },
      kaoyan: { min: 0, max: 100 },
      job: { min: 0, max: 100 },
      civil: { min: 0, max: 100 },
      startup: { min: 0, max: 100 },
      teacher: { min: 0, max: 100 },
      thesis: { min: 0, max: 100 }
    },

    /** 学院列表（顺序 = 主表 2026 级新生住宿分配一览表顺序） */
    colleges: [
      {
        id: 'cs', name: '计算机与软件学院', short: '计软',
        tags: ['工科', '通宵', '内卷'],
        intro: '机房灯常亮，竞赛和实习消息最灵通的一群人。',
        majorIds: ['m_cs', 'm_se', 'm_data', 'm_sec'],
        startBonus: { gpa: 0.05, energy: -5 }
      },
      {
        id: 'ai', name: '人工智能学院', short: 'AI',
        tags: ['工科', '数学', '竞赛', '新学院'],
        intro: '主表 2026 级新增的学院，和计软同一片宿舍区。',
        majorIds: ['m_ai', 'm_robot'],
        startBonus: { gpa: 0.08, energy: -4 }
      },
      {
        id: 'eea', name: '电气工程及自动化学院', short: '电气',
        tags: ['工科', '强电', '实验多', '早八多'],
        intro: '和电路、电机、PLC 打交道，实验报告一摞一摞交。',
        majorIds: ['m_elec', 'm_auto'],
        startBonus: { gpa: 0.04, energy: -3 }
      },
      {
        id: 'biz', name: '范蠡商学院', short: '商院',
        tags: ['商科', '活动多', '考证'],
        intro: '案例分析、路演、社团联谊，PPT 生产力极高。',
        majorIds: ['m_econ', 'm_biz', 'm_mkt', 'm_fin', 'm_ec', 'm_bda'],
        startBonus: { social: 8, money: 200 }
      },
      {
        id: 'med', name: '张仲景国医国药学院', short: '国医',
        tags: ['医学', '背诵多', '五年制'],
        intro: '背方剂、认药材，走廊里都是小声背书的人。',
        majorIds: ['m_food', 'm_tcm', 'm_tcmm', 'm_nurse', 'm_nutr'],
        startBonus: { gpa: 0.1, mood: -3 }
      },
      {
        id: 'ime', name: '智能制造学院', short: '智造',
        tags: ['工科', '实训多', '早八多'],
        intro: '从机械制图到材料成型、传感器和机器人，实训室里总有小组在赶进度。',
        majorIds: ['m_mech', 'm_mold', 'm_sense', 'm_robot', 'm_ime'],
        startBonus: { fitness: 4, gpa: 0.05 }
      },
      {
        id: 'ie', name: '信息工程学院', short: '信工',
        tags: ['工科', '实验多', '信号差'],
        intro: '和示波器、光纤、通信协议打交道的学院。',
        majorIds: ['m_comm', 'm_tele', 'm_oe', 'm_iot', 'm_inst'],
        startBonus: { gpa: 0.08 }
      },
      {
        id: 'chem', name: '生物与化学工程学院', short: '生化',
        tags: ['实验多', '白大褂'],
        intro: '实验室里闻得到的不只是青春的味道。',
        majorIds: ['m_appchem', 'm_chemeng', 'm_bio', 'm_chemeng_coop', 'm_appchem_coop'],
        startBonus: { gpa: 0.06 }
      },
      {
        id: 'arch', name: '建筑学院', short: '建筑',
        tags: ['工科', '通宵画图', '五年制'],
        intro: '图纸比被子多，评图前夜最热闹。',
        majorIds: ['m_arch', 'm_plan', 'm_heritage', 'm_env'],
        startBonus: { gpa: 0.03, energy: -8 }
      },
      {
        id: 'civil', name: '土木工程学院', short: '土木',
        tags: ['工科', '实训多', '工地'],
        intro: '测量、材料、结构，实习要去工地晒一晒。',
        majorIds: ['m_civil', 'm_water', 'm_bridge', 'm_project'],
        startBonus: { fitness: 6 }
      },
      {
        id: 'dma', name: '数字媒体与艺术设计学院', short: '数媒',
        tags: ['艺术', '通宵画图', '作品集'],
        intro: '画板、模型、渲染队列，宿舍常备咖啡和护眼灯。',
        majorIds: ['m_dmt', 'm_anim', 'm_visual', 'm_vr', 'm_dma_coop'],
        startBonus: { mood: 5, energy: -4 }
      },
      {
        id: 'sci', name: '数理学院', short: '数理',
        tags: ['理科', '推导多'],
        intro: '公式写得比字好看，考试周图书馆常客。',
        majorIds: ['m_math', 'm_stat', 'm_newenergy'],
        startBonus: { gpa: 0.1 }
      },
      {
        id: 'lang', name: '外国语学院', short: '外院',
        tags: ['外语', '早读', '女生多'],
        intro: '晨读声从教学楼一楼一直飘到五楼。',
        majorIds: ['m_eng', 'm_jp', 'm_beng'],
        startBonus: { social: 4, gpa: 0.05 }
      },
      {
        id: 'comm', name: '传媒学院', short: '传媒',
        tags: ['艺术', '拍摄多', '活动多'],
        intro: '扛着相机和三脚架满校园跑的人。',
        majorIds: ['m_chn', 'm_bd', 'm_bc', 'm_nm', 'm_law'],
        startBonus: { social: 8, mood: 4 }
      },
      {
        id: 'edu', name: '教师教育学院', short: '教院',
        tags: ['师范', '练讲课'],
        intro: '三笔字、说课、试讲，走廊里都是练普通话的声音。',
        majorIds: ['m_pre', 'm_primary', 'm_music'],
        startBonus: { social: 5, mood: 3 }
      }
    ],

    /**
     * 专业列表（平铺，便于校验与引用；本科 54 个，另有 6 个旧版选项）
     * 字段：
     *   id / collegeId / name   标识、所属学院、专业全称
     *   degree                  学位门类
     *   durationYears           学制（按本科页面标注；主线统一按 4 年 8 学期结算）
     *   difficulty              1~5 课程难度（玩法数值）
     *   gpaWeight               0.8~1.2 绩点获取系数
     *   courseLoad              'light' | 'normal' | 'heavy'
     *   examStyle               考试形式描述
     *   gradPaths               { kaoyan, job, civil } 毕业去向倾向权重
     *   tags / desc             玩法标签 / 一句话简介
     */
    majors: [
      { id: 'm_cs', collegeId: 'cs', code: '080901', name: '计算机科学与技术', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 1.0, courseLoad: 'normal', examStyle: '闭卷 + 上机', gradPaths: { kaoyan: 0.45, job: 0.55, civil: 0.15 }, tags: ['代码', '竞赛'], desc: '408 考研大户，也是实习群里最活跃的。' },
      { id: 'm_se', collegeId: 'cs', code: '080902', name: '软件工程', degree: '工学', durationYears: 4, difficulty: 3, gpaWeight: 1.05, courseLoad: 'heavy', examStyle: '项目 + 上机', gradPaths: { kaoyan: 0.3, job: 0.7, civil: 0.1 }, tags: ['代码', '项目'], desc: '课程设计一个接一个，简历上能写的也多。' },
      { id: 'm_data', collegeId: 'cs', code: '080910T', name: '数据科学与大数据技术', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'normal', examStyle: '闭卷 + 项目', gradPaths: { kaoyan: 0.35, job: 0.55, civil: 0.15 }, tags: ['数据', '代码'], desc: '统计、分布式、机器学习都要碰一点。' },
      { id: 'm_sec', collegeId: 'cs', code: '080911TK', name: '网络空间安全', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 1.0, courseLoad: 'normal', examStyle: '闭卷 + 攻防实验', gradPaths: { kaoyan: 0.4, job: 0.5, civil: 0.25 }, tags: ['竞赛', 'CTF'], desc: '打比赛比上课更积极的一门专业。' },
      { id: 'm_iot', collegeId: 'ie', code: '080905', legacyCollegeId: 'cs', name: '物联网工程', degree: '工学', durationYears: 4, difficulty: 3, gpaWeight: 1.0, courseLoad: 'normal', examStyle: '闭卷 + 项目', gradPaths: { kaoyan: 0.3, job: 0.6, civil: 0.15 }, tags: ['嵌入式', '项目'], desc: '传感器、嵌入式、云平台，软硬都要碰。' },

      { id: 'm_ai', collegeId: 'ai', code: '080717T', previousCollegeId: 'cs', name: '人工智能', degree: '工学', durationYears: 4, difficulty: 5, gpaWeight: 0.9, courseLoad: 'heavy', examStyle: '闭卷 + 大作业', gradPaths: { kaoyan: 0.55, job: 0.4, civil: 0.1 }, tags: ['数学', '竞赛'], desc: '数学课不少，GPU 资源永远要抢。' },
      { id: 'm_robot', collegeId: 'ime', code: '080803T', legacyCollegeId: 'ai', name: '机器人工程', degree: '工学', durationYears: 4, difficulty: 5, gpaWeight: 0.9, courseLoad: 'heavy', examStyle: '闭卷 + 实训', gradPaths: { kaoyan: 0.4, job: 0.5, civil: 0.1 }, tags: ['竞赛', '实训'], desc: '新工科专业，实验室里有会走路的东西。' },

      { id: 'm_elec', collegeId: 'eea', code: '080601', previousCollegeId: 'ime', name: '电气工程及其自动化', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '闭卷 + 实验报告', gradPaths: { kaoyan: 0.3, job: 0.65, civil: 0.2 }, tags: ['电路', '实验'], desc: '强电弱电一起学，电网和工厂都要人。' },
      { id: 'm_auto', collegeId: 'eea', code: '080801', previousCollegeId: 'ime', name: '自动化', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 1.0, courseLoad: 'normal', examStyle: '闭卷 + 课设', gradPaths: { kaoyan: 0.35, job: 0.55, civil: 0.15 }, tags: ['控制', '实验'], desc: '控制理论、单片机、PLC，什么都得会一点。' },

      { id: 'm_biz', collegeId: 'biz', code: '120201K', name: '工商管理', degree: '管理学', durationYears: 4, difficulty: 2, gpaWeight: 1.1, courseLoad: 'light', examStyle: '案例 + 汇报', gradPaths: { kaoyan: 0.2, job: 0.65, civil: 0.35 }, tags: ['活动多', '商科'], desc: '战略、组织、人力都要学，小组作业很多。' },
      { id: 'm_fin', collegeId: 'biz', code: '120204', name: '财务管理', degree: '管理学', durationYears: 4, difficulty: 3, gpaWeight: 1.05, courseLoad: 'normal', examStyle: '闭卷 + 案例', gradPaths: { kaoyan: 0.25, job: 0.55, civil: 0.4 }, tags: ['考证', '商科'], desc: '初级会计、CPA，考证路线清晰。' },
      { id: 'm_bda', collegeId: 'biz', code: '120108T', name: '大数据管理与应用', degree: '管理学', durationYears: 4, difficulty: 3, gpaWeight: 1.05, courseLoad: 'normal', examStyle: '闭卷 + 上机', gradPaths: { kaoyan: 0.3, job: 0.55, civil: 0.25 }, tags: ['数据', '商科'], desc: '管理学打底，SQL 和 Python 也得会。' },
      { id: 'm_mkt', collegeId: 'biz', code: '120202', name: '市场营销', degree: '管理学', durationYears: 4, difficulty: 2, gpaWeight: 1.1, courseLoad: 'light', examStyle: '案例 + 汇报', gradPaths: { kaoyan: 0.15, job: 0.75, civil: 0.25 }, tags: ['活动多', '商科'], desc: 'PPT、路演、实习，人脉就是生产力。' },
      { id: 'm_econ', collegeId: 'biz', code: '020401', name: '国际经济与贸易', degree: '经济学', durationYears: 4, difficulty: 3, gpaWeight: 1.05, courseLoad: 'normal', examStyle: '闭卷 + 论文', gradPaths: { kaoyan: 0.25, job: 0.55, civil: 0.35 }, tags: ['外语', '商科'], desc: '英语和单证都要过关。' },

      { id: 'm_tcm', collegeId: 'med', code: '100501K', name: '中医学', degree: '医学', durationYears: 5, difficulty: 5, gpaWeight: 0.9, courseLoad: 'heavy', examStyle: '闭卷 + 背诵', gradPaths: { kaoyan: 0.5, job: 0.35, civil: 0.2 }, tags: ['背诵', '五年制'], desc: '经典要背，方剂要背，五年制。' },
      { id: 'm_tcmm', collegeId: 'med', code: '100801', name: '中药学', degree: '理学', durationYears: 4, difficulty: 4, gpaWeight: 1.0, courseLoad: 'heavy', examStyle: '闭卷 + 实验', gradPaths: { kaoyan: 0.4, job: 0.45, civil: 0.2 }, tags: ['实验', '药材'], desc: '认药、炮制、成分分析，实验室有药香。' },
      { id: 'm_nurse', collegeId: 'med', code: '101101K', name: '护理学', degree: '理学', durationYears: 4, difficulty: 3, gpaWeight: 1.05, courseLoad: 'heavy', examStyle: '实操 + 闭卷', gradPaths: { kaoyan: 0.25, job: 0.6, civil: 0.25 }, tags: ['医学', '实操'], desc: '实训课排得很满，实习要在医院倒班。' },
      { id: 'm_food', collegeId: 'med', code: '082701', name: '食品科学与工程', degree: '工学', durationYears: 4, difficulty: 3, gpaWeight: 1.05, courseLoad: 'normal', examStyle: '闭卷 + 实验', gradPaths: { kaoyan: 0.3, job: 0.6, civil: 0.2 }, tags: ['实验', '质检'], desc: '做吃的也要做检测，实验室里味道不错。' },
      { id: 'm_nutr', collegeId: 'med', code: '082710T', name: '食品营养与健康', degree: '工学', durationYears: 4, difficulty: 3, gpaWeight: 1.05, courseLoad: 'normal', examStyle: '闭卷 + 报告', gradPaths: { kaoyan: 0.3, job: 0.55, civil: 0.25 }, tags: ['实验', '健康'], desc: '营养配餐、食品检测，实验报告写到手软。' },

      { id: 'm_mech', collegeId: 'ime', code: '080202', name: '机械设计制造及其自动化', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '闭卷 + 课程设计', gradPaths: { kaoyan: 0.35, job: 0.6, civil: 0.15 }, tags: ['制图', '实训'], desc: '画图、做工装、跑机床，手上永远有油。' },
      { id: 'm_mold', collegeId: 'ime', code: '080203', name: '材料成型及控制工程', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '闭卷 + 实训', gradPaths: { kaoyan: 0.3, job: 0.65, civil: 0.15 }, tags: ['制图', '实训'], desc: '模具、焊接、成型工艺，车间和图纸两头跑。' },
      { id: 'm_ime', collegeId: 'ime', legacyOnly: true, name: '智能制造工程', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 1.0, courseLoad: 'heavy', examStyle: '闭卷 + 项目', gradPaths: { kaoyan: 0.35, job: 0.55, civil: 0.15 }, tags: ['新工科', '实训'], desc: '产线、工业机器人、工业软件，新工科的代表。' },

      { id: 'm_oe', collegeId: 'ie', code: '080705', name: '光电信息科学与工程', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '闭卷 + 实验', gradPaths: { kaoyan: 0.4, job: 0.5, civil: 0.15 }, tags: ['光学', '实验'], desc: '光学、激光、光纤，实验室里调光路。' },
      { id: 'm_inst', collegeId: 'ie', legacyOnly: true, name: '精密仪器工程', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '闭卷 + 实验', gradPaths: { kaoyan: 0.35, job: 0.55, civil: 0.15 }, tags: ['仪器', '实验'], desc: '测量、传感、精密机械，误差要抠到小数点后。' },
      { id: 'm_tele', collegeId: 'ie', code: '080703', name: '通信工程', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 1.0, courseLoad: 'normal', examStyle: '闭卷 + 实验', gradPaths: { kaoyan: 0.35, job: 0.5, civil: 0.2 }, tags: ['信号', '实验'], desc: '信号与系统、通信原理，公式推导是日常。' },
      { id: 'm_comm', collegeId: 'ie', code: '080701', name: '电子信息工程', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '闭卷 + 实验', gradPaths: { kaoyan: 0.35, job: 0.55, civil: 0.15 }, tags: ['电路', '实验'], desc: '焊板子、调电路，实验室常驻人口。' },

      { id: 'm_chemeng', collegeId: 'chem', code: '081301', name: '化学工程与工艺', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '闭卷 + 课程设计', gradPaths: { kaoyan: 0.35, job: 0.55, civil: 0.15 }, tags: ['实验', '实训'], desc: '化工原理 + 工厂实习，安全第一。' },
      { id: 'm_chemeng_coop', collegeId: 'chem', legacyOnly: true, name: '化学工程与工艺（中外合作办学）', degree: '工学', durationYears: 4, difficulty: 3, gpaWeight: 1.05, courseLoad: 'normal', examStyle: '闭卷 + 报告 + 外语', gradPaths: { kaoyan: 0.3, job: 0.5, civil: 0.15 }, tags: ['实验', '外语', '高学费'], desc: '中外合作项目，课程里混着外教和英文教材。' },
      { id: 'm_appchem_coop', collegeId: 'chem', legacyOnly: true, name: '应用化学（中外合作）', degree: '理学', durationYears: 4, difficulty: 3, gpaWeight: 1.05, courseLoad: 'heavy', examStyle: '实验 + 报告', gradPaths: { kaoyan: 0.4, job: 0.4, civil: 0.15 }, tags: ['实验', '外语', '高学费'], desc: '实验课占比高，英文文献读得比同学早。' },

      { id: 'm_heritage', collegeId: 'arch', code: '082804T', name: '历史建筑保护工程', degree: '工学', durationYears: 5, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '测绘 + 设计', gradPaths: { kaoyan: 0.35, job: 0.5, civil: 0.2 }, tags: ['测绘', '古建'], desc: '测古建、画测绘图，假期往村落和祠堂跑。' },
      { id: 'm_env', collegeId: 'arch', code: '130503', name: '环境设计', degree: '艺术学', durationYears: 4, difficulty: 3, gpaWeight: 1.05, courseLoad: 'normal', examStyle: '作品展', gradPaths: { kaoyan: 0.25, job: 0.65, civil: 0.15 }, tags: ['作品集', '通宵画图'], desc: '室内、景观、软装，效果图要好看。' },
      { id: 'm_arch', collegeId: 'arch', code: '082801', name: '建筑学', degree: '工学、建筑学', durationYears: 5, difficulty: 5, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '评图 + 快题', gradPaths: { kaoyan: 0.4, job: 0.5, civil: 0.15 }, tags: ['通宵画图', '五年制'], desc: '五年制，图板和丁字尺是标配。' },

      { id: 'm_civil', collegeId: 'civil', code: '081001', name: '土木工程', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '闭卷 + 课程设计', gradPaths: { kaoyan: 0.3, job: 0.65, civil: 0.25 }, tags: ['工地', '实训'], desc: '三大力学 + 测量实习，晒得最黑的一群人。' },
      { id: 'm_bridge', collegeId: 'civil', code: '081006T', name: '道路桥梁与渡河工程', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '闭卷 + 设计', gradPaths: { kaoyan: 0.3, job: 0.6, civil: 0.25 }, tags: ['工地', '设计'], desc: '桥和路都归你管，实习在野外。' },
      { id: 'm_water', collegeId: 'civil', code: '081003', name: '给排水科学与工程', degree: '工学', durationYears: 4, difficulty: 3, gpaWeight: 1.0, courseLoad: 'normal', examStyle: '闭卷 + 设计', gradPaths: { kaoyan: 0.3, job: 0.55, civil: 0.25 }, tags: ['实验', '设计'], desc: '水处理、管网、消防，冷门但稳定。' },

      { id: 'm_dmt', collegeId: 'dma', code: '080906', name: '数字媒体技术', degree: '工学', durationYears: 4, difficulty: 3, gpaWeight: 1.0, courseLoad: 'normal', examStyle: '作品 + 上机', gradPaths: { kaoyan: 0.3, job: 0.6, civil: 0.1 }, tags: ['作品集', '代码'], desc: '既写代码又做设计，两边都能沾一点。' },
      { id: 'm_visual', collegeId: 'dma', code: '130502', name: '视觉传达设计', degree: '艺术学', durationYears: 4, difficulty: 3, gpaWeight: 1.1, courseLoad: 'normal', examStyle: '作品展', gradPaths: { kaoyan: 0.25, job: 0.65, civil: 0.15 }, tags: ['作品集', '接单'], desc: '排版、配色、改稿，甲方永远有下一个想法。' },
      { id: 'm_anim', collegeId: 'dma', code: '130310', name: '动画', degree: '艺术学', durationYears: 4, difficulty: 4, gpaWeight: 1.05, courseLoad: 'heavy', examStyle: '作品展', gradPaths: { kaoyan: 0.25, job: 0.65, civil: 0.1 }, tags: ['通宵画图', '作品集'], desc: '帧数是一帧一帧熬出来的。' },
      { id: 'm_vr', collegeId: 'dma', code: '080916T', name: '虚拟现实技术', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '作品 + 答辩', gradPaths: { kaoyan: 0.3, job: 0.6, civil: 0.1 }, tags: ['作品集', '实验室'], desc: '建模、引擎、交互，设备要预约。' },
      { id: 'm_dma_coop', collegeId: 'dma', legacyOnly: true, name: '数字媒体艺术（中外合作）', degree: '艺术学', durationYears: 4, difficulty: 3, gpaWeight: 1.1, courseLoad: 'normal', examStyle: '作品展 + 外语陈述', gradPaths: { kaoyan: 0.25, job: 0.6, civil: 0.1 }, tags: ['作品集', '外语', '高学费'], desc: '中外合作项目，作品集和英文陈述都要准备。' },

      { id: 'm_math', collegeId: 'sci', code: '070101', name: '数学与应用数学', degree: '理学', durationYears: 4, difficulty: 5, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '闭卷', gradPaths: { kaoyan: 0.45, job: 0.3, civil: 0.2 }, tags: ['推导', '考研'], desc: '数学分析、实变函数，图书馆固定座位。' },
      { id: 'm_stat', collegeId: 'sci', code: '071202', name: '应用统计学', degree: '理学', durationYears: 4, difficulty: 4, gpaWeight: 1.0, courseLoad: 'normal', examStyle: '闭卷 + 上机', gradPaths: { kaoyan: 0.35, job: 0.45, civil: 0.25 }, tags: ['数据', '代码'], desc: '统计 + 编程，数据分析岗的对口专业。' },
      { id: 'm_newenergy', collegeId: 'sci', code: '080414T', name: '新能源材料与器件', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '闭卷 + 实验', gradPaths: { kaoyan: 0.4, job: 0.5, civil: 0.15 }, tags: ['材料', '实验', '新工科'], desc: '电池、光伏、储能材料，实验室里磨样品。' },

      { id: 'm_eng', collegeId: 'lang', code: '050201', name: '英语', degree: '文学', durationYears: 4, difficulty: 3, gpaWeight: 1.05, courseLoad: 'normal', examStyle: '闭卷 + 口试', gradPaths: { kaoyan: 0.3, job: 0.5, civil: 0.3 }, tags: ['外语', '早读'], desc: '专四专八、口语角，晨读打卡四年。' },
      { id: 'm_jp', collegeId: 'lang', code: '050207', name: '日语', degree: '文学', durationYears: 4, difficulty: 4, gpaWeight: 1.0, courseLoad: 'normal', examStyle: '闭卷 + 口试', gradPaths: { kaoyan: 0.3, job: 0.5, civil: 0.25 }, tags: ['外语', '早读'], desc: '从五十音图开始，N1 是终极目标。' },

      { id: 'm_chn', collegeId: 'comm', code: '050101', name: '汉语言文学', degree: '文学', durationYears: 4, difficulty: 3, gpaWeight: 1.05, courseLoad: 'normal', examStyle: '闭卷 + 论文', gradPaths: { kaoyan: 0.35, job: 0.4, civil: 0.4 }, tags: ['写作', '背诵', '考公'], desc: '古代文学、现当代、语言学，背书和写论文两不误。' },
      { id: 'm_bd', collegeId: 'comm', code: '130305', name: '广播电视编导', degree: '艺术学', durationYears: 4, difficulty: 3, gpaWeight: 1.05, courseLoad: 'normal', examStyle: '作品 + 答辩', gradPaths: { kaoyan: 0.25, job: 0.65, civil: 0.2 }, tags: ['艺术', '拍摄多'], desc: '写脚本、扛机器、熬夜剪片。' },
      { id: 'm_nm', collegeId: 'comm', code: '050306', name: '网络与新媒体', degree: '文学', durationYears: 4, difficulty: 2, gpaWeight: 1.1, courseLoad: 'light', examStyle: '作品 + 运营数据', gradPaths: { kaoyan: 0.25, job: 0.65, civil: 0.25 }, tags: ['新媒体', '活动多'], desc: '做号、拍视频、拉数据，追热点是功课。' },
      { id: 'm_bc', collegeId: 'comm', code: '130309', name: '播音与主持艺术', degree: '艺术学', durationYears: 4, difficulty: 3, gpaWeight: 1.1, courseLoad: 'normal', examStyle: '实操 + 作品', gradPaths: { kaoyan: 0.2, job: 0.7, civil: 0.2 }, tags: ['艺术', '活动多'], desc: '练声、出镜、剪片子，校园晚会常客。' },
      { id: 'm_law', collegeId: 'comm', legacyOnly: true, name: '法学', degree: '法学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '闭卷 + 案例', gradPaths: { kaoyan: 0.35, job: 0.4, civil: 0.5 }, tags: ['背诵', '法考', '考公'], desc: '法条要背，案例要析，法考是绕不开的坎。' },

      { id: 'm_primary', collegeId: 'edu', code: '040107', name: '小学教育', degree: '教育学', durationYears: 4, difficulty: 3, gpaWeight: 1.05, courseLoad: 'normal', examStyle: '试讲 + 论文', gradPaths: { kaoyan: 0.35, job: 0.45, civil: 0.5 }, tags: ['师范', '试讲'], desc: '普通话、三笔字、说课，教资必考。' },
      { id: 'm_music', collegeId: 'edu', code: '130202', name: '音乐学', degree: '艺术学', durationYears: 4, difficulty: 3, gpaWeight: 1.1, courseLoad: 'normal', examStyle: '技能展示 + 论文', gradPaths: { kaoyan: 0.2, job: 0.55, civil: 0.35 }, tags: ['师范', '才艺'], desc: '声乐、器乐、教学法，琴房要提前占。' },

      // 新增专业只追加到末尾，保留旧课表的轮换序号。
      { id: 'm_sense', collegeId: 'ime', code: '080303T', name: '智能感知工程', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '笔试 + 项目', gradPaths: { kaoyan: 0.4, job: 0.5, civil: 0.1 }, tags: ['传感器', '实训'], desc: '设计一盏感应灯，演示当天却只有路过的猫能把它点亮。' },
      { id: 'm_plan', collegeId: 'arch', code: '082802', name: '城乡规划', degree: '工学', durationYears: 5, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '调研 + 评图', gradPaths: { kaoyan: 0.35, job: 0.4, civil: 0.25 }, tags: ['调研', '制图'], desc: '从校门口的早高峰入手，画出行人愿意走的路。' },
      { id: 'm_project', collegeId: 'civil', code: '120103', name: '工程管理', degree: '工学', durationYears: 4, difficulty: 3, gpaWeight: 1, courseLoad: 'normal', examStyle: '案例 + 课程设计', gradPaths: { kaoyan: 0.25, job: 0.5, civil: 0.25 }, tags: ['造价', '进度'], desc: '给教学楼排工期时，才知道小组作业最难估算的是队友的进度。' },
      { id: 'm_appchem', collegeId: 'chem', code: '070302', name: '应用化学', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '笔试 + 实验报告', gradPaths: { kaoyan: 0.45, job: 0.4, civil: 0.15 }, tags: ['分析', '实验'], desc: '同一份样品测了三回，终于看懂报告里那一栏误差分析。' },
      { id: 'm_bio', collegeId: 'chem', code: '083001', name: '生物工程', degree: '工学', durationYears: 4, difficulty: 4, gpaWeight: 0.95, courseLoad: 'heavy', examStyle: '笔试 + 报告', gradPaths: { kaoyan: 0.45, job: 0.4, civil: 0.15 }, tags: ['工程', '数据'], desc: '小组汇报从一张数据图开始，最后半小时都在统一坐标轴。' },
      { id: 'm_ec', collegeId: 'biz', code: '120801', name: '电子商务', degree: '管理学', durationYears: 4, difficulty: 3, gpaWeight: 1, courseLoad: 'normal', examStyle: '策划案 + 沙盘', gradPaths: { kaoyan: 0.2, job: 0.65, civil: 0.15 }, tags: ['运营', '策划'], desc: '模拟店铺的第一批顾客来自宿舍群，第二批要靠自己想办法。' },
      { id: 'm_pre', collegeId: 'edu', code: '040106', name: '学前教育', degree: '教育学', durationYears: 4, difficulty: 3, gpaWeight: 1, courseLoad: 'normal', examStyle: '活动设计 + 试讲', gradPaths: { kaoyan: 0.25, job: 0.45, civil: 0.3 }, tags: ['师范', '试讲'], desc: '带着手偶去试讲，发现台下扮演小朋友的室友早已准备好十万个为什么。' },
      { id: 'm_beng', collegeId: 'lang', code: '050262', name: '商务英语', degree: '文学', durationYears: 4, difficulty: 3, gpaWeight: 1, courseLoad: 'normal', examStyle: '口试 + 商务写作', gradPaths: { kaoyan: 0.25, job: 0.55, civil: 0.2 }, tags: ['早读', '外贸'], desc: '晨读练报价，下午模拟谈判，晚上改一封只有五行的英文邮件。' }
    ]
  };

  NLGG.data.colleges = COLLEGES;
  NLGG.meta.loaded.push('colleges');
})(window);
