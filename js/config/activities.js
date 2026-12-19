/**
 * 配置：活动（activities.js · 阶段3 重写）
 * ------------------------------------------------------------------
 * 一条活动 = 一个时间槽（上午/下午/晚上/周末）可执行的一次行动。
 * 阶段3 起 ActivitySystem.evaluate 会做完整的前置校验，SettlementSystem
 * 负责把 cost / effects 落到属性上（带上下限与绩点边际递减）。
 *
 * 字段说明：
 *   id          唯一标识
 *   name        显示名
 *   category    'study' 学习 ｜'life' 生活 ｜'sport' 运动 ｜'social' 社交
 *               ｜'parttime' 发展 ｜'rest' 休息娱乐
 *               （与 dorms.circles[].weights 的键一致）
 *   icon        单字图标（不用 emoji，避免跨平台字形差异）
 *   mark        结算统计标记：'class' 上课 / 'study' 自习 / 'meal' 吃饭 / 'sport' 运动
 *               / 'social' 社交 / 'sleep' 睡觉 / 'parttime' 兼职 / 'intern' 实习
 *               / 'thesis' 毕设 / 'job' 求职（日/周/学期结算按它统计）
 *   locationIds 可执行的节点 id；'@dorm' 运行时解析成玩家当前宿舍节点
 *   slots       可执行时段：'morning' | 'afternoon' | 'evening' | 'weekend'
 *   grades      年级闭区间 [min, max]（展示与兼容；真正门禁优先用 terms）
 *   terms       学期闭区间 [min, max]（1 = 大一上 … 8 = 大四下），按学期解锁的核心字段
 *   cost        消耗：{ energy 精力, money 金钱, time 占用的连续时段数（1 或 2） }
 *   effects     收益：键必须在 NLGG.ATTR_KEYS 内
 *   require     前置条件（全部可省略）：
 *                 { minAttrs: { gpa: 2.4 }, colleges: ['cs'], flags: ['xxx'],
 *                   unlock: 'intern' | ['intern', 'thesis'] }
 *               unlock 与 timeline.terms[].unlock 对应（引擎按学期累计并集）
 *   weight      随机推荐权重（越大越容易被推荐）
 *   repeatable  是否可重复执行
 *   desc        一句话说明
 *   tags        玩法标签（事件 / 成就匹配用）
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const ACTIVITIES = {
    version: 3,

    /** 分类字典：UI 卡片配色与中文名 */
    categories: {
      study:    { name: '学习', color: '#2f6fed' },
      life:     { name: '生活', color: '#7a8b99' },
      sport:    { name: '运动', color: '#2f9e6e' },
      social:   { name: '社交', color: '#c2410c' },
      parttime: { name: '发展', color: '#7c3aed' },
      rest:     { name: '休息', color: '#b45309' }
    },

    /** 时段字典（时间轴与活动卡片展示用） */
    slots: {
      morning:   { name: '上午', short: '上午' },
      afternoon: { name: '下午', short: '下午' },
      evening:   { name: '晚上', short: '晚上' },
      weekend:   { name: '周末', short: '周末' }
    },

    /** mark 白名单：结算统计只认这几个标记（validator 会校验） */
    marks: ['class', 'study', 'meal', 'sport', 'social', 'sleep', 'parttime', 'intern', 'thesis', 'job', 'life'],

    list: [
      // —————— 学习 ——————
      {
        id: 'act_class', name: '去上课', category: 'study', icon: '课', mark: 'class',
        locationIds: ['nw_teach1', 'se_teach3', 'se_teach4', 'se_teach14', 'e_teach5'],
        slots: ['morning', 'afternoon'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 12, money: 0, time: 1 },
        effects: { gpa: 0.022, mood: -1 },
        weight: 9, repeatable: true,
        desc: '点名、记笔记、听老师随口提的考点。上午第一节有早八迟到判定。', tags: ['上课', '早八', '专业课']
      },
      {
        id: 'act_library', name: '图书馆自习', category: 'study', icon: '书', mark: 'study',
        locationIds: ['se_lib', 'nw_lib', 'e_lib'],
        slots: ['afternoon', 'evening', 'weekend'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 10, money: 0, time: 1 },
        effects: { gpa: 0.015, mood: 1 },
        weight: 8, repeatable: true,
        desc: '四楼靠窗的位置，安静得能听见翻书声。', tags: ['自习', '考研']
      },
      {
        id: 'act_dorm_study', name: '宿舍复习', category: 'study', icon: '复', mark: 'study',
        locationIds: ['@dorm'],
        slots: ['evening', 'weekend'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 6, money: 0, time: 1 },
        effects: { gpa: 0.01, mood: 1 },
        weight: 5, repeatable: true,
        desc: '台灯一开，室友的键盘声成了背景音。', tags: ['自习']
      },
      {
        id: 'act_online_course', name: '刷网课', category: 'study', icon: '网', mark: 'study',
        locationIds: ['@dorm', 'se_lab', 'e_lab'],
        slots: ['afternoon', 'evening', 'weekend'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 5, money: 0, time: 1 },
        effects: { gpa: 0.008, cert: 1, mood: -1 },
        weight: 3, repeatable: true,
        desc: '二倍速播放，进度条比知识点熟。', tags: ['网课']
      },
      {
        id: 'act_lab', name: '实验 / 实训', category: 'study', icon: '实', mark: 'study',
        locationIds: ['se_lab', 'e_lab'],
        slots: ['afternoon'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 14, money: 0, time: 1 },
        effects: { gpa: 0.02, fitness: 1 },
        weight: 4, repeatable: true,
        desc: '穿着白大褂或工装，数据要自己跑出来。', tags: ['实验', '实训']
      },
      {
        id: 'act_cert', name: '考证备考', category: 'study', icon: '证', mark: 'study',
        locationIds: ['se_lib', 'nw_lib', 'e_lib'],
        slots: ['afternoon', 'evening', 'weekend'], grades: [1, 4], terms: [2, 8],
        cost: { energy: 10, money: 20, time: 1 },
        effects: { cert: 2, gpa: 0.01, mood: -1 },
        weight: 4, repeatable: true,
        desc: '四六级、计算机二级、专业证书，报名费和资料费都得自己掏。', tags: ['四六级', '证书', '备考']
      },
      {
        id: 'act_kaoyan', name: '考研备考', category: 'study', icon: '研', mark: 'study',
        locationIds: ['se_lib', 'nw_lib', 'e_lib'],
        slots: ['morning', 'afternoon', 'evening', 'weekend'], grades: [3, 4], terms: [5, 8],
        cost: { energy: 14, money: 10, time: 1 },
        effects: { kaoyan: 2, gpa: 0.01, mood: -1 },
        require: { minAttrs: { gpa: 2.0 } },
        weight: 5, repeatable: true,
        desc: '英语、政治、数学、专业课，一天不落才能把进度条推上去。', tags: ['考研', '备考']
      },
      {
        id: 'act_civil', name: '考公备考', category: 'study', icon: '公', mark: 'study',
        locationIds: ['se_lib', 'nw_lib', 'e_lib'],
        slots: ['afternoon', 'evening', 'weekend'], grades: [3, 4], terms: [5, 8],
        cost: { energy: 12, money: 15, time: 1 },
        effects: { civil: 2, gpa: 0.005, mood: -1 },
        weight: 4, repeatable: true,
        desc: '行测刷题、申论背范文，图书馆角落全是同类。', tags: ['考公', '备考']
      },
      {
        id: 'act_thesis', name: '做毕设', category: 'study', icon: '毕', mark: 'thesis',
        locationIds: ['nw_teach1', 'se_teach3', 'se_teach4', 'se_teach14', 'e_teach5', 'se_lab', 'e_lab', 'se_lib'],
        slots: ['afternoon', 'evening', 'weekend'], grades: [4, 4], terms: [7, 8],
        cost: { energy: 18, money: 0, time: 1 },
        effects: { thesis: 5, gpa: 0.01, mood: -2 },
        require: { unlock: 'thesis' },
        weight: 6, repeatable: true,
        desc: '开题、跑数据、改图表、应付导师的「再改一版」。', tags: ['毕设', '毕业']
      },

      // —————— 生活 ——————
      {
        id: 'act_breakfast', name: '吃早饭', category: 'life', icon: '早', mark: 'meal',
        locationIds: ['nw_canteen1', 'se_canteen2', 'e_canteen3'],
        slots: ['morning'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 0, money: 8, time: 1 },
        effects: { energy: 10, mood: 2 },
        weight: 6, repeatable: true,
        desc: '一杯豆浆两个包子，早八的第一口气。', tags: ['早饭', '吃饭']
      },
      {
        id: 'act_meal', name: '食堂吃饭', category: 'life', icon: '饭', mark: 'meal',
        locationIds: ['nw_canteen1', 'se_canteen2', 'e_canteen3'],
        slots: ['afternoon', 'evening', 'weekend'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 0, money: 15, time: 1 },
        effects: { energy: 18, mood: 2 },
        weight: 8, repeatable: true,
        desc: '排队十分钟，吃饭八分钟，刷手机半小时。', tags: ['吃饭']
      },
      {
        id: 'act_laundry', name: '洗衣打扫', category: 'life', icon: '洗', mark: 'life',
        locationIds: ['@dorm'],
        slots: ['afternoon', 'evening', 'weekend'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 5, money: 4, time: 1 },
        effects: { mood: 4 },
        weight: 3, repeatable: true,
        desc: '把攒了一周的衣服丢进洗衣机，顺便整理桌面。', tags: ['内务']
      },
      {
        id: 'act_errand', name: '去事务大厅办事', category: 'life', icon: '办', mark: 'life',
        locationIds: ['se_center'],
        slots: ['morning', 'afternoon'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 6, money: 10, time: 1 },
        effects: { mood: 1, cert: 1 },
        weight: 2, repeatable: true,
        desc: '打印证明、盖章、问助学政策，队排得不短。', tags: ['办事']
      },

      // —————— 运动 ——————
      {
        id: 'act_run', name: '操场夜跑', category: 'sport', icon: '跑', mark: 'sport',
        locationIds: ['nw_field', 'se_stadium', 'e_field'],
        slots: ['evening'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 15, money: 0, time: 1 },
        effects: { fitness: 4, mood: 3, energy: 2 },
        weight: 6, repeatable: true,
        desc: '三圈起步，耳机里放着歌，风比白天凉。', tags: ['夜跑', '运动']
      },
      {
        id: 'act_ball', name: '打球', category: 'sport', icon: '球', mark: 'sport',
        locationIds: ['nw_field', 'se_stadium', 'e_field'],
        slots: ['afternoon'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 18, money: 0, time: 1 },
        effects: { fitness: 5, social: 3, mood: 4 },
        weight: 5, repeatable: true,
        desc: '球场边总有人喊「差一个」，然后你就上场了。', tags: ['运动', '社交']
      },
      {
        id: 'act_morning_run', name: '早起晨跑', category: 'sport', icon: '晨', mark: 'sport',
        locationIds: ['nw_field', 'se_stadium', 'e_field'],
        slots: ['morning'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 10, money: 0, time: 1 },
        effects: { fitness: 3, mood: 2, energy: 4 },
        weight: 2, repeatable: true,
        desc: '天刚亮，操场上只有几个和你一样想不开的人。', tags: ['晨跑', '早八']
      },

      // —————— 社交 ——————
      {
        id: 'act_club', name: '社团活动', category: 'social', icon: '社', mark: 'social',
        locationIds: ['nw_club'],
        slots: ['afternoon', 'evening', 'weekend'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 10, money: 0, time: 1 },
        effects: { social: 6, mood: 4 },
        require: { unlock: 'club' },
        weight: 6, repeatable: true,
        desc: '排练、写策划、搬道具，认识一堆跨学院的人。', tags: ['社团']
      },
      {
        id: 'act_party', name: '聚餐 / 夜宵', category: 'social', icon: '聚', mark: 'social',
        locationIds: ['se_canteen2', 'se_gate', 'nw_canteen1'],
        slots: ['evening', 'weekend'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 5, money: 60, time: 1 },
        effects: { social: 5, mood: 6, fitness: -1 },
        weight: 4, repeatable: true,
        desc: '几串烤面筋、一扎酸梅汤，能聊到熄灯前。', tags: ['聚餐']
      },
      {
        id: 'act_date', name: '约会 / 压马路', category: 'social', icon: '约', mark: 'social',
        locationIds: ['se_stadium', 'se_gate', 'e_canteen3'],
        slots: ['evening', 'weekend'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 6, money: 80, time: 1 },
        effects: { mood: 9, social: 4, gpa: -0.01 },
        weight: 3, repeatable: true,
        desc: '绕着操场走五圈，说了很多没营养但很开心的话。', tags: ['社交', '压马路']
      },
      {
        id: 'act_room_game', name: '和室友开黑', category: 'rest', icon: '游', mark: 'life',
        locationIds: ['@dorm'],
        slots: ['evening', 'weekend'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 8, money: 0, time: 1 },
        effects: { mood: 8, social: 2, gpa: -0.01 },
        weight: 4, repeatable: true,
        desc: '「再来一把就睡」，然后天亮了。', tags: ['宿舍', '开黑']
      },

      // —————— 兼职 / 发展 ——————
      {
        id: 'act_parttime', name: '校门口兼职', category: 'parttime', icon: '兼', mark: 'parttime',
        locationIds: ['se_gate', 'se_canteen2'],
        slots: ['evening', 'weekend'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 22, money: 0, time: 1 },
        effects: { money: 100, gpa: -0.02, fitness: -1 },
        weight: 4, repeatable: true,
        desc: '奶茶店、外卖站、家教群，一小时能挣一顿好饭。', tags: ['兼职', '赚钱']
      },
      {
        id: 'act_intern', name: '实习', category: 'parttime', icon: '习', mark: 'intern',
        locationIds: ['se_gate', 'se_center'],
        slots: ['morning', 'afternoon'], grades: [3, 4], terms: [5, 8],
        cost: { energy: 24, money: 0, time: 2 },
        effects: { internship: 5, job: 3, money: 100, gpa: -0.005, mood: -2 },
        require: { unlock: 'intern' },
        weight: 5, repeatable: true,
        desc: '通勤、打卡、写周报，一整天（连续两个时段）都交给公司，但有补贴。', tags: ['实习', '工作']
      },
      {
        id: 'act_job_fair', name: '秋招 / 春招投递', category: 'parttime', icon: '招', mark: 'job',
        locationIds: ['se_center', 'se_gate'],
        slots: ['morning', 'afternoon'], grades: [4, 4], terms: [7, 8],
        cost: { energy: 10, money: 10, time: 1 },
        effects: { job: 4, mood: -2 },
        require: { unlock: 'autumn_recruit' },
        weight: 5, repeatable: true,
        desc: '宣讲会、笔试、群面，简历投出去才有回音。', tags: ['秋招', '春招', '求职']
      },
      {
        id: 'act_startup', name: '创业 / 自由尝试', category: 'parttime', icon: '创', mark: 'parttime',
        locationIds: ['se_center', 'se_gate', 'se_lab'],
        slots: ['afternoon', 'evening', 'weekend'], grades: [3, 4], terms: [5, 8],
        cost: { energy: 16, money: 20, time: 1 },
        effects: { startup: 4, mood: 1, gpa: -0.008 },
        require: { unlock: 'startup' },
        weight: 5, repeatable: true,
        desc: '去事务大厅问注册流程，到南门摆摊试水，或者接点私活攒作品集。没人为你兜底，但每一步都算数。', tags: ['创业', '自由', '发展']
      },
      {
        id: 'act_contest', name: '竞赛组队', category: 'parttime', icon: '赛', mark: 'study',
        locationIds: ['se_lab', 'e_lab', 'se_lib'],
        slots: ['afternoon', 'evening', 'weekend'], grades: [2, 4], terms: [2, 8],
        cost: { energy: 15, money: 50, time: 1 },
        effects: { gpa: 0.01, cert: 3, social: 2, mood: 1 },
        require: { minAttrs: { gpa: 2.4 }, unlock: 'contest' },
        weight: 3, repeatable: true,
        desc: '拉队友、写文档、调 bug，报名费和打印费自己垫。', tags: ['竞赛', '证书']
      },
      {
        id: 'act_weekend_trip', name: '周末逛个街', category: 'rest', icon: '逛', mark: 'life',
        locationIds: ['se_gate'],
        slots: ['weekend'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 8, money: 120, time: 1 },
        effects: { mood: 10, fitness: 2 },
        weight: 4, repeatable: true,
        desc: '公交两站到市区，吃顿好的，再买双鞋。', tags: ['周末']
      },

      // —————— 休息 ——————
      {
        id: 'act_nap', name: '午睡', category: 'rest', icon: '睡', mark: 'sleep',
        locationIds: ['@dorm'],
        slots: ['afternoon'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 0, money: 0, time: 1 },
        effects: { energy: 15, mood: 2 },
        weight: 5, repeatable: true,
        desc: '定个二十分钟的闹钟，醒来天都黑了。', tags: ['休息', '睡觉']
      },
      {
        id: 'act_early_sleep', name: '早睡', category: 'rest', icon: '眠', mark: 'sleep',
        locationIds: ['@dorm'],
        slots: ['evening'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 0, money: 0, time: 1 },
        effects: { energy: 20, mood: 3 },
        weight: 3, repeatable: true,
        desc: '十一点熄灯，四年里能做到的次数不多。', tags: ['休息', '睡觉', '早睡']
      },
      {
        id: 'act_sleep_in', name: '睡懒觉', category: 'rest', icon: '懒', mark: 'sleep',
        locationIds: ['@dorm'],
        slots: ['morning'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 0, money: 0, time: 1 },
        effects: { energy: 14, mood: 4, gpa: -0.01 },
        weight: 3, repeatable: true,
        desc: '闹钟响了三次，最后把早八睡过去了。', tags: ['睡觉', '赖床']
      },
      {
        id: 'act_drama', name: '追剧 / 刷视频', category: 'rest', icon: '剧', mark: 'life',
        locationIds: ['@dorm'],
        slots: ['evening', 'weekend'], grades: [1, 4], terms: [1, 8],
        cost: { energy: 2, money: 0, time: 1 },
        effects: { mood: 5, gpa: -0.005 },
        weight: 3, repeatable: true,
        desc: '「看完这集就睡」，进度条已经到第十二集。', tags: ['摸鱼']
      }
    ]
  };

  NLGG.data.activities = ACTIVITIES;
  NLGG.meta.loaded.push('activities');
})(window);
