# 阶段 17 · 校园声景与动态地图

解压后打开 [index.html](../index.html)。从阶段 16 升级时，请先备份原目录，关闭旧页面，将增量包内容解压到原 index.html 所在目录并刷新。使用原浏览器和原路径，避免 file:// 换目录后访问不到原来的本地存储。存档、图鉴和声音设置键均保持原样。

![计软新生 · 当前课程、校园跑、事件、宿舍、人物与换乘点](campus-markers.png)

## 声音怎么触发

[配置表](../js/config/audio.js) 里的 sfx、ambient、rooms、reminders 指定文件、增益、建筑类型和事件。首次点击或触摸后解锁。新音源均由[本地合成工具](../tools/make_campus_sounds.py)生成，48 kHz MP3。可用 Python、NumPy 和支持 libmp3lame 的 FFmpeg 重新生成，FFMPEG 环境变量可指定程序路径。没有调用 GPT6.3a。运行游戏无需安装这些工具。

| assets/audio/sfx/ | 时长 | 条件 |
|---|---:|---|
| class_bell_start.mp3 | 3.12 秒 | 进入有课时段。首槽早八或提醒抢占时，实际上课时补响 |
| class_bell_end.mp3 | 2.98 秒 | academics.lastClass 确认上一槽上过课，等上课铃播完再响 |
| dorm_lights_out.mp3 | 1.72 秒 | 在宿舍结束晚间，或打呼噜、室友深夜开黑事件 |
| dorm_curfew.mp3 | 1.26 秒 | 晚间 22:30 起返寝、22:45 起在外移动、在外结束晚间，或查寝事件。普通通勤提醒每槽一次 |
| pe_whistle.mp3 | 0.96 秒 | 大二体测事件弹出 |
| bike_bell.mp3 | 1.32 秒 | 成功骑共享单车 |
| ebike_beep.mp3 | 0.77 秒 | 成功骑电动车 |
| bus_door_close.mp3 | 1.64 秒 | 结算出行方式为校车 |
| bus_start.mp3 | 2.82 秒 | 校车关门后约 1.55 秒启动，同校区转步行时静默 |

现有晚间时钟止于 22:59，沿用配置中的 23:00 门禁。提前提示和晚间结束提示均不扣资源。铃声按界面时段切换播放，连续推进时后一个提醒可替换前一个，避免过期音效。读档仅建立时间基线，不重放历史事件。

| assets/audio/ambient/ | 每段 30 秒，立体声循环 |
|---|---|
| ambient_rain_loop.mp3 | 雨天持续，进入一般场所降至 48%，进图书馆降至 24% |
| ambient_canteen_loop.mp3 | canteen 餐厅，远处人声与餐具轻响 |
| ambient_playground_loop.mp3 | field 操场或体育场馆，风声与跑步脚步 |
| ambient_library_loop.mp3 | lib 图书馆，翻页和键盘轻响 |

雨声、地点声、BGM 分轨。晚间地点音量乘 0.62，雨天再乘 0.78。新环境渐入 750 毫秒，旧环境淡出 450 毫秒，迅速返回同一层可接续淡出中的音轨。关环境音立即释放环境层，保留 BGM。环境开关复用 nlgg_audio_v1 的 ambient 音量，关闭写 0，本页重新开启恢复上次音量，刷新后重新开启采用默认 29%。普通短音同名间隔 80 毫秒，校园提示间隔 400 毫秒。界面、校园、成就、手机各组同时最多一个。MP3 失败后尝试同名 M4A，两者缺失时跳过并在控制台提示。

![模拟雨天进图书馆的声音设置](campus-audio.png)

## 标记与微交互

[地图叠层源码](../js/game/campusUI.js)以 {kind, nodeId, labels[]} 保存本次渲染的临时快照。同类同楼合并，坐标每次从原地图 hotspotOf(nodeId).anchor 获取。缩放拖动和移动动画只投影，不重新抽事件。鼠标悬停建筑可查看人物等详情，图层按钮可独立开关，调试校准时隐藏标记。

