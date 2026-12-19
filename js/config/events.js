/**
 * 配置：事件（events.js · P0 阶段 9 校园故事）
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
 *   phone       { app, group? } 推送目标，默认辅导员通知
 *   require.minGap 前置故事结算后，至少等待指定时段数
 *   require.minWork 本学期至少完成的兼职/实习次数
 *   options     去向菜单的子选项，展开后继续使用原来的选择索引
 *   tags        标签（学年 / 主题）
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  /** 常用地点集合，避免每条事件重复抄一遍 */
  const TEACH = ['nw_teach1', 'se_teach3', 'se_teach4', 'se_teach14', 'e_teach5'];
  const LIB = ['nw_lib', 'se_lib', 'e_lib'];
  const LAB = ['se_lab', 'e_lab'];

  const CANTEENS = ['nw_canteen1','se_canteen2','e_canteen3'];
  const FIELDS = ['nw_field','se_stadium','e_field'];

  const EVENTS = {
    version: 3,
    flagNames: {
      dorm_roster:'宿舍分工', spoon_joke:'接住了阿姨的梗', card_found:'找回校园卡', card_reissued:'补办校园卡',
      course_checked:'查到选课结果', test_reschedule:'预约缓测', one_round:'一局之约', pickup_shelf:'外卖架编号',
      swan_reply:'约好交换明信片', seat_map:'空位共享', lab_template:'实验室传家表', mock_teacher:'模拟试讲',
      mock_civil:'行测模考', photo_full:'全员入镜', photo_military:'重排军训队形', photo_empty:'校园翻页卡',
      spring_hunt:'参加春招', autumn_hunt:'参加秋招', cet4_prep:'备考四六级', club_joined:'加入社团', club_leader:'社团负责人',
      club_left:'离开社团', contest_award:'竞赛获奖', contest_joined:'组队参赛', crush:'心动瞬间',
      defense_pass:'答辩通过', dispute_mediated:'兼职纠纷已协调', farewell_early:'提前告别', farewell_high:'聊到关灯',
      farewell_photo:'散伙饭合影', helped_rollcall:'点名互助', intern_big:'大公司实习', intern_small:'小公司实习',
      job_city:'留在城市', job_home:'回家发展', job_offer:'收到录用通知', lab_joined:'加入实验室',
      moved_dorm:'回迁宿舍', notes_shared:'分享笔记', procrastinate:'拖到最后', quiz_cheat:'小测侥幸',
      ran_to_class:'跑去上课', skip_autumn:'放弃秋招', skipped_class:'缺课', sneaked_in:'溜进后排',
      thesis_early:'提前开题', thesis_late:'延后开题'
    },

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
          { topic:'军训', id:'ev_g1_military' },
          { topic:'查寝', id:'ev_g1_inspection' },
          { topic:'食堂阿姨手抖', id:'ev_g1_shaky_spoon' },
          { topic:'校园卡丢了', id:'ev_g1_lost_card' },
          { topic: '点名', id: 'ev_g1_rollcall' },
          { topic: '突击小测', id: 'ev_g1_quiz' },
          { topic: '社团招新', id: 'ev_g1_club_fair' },
          { topic: '室友借笔记', id: 'ev_g1_borrow_notes' },
          { topic: '早八迟到', id: 'ev_g1_late' }
        ],
        2: [
          { topic:'抢课崩溃', id:'ev_g2_course_crash' },
          { topic:'体测', id:'ev_g2_fitness_test' },
          { topic:'宿舍开黑', id:'ev_g2_dorm_team' },
          { topic:'外卖被偷', id:'ev_g2_takeout' },
          { topic:'表白墙', id:'ev_g2_wall' },
          { topic: '四六级报名', id: 'ev_g2_cet4' },
          { topic: '竞赛组队', id: 'ev_g2_contest_invite' },
          { topic: '专业课大作业', id: 'ev_g2_big_homework' },
          { topic: '社团换届', id: 'ev_g2_club_election' }
        ],
        3: [
          { topic:'考研占座', id:'ev_g3_seat' },
          { topic:'实验室搬砖', id:'ev_g3_lab_shift' },
          { topic:'教资 / 考公', id:'ev_g3_exam' },
          { topic: '实习面试', id: 'ev_g3_intern' },
          { topic: '毕业去向分流', id: 'ev_g3_branch' },
          { topic: '实验室招募', id: 'ev_g3_lab_recruit' },
          { topic: '兼职纠纷', id: 'ev_g3_parttime_dispute' }
        ],
        4: [
          { topic:'毕业照', id:'ev_g4_photo' },
          { topic: '秋招', id: 'ev_g4_autumn' },
          { topic: '春招', id: 'ev_g4_spring' },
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
      // P0 阶段 9 · 大一。手机上的通知会在选择后更新为本次结果。
      {
        id: 'ev_g1_inspection', title: '查寝前的九十秒', type: 'random', grade: 1, term: 2,
        weekRange: [1, 3], slots: ['evening'], locationIds: ['@dorm'],
        npc: 'npc_roommate', once: true, chance: 0.38, weight: 8, phone: {app:'wechat', group:'dorm'},
        require: { minAttrs: { energy: 4 }, preEvents: ['ev_g1_military'] },
        desc: '许嘉在群里发来三个字「到楼下」。你们的椅子上长出了衣柜，门后还站着一个由快递盒拼成的室友。门外传来第二声敲门。',
        choices: [
          { text: '你拆纸箱，许嘉收衣服', effects: { energy:-4, mood:2 }, favor: { npc_roommate:5 }, flags:['dorm_roster'], result:'最后一个纸箱拆开，里面是上次查寝后买的收纳盒。你俩当场给它安排了第一份工作。' },
          { text: '请检查员帮忙找出卫生死角', effects: { mood:2 }, favor: { npc_chen:3 }, result:'陈老师指着风扇说「这里有一年四季」。你们擦完才发现叶片是白的。' }
        ], tags:['大一','查寝']
      },
      {
        id:'ev_g1_shaky_spoon', title:'食堂阿姨手抖了', type:'random', grade:1, term:2,
        weekRange:[1, 3], slots:['afternoon','evening'], locationIds:CANTEENS,
        npc:'npc_ma', once:true, chance:0.65, weight:10, phone:{app:'food'},
        require:{ minAttrs:{money:3} },
        desc:'一勺土豆烧肉越过玻璃，三块肉在落地前集体跳回了锅。马大姐看看你的盘子，又看看你「同学，刚才你也看见了？」',
        choices:[
          { text:'「阿姨，能把离队的那块叫回来吗？」', effects:{mood:4}, favor:{npc_ma:5}, flags:['spoon_joke'], result:'她笑着把那块肉捞回来，又补了一块。「这块负责押送。」后排同学开始排练台词。' },
          { text:'多点一份蒸蛋，给土豆换个搭档', require:{minAttrs:{money:3}}, effects:{money:-3,energy:4}, result:'蒸蛋浇上红烧汁意外地好吃。隔壁桌照着你的盘子点了同款。' },
          { text:'和许嘉拼盘，一人一半', effects:{social:2}, favor:{npc_roommate:4}, result:'他贡献了半盘青椒炒肉。合并同类项之后，你们有了一整盘青椒土豆丝。' }
        ], tags:['大一','食堂']
      },
      {
        id:'ev_chain_spoon', title:'窗口今日暗号', type:'chain', grade:1, term:2,
        weekRange:[2,4], slots:['afternoon','evening'], locationIds:CANTEENS,
        npc:'npc_ma', once:true, chance:0.8, weight:8, phone:{app:'food'},
        require:{preEvents:['ev_g1_shaky_spoon'],flags:['spoon_joke'],minFavor:{npc_ma:5},minGap:3},
        desc:'小黑板上写着「今日特供，押送套餐」。马大姐隔着窗口冲你招手「起名的人来了，帮我想想明天写啥？」',
        choices:[
          { text:'「番茄炒蛋，红黄双方均到场」', effects:{mood:3}, favor:{npc_ma:3}, result:'第二天你路过，黑板下面多了一行粉笔字「已点名，全勤」。' },
          { text:'帮她画一勺逃跑的土豆', effects:{social:2,energy:-2}, favor:{npc_ma:4}, result:'马大姐给每颗土豆添了两条腿。两周后，食堂公众号用了你们的画。' }
        ], tags:['大一','食堂','后续']
      },
      {
        id:'ev_g1_lost_card', title:'校园卡丢了，卡套还在', type:'random', grade:1, term:2,
        weekRange:[2,4], slots:['morning','afternoon'], locationIds:[...LIB,...CANTEENS,'se_center'],
        once:true, chance:0.47, weight:9, phone:{app:'card'},
        require:{preEvents:['ev_g1_first8'],minAttrs:{energy:2}},
        desc:'刷卡机沉默了。你把卡套翻过来，透明夹层里只剩一句「今天也要好好吃饭」。上次刷卡还是在图书馆。',
        choices:[
          { text:'先临时挂失，再沿原路找', effects:{energy:-2,mood:2}, flags:['card_found'], result:'借阅台阿姨问你借了哪本书。你刚说完书名，她翻到目录，校园卡正在里面当书签。找回后你解除了挂失。' },
          { text:'请室友陪我去失物招领处', effects:{social:1}, favor:{npc_roommate:4}, result:'许嘉一眼认出了你的证件照。「四年里你也就这一张照片这么精神。」你拿回卡，决定今天早点睡。' },
          { text:'直接去服务中心补办', require:{minAttrs:{money:15}}, effects:{money:-15,mood:-1}, flags:['card_reissued'], result:'新卡刚打印好，旧卡就在外套的内袋里向你报到。你给它剪了个角，留作真正的书签。' }
        ], tags:['大一','校园卡']
      },
      {
        id:'ev_g2_course_crash', title:'抢课崩溃，选上了没？', type:'random', grade:2, term:3,
        weekRange:[1,1], slots:['morning','afternoon'], locationIds:['@dorm','se_center',...TEACH,...LIB],
        once:true, chance:0.62, weight:12, phone:{app:'edu'},
        require:{minAttrs:{energy:2}},
        desc:'八点整，教务系统问你「是否确认」。你点了确认，它回了一个 502。班群里有人问瑜伽课还有没有位置，下面齐刷刷回了十五张白屏。',
        choices:[
          { text:'先查已选列表，再决定要不要重试', effects:{energy:-2,mood:3}, flags:['course_checked'], result:'已选列表里安安静静躺着你的名字。你把查询入口发到班群，十五张白屏变成了十五句谢谢。' },
          { text:'陪同学等补选，顺手整理空课表', effects:{social:3,energy:-3}, favor:{npc_lin:3}, result:'林知夏发现你们的空课只重合周五早八。两人一致认定，那就各自睡个好觉。' }
        ], tags:['大二','抢课']
      },
      {
        id:'ev_g2_fitness_test', title:'体测，最后一圈怎么算', type:'random', grade:2, term:3,
        weekRange:[2,3], slots:['morning','afternoon'], locationIds:FIELDS,
        once:true, chance:0.68, weight:10, npc:'npc_zhou', phone:{app:'run'},
        require:{preEvents:['ev_g2_major_hell'],minAttrs:{energy:6}},
        desc:'长跑测试前，周野说「按我平时的配速就行」。你看了眼他的运动手表，决定先确认一下你们说的是不是同一个物种。',
        choices:[
          { text:'请他帮忙报圈，自己匀速跑', effects:{fitness:2,energy:-6}, favor:{npc_zhou:5}, result:'周野每圈都喊「稳住」。最后一次他换成了「你鞋带开了」，你停下来系好，居然还跑出了个人最好成绩。' },
          { text:'身体不舒服，向老师申请缓测', effects:{energy:3,mood:1}, flags:['test_reschedule'], result:'老师把缓测日期圈给你。周野把训练计划的第一行改成了「按时吃早饭」。' }
        ], tags:['大二','体测']
      },
      {
        id:'ev_g2_dorm_team', title:'宿舍开黑，缺一个就睡', type:'random', grade:2, term:4,
        weekRange:[1,3], slots:['evening'], locationIds:['@dorm'],
        once:true, chance:0.37, weight:8, npc:'npc_roommate', phone:{app:'wechat',group:'dorm'},
        require:{preEvents:['ev_g2_big_homework'],minAttrs:{energy:3}},
        desc:'电脑上还开着「大作业_最终版_真最终版」。许嘉探头「就差你了」。你问几点散，他说「赢一把就睡」。上次这句话的保质期是三小时。',
        choices:[
          { text:'定个闹钟，只打一局', effects:{mood:4,energy:-3}, favor:{npc_roommate:4}, flags:['one_round'], result:'闹钟响时全队正好赢了。你们怕破坏这难得的巧合，连战绩截图都没截就下线了。' },
          { text:'当场外解说，顺便盯着文件上传', effects:{social:2,gpa:0.01}, favor:{npc_roommate:2}, result:'你喊「进了！」全寝欢呼。屏幕角落，大作业提交进度终于从 99% 跳到了 100%。' },
          { text:'戴上耳塞，今天先睡', effects:{energy:5,mood:1}, result:'许嘉把键盘搬到了毛巾上。早晨起来，你发现群里有四条静音版的「晚安」。' }
        ], tags:['大二','宿舍开黑']
      },
      {
        id:'ev_g2_takeout', title:'外卖被偷？袋子还在', type:'random', grade:2, term:4,
        weekRange:[1,3], slots:['afternoon','evening'], locationIds:['se_gate','@dorm',...CANTEENS],
        once:true, chance:0.36, weight:8, phone:{app:'food'},
        require:{minAttrs:{social:5}},
        desc:'许嘉发来取餐照，备注「多放香菜」的那袋面不见了，原地只剩一袋「不要香菜」。两份小票的尾号只差一位。群里已经有人准备写小作文了。',
        choices:[
          { text:'先在宿舍群核对尾号', effects:{mood:2}, favor:{npc_roommate:4}, result:'隔壁楼的同学拎着面跑过来。他怕香菜，你怕没香菜。你们交换了两袋未拆封的晚饭。' },
          { text:'陪许嘉找商家核实交接记录', effects:{energy:-2}, favor:{npc_roommate:5}, flags:['pickup_shelf'], result:'店家核实后给许嘉补送。第二天，架子上多了「一号架」和「二号架」，你俩终于不用靠香菜破案。' }
        ], tags:['大二','外卖被偷']
      },
      {
        id:'ev_g2_wall', title:'表白墙捞人，主角是把伞', type:'random', grade:2, term:4,
        weekRange:[1,2], slots:['afternoon','evening'], locationIds:[...LIB,'nw_club','se_stadium'],
        once:true, chance:0.64, weight:10, phone:{app:'wall'}, npc:'npc_he',
        require:{minAttrs:{social:8}},
        desc:'「捞一下昨天在图书馆门口借我伞的同学，伞上有只很丑的鸭子。」何满盯着你的伞看了三秒。那是你亲手画的天鹅。',
        choices:[
          { text:'私信核对伞柄上的暗号', effects:{social:2,mood:2}, flags:['swan_reply'], favor:{npc_he:2}, result:'对方秒回「丑小鸭长大以后」。暗号完全正确。你们约好下周在图书馆交换一张手绘明信片。' },
          { text:'托何满转达伞已归还', effects:{mood:3}, favor:{npc_he:4}, result:'第二天表白墙发了更正「伞已还。经作者确认，那是一只天鹅」。评论区这次终于认对了。' }
        ], tags:['大二','表白墙']
      },
      {
        id:'ev_chain_swan', title:'天鹅的回信', type:'chain', grade:2, term:4,
        weekRange:[2,3], slots:['afternoon','evening'], locationIds:LIB,
        once:true, chance:0.86, weight:8, phone:{app:'wall'},
        require:{preEvents:['ev_g2_wall'],flags:['swan_reply'],minGap:16},
        desc:'你到图书馆时，借伞的同学已经画好了明信片。纸上那只天鹅把雨伞举得很低，刚好能挡住另一只小鸭子的头。',
        choices:[
          { text:'把自己的画递过去', effects:{social:3,mood:3}, result:'你画的也是两只。两张明信片一拼，刚好凑成了一条完整的湖岸线。' },
          { text:'提议办一场匿名明信片交换', effects:{social:4,energy:-4}, favor:{npc_he:5}, result:'何满借来一面软木板。第一周收了十七张卡片，有六张在认真研究怎么画天鹅。' }
        ], tags:['大二','表白墙','后续']
      },
      {
        id:'ev_g3_seat', title:'考研占座，书比人起得早', type:'random', grade:3, term:5,
        weekRange:[2,4], slots:['morning','afternoon'], locationIds:LIB,
        once:true, chance:0.63, weight:10, phone:{app:'wechat',group:'class'}, npc:'npc_lin',
        require:{preEvents:['ev_g3_branch'],flags:['plan_kaoyan'],minAttrs:{energy:4}},
        desc:'你到馆时，窗边一排座位上坐着六本高数。林知夏从书架后探头「别和它们比早，它们昨晚就没走。」',
        choices:[
          { text:'查空位，和林知夏分头找', effects:{kaoyan:4,energy:-4}, favor:{npc_lin:4}, result:'你们在期刊区找到两张空桌。上午结束，六本高数还没翻页，你已经改完了一套错题。' },
          { text:'去空教室，发一张空位图', effects:{kaoyan:2,social:3}, flags:['seat_map'], result:'群里陆续有人补上各楼的空位。你的地图被置顶，标题叫「人类可用座位」。' }
        ], tags:['大三','考研占座']
      },
      {
        id:'ev_g3_lab_shift', title:'实验室搬砖，真有一箱砖', type:'chain', grade:3, term:5,
        weekRange:[2,4], slots:['afternoon','evening'], locationIds:LAB,
        once:true, chance:0.77, weight:10, phone:{app:'wechat',group:'class'}, npc:'npc_mentor',
        require:{preEvents:['ev_g3_lab_recruit'],flags:['lab_joined'],minAttrs:{energy:5},minGap:2},
        desc:'韩工说今天给数据集打标签。门一开，桌上真有一箱砖。任务是找出砖面裂纹，师兄已经把第一张图命名为「砖1_改_改2」。',
        choices:[
          { text:'先定命名规则，再做十张样本', effects:{internship:3,energy:-5}, favor:{npc_mentor:5}, flags:['lab_template'], result:'十张样本里有三张同一块砖。你写的编号表救了全组，师兄给它起名「传家表」。' },
          { text:'拉顾南做交叉复核', effects:{cert:2,social:2,energy:-4}, favor:{npc_gu:4}, result:'你俩对着一条裂纹争了半天。顾南擦了擦显示器，裂纹消失了。' }
        ], tags:['大三','实验室搬砖']
      },
      {
        id:'ev_g3_exam', title:'教资试讲撞上考公模考', type:'random', grade:3, term:6,
        weekRange:[1,3], slots:['morning','afternoon'], locationIds:[...TEACH,...LIB,'se_center'],
        once:true, chance:0.49, weight:9, phone:{app:'edu'}, npc:'npc_chen',
        require:{preEvents:['ev_g3_branch'],minAttrs:{energy:4}},
        desc:'一边是十分钟无生试讲，一边是限时行测，两场练习都在周六九点。陈老师借给你一支粉笔。你对着空教室说「后排同学别讲话」，回声比你还大。',
        choices:[
          { text:'准备教资，让室友扮演全班', effects:{cert:3,mood:2,energy:-4}, favor:{npc_roommate:3}, flags:['mock_teacher'], result:'许嘉一人分饰五角，连「老师这题超纲了」都演得很像。你第一次没看讲稿就讲完了。' },
          { text:'选考公模考，练习分配时间', effects:{civil:4,energy:-4}, flags:['mock_civil'], result:'你给每部分设了结束时间。这次终于看见试卷最后一页印着的「考试结束」。' },
          { text:'借两套材料，先旁听再决定', effects:{mood:2}, favor:{npc_chen:3}, result:'陈老师把两份复盘表发来。你划掉了「大家都报了」，剩下的理由清楚多了。' }
        ], tags:['大三','教资','考公']
      },
      {
        id:'ev_g4_photo', title:'毕业照，倒计时十秒', type:'key', grade:4, term:8,
        weekRange:[2,2], slots:['morning','afternoon'], locationIds:['se_gate','nw_club',...FIELDS,...TEACH],
        once:true, chance:1, weight:10, phone:{app:'wechat',group:'class'}, npc:'npc_he',
        require:{preEvents:['ev_g4_defense'],flags:['defense_pass']},
        desc:'何满架好三脚架，十秒倒计时刚开始，班长突然喊「少一个人！」全班数了两遍。少的正是还在相机后面的何满。',
        choices:[
          { text:'给他留个位置，一起冲进镜头', effects:{mood:6,energy:-1}, favor:{npc_he:6}, flags:['photo_full'], result:'第一张只拍到他的半只鞋。第二张全班都往边上挤，何满稳稳站在正中间。后来班群头像用了第一张。' },
          { text:'请路过的新生帮拍，复刻军训站位', effects:{mood:4,social:3}, favor:{npc_roommate:5}, flags:['photo_military'], result:'许嘉还是站在你左边。四年前教官喊「向右看齐」，这一次，大家都转头看向了身边的人。' },
          { text:'先拍一张空镜，再拍全班', effects:{mood:5}, favor:{npc_he:4}, flags:['photo_empty'], result:'何满把两张照片做成了翻页卡。拇指一拨，人群从空荡荡的校园里冒出来，又齐齐向你挥手。' }
        ], tags:['大四','毕业照']
      },

      // ============================ 大一：适应期 ============================
      {
        id: 'ev_g1_military', title: '军训第一天', type: 'key', grade: 1, term: 1,
        weekRange: [1, 1], slots: ['morning', 'afternoon'],
        locationIds: FIELDS, once: true, chance: 1, weight: 100,
        desc: '教官说「再站最后一分钟」。操场广播从第一首歌唱到了第三首。许嘉小声问你「咱们学校的一分钟，是不是按学分算的？」',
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
        desc: '苏晴把一张招新表递过来「每周只占一点时间」。你低头看了看，左手的五张传单上，这一点时间全是周三下午。',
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
        weekRange: [3, 4], slots: ['evening'], locationIds: ['@dorm','se_gate',...CANTEENS],
        require:{maxAttrs:{money:999}}, once: false, maxTimes: 2, cooldownSlots: 32,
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
        desc: '许嘉把本子摊在你面前。第一页写着「这节很重要」，第二页写着「下课了」。他指了指中间的空白「这段能借我一下吗？」',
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
        desc: '你在教室后门把脚步放得比静音模式还轻。老师头也没回「后面这位同学，顺手把灯打开，你刚才把投影仪的光挡住了。」',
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
        require: { preEvents: ['ev_g1_borrow_notes'], flags: ['notes_shared'] },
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
        weekRange: [1, 1], slots:['morning','afternoon','evening','weekend'], locationIds:['d22','d23','d24','d25'], once: true, chance: 1, weight: 100,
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
        desc: '陈老师在群里问「还有谁没报四六级？」你翻开词汇书，abandon 那一页已经起毛边了，第二页还连在一起。',
        choices: [
          { text: '报辅导班，跟到底', require: { minAttrs: { money: 300 } }, effects: { money: -300, gpa: 0.03, cert: 1, energy: -6 }, favor: { npc_chen: 3 }, flags: ['cet4_prep'], result: '每周三次课，你坐第一排。学费是一笔钱，也是点压力。' },
          { text: '自己刷真题', effects: { cert: 1, energy: -8, gpa: 0.02 }, flags: ['cet4_prep'], result: '一套题一套题地做，错题本写到最后一页。' },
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
        desc: '老师说「三人一组，两周后答辩」。你刚建好群，一个人把昵称改成「负责排版」，另一个改成「负责汇报」。屏幕上只剩你还顶着真名。',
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
          { text: '挤到屏幕前找队名', effects: { money:120, cert: 2, gpa: 0.02, mood: 4 }, favor: { npc_gu: 6 }, flags: ['contest_award'], result: '三等奖，队名在名单中间，奖金已打到校园卡。顾南说：「明年还来。」' },
          { text: '让顾南先看', effects: { cert: 1, energy: -2, mood: -1 }, favor: { npc_gu: 2 }, result: '没进决赛。顾南拍拍你：「第一次正常，方案留着我还能改。」' }
        ],
        tags: ['大二', '竞赛', '后续']
      },

      // ============================ 大三：分流 ============================
      {
        id: 'ev_g3_branch', title: '毕业去向分流', type: 'key', grade: 3, term: 5, phone:{app:'edu'}, 
        weekRange: [1, 1], slots: ['evening'], locationIds: ['@dorm', 'se_lib'],
        npc: 'npc_chen', once: true, chance: 1, weight: 100,
        desc: '室友在改简历，隔壁在练试讲。辅导员发来「毕业去向意向表」，群里第一个问题是“能不能多选？”本局选定后，去「我的档案」推进路线任务。暂不决定将保留综合类结局。',
        choices: [
          { text: '考研', effects: { gpa: 0.04, energy: -8, mood: -2 }, flags: ['plan_kaoyan'], result: '你买了全套参考资料，在书桌角贴了一张倒计时。' },
          { text: '就业', effects: { social: 3, energy: -5 }, flags: ['plan_job'], result: '你打开招聘网站，第一次认真写简历。' },
          { text: '考公、教资、创业或暂不决定', options: [
            { text: '考公 / 考编', effects: { gpa: 0.02, energy: -6 }, flags: ['plan_civil'], result: '你下载了岗位表，行测的常识题让你怀疑人生。' },
            { text: '创业 / 自由职业', effects: { startup: 6, social: 2, energy: -4, mood: 1 }, flags: ['plan_startup'], result: '你在「其他」一栏写下「创业 / 自由职业」。辅导员看了你一眼，说：「想清楚就好。」' },
            { text: '先不定，走一步看一步', effects: { mood: 2 }, flags: ['plan_undecided'], result: '表格上你留了空白。有些事，拖着拖着就来不及了。' },
            { text: '教资 · 走上讲台', effects: { teacher: 3, energy: -4 }, flags: ['plan_teacher'], result: '你借了间空教室。第一排坐着三个室友，全都举手说没听懂。' }
          ] }
        ],
        tags: ['大三', '分流']
      },
      {
        id: 'ev_g3_intern', title: '实习面试', type: 'key', grade: 3, term: 6,
        weekRange: [1, 2], slots: ['morning', 'afternoon'], locationIds: ['se_gate', 'se_center'],
        npc: 'npc_mentor', once: true, chance: 1, weight: 100,
        desc: '韩工指着你的简历「熟练使用办公软件，具体到什么程度？」你想起昨晚为了把简历压成一页，和最后一个空行搏斗了四十分钟。',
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
        npc: 'npc_boss', once: true, chance: 0.55, weight: 8, require:{minWork:1}, phone:{app:'wechat',group:'counselor'},
        desc: '罗老板说「我们这儿的工时都是四舍五入」。你把排班表摊开，发现上班时间全进了，下班时间全舍了。',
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
        desc: '选题表里，带「初探」的题有三十页要求，带「简单」的题有四十页。韩工在你名字旁画了个圈「下周三开题，你先说说简单在哪。」',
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
        desc: '宣讲会门口，大家排队把纸质简历交给工作人员。队伍尽头立着一块牌子「请扫码，重新填写简历」。你的简历还是热的。',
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
        id:'ev_g4_spring', title:'春招，简历又更新了', type:'key', grade:4, term:8,
        weekRange:[1,1], slots:['morning','afternoon'], locationIds:['se_center','se_gate'],
        once:true, chance:1, weight:100, phone:{app:'wechat',group:'class'},
        desc:'学委把春招岗位表发到班群。你在桌面找到了「秋招最终版」「最终版2」和「这次真的是最终版」。这次，简历上可以写进毕设了。',
        choices:[
          {text:'带上项目去补录面试',effects:{job:5,energy:-6},flags:['spring_hunt'],result:'你把项目演示给招聘老师看，收到了下一轮面谈邀请。'},
          {text:'把岗位表分享给室友',effects:{social:2,mood:1},result:'室友翻到第三页，发现了自己一直在等的岗位。'}
        ], tags:['大四','春招']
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
        desc: '你背了整整五页讲稿。老师说「时间有限，直接跳到第十八页」。第十八页是你昨晚刚删掉动画的那页。「说说这个方法的局限。」',
        choices: [
          { text: '如实回答', effects: { gpa: 0.03, mood: 4, thesis: 3 }, favor: { npc_mentor: 5 }, flags: ['defense_pass'], result: '老师点了点头：「知道自己做的边界在哪，比什么都好。」' },
          { text: '硬圆回来', effects: { mood: -2, energy: -5, thesis: 1 }, favor: { npc_mentor: 1 }, flags: ['defense_pass'], result: '老师没再追问，只让你回去把第三章改一改。' }
        ],
        tags: ['大四', '毕设', '答辩']
      },
      {
        id: 'ev_g4_final_offer', title: '手里有两个选择', type: 'key', grade: 4, term: 8,
        require:{flags:['plan_job']},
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
        npc: 'npc_roommate', once: true, chance: 1, weight: 100, phone:{app:'wechat',group:'dorm'},
        desc: '食堂二楼，许嘉把四双筷子排得整整齐齐。有人问「下次什么时候聚？」四个人同时打开课表，又一起把手机扣在桌上。下学期已经没有课表了。',
        choices: [
          { text: '陪大家聊到食堂关灯', effects: { mood: 9, energy: -7, money: -60 }, favor: { npc_roommate: 8, npc_su: 4, npc_lin: 4 }, flags: ['farewell_high'], result: '你们聊到食堂关灯，室友红着眼说「以后常联系」。' },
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
      { from:'ev_g1_shaky_spoon', to:'ev_chain_spoon', flag:'spoon_joke', note:'接梗后再遇食堂阿姨' },
      { from:'ev_g2_wall', to:'ev_chain_swan', flag:'swan_reply', note:'表白墙私信后收到回信' },
      { from:'ev_g3_lab_recruit', to:'ev_g3_lab_shift', flag:'lab_joined', note:'进组后参加数据标注' },
      { from:'ev_g4_defense', to:'ev_g4_photo', flag:'defense_pass', note:'答辩通过后拍毕业照' },
      { from: 'ev_g1_borrow_notes', to: 'ev_chain_roommate_tea', flag:'notes_shared', note: '室友借笔记 → 室友请喝奶茶' },
      { from: 'ev_g2_contest_invite', to: 'ev_chain_contest_result', flag: 'contest_joined', note: '竞赛组队成功 → 竞赛结果' }
    ]
  };

  // 仅原主线允许在周末结算或紧邻周末的晚间通过校园群回顾。
  // 限制为地图内的实体地点。支线不能借此跳过时间、位置或概率条件。
  const recap = { slots:['evening','weekend'], locationIds:['@campus'] };
  EVENTS.list.forEach(ev => {
    if (ev.type === 'key') ev.recap = recap;
  });
  NLGG.data.events = EVENTS;
  NLGG.meta.loaded.push('events');
})(window);
