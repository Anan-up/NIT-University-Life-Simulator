/**
 * 配置：时间轴与结局（timeline.js）
 * ------------------------------------------------------------------
 * 时间结构（需求约束）：
 *   8 个学期（大一上 → 大四下）
 *   每学期 3~4 个「代表周」（不是真实教学周，只抽取有代表性的周）
 *   每个代表周 = 5 个工作日 × 3 个时段（上午/下午/晚上）+ 1 次周末结算
 *   → 每周 16 个时间槽，全周期 28 周 ≈ 448 个槽里挑着玩
 *
 * 字段说明（term）：
 *   id / index        学期序号 1~8
 *   grade             年级 1~4
 *   label / short     显示名（大一上 / 大一 上）
 *   theme             本学期主题
 *   focus             本年度的玩法重点（UI 提示）
 *   weeks[]           代表周：{ id, index, theme, tag, weather, note }
 *   examWeek          期末周在 weeks 中的 index（用于阶段3 考试结算）
 *   unlock            本学期解锁的系统/内容，供 UI 与 ActivitySystem 过滤
 *   keyEventIds       本学期必触发的关键事件（→ events.list[].id）
 *
 * 字段说明（gradeNodes）：学年节点，用于开屏提示与阶段5 的分流检查
 * 字段说明（endings）：结局判定表，按 priority 从高到低依次匹配，命中即停
 *   when 数组里每个条件：{ attr, op, value } 或 { flag: 'xxx' } 或 { plan: 'kaoyan' }
 *   op 支持 >= > <= < == !=，默认全部满足（mode: 'any' 可改成任一满足）
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const TIMELINE = {
    version: 1,

    meta: {
      totalTerms: 8,
      totalGrades: 4,
      weekdays: ['周一', '周二', '周三', '周四', '周五'],
      slots: ['morning', 'afternoon', 'evening'],
      slotNames: { morning: '上午', afternoon: '下午', evening: '晚上' },
      weekendSettlement: true,     // 每周末做一次结算
      weekendAction: true,         // 阶段3：周末槽可先做 1 个「周末活动」，做完再结算本周
      slotsPerWeek: 16,            // 5 天 × 3 时段 + 1 个周末槽
      defaultWeatherPool: ['晴', '多云', '阴', '小雨', '大风'],
      startOfDaySlot: 'morning',

      /** 解锁项中文名：term.unlock 里的键 → 界面提示文案（引擎按学期累计并集） */
      unlockNames: {
        club: '社团活动', parttime: '兼职', contest_basic: '基础竞赛',
        cet4: '四级', cet6: '六级', contest: '竞赛', lab: '实验室',
        intern: '实习', kaoyan: '考研备考', civil: '考公备考', job: '求职',
        kaoyan_sprint: '考研冲刺', thesis: '毕业设计', autumn_recruit: '秋招',
        kaoyan_exam: '考研初试', graduation: '毕业', startup: '创业 / 自由'
      }
    },

    /** 学年节点：每个年级的「主线任务」提示，阶段2 起显示在开屏与学期过渡页 */
    gradeNodes: [
      { id: 'gn_g1', grade: 1, termIndex: 1, title: '适应期', subtitle: '先活下来', desc: '军训、早八、社团招新，把课表和作息跑顺。', highlight: ['ev_g1_military', 'ev_g1_first8', 'ev_g1_club_fair'] },
      { id: 'gn_g2', grade: 2, termIndex: 3, title: '专业课', subtitle: '难度陡增', desc: '专业课压上来，四六级和竞赛开始分流人群。', highlight: ['ev_g2_major_hell', 'ev_g2_cet4', 'ev_g2_contest_invite'] },
      { id: 'gn_g3', grade: 3, termIndex: 5, title: '分岔路口', subtitle: '选一条路', desc: '考研、考公、就业、教资、创业，第一次为「以后」做决定。', highlight: ['ev_g3_branch', 'ev_g3_intern'] },
      { id: 'gn_g4', grade: 4, termIndex: 7, title: '收尾', subtitle: '交卷', desc: '毕设、秋招、答辩、退宿，把四年收进一页纸。', highlight: ['ev_g4_thesis', 'ev_g4_autumn', 'ev_g4_defense'] }
    ],

    /**
     * 阶段3：结算规则（SettlementSystem 读取，改数值即可调平衡）
     *   gpa        绩点边际递减：gpa 超过 softCapFrom 后，正收益按 (1 - (gpa-from)/span) 打折，最低 minFactor
     *   day        日结（每个工作日晚上清算，时段结束由 Game 自动调用）
     *   week       周结（周末槽结束后清算）
     *   term       学期结算（期末周结束 / 进入下学期前清算）
     *   final      毕业结算（8 学期读完，按 endings 判定）
     */
    settlement: {
      gpa: { softCapFrom: 2.4, span: 2.6, minFactor: 0.35 },
      // 社交 0~100 的边际递减：越高越难涨，避免「随便参加两次社团就社牛」
      // 阶段6：指数 1.2→1.8、下限 0.05→0.01——社交必须靠持续的社交活动，
      // 随机乱点四年约 84 分，专注社交可到 99 分，「社牛本牛」不再白送。
      social: { exponent: 1.8, floor: 0.01 },
      // 阶段6：7 项进度属性（证书/实习/考研/就业/考公/创业/毕设）的边际递减
      // 正收益按 max(floor, 1 - 当前值/100) 打折：0 分时全额，80 分时只剩 25%
      progress: { floor: 0.25 },

      day: {
        energyRest: 10,        // 夜间睡眠基础恢复
        lowEnergy: 25,         // 今天结束时精力低于该值 → 疲惫
        lowEnergyMood: -3,     // 疲惫：心情惩罚
        skipMealMood: -3,      // 一天没吃正餐：心情惩罚
        skipMealFitness: -1    // 一天没吃正餐：体质惩罚
      },

      week: {
        energyRest: 15,        // 周末补觉
        moodRest: 4,           // 周末休整
        allowance: 300,        // 每周生活费
        minClasses: 2,         // 本周最低上课节数
        skipClassGpa: -0.04,   // 低于最低节数：平时分扣分
        sportDecay: -1,        // 本周没运动：体质下降
        socialDecay: -1        // 本周没社交：社交下降
      },

      term: {
        vacationEnergy: 20,        // 假期休整：精力恢复
        vacationMood: 8,           // 假期休整：心情恢复
        expectedClassesPerWeek: 2, // 每周期望上课节数（与代表周数相乘得到学期建议节数）
        goodGpaBonus: 0.05,        // 平时分达标：绩点奖励
        poorGpaPenalty: -0.05,     // 平时分不足一半：绩点惩罚
        failLine: 1.6,             // 绩点低于此线：学业预警
        failMood: -6
      },

      final: { thesisPass: 60 }
    },

    /** 8 个学期 */
    terms: [
      {
        id: 't1', index: 1, grade: 1, gradeTerm: 1, label: '大一上', short: '大一 上',
        theme: '适应与新鲜', focus: '适应 · 早八 · 社团',
        unlock: ['club', 'parttime'],
        examWeek: 4,
        weeks: [
          { id: 't1w1', index: 1, theme: '报到与军训', tag: '军训', weather: '晴', note: '行李还没拆完，军训服先发下来了。' },
          { id: 't1w2', index: 2, theme: '早八第一课', tag: '早八', weather: '多云', note: '第一次知道从宿舍走到教学楼要多久。' },
          { id: 't1w3', index: 3, theme: '社团招新周', tag: '社团', weather: '晴', note: '横幅挂满活动中心门口，传单塞满书包。' },
          { id: 't1w4', index: 4, theme: '期中与结课', tag: '考试', weather: '阴', note: '第一次大学考试，才发现平时不听真不行。' }
        ],
        keyEventIds: ['ev_g1_military', 'ev_g1_first8', 'ev_g1_club_fair']
      },
      {
        id: 't2', index: 2, grade: 1, gradeTerm: 2, label: '大一下', short: '大一 下',
        theme: '混熟与试探', focus: '社团 · 兼职 · 结交',
        unlock: ['club', 'parttime', 'contest_basic'],
        examWeek: 4,
        weeks: [
          { id: 't2w1', index: 1, theme: '开学的账', tag: '适应', weather: '小雨', note: '上学期欠的觉，这学期补不回来。' },
          { id: 't2w2', index: 2, theme: '社团活动月', tag: '社团', weather: '晴', note: '活动一个接一个，课却不会等你。' },
          { id: 't2w3', index: 3, theme: '五一前后', tag: '生活', weather: '多云', note: '有人回家，有人留在学校打工。' },
          { id: 't2w4', index: 4, theme: '期末周', tag: '考试', weather: '阴', note: '图书馆开始抢座，走廊里都是背书声。' }
        ],
        keyEventIds: ['ev_g1_homesick']
      },
      {
        id: 't3', index: 3, grade: 2, gradeTerm: 1, label: '大二上', short: '大二 上',
        theme: '专业课来了', focus: '专业课 · 四级 · 竞赛',
        unlock: ['cet4', 'contest', 'lab'],
        examWeek: 3,
        weeks: [
          { id: 't3w1', index: 1, theme: '专业课的迎头一击', tag: '专业课', weather: '晴', note: '课本厚了一倍，老师讲得也快了一倍。' },
          { id: 't3w2', index: 2, theme: '四六级报名', tag: '考试', weather: '多云', note: '朋友圈开始出现单词打卡截图。' },
          { id: 't3w3', index: 3, theme: '期末周', tag: '考试', weather: '阴', note: '通宵教室的灯亮到天明。' }
        ],
        keyEventIds: ['ev_g2_move_campus', 'ev_g2_major_hell', 'ev_g2_cet4', 'ev_g2_big_homework']
      },
      {
        id: 't4', index: 4, grade: 2, gradeTerm: 2, label: '大二下', short: '大二 下',
        theme: '竞赛与实验', focus: '竞赛 · 六级 · 实验室',
        unlock: ['cet6', 'contest', 'lab'],
        examWeek: 3,
        weeks: [
          { id: 't4w1', index: 1, theme: '竞赛季', tag: '竞赛', weather: '晴', note: '实验室的灯又亮到很晚。' },
          { id: 't4w2', index: 2, theme: '实验实训周', tag: '实训', weather: '多云', note: '数据要自己跑，报告要自己写。' },
          { id: 't4w3', index: 3, theme: '期末周', tag: '考试', weather: '小雨', note: '六月的风扇声里，一学期又过去了。' }
        ],
        keyEventIds: ['ev_g2_contest_invite', 'ev_g2_club_election']
      },
      {
        id: 't5', index: 5, grade: 3, gradeTerm: 1, label: '大三上', short: '大三 上',
        theme: '分岔路口', focus: '分流 · 实习 · 备考',
        unlock: ['intern', 'kaoyan', 'civil', 'job', 'startup'],
        examWeek: 4,
        weeks: [
          { id: 't5w1', index: 1, theme: '分岔路口', tag: '分流', weather: '阴', note: '辅导员发了一张要填去向的表。' },
          { id: 't5w2', index: 2, theme: '课少了，事多了', tag: '专业', weather: '晴', note: '课表变空，时间却被别的事填满。' },
          { id: 't5w3', index: 3, theme: '项目与面试', tag: '实习', weather: '多云', note: '简历上空着的那一栏，得想办法填上。' },
          { id: 't5w4', index: 4, theme: '期末周', tag: '考试', weather: '小雨', note: '最后一次安静的期末周。' }
        ],
        keyEventIds: ['ev_g3_branch', 'ev_g3_lab_recruit']
      },
      {
        id: 't6', index: 6, grade: 3, gradeTerm: 2, label: '大三下', short: '大三 下',
        theme: '冲刺与实习', focus: '实习 · 考研冲刺 · 秋招准备',
        unlock: ['intern', 'kaoyan_sprint', 'job', 'startup'],
        examWeek: 3,
        weeks: [
          { id: 't6w1', index: 1, theme: '第一份实习', tag: '实习', weather: '晴', note: '面试通知来了。' },
          { id: 't6w2', index: 2, theme: '早出晚归', tag: '实习', weather: '多云', note: '通勤两小时，工位只有一张桌子。' },
          { id: 't6w3', index: 3, theme: '冲刺期', tag: '备考', weather: '大风', note: '图书馆闭馆音乐响三遍，还有人不走。' }
        ],
        keyEventIds: ['ev_g3_intern', 'ev_g3_kaoyan_sprint']
      },
      {
        id: 't7', index: 7, grade: 4, gradeTerm: 1, label: '大四上', short: '大四 上',
        theme: '秋招与毕设', focus: '毕设开题 · 秋招 · 考研初试',
        unlock: ['thesis', 'autumn_recruit', 'kaoyan_exam'],
        examWeek: 4,
        weeks: [
          { id: 't7w1', index: 1, theme: '毕设开题', tag: '毕设', weather: '晴', note: '导师把题目发到群里，附了一句「下周三交」。' },
          { id: 't7w2', index: 2, theme: '秋招开始', tag: '就业', weather: '多云', note: '走廊里全是穿正装的人。' },
          { id: 't7w3', index: 3, theme: '终面与初试', tag: '就业', weather: '阴', note: '一边是面试，一边是考场。' },
          { id: 't7w4', index: 4, theme: '考研初试', tag: '考试', weather: '小雨', note: '两天，四场，把一年的努力写进答题卡。' }
        ],
        keyEventIds: ['ev_g4_thesis', 'ev_g4_autumn', 'ev_g4_interview']
      },
      {
        id: 't8', index: 8, grade: 4, gradeTerm: 2, label: '大四下', short: '大四 下',
        theme: '交卷', focus: '答辩 · 退宿 · 毕业',
        unlock: ['thesis', 'graduation'],
        examWeek: 3,
        weeks: [
          { id: 't8w1', index: 1, theme: '毕业答辩', tag: '毕设', weather: '晴', note: 'PPT 打开，五页讲稿背得滚瓜烂熟。' },
          { id: 't8w2', index: 2, theme: '退宿与散伙饭', tag: '生活', weather: '多云', note: '宿舍楼下的行李堆成了小山。' },
          { id: 't8w3', index: 3, theme: '毕业', tag: '毕业', weather: '晴', note: '凤凰花开，少年远行。' }
        ],
        keyEventIds: ['ev_g4_defense', 'ev_g4_spring', 'ev_g4_photo', 'ev_g4_move_out', 'ev_g4_final_offer', 'ev_g4_farewell']
      }
    ],

    /**
     * 阶段5：毕业去向（大三上 ev_g3_branch 分流时写入 state.plan）
     *   id 与结局判定里的 { plan: 'kaoyan' } 对应；flag 是分流事件选项写入的标记；
     *   progress 对应「去向进度」属性（没有独立进度条的填 null）。
     */
    plans: [
      { id: 'kaoyan', label: '考研', flag: 'plan_kaoyan', color: '#b45309', progress: 'kaoyan', desc: '图书馆占座、真题刷三遍，十二月进考场。' },
      { id: 'job', label: '就业', flag: 'plan_job', color: '#1d4ed8', progress: 'job', desc: '改简历、投岗位、跑面试，毕业前拿到 offer。' },
      { id: 'civil', label: '考公', flag: 'plan_civil', color: '#0f766e', progress: 'civil', desc: '行测申论、岗位表、笔试面试，一步一步来。' },
      { id: 'startup', label: '创业 / 自由', flag: 'plan_startup', color: '#7c3aed', progress: 'startup', desc: '不投简历也不进考场，自己给自己发工牌。' },
      { id: 'undecided', label: '暂未确定', flag: 'plan_undecided', color: '#64748b', progress: null, desc: '先走一步看一步，答案留给大四。' },
      { id: 'teacher', label: '教资', flag: 'plan_teacher', color: '#be5c30', progress: 'teacher', desc: '从笔试到普通话，再把十分钟试讲练到自然。' }
    ],

    /**
     * 结局判定表：priority 越大越先判；最后一条为兜底（无 when 条件，永远命中）
     * tone 用于结局卡的配色：'gold' 高光 ｜'blue' 稳定 ｜'gray' 平淡 ｜'red' 遗憾
     */
    endings: [
      {
        id: 'end_slacker', name: '摆烂之王', tone: 'red', priority: 95,
        // 阶段6：摆烂之王只接「四年什么都没攒下」的人——加了 5 条出路进度上限，
        // 否则低绩点但考研/考公/就业/创业进度高的人会被 95 优先级抢走结局
        when: [
          { attr: 'gpa', op: '<', value: 1.9 }, { attr: 'fitness', op: '<', value: 45 }, { attr: 'social', op: '<', value: 35 },
          { attr: 'kaoyan', op: '<', value: 40 }, { attr: 'civil', op: '<', value: 40 }, { attr: 'job', op: '<', value: 40 },
          { attr: 'teacher', op: '<', value: 40 }, { attr: 'startup', op: '<', value: 40 }, { attr: 'cert', op: '<', value: 45 }
        ],
        desc: '四年里最熟练的事，是把闹钟关掉。',
        epilogue: '毕业照上你笑得很松弛。简历写不满一页，但你确实睡够了四年。'
      },
      {
        id: 'end_kaoyan_top', name: '学术新星', tone: 'gold', priority: 92,
        when: [{ plan: 'kaoyan' }, { attr: 'kaoyan', op: '>=', value: 70 }, { attr: 'gpa', op: '>=', value: 3.2 }],
        desc: '图书馆四楼的那个位置，最后成了你的。',
        epilogue: '录取通知下来那天，你在自习室坐了很久。有人问你秘诀，你说「就是每天去」。'
      },
      {
        id: 'end_kaoyan', name: '考研上岸', tone: 'gold', priority: 88,
        when: [{ plan: 'kaoyan' }, { attr: 'kaoyan', op: '>=', value: 55 }],
        desc: '一年的冲刺，换来一张录取通知书。',
        epilogue: '你把考研资料打包卖给学弟，扉页上写着「加油」。'
      },
      {
        id: 'end_teacher', name: '教资上岸', tone: 'gold', priority: 87,
        when: [{plan:'teacher'}, {attr:'teacher',op:'>=',value:65}],
        desc: '最后一次试讲结束，第一排的室友终于没有举手说听不懂。',
        epilogue: '你还留着第一次备课的那张纸，上面写着「别背稿，看着学生」。'
      },
      {
        id: 'end_social', name: '社牛本牛', tone: 'gold', priority: 86,
        when: [{ attr: 'social', op: '>=', value: 95 }, { attr: 'mood', op: '>=', value: 75 }],
        desc: '半个学校都认识你，食堂阿姨记得你的口味。',
        epilogue: '毕业那天来跟你合影的人排了队。你手机里存着两百多个备注。'
      },
      {
        id: 'end_startup', name: '创业 / 自由人', tone: 'gold', priority: 85,
        when: [{ plan: 'startup' }, { attr: 'startup', op: '>=', value: 75 }],
        desc: '没投简历，也没进考场，你给自己发了一张工牌。',
        epilogue: '工作室不大，招牌是自己写的。第一个客户付款那天，你把截图发给了室友。'
      },
      {
        id: 'end_civil', name: '考公上岸', tone: 'blue', priority: 84,
        when: [{ plan: 'civil' }, { attr: 'civil', op: '>=', value: 65 }],
        desc: '行测、申论、面试，一步步走完。',
        epilogue: '你把准考证和笔记本收进箱子，给家里打了个电话。'
      },
      {
        id: 'end_hustler', name: '折腾王', tone: 'blue', priority: 83,
        when: [{ attr: 'cert', op: '>=', value: 88 }, { attr: 'money', op: '>=', value: 8000 }],
        desc: '比赛、证书、兼职，一样都没落下。',
        epilogue: '你的简历比别人厚，钱包也比别人鼓。累是真的，值也是真的。'
      },
      {
        id: 'end_bigtech', name: '大厂打工人', tone: 'gold', priority: 82,
        when: [{ plan: 'job' }, { attr: 'job', op: '>=', value: 80 }, { attr: 'cert', op: '>=', value: 30 }],
        desc: '实习、笔试、终面，一路刷进大厂。',
        epilogue: 'offer 上的薪资数字让你看了三遍。你在群里发了个「谢谢大家」。'
      },
      {
        id: 'end_job', name: '就业 Offer', tone: 'blue', priority: 78,
        when: [{ plan: 'job' }, { attr: 'job', op: '>=', value: 40 }],
        desc: '不算惊艳，但毕业前就有了去处。',
        epilogue: '你签了本地一家公司，通勤半小时，周末能回家吃饭。'
      },
      {
        id: 'end_balanced', name: '均衡发展', tone: 'gray', priority: 10,
        when: [],
        desc: '没拿到什么第一，也没掉过队。',
        epilogue: '成绩中游，朋友不少，身体还行。四年就这样不紧不慢地过去了。'
      }
    ]
  };

  NLGG.data.timeline = TIMELINE;
  NLGG.meta.loaded.push('timeline');
})(window);
