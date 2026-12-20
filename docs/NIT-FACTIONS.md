# NIT 三校区势力战 · v0.30.0

## 升级与试玩

从 v0.29.0 升级时，先在手机里存一个手动档。解压增量包到原 index.html 所在目录，合并同名文件夹并覆盖同名文件。请保留原浏览器、用户配置和页面地址，换目录打开本地网页可能会读到另一份浏览器存储。完整包解压后直接打开 NIT/index.html。

1. 手机 → 系统 → 邪修割据模式 → 三校区势力战。已开模式的旧档自动补齐势力数据。正常模式默认不创建势力数据。
2. 「阵营」页选择投靠或卧底。收起手机，点击地图上的据点建筑。回到「据点」页占领或挑拨。打开手机不会消耗时段。
3. 例如计软开局，先试试预约猫学长，再收起手机点「猫学长替课」。若要自己上课，可以在据点页取消预约。夺走猫猫教的教学楼可能会取消预约。
4. 「据点」页可切换跑商、远征及大门绕行。周末后从宿舍群消息进入「战报」，表白墙同步展示最近两期。
5. 切回正常模式会取消预约、隐藏势力图层、停用战斗与额外费用。已获得的金钱、心情等实际结果保留。重新开启沿用原据点与阵营，冷却按游戏时间计算，关闭期间不补发战报。

## 配置、存档与扩展接口

- js/config/factions.js 中的 teams 记录名称、旗字、颜色与特长。西北、东南、东分别为 nw、se、e。猫猫教、狗派、食堂阿姨联盟、校车帮、外卖骑手团分别为 cat、dog、aunt、bus、rider。posts 按地图节点 ID 存储 kind 和初始 owner。events 配置冷却和替课失败率。
- js/systems/factionSystem.js 维护每局 state.cultivation.war。沿用原存档键和原存档版本。home 读取初始宿舍，换寝不改。allegiance 是公开身份，spy 表示卧底。owners 是节点到势力的对应表。route、detour、power、captures、lastFlag、dispute 记录跨区选择、绕行、影响力、插旗次数、最近插旗及待结算挑拨。ready 存各类行动下次可用的时间格。
- schoolWeek、shift 记录临时调课的代表周和星期，proxy 记录替课预约的时段。lastWeek 按学期与周去重。feed 最多 18 条，reports 最多 8 期。手机操作触发原自动存档。手动读档不会立即覆盖自动档，需再行动或修改设置才更新。
- 非人视角接口为 NLGG.systems.factions.perspective(state, 'cat') 或 'dog'。返回独立快照，含 version、kind、at、home、ally、controlled 和 owners。关闭时返回 null。此版仅预留数据接口。
- js/game/campusUI.js 在原画布上绘制带字彩旗。标记含 kind、nodeId、labels、team 和 priority。缩小优先显示关键据点、专业主楼、当前所在地和易主建筑。放大到 1.5 倍后显示视窗内所有旗帜。点击「势力」图例可隐藏，旗帜不拦截点击。
- 30 处据点包括 23 栋教学楼、3 座食堂、2 个换乘点、东门单车点和东校区大门。单车堵门由校车帮管理。东门为 se_gate，东校区大门为 e_gate。

## 规则与事件表

| 行动或事件 | 触发与后果 | 冷却 |
|---|---|---|
| 占领 | 必须到场，消耗 1 影响力。初始 3，上限 6。不能重复占领己方据点或正在挑拨的目标 | 3 格 |
| 投靠、卧底、反水 | 投靠后为对方插旗。卧底同时享受双方便利，插旗归初始校区。反水时若上次插旗仍归投靠方，可带回该处 | 共用 2 格 |
| 挑拨 | 在敌方据点消耗 1 影响力。周末该处易主，结算时选择远征可接管。一次只能挂起一处 | 与阵营行动共用 |
| 教学楼调课 | 敌方可把未来某天的下午课提前到当天空闲的早八时段。每周至多一节，提前收复可解除该楼调课。原专业课表和课程总数保持不变。已上过的早八当天下午不再重复点名 | 每周 |
| 猫学长替课 | 当前有课且教室归猫，或已投靠、潜入猫猫教。预约后由玩家消耗本时段。35% 概率点名喵出，缺勤且心情 −4。成功记到课、心情 +2，不加绩点或实践次数 | 8 格 |
| 食堂风云 | 到店就餐或手机取餐时，友方食堂或阿姨盟友加鸡腿，精力 +4、心情 +1。否则手抖，心情 −2 | 3 格 |
| 狗派护送 | 狗派仍有据点或玩家加入、潜入狗派时，符合条件的外卖送达免被偷。冷却中按原配送规则 | 4 格 |
| 抢座、堵东门 | 跨区乘校车，友方换乘站票价减 1 元，否则多 3 分钟。单车或电动车经东门或跨区进出东校区，敌方堵门多 5 分钟 | 路费与时间按次，通勤记录间隔 3 格 |
| 大门限行 | 前往敌方东校区大门加收 2 元。可自主选择绕行。余额不足、挂失或节俭挑战自动绕行，多用 4 分钟 | 预览不扣款 |
| 跑商、远征 | 成功跨越两个不同校区，跑商 +10 元，骑手盟友 +16 元。远征 +2 影响力。进手机，收入记入校园卡 | 共用 4 格 |
| 南苑争夺与猫狗争旗 | 周结算同时更新控制权、影响力、宿舍群和表白墙 | 每周一次 |

