# NIT 邪修割据联调 · v0.31.1

适用基线为 v0.31.0。建议先在手机里保存手动档，然后把增量包解压到原 index.html 所在目录，合并文件夹并覆盖同名文件。继续使用原浏览器、用户配置和页面地址，避免换目录后访问不到本地进度。

## 一、问题清单

| 编号 | 复现条件 | v0.31.0 表现 |
|---|---|---|
| 1 | 计软专业，种子 2026，开模式，在周二调课早八缺勤，下午切回正常 | 同一节课在下午再次出现，前五格应点名 3 次却计了 4 次 |
| 2 | 在实践课教室预约猫学长，替课成功 | 实践次数为 0，仍可能触发并消耗一次性的实践剧情 |
| 3 | 跨区挑战中，去其他校区的食堂，让猫学长替上早八 | 学生没到教室也获得一次跨区准时到课 |
| 4 | 投靠校车帮，余额 3 元，乘校车去敌方东校区大门 | 用折扣前的票价判断余额，明明够付 1 元车费和 2 元通行费，仍绕行 4 分钟 |
| 5 | 远征或跑商先走到无校区的换乘点，再进入另一校区 | 分段移动漏结算，直接过去则正常 |
| 6 | 挑拨后关闭模式，在正常模式跨周，再打开 | 上周的挑拨还占着目标，可能参与下一次周结算 |
| 7 | 卧底曾为本校区插旗，之后目标被潜入方占领，或重新投靠后反水 | 过期插旗记录可能使玩家带回不属于本次投靠的据点 |
| 8 | 生成新种子、展示包含旧英文简称的历史文本 | 种子默认前缀与 NIT 不一致，部分历史简称未统一 |

## 二、最小修复

| 文件 | 变更 |
|---|---|
| js/systems/factionSystem.js | 调课完成后切模式保留已点名状态。先减校车票价再算通行费。经换乘点时保存出发校区，抵达不同校区才结算一次。重新打开模式时丢弃已跨周的挑拨。限制反水带回的据点归属 |
| js/systems/academicSystem.js | 从实践事件生成和资格校验两个入口排除替课 |
| js/systems/challengeSystem.js | 替课成功保留普通到课记录，不计跨校区亲自到课 |
| js/core/ns.js、js/systems/shareSystem.js | 新生成的种子使用 NIT 前缀，旧版种子仍按原值复制、展示与复现。分享卡兼容两类系统种子，继续默认隐藏自定义文本。历史校名在展示时统一 |
| tests/extension-integration.cjs、tests/extension-integration-browser.cjs | 增加交叉场景和四年回归。原有两份 p2-challenges 测试更新新生成种子的前缀断言，保留旧种子用例 |

没有新增玩法。主存档版本、存储键和正常模式的推进规则保持原样。仅在势力扩展数据内按需写入 shiftSettled 和 viaCampus，分别记录已结算的调课与换乘前校区。旧档没有这两个字段也能加载。已结算的历史奖励不会被追溯改写。

## 三、回归步骤

1. **开关与旧档**　用手机加载旧档。打开、关闭再开启邪修割据，核对技能点、装备、好感、冷却和领地。关闭时不产生新的技能奖励、势力通勤费或周报。正常模式新档不生成扩展字段。
2. **调课与替课**　用计软男、种子 2026 开局。开启模式后跳过四格，关闭模式并读档，周二下午不再重复上同一节课。另开一局在周二早上之前关闭模式，正常的下午课应保留。替课成功只记普通到课，失败仍算缺勤。
3. **收益与冷却**　尝试直接解锁二级技能，应被拦截。分别验证收益和反噬后立即换装、存读档，确认不会重复发放。被动间隔 2 格、奇遇共享间隔 8 格、同一技能间隔 12 格。
4. **据点与跨区**　在手机中选远征，从东南校区走到西北–东南通道，存档再读取。返回东南校区不发奖，进入西北校区加 2 影响力，上限 6。4 格内折返不再发奖。冷却后换成跑商，连续经两站抵达第三校区，核对一次入账。
5. **阵营与周报**　验证占领、卧底、反水及挑拨。关闭模式跨周后再开启，旧挑拨不占名额。同一周最多一份战报，在宿舍群可打开，表白墙保留最近两期。
6. **视角切换**　四个角色各行动一次，中途刷新，再切回人类。核对情报、角色进度和称号，主线时间、属性、地点、课表和控制权不随支线行动改变。
7. **手机与布局**　选兼职周计划、奶蛙光标，手动播放《杯中明月》。开启模式并跨周，保存后关闭模式、改计划、读档。原曲、原计划和势力状态应恢复。关闭手机能正常行动。检查桌面一屏与窄屏滚动。
8. **自动检查**　在游戏目录运行 node tests/extension-integration.cjs 和 node tests/extension-integration-browser.cjs。浏览器脚本需要 Playwright 和 Chromium，也可以用 P0_BROWSER 指定 Edge。

## 四、验收记录

- 15 个学院各跑完 448 格，共 6,720 格。校验 406 次主线事件、503 次流派事件、420 份势力周报，未观察到主线事件年级或学期越界、冷却违规、重复周报、属性越界或流程停滞。
- 独立技能测试覆盖 54 个专业、36 个技能节点的 72 种收益和反噬结果。非人视角覆盖 4 个角色、16 个事件。
- 用 v0.28.1、v0.29.0、v0.30.0、v0.31.0 实际生成的本地档升级。v0.28.1 与 v0.31.0 各自用相同种子对照正常模式，448 格、132 次行动、28 个事件、属性和结局均与修补版一致。
- Edge 无头浏览器验证桌面与触摸模拟。窄屏包含 390 和 320 像素，未使用实体手机。
- 完整回归共 53 个脚本，全部通过。增量包与 v0.31.0 完整包叠加后按文件逐字节核对，与 v0.31.1 完整包一致。

<details><summary>通过的脚本</summary>

- tests/balance-report.cjs
- tests/catalog-browser.cjs
- tests/cultivation.cjs
- tests/cultivation-browser.cjs
- tests/cursor-themes.cjs
- tests/dorm-2026.cjs
- tests/extension-integration.cjs
- tests/extension-integration-browser.cjs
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
