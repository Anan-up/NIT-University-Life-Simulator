/**
 * 配置：地图数据（mapData.js · 阶段2）
 * ------------------------------------------------------------------
 * 数据来源与抽象方式：
 *   依据《南阳理工学院校园平面示意图》（图2，手绘鸟瞰图）抽象成网页 2D 俯视图：
 *     - 图2 从左到右三个片区 → 西北校区 / 东南校区 / 东校区，保留「左西右东」的相对方位；
 *     - 宿舍组团放在片区南侧，教学 / 图书馆 / 实验楼放在片区北侧，食堂贴近生活区；
 *     - 操场画成椭圆色块；跨校区只通过两个「校区通道」节点相连；
 *     - 只保留「楼号 + 功能区名 + 相对位置」，不做等比例测绘，也不代表实测距离。
 *
 * 脱敏：不出现个人姓名、门牌号、监控/门禁/岗亭等安防点位。
 *
 * 图2 编号与宿舍楼号不是同一套编号（图2 的 1-50 是示意图建筑编号，宿舍只用 1#-25#）。
 * 地图里的「14号教学楼」是东南校区的教学节点 se_teach14，与宿舍 14#（d14）不是同一个对象；
 * 代码里请用 id 检索（MapSystem.getNode('se_teach14') / findNode('14号教学楼')）。
 *
 * 路网模型（阶段2 升级）：
 *   nodes  → 点（id / 名称 / 类型 / 校区 / 坐标 / 说明 / 标签）
 *   edges  → 无向边，每条边都显式写 cost（通勤耗时，单位：分钟）
 *              type: 'walk' 校内步道（默认，可省略）
 *                    'road' 跨校区道路（含绕行、等红绿灯、人流拥堵，cost 明显更高）
 *   cost 规则（validator 会强校验）：
 *     同校区步道 cost 2~4 分钟（相邻宿舍 2；跨组团 3~4）
 *     跨校区道路 cost 10~12 分钟（同校区短途的 3~5 倍）
 *     校区通道换乘 3~5 分钟（从通道节点走到校区内的节点）
 *   宿舍自身的 commuteBias（下楼、绕路、等电梯）由 DormSystem 在通勤计算时另加 0~1 分钟，
 *   不写进边里，避免「同一段路对不同楼栋不公平」。
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const MAP = {
    version: 2,

    canvas: {
      width: 1000,
      height: 700,
      padding: 12,
      speed: 50           // 兜底换算：仅当某条边漏写 cost 时，按坐标距离 / speed 估算
    },

    /** 边 cost 的上下限（validator 用；也方便后续调数值） */
    costRules: {
      walkMin: 2,
      walkMax: 6,
      roadMin: 10,
      roadMax: 16
    },

    /**
     * 阶段2 的极简时钟配置：
     *   startMinute  开局时刻（分钟）：480 = 08:00
     *   weekdayNames 星期名，dayOffset 0 表示周一
     * 阶段3 接入 TimeSystem 的 448 个时间槽后，这里只作为「每天从几点开始」的参考。
     */
    clock: {
      startMinute: 8 * 60,
      weekdayNames: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
      // 阶段3：每个时段从几点开始（周末槽从 09:00 起），以及单个时段最多累计的分钟
      slotStarts: { morning: 8 * 60, afternoon: 14 * 60, evening: 19 * 60, weekend: 9 * 60 },
      slotSpan: 240
    },

    /** 校区底图区块（对应 dorms.campuses 的 id；左西北 / 中东南 / 右东区） */
    campusRects: [
      { id: 'nw', x: 30,  y: 70, w: 350, h: 590 },
      { id: 'se', x: 400, y: 70, w: 380, h: 590 },
      { id: 'e',  x: 800, y: 70, w: 170, h: 590 }
    ],

    /** 出生点兜底：没有宿舍时（调试用）默认落在南门 */
    spawn: { defaultNode: 'se_gate' },

    /**
     * 节点类型字典：绘图与交互按 type 走不同样式
     *   dorm 宿舍 ｜ teach 教学楼 ｜ lib 图书馆 ｜ canteen 食堂 ｜ field 操场
     *   club 社团/活动中心 ｜ lab 实验/实训 ｜ service 事务大厅 ｜ gate 校门 ｜ link 校区通道
     */
    nodeTypes: {
      dorm:    { glyph: 'dorm',    label: '宿舍楼',   radius: 15 },
      teach:   { glyph: 'teach',   label: '教学楼',   radius: 17 },
      lib:     { glyph: 'lib',     label: '图书馆',   radius: 19 },
      canteen: { glyph: 'canteen', label: '食堂',     radius: 17 },
      field:   { glyph: 'field',   label: '运动场',   radius: 30 },
      club:    { glyph: 'club',    label: '活动中心', radius: 17 },
      lab:     { glyph: 'lab',     label: '实验中心', radius: 17 },
      service: { glyph: 'service', label: '事务大厅', radius: 16 },
      gate:    { glyph: 'gate',    label: '校门',     radius: 16 },
      link:    { glyph: 'link',    label: '校区通道', radius: 13 }
    },

    /**
     * 每个校区必须齐备的核心地点类型（validator 会检查）
     * 阶段2 新增：nw_lib / se_teach14 / e_lib / e_field，补齐三个校区的「五件套」
     */
    coreTypes: ['dorm', 'teach', 'lib', 'canteen', 'field'],

    /**
     * 节点字段：
     *   id      唯一标识（宿舍节点 = 宿舍 id，'d1' ↔ 1#）
     *   name    显示名
     *   short   地图上的短标签（宿舍用楼号，如 '1#'；教学楼用 '三教'）
     *   type    → nodeTypes
     *   campus  'nw' | 'se' | 'e' | null（校区通道无校区）
     *   x, y    虚拟坐标（1000 × 700）
     *   open    开放时段 ['morning','afternoon','evening']，阶段3 活动可用性用
     *   desc    一句话描述（脱敏）
     *   tags    玩法标签，供活动/事件匹配
     */
    nodes: [
      // —————————— 西北校区（1#-10#）——————————
      { id: 'nw_teach1',   name: '第一教学楼', short: '一教',   type: 'teach',   campus: 'nw', x: 110, y: 150, open: ['morning', 'afternoon', 'evening'], desc: '公共课与早八的主战场，走廊里永远有人背单词。', tags: ['早八', '公共课'] },
      { id: 'nw_club',     name: '大学生活动中心', short: '活动中心', type: 'club', campus: 'nw', x: 235, y: 150, open: ['afternoon', 'evening'], desc: '社团招新、排练、晚会都在这儿，晚上比白天热闹。', tags: ['社团', '晚会'] },
      { id: 'nw_lib',      name: '西北图书馆', short: '西北图书馆', type: 'lib', campus: 'nw', x: 345, y: 150, open: ['morning', 'afternoon', 'evening'], desc: '西北校区的自习据点，座位比中心馆好抢一些。', tags: ['自习', '借书'] },
      { id: 'nw_canteen1', name: '西北食堂',   short: '西北食堂', type: 'canteen', campus: 'nw', x: 325, y: 250, open: ['morning', 'afternoon', 'evening'], desc: '两层档口，早上的胡辣汤和豆腐脑排队最长。', tags: ['吃饭', '早饭'] },
      { id: 'nw_field',    name: '西北运动场', short: '运动场', type: 'field',   campus: 'nw', x: 310, y: 420, open: ['morning', 'afternoon', 'evening'], desc: '塑胶跑道加两块球场，晚上九点还有人在跑圈。', tags: ['运动', '夜跑'] },
      { id: 'd1',  name: '1号学生公寓',  short: '1#',  type: 'dorm', campus: 'nw', x: 95,  y: 240, open: ['morning', 'afternoon', 'evening'], desc: '四人间、上床下桌，离教学楼最近的一栋。', tags: ['四人间'] },
      { id: 'd2',  name: '2号学生公寓',  short: '2#',  type: 'dorm', campus: 'nw', x: 210, y: 240, open: ['morning', 'afternoon', 'evening'], desc: '四人间、上床下桌，楼下就是主路。', tags: ['四人间'] },
      { id: 'd3',  name: '3号学生公寓',  short: '3#',  type: 'dorm', campus: 'nw', x: 95,  y: 330, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上下铺，公共洗漱间在楼层两端。', tags: ['六人间'] },
      { id: 'd4',  name: '4号学生公寓',  short: '4#',  type: 'dorm', campus: 'nw', x: 210, y: 330, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上下铺，走廊里常有人开黑到深夜。', tags: ['六人间'] },
      { id: 'd5',  name: '5号学生公寓',  short: '5#',  type: 'dorm', campus: 'nw', x: 95,  y: 420, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上下铺，出门左转就是运动场方向。', tags: ['六人间'] },
      { id: 'd6',  name: '6号学生公寓',  short: '6#',  type: 'dorm', campus: 'nw', x: 210, y: 420, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上下铺，阳台朝南，晒被子很抢手。', tags: ['六人间'] },
      { id: 'd7',  name: '7号学生公寓',  short: '7#',  type: 'dorm', campus: 'nw', x: 95,  y: 510, open: ['morning', 'afternoon', 'evening'], desc: '六人间、独立卫浴，二楼有公共自习区。', tags: ['六人间', '自习区'] },
      { id: 'd8',  name: '8号学生公寓',  short: '8#',  type: 'dorm', campus: 'nw', x: 210, y: 510, open: ['morning', 'afternoon', 'evening'], desc: '六人间、独立卫浴，一楼有自助打印机。', tags: ['六人间', '自习区'] },
      { id: 'd9',  name: '9号学生公寓',  short: '9#',  type: 'dorm', campus: 'nw', x: 95,  y: 590, open: ['morning', 'afternoon', 'evening'], desc: '六人间、独立卫浴，走到教学楼要穿过整个西北校区。', tags: ['六人间'] },
      { id: 'd10', name: '10号学生公寓', short: '10#', type: 'dorm', campus: 'nw', x: 210, y: 590, open: ['morning', 'afternoon', 'evening'], desc: '六人间、独立卫浴，最靠南的一栋。', tags: ['六人间'] },

      // —————————— 东南校区（11#-21#）——————————
      { id: 'se_teach3',  name: '第三教学楼', short: '三教', type: 'teach',   campus: 'se', x: 460, y: 150, open: ['morning', 'afternoon', 'evening'], desc: '小教室居多，专业课常排在这里。', tags: ['专业课', '早八'] },
      { id: 'se_lib',     name: '图书馆·中心馆', short: '图书馆', type: 'lib', campus: 'se', x: 570, y: 150, open: ['morning', 'afternoon', 'evening'], desc: '四楼靠窗的位置最难抢，期末一座难求。', tags: ['自习', '考研'] },
      { id: 'se_teach4',  name: '第四教学楼', short: '四教', type: 'teach',   campus: 'se', x: 685, y: 150, open: ['morning', 'afternoon', 'evening'], desc: '大阶梯教室，公共大课和讲座都在这里。', tags: ['公共课', '讲座'] },
      { id: 'se_stadium', name: '东运动场',   short: '运动场', type: 'field', campus: 'se', x: 455, y: 230, open: ['morning', 'afternoon', 'evening'], desc: '带看台的标准场地，运动会和夜间跑圈主场。', tags: ['运动', '运动会'] },
      { id: 'se_lab',     name: '计算中心',   short: '机房',   type: 'lab',   campus: 'se', x: 570, y: 230, open: ['morning', 'afternoon', 'evening'], desc: '公共机房与开放实验室，上机课在这里打卡。', tags: ['上机', '实验'] },
      { id: 'se_center',  name: '学生事务大厅', short: '事务大厅', type: 'service', campus: 'se', x: 685, y: 230, open: ['morning', 'afternoon'], desc: '打印证明、盖章、咨询资助政策的地方。', tags: ['办事', '证书'] },
      { id: 'd11', name: '11号学生公寓', short: '11#', type: 'dorm', campus: 'se', x: 455, y: 330, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上下铺，楼下就是通往教学区的路。', tags: ['六人间'] },
      { id: 'd12', name: '12号学生公寓', short: '12#', type: 'dorm', campus: 'se', x: 565, y: 330, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上下铺，二楼连着公共自习室。', tags: ['六人间'] },
      { id: 'd13', name: '13号学生公寓', short: '13#', type: 'dorm', campus: 'se', x: 675, y: 330, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上下铺，离食堂和事务大厅都近。', tags: ['六人间'] },
      { id: 'd14', name: '14号学生公寓', short: '14#', type: 'dorm', campus: 'se', x: 455, y: 420, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上下铺，去运动场最近的一栋。', tags: ['六人间'] },
      { id: 'd15', name: '15号学生公寓', short: '15#', type: 'dorm', campus: 'se', x: 565, y: 420, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上下铺，楼下很安静。', tags: ['六人间'] },
      { id: 'd16', name: '16号学生公寓', short: '16#', type: 'dorm', campus: 'se', x: 675, y: 420, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上下铺，去食堂两分钟。', tags: ['六人间'] },
      { id: 'd17', name: '17号学生公寓', short: '17#', type: 'dorm', campus: 'se', x: 455, y: 510, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上下铺，走廊尽头有洗衣机。', tags: ['六人间'] },
      { id: 'd18', name: '18号学生公寓', short: '18#', type: 'dorm', campus: 'se', x: 565, y: 510, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上下铺，一层有几间四人间。', tags: ['六人间'] },
      { id: 'd19', name: '19号学生公寓', short: '19#', type: 'dorm', campus: 'se', x: 675, y: 510, open: ['morning', 'afternoon', 'evening'], desc: '六人间、带落地窗，窗台可以坐人。', tags: ['六人间', '落地窗'] },
      { id: 'd20', name: '20号学生公寓', short: '20#', type: 'dorm', campus: 'se', x: 455, y: 590, open: ['morning', 'afternoon', 'evening'], desc: '六人间、带落地窗，最靠南门的一排。', tags: ['六人间', '落地窗'] },
      { id: 'd21', name: '21号学生公寓', short: '21#', type: 'dorm', campus: 'se', x: 565, y: 590, open: ['morning', 'afternoon', 'evening'], desc: '六人间、带落地窗，晚上很安静。', tags: ['六人间', '落地窗'] },
      { id: 'se_canteen2', name: '东南食堂', short: '东南食堂', type: 'canteen', campus: 'se', x: 745, y: 420, open: ['morning', 'afternoon', 'evening'], desc: '三层档口，三楼的小炒窗口口碑最好。', tags: ['吃饭', '夜宵'] },
      { id: 'se_teach14', name: '14号教学楼', short: '14教', type: 'teach', campus: 'se', x: 735, y: 500, open: ['morning', 'afternoon', 'evening'], desc: '东南校区靠宿舍区的教学楼，离 19# 只有一条路的距离。', tags: ['早八', '专业课', '近宿舍'] },
      { id: 'se_gate',   name: '南门（主校门）', short: '南门', type: 'gate', campus: 'se', x: 745, y: 590, open: ['morning', 'afternoon', 'evening'], desc: '出门就是公交站和小吃街，周末人流最密。', tags: ['出门', '小吃街'] },

      // —————————— 东校区（22#-25#，新公寓区）——————————
      { id: 'e_lib',    name: '东区图书馆', short: '东区图书馆', type: 'lib',   campus: 'e', x: 835, y: 140, open: ['morning', 'afternoon', 'evening'], desc: '东校区的小图书馆，人少、插座多。', tags: ['自习', '借书'] },
      { id: 'e_teach5', name: '东区教学楼', short: '东教', type: 'teach', campus: 'e', x: 925, y: 140, open: ['morning', 'afternoon', 'evening'], desc: '东校区小教学楼，课不多但离宿舍近。', tags: ['早八', '公共课'] },
      { id: 'e_lab',    name: '东区实训楼', short: '实训楼', type: 'lab',   campus: 'e', x: 885, y: 235, open: ['morning', 'afternoon', 'evening'], desc: '工作室和实训教室，晚上经常亮着灯。', tags: ['实训', '工作室'] },
      { id: 'd22', name: '22号学生公寓', short: '22#', type: 'dorm', campus: 'e', x: 855, y: 330, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上床下桌、可洗澡，带电梯的新公寓。', tags: ['上床下桌', '电梯'] },
      { id: 'd23', name: '23号学生公寓', short: '23#', type: 'dorm', campus: 'e', x: 935, y: 330, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上床下桌、可洗澡，带电梯的新公寓。', tags: ['上床下桌', '电梯'] },
      { id: 'd24', name: '24号学生公寓', short: '24#', type: 'dorm', campus: 'e', x: 855, y: 440, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上床下桌、可洗澡，带电梯的新公寓。', tags: ['上床下桌', '电梯'] },
      { id: 'd25', name: '25号学生公寓', short: '25#', type: 'dorm', campus: 'e', x: 935, y: 440, open: ['morning', 'afternoon', 'evening'], desc: '六人间、上床下桌、可洗澡，带电梯的新公寓。', tags: ['上床下桌', '电梯'] },
      { id: 'e_canteen3', name: '东区食堂', short: '东区食堂', type: 'canteen', campus: 'e', x: 895, y: 545, open: ['morning', 'afternoon', 'evening'], desc: '档口不多但味道稳定，早餐窗口最受欢迎。', tags: ['吃饭', '早饭'] },
      { id: 'e_field',  name: '东区运动场', short: '东区运动场', type: 'field', campus: 'e', x: 840, y: 620, open: ['morning', 'afternoon', 'evening'], desc: '新修的跑道，晚上灯亮到十点。', tags: ['运动', '夜跑'] },

      // —————————— 校区通道（跨校区节点，无校区归属）——————————
      { id: 'link_nw_se', name: '西北–东南通道', short: '通道', type: 'link', campus: null, x: 390, y: 250, open: ['morning', 'afternoon', 'evening'], desc: '两个老校区之间的一条近路，下课时间人来人往。', tags: ['跨校区'] },
      { id: 'link_se_e',  name: '东南–东区通道', short: '通道', type: 'link', campus: null, x: 790, y: 250, open: ['morning', 'afternoon', 'evening'], desc: '去东校区新公寓的必经之路，晚上有路灯。', tags: ['跨校区'] }
    ],

    /**
     * 道路（无向边）：每条边都有 cost（通勤分钟）与 type（walk 步道 / road 跨校区道路）
     * cost 的设定原则：
     *   - 相邻宿舍 / 同组团：2 分钟
     *   - 同校区跨组团（宿舍→教学、宿舍→食堂、食堂→操场）：3~4 分钟
     *   - 跨校区道路（type: 'road'）：10~12 分钟，是校内短途的 3~5 倍
     * 校验器会检查：walk ≤ 6、road ≥ 10，且地图必须存在跨校区道路。
     */
    edges: [
      // ——— 西北校区：宿舍网格（横 5 + 竖 8）———
      { a: 'd1', b: 'd2', cost: 2 }, { a: 'd3', b: 'd4', cost: 2 }, { a: 'd5', b: 'd6', cost: 2 },
      { a: 'd7', b: 'd8', cost: 2 }, { a: 'd9', b: 'd10', cost: 2 },
      { a: 'd1', b: 'd3', cost: 2 }, { a: 'd3', b: 'd5', cost: 2 }, { a: 'd5', b: 'd7', cost: 2 }, { a: 'd7', b: 'd9', cost: 2 },
      { a: 'd2', b: 'd4', cost: 2 }, { a: 'd4', b: 'd6', cost: 2 }, { a: 'd6', b: 'd8', cost: 2 }, { a: 'd8', b: 'd10', cost: 2 },

      // ——— 西北校区：教学与生活区 ———
      { a: 'nw_teach1', b: 'nw_club', cost: 3 },
      { a: 'nw_teach1', b: 'd1', cost: 3 },
      { a: 'nw_club', b: 'd2', cost: 3 },
      { a: 'nw_club', b: 'nw_lib', cost: 3 },
      { a: 'nw_lib', b: 'nw_canteen1', cost: 3 },
      { a: 'nw_canteen1', b: 'nw_club', cost: 4 },
      { a: 'nw_canteen1', b: 'd2', cost: 3 },
      { a: 'nw_canteen1', b: 'd4', cost: 4 },
      { a: 'nw_canteen1', b: 'nw_field', cost: 4 },
      { a: 'nw_field', b: 'd6', cost: 3 },
      { a: 'nw_field', b: 'd8', cost: 4 },
      { a: 'nw_field', b: 'd10', cost: 4 },

      // ——— 东南校区：宿舍网格 ———
      { a: 'd11', b: 'd12', cost: 2 }, { a: 'd12', b: 'd13', cost: 2 },
      { a: 'd14', b: 'd15', cost: 2 }, { a: 'd15', b: 'd16', cost: 2 },
      { a: 'd17', b: 'd18', cost: 2 }, { a: 'd18', b: 'd19', cost: 2 },
      { a: 'd20', b: 'd21', cost: 2 },
      { a: 'd11', b: 'd14', cost: 2 }, { a: 'd14', b: 'd17', cost: 2 }, { a: 'd17', b: 'd20', cost: 2 },
      { a: 'd12', b: 'd15', cost: 2 }, { a: 'd15', b: 'd18', cost: 2 }, { a: 'd18', b: 'd21', cost: 2 },
      { a: 'd13', b: 'd16', cost: 2 }, { a: 'd16', b: 'd19', cost: 2 },

      // ——— 东南校区：教学与生活区 ———
      { a: 'se_teach3', b: 'se_lib', cost: 2 },
      { a: 'se_lib', b: 'se_teach4', cost: 2 },
      { a: 'se_teach3', b: 'se_stadium', cost: 2 },
      { a: 'se_lib', b: 'se_lab', cost: 2 },
      { a: 'se_teach4', b: 'se_center', cost: 2 },
      { a: 'se_stadium', b: 'd11', cost: 3 },
      { a: 'se_stadium', b: 'd14', cost: 4 },
      { a: 'se_lab', b: 'd12', cost: 3 },
      { a: 'se_center', b: 'd13', cost: 3 },
      { a: 'd13', b: 'se_canteen2', cost: 3 },
      { a: 'se_center', b: 'se_canteen2', cost: 4 },
      { a: 'se_canteen2', b: 'd16', cost: 2 },
      { a: 'se_canteen2', b: 'se_gate', cost: 4 },
      { a: 'se_gate', b: 'd21', cost: 4 },

      // ——— 东南校区：14号教学楼（阶段2 新增，紧邻 19# 宿舍）———
      { a: 'd19', b: 'se_teach14', cost: 3 },
      { a: 'se_teach14', b: 'se_canteen2', cost: 2 },
      { a: 'se_teach14', b: 'se_gate', cost: 3 },
      { a: 'se_teach14', b: 'd16', cost: 3 },

      // ——— 东校区（22#-25#）———
      { a: 'e_lib', b: 'e_teach5', cost: 3 },
      { a: 'e_lib', b: 'e_lab', cost: 3 },
      { a: 'e_teach5', b: 'e_lab', cost: 2 },
      { a: 'e_teach5', b: 'd22', cost: 4 },
      { a: 'e_lab', b: 'd22', cost: 3 },
      { a: 'e_lab', b: 'd23', cost: 3 },
      { a: 'd22', b: 'd23', cost: 2 },
      { a: 'd22', b: 'd24', cost: 2 },
      { a: 'd23', b: 'd25', cost: 2 },
      { a: 'd24', b: 'd25', cost: 2 },
      { a: 'd24', b: 'e_canteen3', cost: 3 },
      { a: 'd25', b: 'e_canteen3', cost: 3 },
      { a: 'e_field', b: 'e_canteen3', cost: 3 },

      // ——— 跨校区道路（type: 'road'，cost 10~12 分钟，明显高于同校区）———
      // 西北 ↔ 东南：西北侧走 3 分钟到通道，过境 12 分钟到第三教学楼（避免穿过操场/图书馆）
      { a: 'nw_canteen1', b: 'link_nw_se', cost: 3 },
      { a: 'link_nw_se',  b: 'se_teach3',  cost: 12, type: 'road' },
      // 东南 ↔ 东校区：东南侧过境 10 分钟（走第四教学楼 / 东南食堂两个口），东区内走 4~5 分钟
      { a: 'se_teach4',   b: 'link_se_e',  cost: 10, type: 'road' },
      { a: 'se_canteen2', b: 'link_se_e',  cost: 10, type: 'road' },
      { a: 'link_se_e',   b: 'e_teach5',   cost: 5 },
      { a: 'link_se_e',   b: 'e_lab',      cost: 4 }
    ],

    /** 阶段2 数据说明（文档与页面「数据说明」区可直接引用） */
    sourceNotes: [
      '抽象自《南阳理工学院校园平面示意图》（图2）：左西北、中东南、右东区，保留相对方位，不做等比例测绘。',
      '图2 的建筑编号（1-50）与宿舍楼号（1#-25#）不是同一套编号；地图中的「14号教学楼」是东南校区教学节点 se_teach14，与宿舍 14#（d14）不是同一个对象。',
      '核心地点五件套（宿舍 / 教学楼 / 图书馆 / 食堂 / 操场）在三个校区各有一组，阶段2 新增 nw_lib、se_teach14、e_lib、e_field 补齐。',
      '每条道路都显式写 cost（分钟）：同校区步道 2~4 分钟，跨校区道路 10~12 分钟；宿舍的下楼/等电梯损耗由 DormSystem 另加 0~1 分钟。',
      '地图 46 个节点、77 条道路，全部为虚拟坐标与玩法数值，不代表真实测绘距离。'
    ]
  };

  NLGG.data.mapData = MAP;
  NLGG.meta.loaded.push('mapData');
})(window);
