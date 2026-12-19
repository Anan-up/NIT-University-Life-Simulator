# P1 联调验收　v0.15.1

基线为 v0.15.0。沿用原课表、属性上限、去向和结局判定、宿舍分配、路网坐标与 v2 存档。测试使用独立存储。

## 1　问题定位 → 最小修复

| 复现 | 原因 | 修复与复验 |
|---|---|---|
| 计软周一早八用 teach_14 移动后，提示走错楼。再选 se_teach14 还会计时 | 地图能解析别名，移动记录与课程比对仍使用原字符串 | 通勤、活动预览、落点和读档统一取地图主 ID。两种写法均能上课，到同一楼不再扣费或计时。旧档 lastMove 保留实际分钟 |
| 春招、毕业照有通知，点进班级群找不到原文 | 群聊写入只识别专业剧情和宿舍、社团群 | 根据事件配置的 class 路由写入班群。选择后按事件 ID 与触发槽更新原消息，保留已读 |
| 末槽散伙饭手动选择或重载毕业档后，档案显示 448，时间轴却在 447。末槽点餐到期未处理 | 手动毕业缺少推进和手机钩子，原 seek 最多定位最后一个可玩槽 | 选完后仅补一次推进和手机处理，再生成报告。已毕业档直接定位结束状态。周结和学期结算仍各一次 |
| 毕业后点外卖还能扣款，实测余额从 9813 变成 9791，报告仍是 9813 | 手机交易入口没有检查毕业状态 | 禁止毕业后点餐、买入、认领、申诉及放弃申诉，保留消息和报告查看。超出毕业时间才能送达的订单在扣款前拒绝，刚好到期的订单照常结算 |

已保存的毕业报告保持历史快照，不追溯重算已有结局，也不补发旧消息。旧版已经产生的毕业后交易不自动回滚。

## 2　修改代码

- [moveSystem.js](../js/systems/moveSystem.js) 的 travelCost、move、lateRiskDetail 统一主 ID。
- [game.js](../js/game/game.js) 的 init、optionsAt、resolveEvent 对齐读档、活动预览和手动毕业顺序。
- [timeSystem.js](../js/systems/timeSystem.js) 的 seek 仅在恢复毕业状态时允许定位终点。
- [phoneSystem.js](../js/systems/phoneSystem.js) 的 onEventTriggered、orderFood、buyPost、claimPost、appealOrder 修复群聊与属性写入。
- [phoneUI.js](../js/game/phoneUI.js) 的 renderScreen 同步禁用毕业后的交易按钮。
- js/core/ns.js 与 README.md 更新版本和入口。新增 [p1-acceptance.cjs](../tests/p1-acceptance.cjs)，扩展 [p1-graduation-browser.cjs](../tests/p1-graduation-browser.cjs)。

## 3　覆盖范围

- 52 专业 × 8 学期检查教学楼、专业课、实践课、公共课和课程节点。52 专业 × 4 种出行实走首节早八，含晴雨、男女分配、到楼后读档和教务通知。保留电气类原有 6 号楼模拟合班。
- 核对 81 个地图节点间的 6480 条有向路径，其中 4128 条跨校区建筑路线。检查道路端点、像素折线长度、反向基础耗时、跨区次数。两处原有热区交叠仍按较小热区优先，d19 与 se_gate 为 175 平方像素，e_gate 与 teach_16 为 72 平方像素。未修改校准数据。
- 传媒男生同一局从 22 号宿舍到回迁，参加专业实践，创办社团并办展，完成教资路线后手动毕业。38 次事件，逐项检查年级、学期、一次性标记、未读、消息、好感和属性边界。包含早八在内共 301 次存读档比对。另用 v0.14.0 和 v0.15.0 各 81 个位置存档复核当前位置和下一次移动。
- 五条去向分别跑完四年。浏览器用教资结局实际下载 1080 × 4194 PNG，核对文件头、尺寸、绘制范围及页面和画布上的属性、证书、成就、宿舍和时间线文字。桌面与 390、360 像素宽度检查滚动、导出、关闭和手机跳转。平衡测试使用 8 个种子。

## 4　回归步骤

在项目根目录运行。逻辑测试需要 Node.js，浏览器测试另需 Playwright 和 Chromium，或设置环境变量 P0_BROWSER 指向本机 Edge。游戏本身可直接打开 index.html。

```powershell
node tests/p1-acceptance.cjs
node tests/p1-academics.cjs
node tests/p1-career.cjs
node tests/p1-life.cjs
node tests/stage10-events.cjs
node tests/p1-browser.cjs
node tests/p1-life-browser.cjs
node tests/p1-graduation-browser.cjs
node tests/p0-acceptance.cjs
node tests/balance-report.cjs 8
```

1. 计软开局，手机课表点前往上课。核对 14 号楼、通勤分钟、到课与迟到计数。传媒开局核对 20 号楼。跨区公共课到楼后存读档，再上课核对通勤。
2. 宿舍聊天，大一上第 3 周招新选择创办。策划、拉赞助各存读一次，办展后核对群内只有一次结果和一份收益。大二回迁核对群名、好感和宿舍号。
3. 大三分流后完成任务，存读档核对已完成列表与属性。大四春招和毕业照核对班群与手机通知。事件选择后不重复推送。
4. 末槽散伙饭选择前存档，读档并选择。核对 448/448、28 周、8 学期、毕业通知一次。下载 PNG，重载后从手机再次打开报告并核对字段。
5. 关闭报告，打开手机外卖和集市，确认交易按钮禁用。缩至 360 像素宽，滚动报告到底部，确认导出和关闭按钮可用。
