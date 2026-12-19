# P2 阶段 13　成就与图鉴

[打开游戏](../index.html) · [桌面截图](collection.png) · [配置](../js/config/collection.js) · [收集逻辑](../js/systems/collectionSystem.js) · [界面](../js/game/collectionUI.js)

## 入口

从「我的档案 → 成就与图鉴」进入，或点击手机的成就消息。默认看「全部存档」，切换「本局」查看当前进度。支持按分类和收集状态筛选。点击已触发故事可回看正文，点击已达成结局可查看属性和毕业信息。按 Esc、点击 × 或点遮罩返回。打开图鉴期间暂停推进，关闭后恢复。解锁提示不接收鼠标事件，不影响地图操作。

## 1　数据结构

- NLGG.data.collection.achievements 共 32 条，字段为 id、category、name、description、hidden、icon、condition。condition(state, collection) 是读取当前状态的纯函数。解锁时间存在记录中，条件与运行数据分离。
- events 共 66 条，字段为 id、name、description、grade、hint。从 55 个原事件和 11 个专业故事生成。同一专业故事 ev_p1_code_t1 至 ev_p1_code_t8 统一使用 ev_p1_code。锁定时仅渲染编号、状态和宽泛提示，标题、正文与选项不进入锁定卡片。
- plans 复用 5 条生涯路线及暂未确定，共 6 个意向。分流后记录选择。endings 复用 11 个结局，毕业后按报告中的实际 ending.id 收录，选择某意向本身不会解锁对应结局。
- 解锁时间包含 at（ISO 时间）、term、week、day、slot、position。界面按浏览器本地时间显示。旧档没有可靠现实时间时 at 为空，使用游戏时间或标记为旧档收录。

## 2　两层存储

单局直接随现有 v2 档案保存，结构示例如下。

```js
state.collection = {
  version: 1,
  achievements: { first: stamp },
  events: { ev_g1_military: { first: stamp, count: 1, last: 15 } },
  plans: { teacher: stamp }, endings: { end_teacher: snapshot },
  actions: { act_library: 4 }, places: ['d11','se_lib'], modes: { walk: 1 },
  cross: 0, early: 0, skips: 0, attended: 0,
  partial: false, spent: false, frugalWeek: false, fullWeek: false
}
```

跨档用独立 localStorage 键 nlgg_collection_v1，与 nlgg_v2_slot_ 前缀分离。删除存档或重开不会清理此键。读档只把缺少的解锁和更高的历史值补入跨档记录，不把跨档进度写回当前局。跨档事件显示首次触发时间，本局显示独立次数，避免反复加载同一份存档累加次数。

```js
{
  version: 1,
  achievements: { first: stamp },
  events: { ev_g1_military: stamp },
  plans: { teacher: stamp },
  endings: {
    end_teacher: { first: snapshot, best: snapshot, highs: { gpa: 3.2, social: 87 /* 其余属性 */ } }
  }
}
```

snapshot 保存完成时间、种子、学院、专业、去向、历次宿舍与毕业时全部属性。first 为首次收录，best 为最高绩点局的完整快照，同绩点保留先收录的局。highs 独立记录各属性历史最高值，可能来自不同局。

跨档记录限同一浏览器配置和存储来源。直接使用 file 协议时，移动游戏目录或更换入口路径可能切换存储空间。清除站点数据会删除记录。存储不可用、写入失败或使用 #demo 演示时，在内存中保留并提示。没有上传数据。旧档首次载入会静默补录已有事件、可验证的成就和毕业结果，不补发历史消息，不猜测旧档未记录的具体行动次数。

## 3　判定与提示

1. 成功移动、活动、聊天、事件结算、跳过时段、手机打卡和校园卡扣款后读取状态。没有修改活动收益、随机种子、课表、结局判定和时间规则。
2. 事件在首次触发时收录。处理手动选择通过事件 ID 和触发槽去重。跨周待选事件结算后再判断该周的消费与全勤。
3. 每局只登记一次成就。跨档第一次登记时，按队列逐条提示，调用原 phone.push 写一条 kind 为 achievement 的通知。再次达成仍记入本局，不重复提示或推送。保留手机原有消息上限，历史成就始终可在图鉴查看。
4. 达成不改变数值。隐藏成就在锁定时不显示名称与条件。毕业报告沿用原有纪念徽章及 PNG，本阶段完整成就单独展示在图鉴。

### 成就口径

| 分类 | 条件 |
|---|---|
| 学习 | 上课 1 次、准时早八 10 次、图书馆自习 10 次、实践课 8 次、一个完整代表周所有排课到课、绩点达到 3.5 |
| 生活 | 完成值日、摆绿植、外卖丢失事件或手机订单被偷、手机校园跑打卡 10 次、余额不超过 10 元、完整代表周无支出 |
| 社交 | 社交达到 85、任一室友好感达到 60、创办影像社、办展两次且活跃度至少 75 |
| 交通 | 三校区合计 12 个不同地点、跨区移动 10 次、实际乘校车、单车或电动车合计 5 次 |
| 摆烂 | 睡懒觉 5 次、追剧 6 次、跳过 32 槽、摆烂之王结局 |
| 生涯与毕业 | 秋招终面获得意向书、八学期毕业、八学期无学业预警、考研、考公、教资、就业、创业相应结局 |

全勤按到课计数，迟到单独统计。游戏没有逐科挂科记录，「零挂科」沿用八学期未收到学业预警的代理条件。旧档首次载入的残缺周不判全勤或无支出。

## 4　文件清单

- 新增 js/config/collection.js、js/systems/collectionSystem.js、js/game/collectionUI.js、css/collection.css。
- index.html 添加入口与加载顺序，js/core/ns.js 更新版本。
- js/game/game.js 增加观察调用，js/systems/phoneSystem.js 在打卡、校园卡流水处调用收集模块，js/game/phoneUI.js 处理通知跳转，毕业后保留报告入口。
- 新增 tests/p2-collection.cjs 和 tests/p2-collection-browser.cjs。tests/p1-life.cjs、tests/stage10-events.cjs 将独立成就通知与重复事件消息分开核对。
- README.md、docs/P2-STAGE13.md、docs/collection.png 提供说明和实测截图。

## 5　验收

1. 使用全新浏览器配置，打开计软专业，按课表上第一节课。应只出现一次「第一节课」提示，手机一条成就通知。点击消息打开图鉴，消息已读。
2. 重开并刷新。「全部存档」保留成就，「本局」清空。同一成就再次达成不推送。读回早期档案、删除单独槽位后验证跨档记录。
3. 检查隐藏成就和锁定事件。待选事件存档并恢复，选择后本局次数仍为 1。跨学期同一专业故事只有一张卡。
4. 分流时查看去向，毕业后查看结局。重复达成同一结局，核对首次时间、最高绩点对应种子和各项最高值。
5. 桌面与 320、360、390 像素宽度下切换图鉴，滚动、关闭后仍可操作地图。测试在隔离存储运行，不会覆盖玩家进度。

在项目根目录执行以下脚本。浏览器测试需要 Playwright 及 Chromium，也可以配置 P0_BROWSER 指向 Edge。运行游戏无需安装这些测试工具。

```powershell
node tests/p2-collection.cjs
node tests/p2-collection-browser.cjs
node tests/p1-acceptance.cjs
node tests/p1-graduation-browser.cjs
node tests/p1-life.cjs
node tests/stage10-events.cjs
node tests/p0-acceptance.cjs
```
