# NIT 非人视角 · v0.31.0

## 从哪里开始

先在原游戏手机里保存一个手动档。v0.30.0 的增量包直接解压到原 index.html 所在目录，合并同名目录并覆盖同名文件。继续用原浏览器、用户配置、页面地址打开游戏。换目录或浏览器可能访问不到原本地存储。完整版解压后打开 NIT/index.html。

手机 → 系统 → 邪修割据模式 → 非人视角。选择一个角色，点地图数字或同名地点按钮进入场景。前三处可以自由选择顺序，各完成一次就能去第四站。失败可以重试或改选稳妥行动。没有现实时间限制。

按「切回人类」或 Esc 回到手机，关闭手机后继续人类主线。若正在处理人类事件，请先处理完。已毕业的存档不能再进行支线行动。关闭邪修割据会隐藏入口和支线投稿，重新开启可继续使用。

## 视角、事件与地图

| 角色 | 依次列出的三个探索点 | 第四站与称号 | 角色专属消息 |
|---|---|---|---|
| 校园猫 | 14# 教学楼蹭课、南苑偷外卖、1# 教学楼停车棚午睡 | 20# 教学楼直播封校猫，获荣誉校猫 | 读取本时段实际替课判定，条件不足时提示猫方控制和冷却 |
| 校园狗 | 学生餐厅巡逻、南苑护送外卖、西北–东南通道执行狗派密令 | 学苑餐厅夜班交接，获金牌护送员 | 读取狗派据点、盟友和护送冷却 |
| 共享单车 | 西北–东南通道躲跨区、1# 教学楼反击乱停、东门堵门 | 14# 教学楼车铃公投，获停车线守护者 | 分别读取东门单车点与东校区大门的通行情况 |
| 教务AI | 1# 教学楼排早八、14# 教学楼抢课崩溃、20# 教学楼发乱码通知 | 6# 教学楼偷改晚十，获课表造梦师 | 读取势力临时调课的星期和课名 |

独立界面使用现有手绘底图。位置取自原地图的 hotspotOf(node).anchor，按底图宽高换算成百分比。头像标出所在站点，数字表示待探索，勾号表示已完成。地图和事件列表共用同一选择状态。窄屏纵向滚动，顶部保留返回按钮。人类地图的坐标、镜头、通勤与玩家所在节点保持原样。

## 属性与判定

| 角色 | 灵活 | 隐蔽 | 搞事值 | 学生好感 | 系统混乱度 |
|---|---:|---:|---:|---:|---:|
| 校园猫 | 68 | 56 | 32 | 45 | 8 |
| 校园狗 | 62 | 23 | 17 | 63 | 5 |
| 共享单车 | 45 | 65 | 46 | 30 | 18 |
| 教务AI | 33 | 48 | 45 | 22 | 48 |

- 五项属性按角色单独保留，各自限制在 0–100。稳妥选项必成，并在剧情变化之外降低 6 点混乱度。冒险选项失败时学生好感 −4、混乱度 +8、灵活 +3，不会清空进度。
- 冒险成功率取整后限制在 25%–95%。基础值为 37 + 灵活 × 0.19 + 隐蔽 × 0.16 + 学生好感 × 0.14 + 搞事值 × 0.12 − 系统混乱度 × 0.24。再计入下列加成。角色、场景、行动序号和游戏种子决定本次结果，重复读档不会重掷。
- 阶段 25 的势力战提供据点控制和盟友信息。猫与狗复用 perspective 快照。共享单车由校车帮支援，教务AI 由擅长替课的猫猫教支援。对应势力控制本站或是玩家盟友时，冒险成功率加 12 个百分点，两个条件不叠加。
- 阶段 24 最近一次真实流派事件为每个视角提供一次回声。下一次行动若选冒险，加 10 个百分点。无论选择哪种行动都消耗回声，奇遇加 5 好感，反噬加 5 隐蔽。同一流派事件在同一视角只结算一次。
- 每次成功仅带回一条最新情报，在手机系统页显示观察时间。后续主线行动、据点易主或切换阵营可能使旧消息过时。每条路线首次完成时写入一条表白墙投稿，最多四条，不增加通知未读数。

## 存档与代码

仅在首次进入支线时创建 state.cultivation.lens，保留原存档键和版本。active 为 human、cat、dog、bike 或 ai，last 记录最近角色。roles 按角色保存 stats、turn、scene、done、echoAt 与最近 8 条 history。memory 是最近一次带回的情报，posts 是按首次通关时间倒序排列的投稿。

每次切换、选择站点或行动使用现有自动档。刷新会恢复到当前视角与站点。切回人类后也可在手机手动存档。支线只读人类数据，行动不会调用主线移动、结算或抽取主线随机数。教务AI 的课表、猫狗的订单和单车堵门均属于独立故事，不直接改变人类课程、真实订单、金钱或势力归属。

- js/config/lenses.js 配置角色、初始属性、场景、选项、结果与投稿。
- js/systems/lensSystem.js 提供 switchTo、select、inspect、tip、act 和角色进度。
- js/game/lensUI.js 与 css/lenses.css 绘制角色、地图、行动卡、专属情报和回看记录。
- js/game/phoneUI.js 与 js/game/gameUI.js 接入手机、表白墙、刷新和读档。js/systems/factionSystem.js 复用替课风险判定。js/systems/cultivationSystem.js 在关闭模式时切回人类。
- index.html 加载新文件，js/core/ns.js 更新版本，README.md 补充入口。

## 验收步骤

1. 用正常模式开局。确认无支线入口、无 lens 占位数据。开启邪修割据后，确认手机可进入四个角色。
2. 点地图或任务按钮，完成前三站，核对独立属性与第四站解锁。重玩第四站，投稿不重复。失败后选稳妥路线可继续。
3. 切换角色并刷新。检查当前站点、属性和历史，确认人类时段、地点、账单、课表、势力和事件历史不变。
4. 返回手机查看带回的情报与表白墙。保存手动档，再进行支线行动后读档，确认按该槽位恢复。关闭手机可继续周计划。
5. 执行 node tests/lenses.cjs 验证 16 个事件、支援、回声、属性边界、存读档及四年毕业。执行 node tests/lenses-browser.cjs 验证桌面和窄屏点击、触摸、刷新与退出，需 Playwright 和 Chromium，亦可通过 P0_BROWSER 指定 Edge。


## 本次回归结果

- 51 个脚本全部通过。实际浏览器测试使用 Edge，桌面 1440 × 900，窄屏采用 390 × 734 与 320 × 734 触摸模拟，未在实体手机测试。
- 用 v0.30.0 正常模式手动档升级，同种子对照 448 格、132 次行动和 28 个事件。属性、专业、宿舍、事件、天气、周计划与结局一致。
- 用 v0.30.0 已开启邪修的手动档升级。流派技能、冷却、30 处据点及兼职周计划正常恢复，进入猫视角行动后刷新可续玩。
- 增量包叠加到 v0.30.0 完整版后与 v0.31.0 完整版逐文件比对，内容一致。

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
- tests/lenses.cjs
- tests/lenses-browser.cjs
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
