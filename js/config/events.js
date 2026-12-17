/**
 * 配置：事件（events.js · 阶段4 扩展）
 * ------------------------------------------------------------------
 * 事件分三类（type）：
 *   'key'    关键事件：按 timeline.terms[].keyEventIds 与学期/周窗口触发，是主线骨架
 *            （按学年：大一适应、大二专业课与四六级、大三实习与分流、大四毕设与秋招）
 *   'random' 随机事件：满足条件且通过概率判定时抽取，受次数/冷却/每周上限约束
 *   'chain'  链式事件：前置事件 + 剧情标记满足后才出现（对应 chains 配置）
 *
 * 触发条件（EventSystem.matches / canFire 逐项检查）：
 *   grade       年级 1~4（严格相等，跨学年不会串）
 *   term        学期序号 1~8（写了就严格相等）
 *   weekRange   [minWeek, maxWeek] 学期内代表周区间（1-based）
 *   slots       可触发时段：morning / afternoon / evening / weekend
 *   locationIds 可触发地点（支持 '@dorm' = 玩家当前宿舍）
 *   require     { colleges, gender, minAttrs, maxAttrs, flags, notFlags,
 *                 minFavor: { npcId: 数值 }, minLate, preEvents: [事件id], notEvents: [事件id] }
 *   chance      每次满足条件时的触发概率（0~1，关键/链式默认 1）
 *
 * 防重复刷屏（阶段4）：
 *   once        是否只触发一次（true → maxTimes = 1）
 *   maxTimes    最多触发次数（随机事件默认 2）
 *   cooldownSlots 同一事件两次触发至少间隔多少个时间槽（默认随机 32 槽 = 2 周）
 *   meta.defaults.maxRandomPerWeek 每周随机事件上限（默认 1）
 *   meta.defaults.maxEventsPerSlot 每个时间槽最多触发 1 个事件
 *
 * 字段说明：
 *   id / title / type / grade / term / weekRange / slots / locationIds / npc
 *   weight      随机权重（仅 random / chain 用）
 *   desc        场景描述
 *   choices[]   选项：{ text, require, effects, favor, flags, result }
 *               effects 键必须在 NLGG.ATTR_KEYS 内（含考研/就业/考公/实习/毕设/证书去向进度）
 *               favor   { npcId: 增减值 }，由 NpcSystem 落到 state.npcFavor
 *               flags   写入 state.flags 的剧情标记
 *               result  选择后的结果文案（写入事件历史与日志，保证结果可追踪）
 *   tags        标签（学年 / 主题）
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  /** 常用地点集合，避免每条事件重复抄一遍 */
  const TEACH = ['nw_teach1', 'se_teach3', 'se_teach4', 'se_teach14', 'e_teach5'];
  const LIB = ['nw_lib', 'se_lib', 'e_lib'];
  const LAB = ['se_lab', 'e_lab'];

  const EVENTS = {
    version: 2,

    meta: {
      /** 防刷屏与概率默认参数（EventSystem 读取） */
      defaults: {
        randomChance: 0.35,
        randomMaxTimes: 2,
        randomCooldownSlots: 32,
        chainMaxTimes: 1,
        chainCooldownSlots: 16,
        maxRandomPerWeek: 1,
        maxEventsPerSlot: 1
      },

      /**
       * 每学年的代表事件：阶段4 验收要求（id 必须存在，grade 必须一致）
       * 大一：点名 / 突击小测 / 社团招新 / 室友借笔记 / 早八迟到
       * 大二：四六级报名 / 竞赛组队 / 专业课大作业 / 社团换届
       * 大三：实习面试 / 考研就业分流 / 实验室招募 / 兼职纠纷
       * 大四：秋招 / 毕设选题 / 答辩 / 毕业散伙饭
       */
      coreByGrade: {
        1: [
          { topic: '点名', id: 'ev_g1_rollcall' },
          { topic: '突击小测', id: 'ev_g1_quiz' },
          { topic: '社团招新', id: 'ev_g1_club_fair' },
          { topic: '室友借笔记', id: 'ev_g1_borrow_notes' },
          { topic: '早八迟到', id: 'ev_g1_late' }
        ],
        2: [
          { topic: '四六级报名', id: 'ev_g2_cet4' },
          { topic: '竞赛组队', id: 'ev_g2_contest_invite' },
          { topic: '专业课大作业', id: 'ev_g2_big_homework' },
          { topic: '社团换届', id: 'ev_g2_club_election' }
        ],
        3: [
          { topic: '实习面试', id: 'ev_g3_intern' },
          { topic: '毕业去向分流', id: 'ev_g3_branch' },
          { topic: '实验室招募', id: 'ev_g3_lab_recruit' },
          { topic: '兼职纠纷', id: 'ev_g3_parttime_dispute' }
        ],
        4: [
          { topic: '秋招', id: 'ev_g4_autumn' },
          { topic: '毕设选题', id: 'ev_g4_thesis' },
          { topic: '答辩', id: 'ev_g4_defense' },
          { topic: '毕业散伙饭', id: 'ev_g4_farewell' }
        ]
      }
    },

    /** 事件类型字典 */
    types: {
      key: { name: '关键事件', color: '#c2410c' },
      random: { name: '随机事件', color: '#2f6fed' },
      chain: { name: '后续事件', color: '#7c3aed' }
    },

    list: [
      // ============================ 大一：适应期 ============================
      {
        id: 'ev_g1_military', title: '军训第一天', type: 'key', grade: 1, term: 1,
        weekRange: [1, 1], slots: ['morning', 'afternoon'],
        locationIds: ['nw_field', 'se_stadium'], once: true, chance: 1, weight: 100,
        desc: '九月的太阳还很毒，教官让所有人站军姿，二十分钟起步。你前面的同学已经开始抖了。',
        choices: [
          { text: '咬牙站到最后', effects: { fitness: 5, energy: -10, mood: -2 }, result: '你成了方阵里站得最直的那个，教官多看了你两眼。' },
          { text: '悄悄把重心换到另一条腿', effects: { fitness: 2, energy: -5, mood: 2 }, result: '教官瞥了你一眼，没说什么。混过去也是一种本事。' },
          { text: '装头晕去医务室', effects: { energy: 4, mood: 3, fitness: -3, social: -2 }, result: '你在医务室躺了一下午，回去被室友笑了一整晚。' }
        ],
        tags: ['大一', '军训']
      },
      {
        id: 'ev_g1_first8', title: '第一次早八', type: 'key', grade: 1, term: 1,
        weekRange: [2, 2], slots: ['morning'], locationIds: TEACH, once: true, chance: 1, weight: 100,
        desc: '七点四十，闹钟响第三遍。从宿舍到教学楼要走一段路，室友还在上铺打呼。',
        choices: [
          { text: '提前二十分钟出门', effects: { gpa: 0.04, energy: -5, mood: 1 }, result: '你买了早饭，坐在前排，第一节课听得格外清楚。' },
          { text: '卡点狂奔', effects: { fitness: 2, energy: -8, mood: -2 }, result: '你在铃响前一秒冲进教室，气喘吁吁地找了个后排座位。', flags: ['ran_to_class'] },
          { text: '翘了，继续睡', effects: { energy: 8, mood: 4, gpa: -0.04 }, result: '一觉睡到中午。群里在点名，你假装没看见。', flags: ['skipped_class'] }
        ],
        tags: ['大一', '早八']
      },
      {
        id: 'ev_g1_club_fair', title: '社团招新', type: 'key', grade: 1, term: 1,
        weekRange: [3, 3], slots: ['afternoon'], locationIds: ['nw_club', 'se_stadium'],
        npc: 'npc_su', once: true, chance: 1, weight: 100,
        desc: '活动中心门口摆满了摊位，横幅一条压一条，学姐把传单塞到你手里：「先看看，不报也没关系。」',
        choices: [
          { text: '报名学生组织', effects: { social: 5, energy: -8, gpa: -0.01 }, favor: { npc_su: 6 }, flags: ['club_joined'], result: '面试很水，你成了干事。会后群里刷了一屏「收到」，苏晴记住了你的名字。' },
          { text: '挑个兴趣社团', effects: { social: 3, mood: 4 }, favor: { npc_su: 3 }, flags: ['club_joined'], result: '吉他社、摄影社、篮球社……你选了一个真的会去的，苏晴说「玩得开心」。' },
          { text: '一个都不报', effects: { energy: 3, gpa: 0.02 }, result: '你抱着书回了宿舍。清静是真清静，苏晴也没多说什么。' }
        ],
        tags: ['大一', '社团']
      },
      {
        id: 'ev_g1_roommate_night', title: '室友的深夜五排', type: 'random', grade: 1, term: 1,
        weekRange: [2, 4], slots: ['evening'], locationIds: ['@dorm'], npc: 'npc_roommate',
        once: false, maxTimes: 2, cooldownSlots: 32, chance: 0.35, weight: 8,
        desc: '熄灯了，耳机漏出的音效还在响。「来一把？」室友把椅子转过来。',
        choices: [
          { text: '来一把', effects: { mood: 5, social: 2, energy: -6, gpa: -0.01 }, favor: { npc_roommate: 4 }, result: '一把变三把。微光里，你们都被对面偷家了。' },
          { text: '戴上耳塞睡觉', effects: { energy: 5, mood: -1 }, result: '你翻了个身，把明天的课在心里过了一遍。' }
        ],
        tags: ['大一', '宿舍']
      },
      {
        id: 'ev_g1_money_short', title: '生活费告急', type: 'random', grade: 1, term: 1,
        weekRange: [3, 4], slots: ['evening'], once: false, maxTimes: 2, cooldownSlots: 32,
        chance: 0.3, weight: 6,
        desc: '打开余额，只剩三位数。离家里打钱还有半个月，校门口打印店的招工牌在风里晃。',
        choices: [
          { text: '找份兼职', effects: { money: 150, energy: -10, gpa: -0.01 }, favor: { npc_boss: 4 }, result: '你在校门口的小店干了两晚，腰有点酸，钱是真的。' },
          { text: '省着花', effects: { money: 40, mood: -3, energy: -2 }, result: '食堂一楼最便宜的窗口，连吃了十天。' },
          { text: '给家里打电话', effects: { money: 200, mood: -1 }, result: '电话那头说「钱不够就说」，你嗯了一声就挂了。' }
        ],
        tags: ['大一', '金钱']
      },
      {
        id: 'ev_g1_homesick', title: '第一次想家', type: 'key', grade: 1, term: 2,
        weekRange: [1, 3], slots: ['evening'], locationIds: ['@dorm'], once: true, chance: 1, weight: 60,
        desc: '室友都出去了，阳台外面的风很凉。你忽然想起家里的那口汤。',
        choices: [
          { text: '给家里打个电话', effects: { mood: 8, energy: 2 }, result: '聊了四十分钟，挂了电话觉得宿舍的灯都亮了一点。' },
          { text: '下楼跑两圈', effects: { mood: 5, fitness: 3, energy: -6 }, result: '操场的跑道有风声，跑完心里舒服多了。' }
        ],
        tags: ['大一', '心情']
      },
      {
        id: 'ev_g1_rollcall', title: '老师点名', type: 'random', grade: 1, term: 1,
        weekRange: [2, 4], slots: ['morning', 'afternoon'], locationIds: TEACH,
        once: false, maxTimes: 2, cooldownSlots: 24, chance: 0.32, weight: 8,
        desc: '上课前五分钟，老师合上教案，拿起花名册：「我先点个名，没到的同学互相转告一下。」',
        choices: [
          { text: '举手答到', effects: { gpa: 0.015, mood: 1 }, result: '你答得干脆，老师抬头看了你一眼，在名单上打了个勾。' },
          { text: '帮没来的室友答到', effects: { social: 2, gpa: -0.02 }, flags: ['helped_rollcall'], result: '你压低声音喊了声「到」，老师顿了一下，还是划了过去。' },
          { text: '低头装没听见', effects: { gpa: -0.03, mood: 1 }, result: '名字念过去两遍，你才慢慢举手。老师记住了你的学号。' }
        ],
        tags: ['大一', '课堂']
      },
      {
        id: 'ev_g1_quiz', title: '突击小测', type: 'random', grade: 1, term: 1,
        weekRange: [3, 4], slots: ['morning', 'afternoon'], locationIds: TEACH,
        once: false, maxTimes: 2, cooldownSlots: 24, chance: 0.3, weight: 7,
        desc: '「把书合上，拿张纸，十分钟。」教室里一片翻包声，你昨晚只翻了两页。',
        choices: [
          { text: '凭印象认真做', effects: { gpa: 0.03, energy: -5 }, result: '交卷时你心里没底，但至少每道题都写满了。' },
          { text: '瞄一眼同桌的', effects: { gpa: 0.01, social: -1 }, flags: ['quiz_cheat'], result: '你抄到了两道选择题，也收获了同桌一个白眼。' },
          { text: '直接交白卷', effects: { mood: 2, gpa: -0.04 }, result: '你趴在桌上补了个觉，成绩出来时笑不出来。' }
        ],
        tags: ['大一', '课堂', '学业']
      },
      {
        id: 'ev_g1_borrow_notes', title: '室友借笔记', type: 'random', grade: 1, term: 1,
        weekRange: [2, 4], slots: ['evening'], locationIds: ['@dorm'], npc: 'npc_roommate',
        once: true, chance: 0.45, weight: 9,
        desc: '室友挠着头凑过来：「今天那节课我走神了，笔记借我抄一下？保证不弄脏。」',
        choices: [
          { text: '整本借给他', effects: { social: 1, mood: 1 }, favor: { npc_roommate: 10 }, flags: ['notes_shared'], result: '他抄到半夜，还回来时在扉页塞了包糖。' },
          { text: '只拍两页重点给他', effects: { social: 1 }, favor: { npc_roommate: 4 }, flags: ['notes_shared'], result: '他连声道谢，把重点页存进了手机。' },
          { text: '说自己也还没整理', effects: { gpa: 0.01, mood: -1 }, favor: { npc_roommate: -5 }, result: '他哦了一声转回去，晚上宿舍安静得有点尴尬。' }
        ],
        tags: ['大一', '宿舍', '室友']
      },
      {
        id: 'ev_g1_late', title: '早八迟到', type: 'random', grade: 1, term: 1,
        weekRange: [1, 4], slots: ['morning'], locationIds: TEACH,
        once: true, chance: 0.8, weight: 10,
        require: { minLate: 1 },
        desc: '你气喘吁吁地出现在教室后门，讲课声停了一拍，全班回头看你。',
        choices: [
          { text: '站门口向老师道歉', effects: { gpa: 0.01, mood: -1 }, result: '老师摆摆手让你进去。脸有点热，但这节课你听得比平时都认真。' },
          { text: '弯腰溜到最后一排', effects: { gpa: -0.01, energy: -2 }, flags: ['sneaked_in'], result: '你成功溜进后排，只是整节课都不敢抬头。' },
          { text: '干脆去买早饭', effects: { mood: 3, gpa: -0.03 }, result: '你转身去了食堂。包子很香，点名册上多了一道空格。' }
        ],
        tags: ['大一', '早八', '迟到']
      },
      {
        id: 'ev_chain_roommate_tea', title: '室友请喝的奶茶', type: 'chain', grade: 1, term: 1,
        weekRange: [2, 4], slots: ['evening'], locationIds: ['@dorm'], npc: 'npc_roommate',
        once: true, chance: 1, weight: 12,
        require: { preEvents: ['ev_g1_borrow_notes'] },
        desc: '室友拎着两杯奶茶进门：「笔记的事谢了，这杯算我的。」',
        choices: [
          { text: '接过来一起喝', effects: { mood: 5, social: 1, money: -15 }, favor: { npc_roommate: 8 }, result: '你们边喝边吐槽今天的课，宿舍里难得热闹。' },
          { text: '说在忙，下次吧', effects: { gpa: 0.01, energy: 3 }, favor: { npc_roommate: 2 }, result: '他把奶茶放在你桌角，说「那我自己喝两杯」。' }
        ],
        tags: ['大一', '室友', '后续']
      },

      // ============================ 大二：专业课与四六级 ============================
      {
        id: 'ev_g2_move_campus', title: '回迁通知', type: 'key', grade: 2, term: 3,
        weekRange: [1, 1], once: true, chance: 1, weight: 100,
        // 阶段6：只有住在东校区公寓（22#~25#）的四个学院才需要回迁；
        // 选完写 moved_dorm 标记后，由引擎把宿舍/出生点/校区真正搬到东南校区
        require: { colleges: ['sci', 'lang', 'comm', 'edu'] },
        desc: '东校区的公寓住了一年，学院群里发了通知：这学期搬回东南校区，宿舍重新分配。',
        choices: [
          { text: '收拾东西，搬', effects: { mood: -2, energy: -8, social: 2 }, flags: ['moved_dorm'], result: '行李箱轮子在走廊上响了一下午。新宿舍采光一般，但离图书馆近。' },
          { text: '先去看看新宿舍再搬', effects: { mood: 2, energy: -6, social: 3 }, flags: ['moved_dorm'], result: '你挑了靠窗那张床，顺手把柜子擦了一遍。' }
        ],
        tags: ['大二', '换宿舍', '回迁']
      },
      {
        id: 'ev_g2_major_hell', title: '专业课的迎头一击', type: 'key', grade: 2, term: 3,
        weekRange: [1, 1], slots: ['morning'], locationIds: TEACH, once: true, chance: 1, weight: 100,
        desc: '开学第一课本以为还是照本宣科，结果老师上来就放了一道往年真题，教室安静得只剩空调声。',
        choices: [
          { text: '课后找老师问清楚', effects: { gpa: 0.06, energy: -5, social: 1 }, result: '老师给你画了重点，还推荐了一本书。你突然觉得这门课没那么可怕。' },
          { text: '自己啃书', effects: { gpa: 0.045, energy: -8, mood: -2 }, result: '你在图书馆坐了三个下午，终于把公式推明白了。' },
          { text: '认为「到时候再说」', effects: { gpa: -0.03, mood: 2 }, flags: ['procrastinate'], result: '你把书塞进柜子。这学期的难度，比你想的要来的快。' }
        ],
        tags: ['大二', '专业课']
      },
      {
        id: 'ev_g2_cet4', title: '四六级报名', type: 'key', grade: 2, term: 3,
        weekRange: [2, 2], slots: ['afternoon'], locationIds: ['se_center', 'se_teach3'],
        npc: 'npc_chen', once: true, chance: 1, weight: 100,
        desc: '报名通知贴出来了，辅导员在群里连发三条提醒。朋友圈里有人已经开始晒单词打卡截图。',
        choices: [
          { text: '报辅导班，跟到底', require: { minAttrs: { money: 300 } }, effects: { money: -300, gpa: 0.03, cert: 1, energy: -6 }, favor: { npc_chen: 3 }, flags: ['cet4_prep'], result: '每周三次课，你坐第一排。学费是一笔钱，也是点压力。' },
          { text: '自己刷真题', effects: { cert: 1, energy: -8, gpa: 0.02 }, flags: ['cet4_prep'], result: '一套题一套题地做，错题本写到最后一页。' },
          { text: '裸考一次试试', effects: { mood: 2, gpa: -0.01 }, result: '你连题型都没看，考前一晚还在打游戏。' },
          { text: '这次不报', effects: { energy: 4, mood: 2 }, result: '你还得再等一个学期，辅导员在名单上画了个问号。' }
        ],
        tags: ['大二', '四六级', '证书']
      },
      {
        id: 'ev_g2_contest_invite', title: '竞赛组队', type: 'key', grade: 2, term: 4,
        weekRange: [1, 2], slots: ['evening'], locationIds: ['se_lab', 'e_lab', 'se_lib'],
        npc: 'npc_gu', once: true, chance: 1, weight: 100,
        require: { minAttrs: { gpa: 2.5 } },
        desc: '实验室的顾南把一份比赛简章拍在你桌上：「缺个能熬夜的，你来不来？报名这周截止。」',
        choices: [
          { text: '加入，熬就熬', effects: { energy: -12, cert: 2, gpa: 0.025, social: 3, mood: 2 }, favor: { npc_gu: 8 }, flags: ['contest_joined'], result: '两个月里你改了三版方案，顾南把队名写上了你的名字。' },
          { text: '先看看，帮点小忙', effects: { cert: 1, social: 1, energy: -4 }, favor: { npc_gu: 4 }, flags: ['contest_joined'], result: '你负责做 PPT，顺便学会了怎么讲清楚一个方案。' },
          { text: '婉拒', effects: { energy: 4, mood: 1 }, favor: { npc_gu: -2 }, result: '你说最近太忙。顾南笑了笑说「下次再叫你」。' }
        ],
        tags: ['大二', '竞赛']
      },
      {
        id: 'ev_g2_failing_edge', title: '挂科边缘', type: 'random', grade: 2, term: 3,
        weekRange: [2, 3], slots: ['evening'], locationIds: ['@dorm', 'se_lib'],
        once: false, maxTimes: 2, cooldownSlots: 24, chance: 0.35, weight: 7,
        require: { maxAttrs: { gpa: 2.4 } },
        desc: '期中成绩出来了，你离及格线差得不多，但也不多不少地危险。',
        choices: [
          { text: '找同学补笔记', effects: { gpa: 0.05, social: 1, energy: -6 }, result: '同学把重点划得清清楚楚，你请他喝了杯奶茶。' },
          { text: '通宵刷题', effects: { gpa: 0.06, energy: -14, mood: -3 }, result: '天亮的时候你终于做对了一道大题，眼睛也红了。' },
          { text: '听天由命', effects: { gpa: -0.04, mood: 2 }, result: '你把成绩单折起来塞进抽屉，决定下学期再说。' }
        ],
        tags: ['大二', '学业']
      },
      {
        id: 'ev_g2_crush', title: '有点心动', type: 'random', grade: 2, term: 4,
        weekRange: [1, 3], slots: ['evening'], locationIds: ['se_lib', 'se_stadium', 'nw_club'],
        once: true, chance: 0.3, weight: 4,
        desc: '图书馆对面的人抬头笑了一下，你手里的笔停了三秒。',
        choices: [
          { text: '鼓起勇气搭话', effects: { social: 6, mood: 8, energy: -3 }, flags: ['crush'], result: '你借了支笔，还借到了微信号。' },
          { text: '把题做完', effects: { gpa: 0.04, mood: 2 }, result: '你低头继续写，那道题做得异常顺利。' }
        ],
        tags: ['大二', '社交']
      },
      {
        id: 'ev_g2_big_homework', title: '专业课大作业', type: 'key', grade: 2, term: 3,
        weekRange: [2, 2], slots: ['afternoon', 'evening'],
        locationIds: ['@dorm', 'se_lib', 'nw_lib', 'se_lab', 'e_lab', 'se_teach3', 'nw_teach1'],
        once: true, chance: 1, weight: 100,
        desc: '老师在群里发了大作业要求：三人一组，两周后答辩，占平时分三成。',
        choices: [
          { text: '牵头组队认真做', effects: { gpa: 0.04, energy: -9 }, result: '你拉了两个人建群，分工表列得清清楚楚，答辩时讲得最稳。' },
          { text: '跟着室友混一队', effects: { gpa: 0.015, social: -1, energy: -3 }, result: '你负责查资料和排版，署名排在最后，分数也还行。' },
          { text: '拖到最后一晚再赶', effects: { gpa: -0.03, mood: 2, energy: -5 }, result: '凌晨三点你还在改格式，交上去的版本连自己都不想看第二遍。' }
        ],
        tags: ['大二', '专业课', '大作业']
      },
      {
        id: 'ev_g2_club_election', title: '社团换届', type: 'key', grade: 2, term: 4,
        weekRange: [1, 2], slots: ['afternoon', 'evening'],
        locationIds: ['nw_club', 'se_center', 'se_stadium'], npc: 'npc_su',
        once: true, chance: 1, weight: 100,
        desc: '活动中心的会议室坐了一圈人，苏晴把换届名单放在桌上：「愿意留下来的，说说想做什么。」',
        choices: [
          { text: '竞选负责人', effects: { social: 3, energy: -6, mood: 2 }, favor: { npc_su: 10 }, flags: ['club_leader'], result: '你讲了三分钟，苏晴第一个鼓掌：「这个位置交给你，我放心。」' },
          { text: '留下来帮忙', effects: { social: 2, energy: -3 }, favor: { npc_su: 5 }, result: '你成了骨干，活动排期表上开始出现你的名字。' },
          { text: '退出社团', effects: { energy: 3, gpa: 0.02 }, favor: { npc_su: -3 }, flags: ['club_left'], result: '你把工牌放在桌上。苏晴说「以后有空回来看看」。' }
        ],
        tags: ['大二', '社团', '换届']
      },
      {
        id: 'ev_chain_contest_result', title: '竞赛结果', type: 'chain', grade: 2, term: 4,
        weekRange: [2, 3], slots: ['evening'], locationIds: ['se_lab', 'e_lab', 'se_lib'],
        npc: 'npc_gu', once: true, chance: 1, weight: 12,
        require: { preEvents: ['ev_g2_contest_invite'], flags: ['contest_joined'] },
        desc: '答辩结束一周，顾南把获奖名单甩进群里，后面跟了一句：「看看有没有咱们。」',
        choices: [
          { text: '挤到屏幕前找队名', effects: { cert: 2, gpa: 0.02, mood: 4 }, favor: { npc_gu: 6 }, flags: ['contest_award'], result: '三等奖，队名在名单中间。顾南说：「明年还来。」' },
          { text: '让顾南先看', effects: { cert: 1, energy: -2, mood: -1 }, favor: { npc_gu: 2 }, result: '没进决赛。顾南拍拍你：「第一次正常，方案留着我还能改。」' }
        ],
        tags: ['大二', '竞赛', '后续']
      },

      // ============================ 大三：分流 ============================
      {
        id: 'ev_g3_branch', title: '毕业去向分流', type: 'key', grade: 3, term: 5,
        weekRange: [1, 1], slots: ['evening'], locationIds: ['@dorm', 'se_lib'],
        npc: 'npc_chen', once: true, chance: 1, weight: 100,
        desc: '班里一半人开始背考研书，一半人在改简历，还有人已经在校外看好了一间小工作室。辅导员发了一张表，要填「毕业去向意向」。',
        choices: [
          { text: '考研', effects: { gpa: 0.04, energy: -8, mood: -2 }, flags: ['plan_kaoyan'], result: '你买了全套参考资料，在书桌角贴了一张倒计时。' },
          { text: '就业', effects: { social: 3, energy: -5 }, flags: ['plan_job'], result: '你打开招聘网站，第一次认真写简历。' },
          { text: '考公 / 考编', effects: { gpa: 0.02, energy: -6 }, flags: ['plan_civil'], result: '你下载了岗位表，行测的常识题让你怀疑人生。' },
          { text: '创业 / 自由职业', effects: { startup: 6, social: 2, energy: -4, mood: 1 }, flags: ['plan_startup'], result: '你在「其他」一栏写下「创业 / 自由职业」。辅导员看了你一眼，说：「想清楚就好。」' },
          { text: '先不定，走一步看一步', effects: { mood: 2 }, flags: ['plan_undecided'], result: '表格上你留了空白。有些事，拖着拖着就来不及了。' }
        ],
        tags: ['大三', '分流']
      },
      {
        id: 'ev_g3_intern', title: '实习面试', type: 'key', grade: 3, term: 6,
        weekRange: [1, 2], slots: ['morning', 'afternoon'], locationIds: ['se_gate', 'se_center'],
        npc: 'npc_mentor', once: true, chance: 1, weight: 100,
        desc: '面试通知来了。简历上空空的「实习经历」那一栏，得有东西填进去；韩工坐在对面翻你的材料。',
        choices: [
          { text: '投专业对口的大厂 / 大公司', effects: { energy: -12, money: 300, internship: 20, gpa: -0.02, job: 3 }, favor: { npc_mentor: 8 }, flags: ['intern_big'], result: '通勤两小时，工位很小，但简历上终于有了一行像样的字。韩工说「先干满三个月」。' },
          { text: '熟人介绍的小公司', effects: { money: 180, internship: 12, social: 2 }, favor: { npc_mentor: 4 }, flags: ['intern_small'], result: '老板啥都让你干，你学会了修打印机和写方案，韩工说「也算见过世面」。' },
          { text: '不实习，专心准备考研', effects: { gpa: 0.05, kaoyan: 8, energy: -6 }, result: '你把时间全部押在了书本上。韩工耸耸肩：「想清楚了就行。」' }
        ],
        tags: ['大三', '实习', '面试']
      },
      {
        id: 'ev_g3_kaoyan_sprint', title: '冲刺期的自习室', type: 'key', grade: 3, term: 6,
        weekRange: [3, 3], slots: ['evening'], locationIds: ['se_lib'], npc: 'npc_lin',
        once: true, chance: 1, weight: 100,
        require: { flags: ['plan_kaoyan'] },
        desc: '图书馆闭馆音乐响了三遍，还有一大半人坐着不动。林知夏把一沓真题推到你面前，窗外天已经黑透了。',
        choices: [
          { text: '再战一小时', effects: { gpa: 0.05, kaoyan: 10, energy: -10, mood: -2 }, favor: { npc_lin: 4 }, result: '回宿舍的路上整栋楼都在灯下，你觉得自己还能坚持。' },
          { text: '回去休息，明天早起', effects: { kaoyan: 5, energy: 6, mood: 3 }, favor: { npc_lin: 2 }, result: '你收拾好书包。稳定的节奏比一时的热血更管用。' }
        ],
        tags: ['大三', '考研']
      },
      {
        id: 'ev_g3_groupwork', title: '小组作业', type: 'random', grade: 3, term: 5,
        weekRange: [2, 4], slots: ['evening'], locationIds: ['@dorm', 'se_lib'],
        once: false, maxTimes: 2, cooldownSlots: 24, chance: 0.35, weight: 6,
        desc: '群里五个人，四个人在「收到」，一个人在做。那个人好像是你。',
        choices: [
          { text: '把活全干了', effects: { gpa: 0.04, energy: -10, social: -2, mood: -2 }, result: '你熬夜做完了整份 PPT，署名处写了五个名字。' },
          { text: '分工，催进度', effects: { social: 3, energy: -4, gpa: 0.02 }, result: '你建了个表格，把任务分下去，居然都交了。' },
          { text: '摆烂，跟着混', effects: { mood: 2, gpa: -0.02, social: -3 }, result: '你交了一份很敷衍的分工，评分出来大家都不太高兴。' }
        ],
        tags: ['大三', '团队']
      },
      {
        id: 'ev_g3_burnout', title: '突然不想动了', type: 'random', grade: 3, term: 6,
        weekRange: [1, 3], slots: ['evening'], locationIds: ['@dorm'], once: true, chance: 0.3, weight: 5,
        desc: '明明什么都没做，却累得不想说话。手机里的未读消息堆了一屏。',
        choices: [
          { text: '去操场走走', effects: { mood: 9, fitness: 3, energy: -4 }, result: '走了四圈，回来把手机调成了静音。' },
          { text: '找一个朋友聊聊', effects: { mood: 7, social: 4, energy: -2 }, result: '你们在食堂坐了一个小时，谁都没提正事。' },
          { text: '硬撑，继续干', effects: { energy: -12, mood: -6, gpa: 0.03 }, result: '你熬到凌晨，第二天整个人都是空的。' }
        ],
        tags: ['大三', '心情']
      },
      {
        id: 'ev_g3_lab_recruit', title: '实验室招募', type: 'key', grade: 3, term: 5,
        weekRange: [2, 3], slots: ['afternoon', 'evening'],
        locationIds: ['se_lab', 'e_lab', 'se_center'], npc: 'npc_mentor', once: true, chance: 1, weight: 100,
        desc: '计算中心门口贴了招募启事：项目组招本科助手，要求能坐得住。韩工抬头看见你：「想试试吗？」',
        choices: [
          { text: '报名进组', effects: { cert: 2, gpa: 0.02, energy: -8, internship: 2 }, favor: { npc_mentor: 8 }, flags: ['lab_joined'], result: '你领了门禁卡和一份代码规范，第一周就学会了看日志。' },
          { text: '先旁听两次', effects: { gpa: 0.01, energy: -3 }, favor: { npc_mentor: 3 }, result: '你坐在最后一排听了两次组会，记了满满两页笔记。' },
          { text: '不感兴趣', effects: { energy: 2, mood: 1 }, result: '你说最近课多。韩工点点头，把启事又贴紧了一点。' }
        ],
        tags: ['大三', '实验室', '招募']
      },
      {
        id: 'ev_g3_parttime_dispute', title: '兼职纠纷', type: 'random', grade: 3, term: 5,
        weekRange: [1, 4], slots: ['evening', 'weekend'], locationIds: ['se_gate', 'se_canteen2', '@dorm'],
        npc: 'npc_boss', once: false, maxTimes: 2, cooldownSlots: 24, chance: 0.4, weight: 6,
        desc: '这个月的兼职工时对不上。罗老板说「记错了」，你手里的排班表却清清楚楚。',
        choices: [
          { text: '据理力争', effects: { money: 80, mood: -2 }, favor: { npc_boss: -6 }, result: '你把排班表一项项对完，他沉着脸补了工钱，下次排班却没再叫你。' },
          { text: '找辅导员协调', effects: { money: 50, energy: -4 }, favor: { npc_boss: -2, npc_chen: 5 }, flags: ['dispute_mediated'], result: '陈老师打了两个电话，事情当天就解决了，罗老板嘴上不太服气。' },
          { text: '算了，忍了', effects: { money: -20, mood: -3 }, favor: { npc_boss: 2 }, result: '你少拿了几十块，罗老板拍拍你肩膀说「年轻人别太计较」。' }
        ],
        tags: ['大三', '兼职', '纠纷']
      },

      // ============================ 大四：毕设与秋招 ============================
      {
        id: 'ev_g4_thesis', title: '毕设选题', type: 'key', grade: 4, term: 7,
        weekRange: [1, 1], slots: ['morning', 'afternoon'],
        locationIds: ['se_teach3', 'se_teach4', 'e_lab', 'nw_teach1', 'se_lab'],
        npc: 'npc_mentor', once: true, chance: 1, weight: 100,
        desc: '导师把选题清单发到群里，后面跟着一句话：「下周三之前交开题报告」。韩工把你的名字圈在了一个题目旁。',
        choices: [
          { text: '当天就开始查资料', effects: { gpa: 0.04, energy: -7, thesis: 4, mood: 1 }, favor: { npc_mentor: 6 }, flags: ['thesis_early'], result: '你在知网上翻了三十篇文献，开题报告有了骨架。' },
          { text: '先放一放', effects: { mood: 3, energy: 2 }, favor: { npc_mentor: -2 }, flags: ['thesis_late'], result: '你把文件拖进「待办」，然后就没有然后了。' }
        ],
        tags: ['大四', '毕设', '选题']
      },
      {
        id: 'ev_g4_autumn', title: '秋招', type: 'key', grade: 4, term: 7,
        weekRange: [2, 2], slots: ['morning', 'afternoon'], locationIds: ['se_center', 'se_gate'],
        once: true, chance: 1, weight: 100,
        desc: '宣讲会一场接一场，走廊里全是穿正装的人，手里的简历还带着打印机的温度。',
        choices: [
          { text: '海投，先上岸再说', effects: { job: 12, energy: -8, mood: -1 }, flags: ['autumn_hunt'], result: '你投了三十家，收到了三个笔试链接。' },
          { text: '只投最想去的那几家', effects: { job: 8, energy: -4, mood: 2 }, flags: ['autumn_hunt'], result: '你认真改了每一份简历，把项目经历写得很实在。' },
          { text: '不参加秋招，专心考研 / 考公', effects: { kaoyan: 6, civil: 6, energy: -4 }, flags: ['skip_autumn'], result: '你绕开了人群，回到自习室的那张桌子。' }
        ],
        tags: ['大四', '就业', '秋招']
      },
      {
        id: 'ev_g4_interview', title: '终面', type: 'key', grade: 4, term: 7,
        weekRange: [3, 4], slots: ['morning', 'afternoon'], locationIds: ['se_center', 'se_gate'],
        once: true, chance: 1, weight: 100,
        require: { flags: ['autumn_hunt'] },
        desc: '面试官翻着你的简历，抬头问：「你觉得自己最大的缺点是什么？」',
        choices: [
          { text: '老实说缺点，再补一句改进', effects: { job: 10, mood: 3 }, flags: ['job_offer'], result: '面试官笑了一下。三天后你收到了意向书。' },
          { text: '背好的标准答案', effects: { job: 4, mood: -2 }, result: '回答很顺，但对面显然听过太多遍。' },
          { text: '反问薪资和加班', effects: { job: 2, mood: 2, social: 2 }, result: '气氛有点僵，但你对这家公司的判断更清楚了。' }
        ],
        tags: ['大四', '就业']
      },
      {
        id: 'ev_g4_move_out', title: '毕业前的退宿', type: 'key', grade: 4, term: 8,
        weekRange: [2, 2], slots: ['morning', 'afternoon'], locationIds: ['@dorm'], once: true, chance: 1, weight: 100,
        desc: '四年攒下的东西堆了一地。室友说：「别扔，留给学弟吧。」',
        choices: [
          { text: '收拾干净，交钥匙', effects: { mood: 6, social: 2, energy: -6 }, result: '你把床板擦了一遍。空荡荡的房间，比来的时候亮。' },
          { text: '东西一丢，拍照走人', effects: { mood: 2, energy: -2 }, result: '你在阳台拍了一张照片，配文「再见」。' }
        ],
        tags: ['大四', '宿舍']
      },
      {
        id: 'ev_g4_defense', title: '答辩', type: 'key', grade: 4, term: 8,
        weekRange: [1, 1], slots: ['morning', 'afternoon'],
        locationIds: ['se_teach3', 'se_teach4', 'e_lab', 'nw_teach1', 'se_lab'],
        npc: 'npc_mentor', once: true, chance: 1, weight: 100,
        desc: 'PPT 打开，五页讲稿背得滚瓜烂熟，台下的老师推了推眼镜：「说说你这个方法的局限。」',
        choices: [
          { text: '如实回答', effects: { gpa: 0.03, mood: 4, thesis: 3 }, favor: { npc_mentor: 5 }, flags: ['defense_pass'], result: '老师点了点头：「知道自己做的边界在哪，比什么都好。」' },
          { text: '硬圆回来', effects: { mood: -2, energy: -5, thesis: 1 }, favor: { npc_mentor: 1 }, flags: ['defense_pass'], result: '老师没再追问，只让你回去把第三章改一改。' }
        ],
        tags: ['大四', '毕设', '答辩']
      },
      {
        id: 'ev_g4_final_offer', title: '手里有两个选择', type: 'key', grade: 4, term: 8,
        weekRange: [3, 3], slots: ['evening'], locationIds: ['@dorm', 'se_canteen2', 'se_gate'],
        once: true, chance: 1, weight: 100,
        desc: '一个离家近、工资一般；一个去外地、给得不少。屏幕的亮光照着你的脸。',
        choices: [
          { text: '选离家近的', effects: { mood: 6, job: 5, money: 100 }, flags: ['job_home'], result: '你给家里打了电话，那边沉默了一下，然后说「回来也好」。' },
          { text: '选外地的', effects: { money: 300, job: 8, mood: -2 }, flags: ['job_city'], result: '你点了确认。宿舍里的行李箱，好像比来的时候重了。' }
        ],
        tags: ['大四', '就业', '去向']
      },
      {
        id: 'ev_g4_farewell', title: '毕业散伙饭', type: 'key', grade: 4, term: 8,
        weekRange: [3, 3], slots: ['evening'], locationIds: ['se_canteen2', 'se_gate', '@dorm'],
        npc: 'npc_roommate', once: true, chance: 1, weight: 100,
        desc: '宿舍四个人、隔壁几个朋友，还有来送行的苏晴学姐，挤在食堂二楼的小桌旁。啤酒刚开，没人先动筷子。',
        choices: [
          { text: '喝到散场', effects: { mood: 9, energy: -7, money: -60 }, favor: { npc_roommate: 8, npc_su: 4, npc_lin: 4 }, flags: ['farewell_high'], result: '你们聊到食堂关灯，室友红着眼说「以后常联系」。' },
          { text: '坐一会儿就提前走', effects: { gpa: 0.01, mood: -2 }, favor: { npc_roommate: -2 }, flags: ['farewell_early'], result: '你说明天还有事，走出食堂时身后的笑声隔着玻璃传过来。' },
          { text: '挨个合影留念', effects: { social: 3, mood: 6, money: -30 }, favor: { npc_roommate: 4, npc_su: 3, npc_lin: 3 }, flags: ['farewell_photo'], result: '手机相册里多了一张挤不下所有人的合照，每个人都笑得很傻。' }
        ],
        tags: ['大四', '毕业', '散伙饭']
      }
    ],

    /**
     * 事件链（阶段4 启用）：前一个事件（及可选 flag）→ 触发后续事件
     * 结构：{ from, to, flag?, note }
     * 校验器会核对 from/to 存在，且 to.require.preEvents 含 from。
     */
    chains: [
      { from: 'ev_g1_borrow_notes', to: 'ev_chain_roommate_tea', note: '室友借笔记 → 室友请喝奶茶' },
      { from: 'ev_g2_contest_invite', to: 'ev_chain_contest_result', flag: 'contest_joined', note: '竞赛组队成功 → 竞赛结果' }
    ]
  };

  NLGG.data.events = EVENTS;
  NLGG.meta.loaded.push('events');
})(window);
