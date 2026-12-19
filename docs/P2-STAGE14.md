# P2 阶段 14　随机种子与挑战模式

[新生报到](../assign.html) · [游戏首页](../index.html) · [报到页实测](challenge-start.png) · [挑战图鉴实测](challenge-badges.png)

## 1　开局与复现

报到页选择学院、专业、性别和宿舍分配方式，输入种子或点「随机生成」。默认为标准模式，选择挑战时可预览规则和徽章。点「分配初始宿舍」后核对预览并进入校园。若重新手输种子，请重新分配后再进入。已有预览时，切换模式只更新入口，生成新种子会更新分配。报到页可复制含种子、专业、性别、楼号池、固定宿舍与挑战 ID 的 JSON。

游戏内「我的档案 → 复制种子」复制的是种子文本。浏览器限制剪贴板时，可复制已选中的文本。重开延用原种子、模式和初始楼号设置，清空本局挑战进度。选择另一挑战请重新报到。旧档缺少挑战字段时按标准模式读入。

### 随机规则

- 仅点击生成按钮时使用 crypto.getRandomValues 抽取 4 个随机字符，格式如 NLG-2026-ABCD。原来的数字和自定义文本种子仍可使用。区分大小写，两端空白去除，空值默认 2026。
- 局内沿用 hashString 和 mulberry32，各用途分别用种子与固定上下文派生随机数。无需共享游标，刷新、预览路线和打开手机不会消耗下一次抽签。
- 宿舍沿用 seed|学院|性别，从选定楼号池抽取。固定楼号优先。天气沿用 seed|weather|日期键。事件沿用 chance、random、chain 与事件 ID 或槽号。早八沿用原通勤与迟到判定。新跑点用 seed|run-point|日期键，从三个操场中抽取一个，周末算一天。相邻两天可能抽到同一操场。
- 相同版本、种子、专业、性别、楼号池、分配设置和模式下，做相同的活动、移动和选择，可复现随机结果。改变位置、属性或选项会影响符合条件的事件。不同种子有可能抽中同一栋楼。首次解锁的现实时间及跨档已收集情况独立于种子。
- 标准模式与其他六项挑战的校园跑 App 显示每日推荐点，照常任选三处打卡。只有定点跑者限制有效操场，地图橙旗、导航和手机指向同一地点。

## 2　规则与配置

每局最多一项挑战。失败即时记录原因，不改原结局，不阻断移动和毕业。所有成功统一在毕业判定。七项挑战都跑过成功和失败路径。

| ID | 挑战 | 通过和失败条件 | 奖励徽章 |
|---|---|---|---|
| clean | 零挂科 | 完成八学期且无学业预警。任一期末触发预警即失败 | 八学期无预警 |
| attendance | 全勤王 | 出席课表全部课程，迟到仍计到课。跳过或被其他活动占用一节即失败 | 节节到场 |
| frugal | 不花生活费 | 四年零支出。活动、事件、手机和出行发生扣款即失败，收入不抵扣 | 分文未动 |
| postgrad | 考研上岸 | 大三选考研且毕业获得考研上岸或学术新星。选其他去向或未获得目标结局即失败 | 研途有约 |
| slacker | 摆烂到底 | 取得摆烂之王，其他结局均失败 | 松弛到底 |
| cross | 跨校区无迟到 | 当时段跨校区后准时参加早八至少 5 节，四年任一早八迟到或毕业时次数不足即失败 | 踏点穿梭 |
| runner | 定点跑者 | 当日指定操场累计完成 12 次打卡。走错操场不能打卡，毕业时不足 12 次即失败 | 三校区逐风 |

「零挂科」沿用原游戏的学业预警标记，基于期末绩点低于 1.6 的判定。游戏没有逐科挂科记录。全勤按实际课表逐槽核对，包含专业课、公共课及实践课，连续两时段的实习也逐槽核对。无效操作不消耗时段。首次失败原因保留，当前累计数据仍会更新。

[规则配置](../js/config/challenges.js) 每项包含 id、name、icon、badge、rule、fail、pass、progress。fail 返回原因或空字符串，pass 判定毕业是否通过，progress 生成显示文本。[判定逻辑](../js/systems/challengeSystem.js) 读取原系统数据。

```js
// 标准模式使用 null，挑战状态随原 v2 存档序列化
state.challenge = {
  version: 1, id: 'cross', status: 'active', reason: '', position: null,
  spent: 0, attended: 0, due: 0, missed: '', cross: 0, crossSlot: null
}
```

status 取 active、failed、passed。position 为首次确定结果的槽号。毕业报告及 PNG 使用同一份 challenge 快照。39 项成就包含原 32 项与 7 枚挑战徽章。成功时按照原图鉴规则仅首次解锁才推送徽章，失败不会发奖。挑战失败提示和当前状态保留在档案中。结局图鉴按结局、挑战和成功或失败分别保留首次记录及种子，避免被同结局的高绩点局覆盖。存储仍使用原 v2 档位和独立 nlgg_collection_v1 键。

## 3　文件修改清单

- 新增 js/config/challenges.js、js/systems/challengeSystem.js、css/challenges.css。
- assign.html、index.html、js/core/ns.js、js/game/assignUI.js、state.js、game.js、gameUI.js 接入开局选项、生成复制、判定、存读档展示和重开。
- js/systems/phoneSystem.js、mapSystem.js、js/game/mobilityUI.js、phoneUI.js 统一每日跑点和导航，仅定点挑战限制打卡。
- js/systems/careerSystem.js、js/game/graduationUI.js 记录毕业结果，页面和 PNG 共用。
- js/config/collection.js、js/systems/collectionSystem.js、js/game/collectionUI.js 接入挑战徽章与结局记录。
- 新增 tests/p2-challenges.cjs、tests/p2-challenges-browser.cjs，更新 tests/p2-collection.cjs 和 tests/p2-collection-browser.cjs 的成就数量与条件样本。README 和 docs 同步说明与实测截图。

## 4　回归验收

在项目根目录运行。浏览器测试需要 Playwright 及 Chromium，或通过 P0_BROWSER 指向 Edge。游戏本身可直接打开 HTML。

```powershell
node tests/p2-challenges.cjs
node tests/p2-challenges-browser.cjs
node tests/p2-collection.cjs
node tests/p2-collection-browser.cjs
node tests/p1-acceptance.cjs
node tests/p1-graduation-browser.cjs
```

1. 计软男、计算机科学与技术、主表池、随机楼号，输入 NLG-2026-TEST。重复开局并在中途存读档，核对 448 槽天气、推荐点、宿舍、事件序列、迟到掷点、属性和结局。改为 NLG-2026-ABCD，核对差异。
2. 全勤王开局跳过第一节，挑战失败。刷新后仍可继续且只提示一次。再重开按课表上课，验证新局进度归零。
3. 定点跑者在错误操场尝试打卡，核对不扣资源。按橙旗到指定操场打卡，刷新后次数保留。标准模式验证其他操场仍可打卡。
4. 跑完七项挑战各自的成功和失败路径。毕业页、实际下载的 PNG、成就与结局图鉴核对挑战结果和种子。失败不发奖，其他存档已有徽章不丢失。
5. 对照 v0.16.0 的标准模式实跑 3 种种子 × 3 种行动策略。9 局的原有宿舍、天气、事件、掷点、属性、手机记录、生涯及毕业报告均一致。
