# P3 阶段 16 · 校园音乐和手机音效

打开 [校园页](../index.html) 或 [新生报到](../assign.html)，首次点击、触摸结束或按键后启动声音。顶栏「声音」可查看当前曲目、静音、调节五个滑块，或试听消息、来电、拨号和成就音。设置页支持 Esc、关闭按钮和点击弹窗外返回。整个游戏仍可离线运行。

[桌面设置页](audio-panel.png) · [320 像素设置页](audio-mobile.png)

## 1　配置表与目录

共 15 个音频文件。原有 9 个 MP3 按原名直接复制，保留完整录音。其余 6 个由本地脚本合成。下表的相对路径均从 assets/audio/ 开始。

| 路径 | 场景或触发方式 |
| --- | --- |
| bgm/The Happy Troll.mp3 | 新生报到、开局、教学楼日常 |
| bgm/竹林溪涧.mp3 | 晴天白天校园、跑步、出游 |
| bgm/杯中明月.mp3 | 图书馆、自习、备考、论文 |
| bgm/皎洁的笑颜.mp3 | 社团、聚会、室友互动、与 NPC 聊天、手机群发言 |
| bgm/若我不曾见过太阳.mp3 | 雨天、晚间户外、低心情、追剧、睡懒觉、退宿、散伙饭、摆烂结局 |
| bgm/屋顶上的东南山.mp3 | 宿舍晚间、毕业照、大多数毕业回忆 |
| phone/手机消息与应用提示音.mp3 | 普通 App 通知，限 1.45 秒 |
| phone/手机来电铃声.mp3 | 辅导员、突发警报、外卖送达、去向分流等重要事件，限 3.4 秒 |
| phone/手机打电话铃声嘟嘟嘟.mp3 | 给家里打电话等实际选项、拨号和忙音消息，限 1.65 秒 |
| phone/phone_msg_soft.mp3 | 新合成，群消息，0.61 秒 |
| sfx/ui_click.mp3 | 新合成，轻触，0.14 秒 |
| sfx/ui_confirm.mp3 | 新合成，上行双音，0.48 秒 |
| sfx/ui_error.mp3 | 新合成，低频双提示，0.41 秒 |
| sfx/achievement_unlock.mp3 | 新合成，上行和弦音与高音点缀，1.44 秒 |
| ambient/rain.mp3 | 新合成，独立循环的 12 秒立体声雨声 |

通过 [audio.js](../js/config/audio.js) 修改路径、增益、铃声时限、场景、活动和重要事件列表。配置优先使用 MP3，失败后尝试同目录同名 M4A。两者都不可用时按资源输出一次警告，当前页面跳过该资源，其他声音和游戏继续运行。替换缺失资源后刷新即可重试。浏览器需具备所用音频编码的解码能力。

## 2　播放器与设置

[AudioManager 源码](../js/systems/audioManager.js) 使用 HTMLAudioElement。由 [audioUI.js](../js/game/audioUI.js) 创建实例，游戏存档中没有播放器对象。已解锁后，可在开发者控制台验证下列调用。

```js
const audio = NLGG.systems.audio;
audio.playBGM('library');       // 遵守最短换曲间隔
audio.fadeTo('campus', 1250);  // 立即开始交叉渐变
audio.playSFX('ui_confirm');
audio.playPhone('soft');       // message / soft / call / dial
audio.set('bgm', 0.4);
audio.set('muted', true);
audio.set('muted', false);
audio.stopBGM(500);
```

- BGM 循环，默认渐变 1.25 秒。普通切歌间隔至少 5.5 秒，连续移动只保留最新目标。相同曲目不重播，读档与结局优先切换。切后台暂停循环并停止短音，返回后从原进度恢复。若浏览器拒绝播放，等下一次真实交互再试。
- 总音量乘以对应通道音量、曲目增益和渐变系数。默认总音量 70%、背景音乐 44%、环境音 29%、界面音效 61%、手机 53%。设置通过独立键 nlgg_audio_v1 存在当前浏览器的 localStorage。禁用存储时仅保留当页状态。使用 file:// 时不同页面的存储共享范围由浏览器决定。
- 游戏时间只有上午、下午、晚上和周末，因此晚间户外对应深夜，晚间在宿舍对应宿舍曲。场景优先处理毕业和离别，再处理明确活动、图书馆与社团地点、雨天、心情低于或等于 20、晚间及其余日常。雨声与 BGM 分开，雨天进图书馆可听到自习曲和轻雨声。
- 手机通过已有 phone.on 订阅新消息序号和群未读增量。70 毫秒内合并提醒，拨号、重要来电、普通 App、群提示按优先级播放。首次成就通知独立播放解锁音，750 毫秒内多枚成就合并提示。读取旧消息、刷新和读档不补播。

## 3　文件与接入点

| 文件 | 内容 |
| --- | --- |
| [index.html](../index.html)、[assign.html](../assign.html)、[css/audio.css](../css/audio.css) | 顶栏入口、脚本加载和小屏设置面板 |
| [js/config/audio.js](../js/config/audio.js)、[js/systems/audioManager.js](../js/systems/audioManager.js) | 配置、播放器、容错、独立音量存储 |
| [js/game/audioUI.js](../js/game/audioUI.js) | 声音面板、手势解锁、消息订阅、可见性与场景映射 |
| [js/game/gameUI.js](../js/game/gameUI.js) | 利用现有界面刷新读取地点、时段、天气、毕业状态。附加活动、聊天与拨号选择提示 |
| [js/game/phoneUI.js](../js/game/phoneUI.js)、[js/game/assignUI.js](../js/game/assignUI.js) | 群发言和成功、失败提示 |
| js/core/ns.js、README.md、本说明及两张设置截图 | 版本和交付说明 |
| [tools/make_sounds.py](../tools/make_sounds.py)、assets/audio/ | 原始 MP3、生成文件和可重复合成脚本 |
| [tests/p3-audio-browser.cjs](../tests/p3-audio-browser.cjs) | 真实媒体播放、场景与容错回归 |

无需重建音频即可游玩。若要调整音色，可用带 NumPy 的 Python 运行 tools/make_sounds.py，并通过 FFMPEG 环境变量或 PATH 指向支持 libmp3lame 的 FFmpeg。脚本仅重建五个短音和雨声，不覆盖原有九份素材。

## 4　验收

1. 新窗口打开页面，点击前保持安静。点击声音按钮后应显示曲名及播放状态。调节各滑块、静音并刷新，数值保持。取消静音可恢复播放。
2. 白天移动到图书馆、社团地点，连续移动再停留。核对曲目和渐变。雨天把环境音调到 0，BGM 仍可播放。切换到后台应暂停，返回恢复。
3. 首次上课听成就与教务提醒，刷新不重复。查看宿舍群和辅导员通知。在「第一次想家」选择给家里打电话，确认只响一小段拨号音。
4. 在测试副本模拟单曲缺失，观察同名 M4A 尝试与控制台警告，确认仍能等待、移动和读档。
5. 运行下列脚本。浏览器测试使用 Playwright 及 Chromium，可用 P0_BROWSER 指向 Edge。设置 FFMPEG 还可验证真实 AAC/M4A 回退文件。触摸与后台通过桌面浏览器模拟，未进行实体手机测试。

```powershell
node tests/p3-audio-browser.cjs
node tests/p2-acceptance.cjs
node tests/p2-acceptance-browser.cjs
node tests/p2-share-browser.cjs
node tests/p1-acceptance.cjs
```
