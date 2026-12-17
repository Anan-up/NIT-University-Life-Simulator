/**
 * 配置：NPC（npcs.js · 阶段4 扩展）
 * ------------------------------------------------------------------
 * 常驻 NPC（permanent: true）跨四年都在，好感可以一直攒；
 * 阶段解锁 NPC 用 unlockGrade 控制从几年级开始能在校园里遇到。
 * 宿舍楼里的 npcAnchors 会引用这里的 id，实现「住哪栋楼就容易遇到谁」。
 *
 * 阶段4 新增/明确：
 *   - 常驻核心 3 人：室友（许嘉）、学霸同学（林知夏）、社团学姐（苏晴）
 *   - 可扩展角色：辅导员（陈老师）、兼职老板（罗老板）、实习导师（韩工）
 *   - 好感度：favor { initial, max }，state.npcFavor 保存运行时数值
 *   - 好感分档：favorTiers.low / mid / high → dialogue 三档台词
 *   - 出现时间表：schedule[{ days, slot, nodeId }]，nodeId 支持 '@dorm'（玩家自己的宿舍）
 *   - 互动规则：interaction { talkFavor, talkMood, talkCooldownSlots }，防止原地反复刷好感
 *
 * 字段说明：
 *   id           唯一标识（事件 choice.favor 用这个 id）
 *   name         姓名（全部虚构，与真实人物无关）
 *   role         身份（界面展示）
 *   roleKey      角色类型：roommate / study / club / counselor / boss / mentor / sport / canteen / photog / contest / parttime
 *   gender       '男' | '女' | 'any'（室友随玩家性别）
 *   grade        人物设定年级（0 表示老师/校外）
 *   collegeId    所属学院（可为 null）
 *   campus       主要活动校区
 *   homeNodeId   常驻地点（必须是地图节点）
 *   permanent    是否四年常驻（核心 3 人必须 permanent: true）
 *   unlockGrade  玩家几年级开始能遇到
 *   avatar       { color, glyph }：单字头像，避免依赖图片资源
 *   intro        一句话介绍
 *   favor        { initial, max } 初始好感 / 上限
 *   schedule     出现时间表：{ days: 'weekday'|'weekend'|'any', slot: 'morning'|'afternoon'|'evening'|'weekend'|'any', nodeId }
 *   dialogue     按好感分档的台词：{ low: [], mid: [], high: [] }
 *   passive      被动展示：{ scope: 'dorm'|'campus'|'any', effects: {} }
 *   relatedEvents 关联事件 id
 *   tags         标签
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const NPCS = {
    version: 2,

    /** 好感分档阈值：低于 mid 算 low，高于 high 算 high */
    favorTiers: { low: 0, mid: 40, high: 75 },

    /** 聊天互动规则：每次聊天 +2 好感 / +1 心情；同一 NPC 至少间隔 3 个时间槽（约一天） */
    interaction: {
      talkFavor: 2,
      talkMood: 1,
      talkCooldownSlots: 3
    },

    list: [
      // ———————————— 核心常驻：室友 ————————————
      {
        id: 'npc_roommate', name: '许嘉', role: '室友', roleKey: 'roommate', gender: 'any', grade: 1,
        collegeId: null, campus: 'se', homeNodeId: 'd17',
        permanent: true, unlockGrade: 1,
        avatar: { color: '#0d9488', glyph: '许' },
        intro: '住你对铺的室友，闹钟永远比你早响五分钟，但上课总差一分钟才到。',
        favor: { initial: 25, max: 100 },
        schedule: [
          { days: 'any', slot: 'any', nodeId: '@dorm' }
        ],
        dialogue: {
          low: ['「回来啦？热水我帮你打了。」', '他从耳机里抬起头，指了指桌上的零食袋。'],
          mid: ['「明天早八别又起不来，我喊你。」', '「借你的笔记我看完了，重点画得真细。」'],
          high: ['「四年住下来，你这人挺靠谱的。」', '「毕业散伙饭，咱俩必须坐一桌。」']
        },
        passive: { scope: 'dorm', effects: { mood: 1 } },
        relatedEvents: ['ev_g1_roommate_night', 'ev_g1_borrow_notes', 'ev_chain_roommate_tea', 'ev_g4_farewell'],
        tags: ['室友', '宿舍', '常驻']
      },

      // ———————————— 核心常驻：学霸同学 ————————————
      {
        id: 'npc_lin', name: '林知夏', role: '学霸同学', roleKey: 'study', gender: '女', grade: 3,
        collegeId: 'cs', campus: 'se', homeNodeId: 'se_lib',
        permanent: true, unlockGrade: 1,
        avatar: { color: '#2f6fed', glyph: '林' },
        intro: '图书馆四楼靠窗位置的常客，笔记本上贴满了便利贴，期末重点比老师讲义还全。',
        favor: { initial: 15, max: 100 },
        schedule: [
          { days: 'weekday', slot: 'morning', nodeId: 'se_lib' },
          { days: 'weekday', slot: 'afternoon', nodeId: 'se_lib' },
          { days: 'weekday', slot: 'evening', nodeId: 'se_lib' },
          { days: 'weekend', slot: 'weekend', nodeId: 'se_lib' }
        ],
        dialogue: {
          low: ['「这个位置有人了……哦，你坐对面吧。」', '她抬头看了一眼，又低头继续写题。'],
          mid: ['「你也来自习？我这儿有多余的真题，要不要？」', '「背书别硬背，先画框架。」她把草稿纸推过来。'],
          high: ['「考研这条路，一起走就没那么难了。」', '「你上次问的那道题，我找到更简单的解法了。」']
        },
        passive: { scope: 'campus', effects: { gpa: 0.02 } },
        relatedEvents: ['ev_g3_kaoyan_sprint', 'ev_g4_farewell'],
        tags: ['学霸', '图书馆', '常驻']
      },

      // ———————————— 核心常驻：社团学姐 ————————————
      {
        id: 'npc_su', name: '苏晴', role: '社团学姐', roleKey: 'club', gender: '女', grade: 4,
        collegeId: 'lang', campus: 'se', homeNodeId: 'nw_club',
        permanent: true, unlockGrade: 1,
        avatar: { color: '#c2410c', glyph: '苏' },
        intro: '活动中心的钥匙似乎都在她手里，讲话永远不急不慢，换届时第一个想到接班人。',
        favor: { initial: 10, max: 100 },
        schedule: [
          { days: 'weekday', slot: 'afternoon', nodeId: 'nw_club' },
          { days: 'weekday', slot: 'evening', nodeId: 'nw_club' },
          { days: 'weekend', slot: 'evening', nodeId: 'nw_club' }
        ],
        dialogue: {
          low: ['「新来的？先帮忙把椅子摆一下。」', '她递给你一沓流程表，字迹很工整。'],
          mid: ['「你挺会来事的，下次活动带你。」', '「社团不是混简历，是真能练东西。」'],
          high: ['「我快毕业了，这个位置总得有人接。」', '「以后遇到事，随时找我。」']
        },
        passive: { scope: 'any', effects: { social: 1 } },
        relatedEvents: ['ev_g1_club_fair', 'ev_g2_club_election', 'ev_g4_farewell'],
        tags: ['社团', '学姐', '常驻']
      },

      // ———————————— 扩展：辅导员 ————————————
      {
        id: 'npc_chen', name: '陈老师', role: '辅导员', roleKey: 'counselor', gender: '女', grade: 0,
        collegeId: null, campus: 'se', homeNodeId: 'se_center',
        permanent: true, unlockGrade: 1,
        avatar: { color: '#7c3aed', glyph: '陈' },
        intro: '总能在大厅碰见，说话很快，但每一句都办在点上；分流表、四六级、纠纷都归她管。',
        favor: { initial: 10, max: 100 },
        schedule: [
          { days: 'weekday', slot: 'morning', nodeId: 'se_center' },
          { days: 'weekday', slot: 'afternoon', nodeId: 'se_center' }
        ],
        dialogue: {
          low: ['「有困难就说，别自己扛着。」', '她一边翻材料一边问你的名字。'],
          mid: ['「你最近状态还行吧？课别落下。」', '「评优的材料我看了，条件差不多，可以试试。」'],
          high: ['「有件事想交给你办，我觉得你靠得住。」', '「毕业那天记得来找我拍张照。」']
        },
        passive: { scope: 'any', effects: { cert: 1 } },
        relatedEvents: ['ev_g2_cet4', 'ev_g3_branch', 'ev_g3_parttime_dispute'],
        tags: ['老师', '事务', '常驻']
      },

      // ———————————— 扩展：兼职老板 ————————————
      {
        id: 'npc_boss', name: '罗老板', role: '兼职老板', roleKey: 'boss', gender: '男', grade: 0,
        collegeId: null, campus: 'se', homeNodeId: 'se_gate',
        permanent: true, unlockGrade: 1,
        avatar: { color: '#b45309', glyph: '罗' },
        intro: '校门口打印店兼奶茶铺的老板，招人时总说「不累」，结账时总说「下次一起算」。',
        favor: { initial: 15, max: 100 },
        schedule: [
          { days: 'weekday', slot: 'evening', nodeId: 'se_gate' },
          { days: 'weekend', slot: 'morning', nodeId: 'se_canteen2' },
          { days: 'weekend', slot: 'afternoon', nodeId: 'se_gate' }
        ],
        dialogue: {
          low: ['「找兼职？周末来，管一顿饭。」', '他把招工牌往桌上一放，继续低头对账。'],
          mid: ['「你这手脚挺麻利，下次还找你。」', '「最近店里忙，你要有空就多来两天。」'],
          high: ['「你这孩子实在，工钱我从来不拖你的。」', '「毕业了要是没着落，先来店里过渡。」']
        },
        passive: { scope: 'campus', effects: { money: 10 } },
        relatedEvents: ['ev_g1_money_short', 'ev_g3_parttime_dispute'],
        tags: ['兼职', '赚钱', '常驻']
      },

      // ———————————— 扩展：实习导师 ————————————
      {
        id: 'npc_mentor', name: '韩工', role: '实习导师', roleKey: 'mentor', gender: '男', grade: 0,
        collegeId: 'cs', campus: 'se', homeNodeId: 'se_lab',
        permanent: false, unlockGrade: 3,
        avatar: { color: '#1d4ed8', glyph: '韩' },
        intro: '计算中心的项目负责人，说话直，改方案不留情面，但愿意给肯干的学生机会。',
        favor: { initial: 10, max: 100 },
        schedule: [
          { days: 'weekday', slot: 'afternoon', nodeId: 'se_lab' },
          { days: 'weekday', slot: 'evening', nodeId: 'se_lab' },
          { days: 'weekday', slot: 'afternoon', nodeId: 'se_center' }
        ],
        dialogue: {
          low: ['「简历带了吗？没带就下次再来。」', '他扫了一眼你的课程表，让你先回去等通知。'],
          mid: ['「这个项目缺人，你先进组跟一跟。」', '「别怕改，第一版都是改出来的。」'],
          high: ['「你毕业之前，把这份实习证明拿走。」', '「以后想走这个方向，我可以帮你写推荐信。」']
        },
        passive: { scope: 'campus', effects: { internship: 1 } },
        relatedEvents: ['ev_g3_intern', 'ev_g3_lab_recruit', 'ev_g4_thesis', 'ev_g4_defense'],
        tags: ['实习', '导师']
      },

      // ———————————— 其他常驻 / 阶段 NPC ————————————
      {
        id: 'npc_zhou', name: '周野', role: '球搭子', roleKey: 'sport', gender: '男', grade: 2,
        collegeId: 'civil', campus: 'se', homeNodeId: 'se_stadium',
        permanent: true, unlockGrade: 1,
        avatar: { color: '#2f9e6e', glyph: '周' },
        intro: '操场上永远在喊「差一个」的人，球鞋永远很脏。',
        favor: { initial: 20, max: 100 },
        schedule: [
          { days: 'weekday', slot: 'afternoon', nodeId: 'se_stadium' },
          { days: 'weekday', slot: 'evening', nodeId: 'se_stadium' },
          { days: 'weekend', slot: 'afternoon', nodeId: 'nw_field' }
        ],
        dialogue: {
          low: ['「哥们儿，差一个，来不来？」', '他把球抛给你，没等你回答就摆了防守姿势。'],
          mid: ['「你这体能，练一个月就能打满全场。」', '「跑完一起吃碗面？我请。」'],
          high: ['「四年下来，能一直一起打球的人不多。」', '「下次比赛，你要是上，我就传给你。」']
        },
        passive: { scope: 'campus', effects: { fitness: 1 } },
        relatedEvents: [],
        tags: ['运动', '操场']
      },
      {
        id: 'npc_ma', name: '马大姐', role: '食堂阿姨', roleKey: 'canteen', gender: '女', grade: 0,
        collegeId: null, campus: 'se', homeNodeId: 'se_canteen2',
        permanent: true, unlockGrade: 1,
        avatar: { color: '#b45309', glyph: '马' },
        intro: '打饭时手从不抖，看见熟面孔会多给半勺。',
        favor: { initial: 25, max: 100 },
        schedule: [
          { days: 'weekday', slot: 'morning', nodeId: 'se_canteen2' },
          { days: 'weekday', slot: 'afternoon', nodeId: 'se_canteen2' },
          { days: 'weekday', slot: 'evening', nodeId: 'se_canteen2' }
        ],
        dialogue: {
          low: ['「小伙子，吃什么？快点，后面排着呢。」', '勺子敲了敲盆边，动作利索。'],
          mid: ['「今天这个菜新做的，你尝尝。」', '「又这么晚才来吃？饭都凉了。」'],
          high: ['「四年了，看着你从瘦变壮。」', '「毕业了也回来吃顿饭啊。」']
        },
        passive: { scope: 'campus', effects: { mood: 1 } },
        relatedEvents: [],
        tags: ['食堂', '生活']
      },
      {
        id: 'npc_he', name: '何满', role: '摄影同好', roleKey: 'photog', gender: '男', grade: 1,
        collegeId: 'dma', campus: 'e', homeNodeId: 'e_canteen3',
        permanent: false, unlockGrade: 1,
        avatar: { color: '#0f766e', glyph: '何' },
        intro: '背着相机到处跑的同届同学，总能找到别人没注意到的角落。',
        favor: { initial: 20, max: 100 },
        schedule: [
          { days: 'weekday', slot: 'afternoon', nodeId: 'e_canteen3' },
          { days: 'weekday', slot: 'evening', nodeId: 'e_teach5' },
          { days: 'weekend', slot: 'afternoon', nodeId: 'se_gate' }
        ],
        dialogue: {
          low: ['「你也是新生吧？哪个学院的？」', '他举着相机，把镜头对准了食堂的招牌。'],
          mid: ['「周末去拍片，你要不要一起？」', '「这学期我打算把学校的四季都拍一遍。」'],
          high: ['「认识你之后，感觉大学没白来。」', '「毕业照我来拍，包好看。」']
        },
        passive: { scope: 'dorm', effects: { mood: 2 } },
        relatedEvents: [],
        tags: ['同届', '摄影']
      },
      {
        id: 'npc_gu', name: '顾南', role: '竞赛搭子', roleKey: 'contest', gender: '男', grade: 3,
        collegeId: 'ie', campus: 'se', homeNodeId: 'se_lab',
        permanent: false, unlockGrade: 2,
        avatar: { color: '#1d4ed8', glyph: '顾' },
        intro: '机房的灯亮到几点，他就待到几点，桌上常备一罐冷水。',
        favor: { initial: 10, max: 100 },
        schedule: [
          { days: 'weekday', slot: 'afternoon', nodeId: 'se_lab' },
          { days: 'weekday', slot: 'evening', nodeId: 'se_lab' },
          { days: 'weekend', slot: 'evening', nodeId: 'se_lab' }
        ],
        dialogue: {
          low: ['「这个接口你调通了没？」', '他没抬头，手指在键盘上没停。'],
          mid: ['「你这个思路可以，再补个测试。」', '「比赛报名我算你一个，别退队。」'],
          high: ['「有你在，这队能打完。」', '「以后工作了，说不定还能一起做点事。」']
        },
        passive: { scope: 'campus', effects: { cert: 1 } },
        relatedEvents: ['ev_g2_contest_invite', 'ev_chain_contest_result'],
        tags: ['竞赛', '实验室']
      },
      {
        id: 'npc_yu', name: '于小满', role: '兼职达人', roleKey: 'parttime', gender: '女', grade: 2,
        collegeId: 'biz', campus: 'e', homeNodeId: 'se_gate',
        permanent: false, unlockGrade: 1,
        avatar: { color: '#be185d', glyph: '于' },
        intro: '手机里存着七八个兼职群的群主，走路带风。',
        favor: { initial: 15, max: 100 },
        schedule: [
          { days: 'weekday', slot: 'evening', nodeId: 'se_gate' },
          { days: 'weekend', slot: 'morning', nodeId: 'se_gate' },
          { days: 'weekend', slot: 'afternoon', nodeId: 'se_canteen2' }
        ],
        dialogue: {
          low: ['「找兼职？加个群，周末有活。」', '她一边回消息一边把二维码递过来。'],
          mid: ['「这家店老板人不错，报我名字就行。」', '「别什么活都接，算算时薪。」'],
          high: ['「我攒的钱够买台电脑了。」', '「你要真想做事，我带你一起。」']
        },
        passive: { scope: 'campus', effects: { money: 20 } },
        relatedEvents: ['ev_g1_money_short'],
        tags: ['兼职', '赚钱']
      }
    ]
  };

  NLGG.data.npcs = NPCS;
  NLGG.meta.loaded.push('npcs');
})(window);