| 标记 | 数据来源 |
|---|---|
| 上课 | 当前 scheduledClass.nodeId 的真实多边形，跨校区时按 map.path 和 routeForNodes 绘制通勤虚线，手动预览和实际行程路线优先 |
| 跑点 | phone.runStatus 的 rules.points，跑步挑战沿用当天指定点 |
| 事件 | 当前年级、学期、时段的候选位置，用事件系统 trigger 在临时状态上预判，无剧透。挂起和强制补发不标，全校通用事件只提示当前位置。行动后的属性和前置条件可能改变实际结果 |
| 宿舍 | dorm 与 spawnNode 同址时合并，换宿后分开 |
| 人物 | NPC 的 scheduleNode 和 isPresent 按年级、时段、工作日或周末判断 |
| 校车 | link_nw_se 与 link_se_e 两处原跨校区通道作为模拟换乘点，附班次或停运状态。无实测站点资料，不修改上车规则、路径或票价 |

在原画布中绘制引线与图标。避让楼名和玩家，图标不注册鼠标命中框。点击目标仍按原热区判定。没有重标定原有重叠区域，尤其是 19 号宿舍与东门附近、东校区大门与 16 号教学楼附近。小屏可双指放大或用地点下拉框精确选择。

时钟、手机新增未读、成就图标短暂放大，时段、弹窗和新结算轻微上移淡入。使用 Web Animations API，同元素重复播放会取消上一次，系统启用减少动态效果时跳过，无需等待动画结束才能操作。

## 文件清单

- [index.html](../index.html)、[campus.css](../css/campus.css)、[audio.css](../css/audio.css) 加载图层、开关和小屏样式。
- [audioManager.js](../js/systems/audioManager.js)、[audioUI.js](../js/game/audioUI.js)、[audio.js](../js/config/audio.js) 负责声轨、读档基线、钟点、场所与通知。新增以上 13 个 MP3 和合成脚本。
- [mapSystem.js](../js/systems/mapSystem.js)、[mobilityUI.js](../js/game/mobilityUI.js)、[campusUI.js](../js/game/campusUI.js) 更新并绘制图层。
- [gameUI.js](../js/game/gameUI.js)、[phoneUI.js](../js/game/phoneUI.js)、[collectionUI.js](../js/game/collectionUI.js) 接入成功移动和动画。
- [ns.js](../js/core/ns.js) 更新版本。README、本说明和三张截图记录使用方式。浏览器用例见下方。

## 回归验收

1. 使用计软、种子 2026 开局。对照课表、地图和手机跑点，确认 14 号教学楼、17 号宿舍、三处跑点、两处换乘点。切换六图层，缩放并点击图书馆，确认落在 se_lib。重绘不应改变游戏 JSON。
2. 点击前往上课，等上、下课铃分别响起。选择校车后同校区走路不响校车音，跨校区到西北 1 号楼听关门和启动。测试晚归、熄灯、体测，同一事件反复刷新界面不复响。
3. 雨天依次去餐厅、操场、图书馆，核对 BGM、雨声、地点声。切换环境开关、调节音量并刷新。连续点按、暂停返回、移除测试副本的任一音源，游戏保持可操作。
4. 核对未读增加、成就、弹窗、周结与学期结算。开启系统减少动态效果后，确认流程不依赖动画。检查 320、360、390 和 1366 像素宽度。见[小屏示例](campus-small.png)。
5. 开发回归使用 Node、Playwright 和 Chromium 或 Edge，环境变量 P0_BROWSER 可指定浏览器。执行 node tests/p3-campus-browser.cjs 和 node tests/p3-audio-browser.cjs。浏览器用例对早八、实际地图点击和校车进行交互，对雨天、部分车铃、门禁和体测注入界面测试状态。测试在隔离浏览器运行。