每周先结算南苑餐厅。友方守军未被挑拨时有 55% 机会守住，否则在外卖骑手团与食堂阿姨联盟中等概率决定归属。挑拨目标优先于普通争旗。未挑拨时，奇数周猫狗抢旗，偶数周由其他势力争夺一个据点。占领至少 4 处时恢复 3 影响力，否则恢复 2，最多 6。战斗按种子、事件键、学期周或时间格单独取随机值。

## 修改位置与验收

- 入口与绘制涉及 index.html、css/factions.css、js/game 下的 factionUI、phoneUI、campusUI、gameUI、weekPlanUI。版本号位于 js/core/ns.js。
- js/game/game.js 在移动成功、就餐、替课和周末接入。js/systems 下的 cultivationSystem、academicSystem、mobilitySystem、moveSystem、phoneSystem 分别接入模式、课表、报价、行程与手机。保留原存档读写、地图热区和时间推进。
- 在项目目录执行 node tests/factions.cjs。验证三校区出生与换寝、占领、卧底、反水、挑拨、替课两种结果、调课、防重复、通勤计费、订单、跨区奖励、读档和四年结束。
- 安装 Playwright 并配置 Chromium 或 P0_BROWSER 后执行 node tests/factions-browser.cjs。检查 1440、390、320 像素宽度下的地图点击、手机操作、存读档、周计划保留、群消息跳转、表白墙、关闭模式与滚动。
- 正常模式应无旗帜、无新增通行费用、无势力周报。开启后核对每周只产生一期战报，反复预览路线不发奖，立即来回移动不重复跑商，毕业后不可再插旗。


## 本次回归记录

- 49 个回归脚本全部通过。浏览器交互使用 Edge 无头模式。390 和 320 像素为触摸模拟，未在实体手机上测试。
- 两份 v0.29.0 手动档分别验证正常模式和已开启邪修的进度。正常模式同种子走完 448 格，两版的 132 次行动、28 个事件、属性、天气、宿舍、周计划和毕业结局相同。开启邪修的旧档保留已装备技能、冷却和兼职周计划，首次读档生成 30 处据点。更改远征设置后刷新可恢复。
- 增量包覆盖后的文件与完整版逐字节一致。

<details><summary>通过的测试脚本</summary>

- tests/balance-report.cjs
- tests/catalog-browser.cjs
- tests/cultivation.cjs
- tests/cultivation-browser.cjs
- tests/cursor-themes.cjs
- tests/dorm-2026.cjs
- tests/factions.cjs
- tests/factions-browser.cjs
- tests/flow-test.cjs
- tests/map-browser.cjs
- tests/map-calibration.cjs
- tests/map-calibration-browser.cjs
- tests/music-browser.cjs
- tests/nit-ui-browser.cjs
- tests/p0-acceptance.cjs
- tests/p0-browser.cjs
- tests/p1-academics.cjs
- tests/p1-acceptance.cjs
- tests/p1-browser.cjs
- tests/p1-career.cjs
- tests/p1-graduation-browser.cjs
- tests/p1-life.cjs
- tests/p1-life-browser.cjs
- tests/p2-acceptance.cjs
- tests/p2-acceptance-browser.cjs
- tests/p2-challenges.cjs
- tests/p2-challenges-browser.cjs
- tests/p2-collection.cjs
- tests/p2-collection-browser.cjs
- tests/p2-share.cjs
- tests/p2-share-browser.cjs
- tests/p3-acceptance.cjs
- tests/p3-acceptance-browser.cjs
- tests/p3-audio-browser.cjs
- tests/p3-audio-matrix.cjs
- tests/p3-campus-browser.cjs
- tests/p3-economy.cjs
- tests/p3-economy-browser.cjs
- tests/phone-hub.cjs
- tests/phone-plans-browser.cjs
- tests/pulse.cjs
- tests/pulse-browser.cjs
- tests/stage10-events.cjs
- tests/stage6-audit.cjs
- tests/stage7-map-check.cjs
- tests/stage8-phone-check.cjs
- tests/stage9-check.cjs
- tests/theatre-browser.cjs
- tests/week-plan-browser.cjs

</details>
