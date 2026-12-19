/**
 * 配置：游戏内手机（phoneData.js · 阶段8 · P0 拓展）
 * ------------------------------------------------------------------
 * 只放数据，不放逻辑；运行逻辑在 js/systems/phoneSystem.js，界面在 js/game/phoneUI.js。
 *
 * 内容清单：
 *   apps        6 个 App：教务系统 / 微信群 / 表白墙·集市 / 校园跑 / 外卖·食堂 / 校园卡
 *   groups      4 个微信群：班级群 / 宿舍群 / 社团群 / 辅导员通知（含开学 seed 消息与每周模板）
 *   timetable   课表：4 个年级 × 5 天 × 3 个时段（与时间系统的上午/下午/晚上对应）
 *   courses     选课池 16 门（按学期开设；hot=热门课，抢课时更容易挤崩教务处）
 *   wallPosts   表白墙 / 二手 / 失物招领 共 16 条
 *   food        3 个食堂窗口 + 3 家外卖（价格、出餐时段、被偷概率）
 *   run         校园跑：每周 3 次、学期 60 km、每次 2 km
 *   msgMax      通知中心最多保留的消息条数（超出丢最旧，防止无限增长）
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  NLGG.data.phone = {
    version: 1,
    msgMax: 60,

    /* ———————————————— 1. 六个 App ———————————————— */
    apps: [
      { id: 'edu', name: '教务系统', icon: '教', color: '#2563eb', soft: '#eff6ff', sub: '课表 · 成绩 · 选课' },
      { id: 'wechat', name: '微信群', icon: '微', color: '#16a34a', soft: '#f0fdf4', sub: '班级 · 宿舍 · 社团 · 辅导员' },
      { id: 'wall', name: '表白墙 · 集市', icon: '墙', color: '#db2777', soft: '#fdf2f8', sub: '表白墙 · 二手 · 失物招领' },
      { id: 'run', name: '校园跑', icon: '跑', color: '#ea580c', soft: '#fff7ed', sub: '阳光长跑 · 打卡进度' },
      { id: 'food', name: '外卖 · 食堂', icon: '饭', color: '#ca8a04', soft: '#fefce8', sub: '点餐 · 排队 · 配送' },
      { id: 'card', name: '校园卡', icon: '卡', color: '#0d9488', soft: '#f0fdfa', sub: '余额 · 消费记录' }
    ],

    /* ———————————————— 2. 微信群 ———————————————— */
    groups: [
      { id: 'class', name: '班级群', dynamicName: 'class', icon: '班', desc: '全班同学 · 班长 / 学委在群里',
        replies: ['收到', '好的，谢谢班长', '+1', '哈哈哈', '今晚谁去图书馆？', '收到，明天见'] },
      { id: 'dorm', name: '宿舍群', dynamicName: 'dorm', icon: '舍', desc: '室友日常',
        replies: ['带饭带饭！', '帮我带瓶水', '马上回宿舍', '晚安', '谁有充电宝'] },
      { id: 'club', name: '社团群', icon: '社', desc: '校园社团 · 招新与活动',
        replies: ['活动在哪集合？', '报名+1', '这周六有空', '图发群里看看'] },
      { id: 'counselor', name: '辅导员通知', icon: '辅', desc: '辅导员发布 · 可回复「收到」',
        replies: ['收到', '收到，谢谢老师', '好的老师'] }
    ],

    groupSeed: {
      class: [
        { from: '班长', text: '@所有人 明天早八记得带课本，别迟到！' },
        { from: '学委', text: '本周作业周五晚 10 点前交到学习通，大家抓紧。' }
      ],
      dorm: [
        { from: '陈晨', text: '我今晚去图书馆，谁要带饭？' },
        { from: '方杰', text: '宿舍 Wi-Fi 又卡了，谁重启一下路由器。' }
      ],
      club: [
        { from: '社长', text: '大一上第 3 周招新，可以加入社团或自己创办。' },
        { from: '学姐', text: '欢迎旁听公开活动，入社后可以参与影展策划。' }
      ],
      counselor: [
        { from: '辅导员', text: '【通知】本周五晚 7 点年级大会，地点 10 号教学楼报告厅，请准时参加。' },
        { from: '辅导员', text: '【安全提醒】宿舍严禁使用大功率电器，离寝断电。' }
      ]
    },

    /** 跨周自动群消息（按周次确定性挑选一条） */
    groupWeekly: {
      class: [
        { from: '班长', text: '这周轮到我们组做值日，别忘了打扫教室卫生。' },
        { from: '学委', text: '下周有随堂小测，范围是这周讲的内容。' },
        { from: '班长', text: '周末班级团建报名表发群里了，大家填一下。' }
      ],
      dorm: [
        { from: '方杰', text: '这周轮到我倒垃圾，还有谁的快递在驿站？' },
        { from: '陈晨', text: '周末要不要一起点个外卖看球？' },
        { from: '许嘉', text: '谁把我的洗衣液用完了…记得买一瓶。' }
      ],
      club: [
        { from: '社长', text: '本周社团活动室开放时间改到周三晚上。' },
        { from: '学姐', text: '上次外拍的图修好了，已上传群相册。' }
      ],
      counselor: [
        { from: '辅导员', text: '【周提醒】本周晚点名照常，注意宿舍卫生与用电安全。' },
        { from: '辅导员', text: '【通知】奖助学金材料这周内交到辅导员办公室。' }
      ]
    },

    groupReplyPool: ['说得对', '哈哈哈', '我也是', '+1', '明天见', '走起', '真的假的', '带我一个'],

    /* ———————————————— 3. 教务系统 · 课表 ———————————————— */
    dayNames: ['周一', '周二', '周三', '周四', '周五'],
    slotNames: ['上午', '下午', '晚上'],
    timetable: {
      1: [
        [{ name: '高等数学（上）', place: '第十教学楼', teacher: '王建国' }, { name: '大学英语（一）', place: '第十二教学楼', teacher: '李雯' }, null],
        [{ name: '程序设计基础', place: '14号教学楼', teacher: '张海涛' }, null, { name: '晚自习', place: '图书馆', teacher: '—' }],
        [{ name: '高等数学（上）', place: '第十教学楼', teacher: '王建国' }, { name: '大学英语（一）', place: '第十二教学楼', teacher: '李雯' }, null],
        [{ name: '思想道德与法治', place: '第十教学楼', teacher: '何静' }, { name: '体育（一）· 篮球', place: '东运动场', teacher: '刘强' }, { name: '社团活动', place: '社团活动中心', teacher: '—' }],
        [{ name: '计算机导论', place: '14号教学楼', teacher: '周明' }, { name: '心理健康教育', place: '第十教学楼', teacher: '何静' }, null]
      ],
      2: [
        [{ name: '数据结构', place: '14号教学楼', teacher: '张海涛' }, { name: '离散数学', place: '第十教学楼', teacher: '王建国' }, null],
        [{ name: '大学物理', place: '第十二教学楼', teacher: '赵雪' }, { name: '体育（二）· 羽毛球', place: '东运动场', teacher: '刘强' }, null],
        [{ name: '数据结构', place: '14号教学楼', teacher: '张海涛' }, { name: '概率论与数理统计', place: '第十教学楼', teacher: '王建国' }, { name: '实验课', place: '14号实验楼机房', teacher: '张海涛' }],
        [{ name: '大学英语（二）', place: '第十二教学楼', teacher: '李雯' }, { name: '马克思主义基本原理', place: '第十教学楼', teacher: '何静' }, null],
        [{ name: '数据库原理', place: '14号教学楼', teacher: '周明' }, null, null]
      ],
      3: [
        [{ name: '操作系统', place: '14号教学楼', teacher: '孙成' }, { name: '计算机网络', place: '第十二教学楼', teacher: '吴磊' }, null],
        [{ name: '软件工程', place: '14号教学楼', teacher: '张海涛' }, null, { name: '项目实践', place: '14号实验楼机房', teacher: '张海涛' }],
        [{ name: '操作系统', place: '14号教学楼', teacher: '孙成' }, { name: '算法设计与分析', place: '第十教学楼', teacher: '周明' }, null],
        [{ name: '形势与政策', place: '第十教学楼', teacher: '何静' }, { name: '实习指导', place: '第十二教学楼', teacher: '吴磊' }, null],
        [{ name: '编译原理', place: '14号教学楼', teacher: '孙成' }, null, null]
      ],
      4: [
        [{ name: '毕业设计', place: '14号教学楼', teacher: '导师组' }, { name: '秋招宣讲会', place: '第十教学楼报告厅', teacher: '—' }, null],
        [null, { name: '毕业设计', place: '14号教学楼', teacher: '导师组' }, null],
        [{ name: '就业指导', place: '第十教学楼', teacher: '何静' }, { name: '毕业设计', place: '14号教学楼', teacher: '导师组' }, null],
        [{ name: '毕业设计', place: '14号教学楼', teacher: '导师组' }, null, null],
        [{ name: '答辩预演', place: '14号教学楼', teacher: '导师组' }, null, null]
      ]
    },

    /* ———————————————— 4. 教务系统 · 选课池 ———————————————— */
    courses: [
      { id: 'c_math', name: '高等数学（上）', teacher: '王建国', credit: 4, kind: '必修', terms: [1], hot: false },
      { id: 'c_english', name: '大学英语（一）', teacher: '李雯', credit: 2, kind: '必修', terms: [1], hot: false },
      { id: 'c_coding', name: '程序设计基础', teacher: '张海涛', credit: 3, kind: '必修', terms: [1], hot: false },
      { id: 'c_pe1', name: '体育（一）· 篮球', teacher: '刘强', credit: 1, kind: '体育', terms: [1, 3, 5, 7], hot: true },
      { id: 'c_math2', name: '高等数学（下）', teacher: '王建国', credit: 4, kind: '必修', terms: [2, 4], hot: false },
      { id: 'c_english2', name: '大学英语（二）', teacher: '李雯', credit: 2, kind: '必修', terms: [2, 4], hot: false },
      { id: 'c_php', name: 'Web 网页设计', teacher: '陈晓', credit: 2, kind: '选修', terms: [2, 4, 6, 8], hot: true },
      { id: 'c_ds', name: '数据结构', teacher: '周明', credit: 4, kind: '必修', terms: [2, 3], hot: true },
      { id: 'c_phy', name: '大学物理', teacher: '赵雪', credit: 3, kind: '必修', terms: [3], hot: false },
      { id: 'c_psy', name: '心理学与生活', teacher: '何静', credit: 2, kind: '选修', terms: [3, 4, 6], hot: true },
      { id: 'c_innov', name: '创新创业实践', teacher: '马超', credit: 2, kind: '选修', terms: [4, 5, 7, 8], hot: false },
      { id: 'c_os', name: '操作系统', teacher: '孙成', credit: 4, kind: '必修', terms: [5], hot: true },
      { id: 'c_ai', name: '人工智能导论', teacher: '陈晓', credit: 2, kind: '选修', terms: [4, 5, 7], hot: true },
      { id: 'c_net', name: '计算机网络', teacher: '吴磊', credit: 3, kind: '必修', terms: [6], hot: false },
      { id: 'c_sec', name: '网络安全实践', teacher: '周明', credit: 2, kind: '选修', terms: [6, 8], hot: true },
      { id: 'c_pj', name: '项目实训', teacher: '张海涛', credit: 2, kind: '实践', terms: [7, 8], hot: false }
    ],

    /* ———————————————— 5. 表白墙 / 二手 / 失物招领 ———————————————— */
    wallBoards: [
      { id: 'love', name: '表白墙', desc: '匿名发帖 · 只吃瓜不署名' },
      { id: 'market', name: '校园集市', desc: '二手闲置 · 当面交易' },
      { id: 'lost', name: '失物招领', desc: '丢了捡了都发这里' }
    ],
    wallPosts: [
      { id: 'w1', board: 'love', author: '匿名同学', text: '图书馆四楼靠窗、总戴白色耳机的那位同学，你落的笔我帮你放前台了。', meta: '图书馆 · 2 小时前', likes: 23 },
      { id: 'w2', board: 'love', author: '夜跑的路人', text: '周三晚操场第三圈和我并肩跑的女生，下次能一起吗？', meta: '东运动场 · 昨天', likes: 41 },
      { id: 'w3', board: 'love', author: '被占座的人', text: '14 号教学楼 502 的占座纸条能不能写清楚点，我真的只坐一节课。', meta: '14号教学楼 · 今天', likes: 16 },
      { id: 'w4', board: 'love', author: '干饭人', text: '南苑餐厅二楼打饭阿姨手不抖的样子真好看（bushi）。', meta: '南苑餐厅 · 昨天', likes: 9 },
      { id: 'm1', board: 'market', author: '学长', text: '九成新宿舍台灯，护眼三档调光，原价 59 出。', meta: '东南校区 · 可小刀', likes: 6, price: 25 },
      { id: 'm2', board: 'market', author: '毕业季', text: '二手自行车带锁，刹车刚换过，东南校区自提。', meta: '东南校区 · 实拍如图', likes: 12, price: 55 },
      { id: 'm3', board: 'market', author: '考研人', text: '考研英语真题（全新未拆封），买重了。', meta: '图书馆门口交易', likes: 8, price: 18 },
      { id: 'm4', board: 'market', author: '老学长', text: '小冰箱 45L，制冷正常，宿舍可用，毕业急出。', meta: '西北校区 · 自提', likes: 15, price: 60 },
      { id: 'm5', board: 'market', author: '计软同学', text: '机械键盘 87 键青轴，送键帽一套。', meta: '14号教学楼面交', likes: 9, price: 42 },
      { id: 'l1', board: 'lost', author: '南苑干饭人', text: '捡到校园卡一张（尾号 0421），已交到南苑餐厅服务台。', meta: '南苑餐厅 · 今天', likes: 4 },
      { id: 'l2', board: 'lost', author: '图书馆常客', text: '黑色折叠伞落在图书馆一楼门厅，有人看到吗？', meta: '图书馆 · 1 小时前', likes: 2 },
      { id: 'l3', board: 'lost', author: '机房常驻', text: '捡到蓝牙耳机盒，白色，在 14 号实验楼 302 机房。', meta: '14号实验楼 · 昨天', likes: 3 },
      { id: 'l4', board: 'lost', author: '大一新生', text: '学生证丢了，姓名张同学，捡到请联系班级群。', meta: '东运动场看台 · 昨天', likes: 1 }
    ],

    /* ———————————————— 6. 食堂 / 外卖 ———————————————— */
    food: {
      stealRate: 0.18,
      maxOrders: 12,
      canteens: [
        { id: 'c1', name: '南苑餐厅 · 二楼', queueBase: 5, dishes: [
          { id: 'd1', name: '一荤两素套餐', price: 12 },
          { id: 'd2', name: '牛肉面', price: 14 }
        ] },
        { id: 'c2', name: '学苑餐厅 · 一楼', queueBase: 8, dishes: [
          { id: 'd3', name: '招牌盖饭', price: 13 },
          { id: 'd4', name: '砂锅米线', price: 11 }
        ] },
        { id: 'c3', name: '东区食堂', queueBase: 3, dishes: [
          { id: 'd5', name: '麻辣香锅', price: 18 },
          { id: 'd6', name: '煎饼果子', price: 8 }
        ] }
      ],
      deliveries: [
        { id: 'o1', name: '老街黄焖鸡', price: 22, etaSlots: 2, note: '月售 2000+ · 送到宿舍楼下' },
        { id: 'o2', name: '轻食沙拉', price: 26, etaSlots: 2, note: '减脂餐 · 送到宿舍楼下' },
        { id: 'o3', name: '校门口奶茶店', price: 15, etaSlots: 1, note: '第二杯半价 · 送到宿舍楼下' }
      ]
    },

    /* ———————————————— 7. 校园跑 ———————————————— */
    run: {
      weekTarget: 3,
      termTargetKm: 60,
      kmPerRun: 2
    },

    /* ———————————————— 8. 初始通知（新档未读引导） ———————————————— */
    welcome: [
      { app: 'wechat', group: 'counselor', kind: 'notice', title: '辅导员通知', text: '欢迎来到 NIT！开学第一周注意查看群通知，按时参加年级大会。' },
      { app: 'edu', kind: 'notice', title: '教务系统', text: '本学期课表与选课已开放，点击「教务系统」查看课表、抢选修课。' }
    ]
  };
})(window);
