// 使用独立浏览器上下文，播放项目文件，不读取用户的浏览器记录。
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..');
const url=pathToFileURL(path.join(root,'index.html')).href;
const start=url+'?college=cs&major=m_cs&seed=2026';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined,
   args:['--autoplay-policy=user-gesture-required']});
 try{
   const p=await browser.newPage({viewport:{width:1366,height:870},reducedMotion:'reduce'});
   p.setDefaultTimeout(6000);
   const errors=[],warnings=[],click=q=>p.locator(q).first().click();
   p.on('pageerror',e=>errors.push(String(e)));
   p.on('console',m=>{if(m.text().includes('[音频]'))warnings.push(m.text())});
   await p.addInitScript(()=>{
     window.heard=[];
     // HTMLAudioElement 不挂入 DOM，记录实际 playing 事件。
     const AudioBase=window.Audio;
     window.Audio=class extends AudioBase{
       constructor(...args){
         super(...args);
         this.addEventListener('playing',()=>heard.push(decodeURIComponent(this.src).split('/').pop()));
       }
     };
   });
   const heard=name=>p.waitForFunction(n=>window.heard.includes(n+'.mp3'),name);
   const playing=name=>p.waitForFunction(n=>{
     const a=NLGG.systems.audio;return a.title===n&&a.current.started&&!a.current.el.paused&&a.current.el.currentTime>.03;
   },name);
   const noOverflow=()=>p.evaluate(()=>[document.documentElement,document.querySelector('#audio-settings')]
     .every(e=>e.scrollWidth<=e.clientWidth+1));
   await p.goto(start);
   assert(await p.evaluate(()=>!NLGG.systems.audio.unlocked&&!NLGG.systems.audio.voices.size));
   await click('#btn-phone');await click('#audio-open');await playing('The Happy Troll');await heard('ui_click');
   assert.equal(await p.innerText('#audio-song'),'The Happy Troll');
   assert.equal(await p.locator('[data-volume]').count(),5);
   for(const width of [1366,390,360,320]){
     await p.setViewportSize({width,height:width===1366?870:645});
     assert(await noOverflow(),'overflow '+width);
     assert(await p.evaluate(()=>document.querySelector('#audio-settings').getBoundingClientRect().bottom<=innerHeight));
   }
   const durations=await p.evaluate(async()=>{
     const cfg=NLGG.data.audio;
     const entries=[cfg.sfx.ui_click,cfg.sfx.ui_confirm,cfg.sfx.ui_error,cfg.sfx.achievement_unlock,cfg.phone.soft];
     return Promise.all(entries.map(spec=>new Promise((resolve,reject)=>{
       const el=new Audio();el.onloadedmetadata=()=>resolve(el.duration);
       el.onerror=()=>reject(Error(spec.src));el.src=spec.src;
     })));
   });
   [[.1,.2],[.3,.6],[.3,.5],[1,2],[.4,.8]].forEach(([lo,hi],i)=>assert(durations[i]>=lo&&durations[i]<=hi));
   const settings=await p.evaluate(()=>{
     const state=NLGG.game.engine.state(),before=JSON.stringify(state);
     for(const [key,v] of Object.entries({master:61,bgm:43,ambient:21,sfx:55,phone:32})){
       const el=document.getElementById('vol-'+key);el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));
     }
     if(before!==JSON.stringify(state))throw Error('设置写入玩家数据');
     return JSON.parse(localStorage.getItem('nlgg_audio_v1'));
   });
   assert.deepEqual(settings,{master:.61,bgm:.43,ambient:.21,sfx:.55,phone:.32,muted:false});
   await click('#audio-mute');
   assert(await p.evaluate(()=>[...NLGG.systems.audio.voices].every(v=>v.el.paused)));
   await p.reload();await click('#btn-phone');await click('#audio-open');
   assert.deepEqual(await p.evaluate(()=>NLGG.systems.audio.settings),{...settings,muted:true});
   assert.deepEqual(await p.evaluate(()=>window.heard),[]);
   await click('#audio-mute');await playing('The Happy Troll');
   await click('#audio-close');await click('#phone-close');await p.setViewportSize({width:1366,height:870});
   console.log('PASS 首次点击解锁、5 个新音效时长、4 种宽度、独立音量和静音刷新');
   await click('#go-class');await heard('achievement_unlock');await heard('手机消息与应用提示音');
   await p.reload();await click('#btn-phone');await click('#audio-open');await playing('The Happy Troll');
   assert(!await p.evaluate(()=>heard.includes('achievement_unlock.mp3')||heard.includes('手机消息与应用提示音.mp3')));
   await click('#audio-close');await click('#phone-close');
   const push=msg=>p.evaluate(m=>NLGG.systems.phone.push(NLGG.game.engine.state(),m),msg);
   await push({app:'wechat',group:'dorm',title:'宿舍群'});await heard('phone_msg_soft');
   await push({app:'wechat',group:'counselor',title:'重要提醒'});await heard('手机来电铃声');
   await p.evaluate(()=>NLGG.audioUI.feedback('err'));await heard('ui_error');
   await p.evaluate(()=>NLGG.audioUI.feedback('ok'));await heard('ui_confirm');
   await p.goto(start);
   await p.evaluate(()=>{
     const E=NLGG.game.engine,s=E.state();
     while(s.pendingEvent?.eventId!=='ev_g1_homesick'&&s.timeIndex<120){
       const step=s.pendingEvent?E.resolveEvent():E.wait();
       if(!step.ok)throw Error('推进失败');
     }
     if(s.pendingEvent?.eventId!=='ev_g1_homesick')throw Error('想家事件未出现');
     NLGG.game.ui.autosave();
   });
   await p.reload();await click('[data-choice="0"]');await heard('手机打电话铃声嘟嘟嘟');
   console.log('PASS 上课首次解锁、刷新不重响、通知、群消息、辅导员、确认、错误、想家事件拨号');
   await p.goto(start);await click('#btn-phone');await click('#audio-open');await playing('The Happy Troll');await click('#audio-close');await click('#phone-close');
   await p.evaluate(()=>{NLGG.data.audio.holdMs=180;NLGG.data.audio.fadeMs=260});
   await p.selectOption('#sel-goto','se_lib');await click('#btn-goto');await playing('杯中明月');
   await p.waitForFunction(()=>[...NLGG.systems.audio.voices].filter(v=>v.channel==='bgm').length===1&&NLGG.systems.audio.current?.level===1);
   assert(await p.evaluate(()=>{const a=NLGG.systems.audio;return a.current.el.loop&&a.current.level===1}));
   const scene=async(params,hint)=>p.evaluate(([params,hint])=>{
     const s=NLGG.game.engine.state(),test={...s,...params,phone:s.phone};
     NLGG.audioUI.sync(test,hint);
   },[params,hint]);
   await scene({nodeId:'nw_teach1'},'social');await playing('皎洁的笑颜');
   await scene({nodeId:'se_gate',mobility:{weather:{rain:false}},timeIndex:1});await playing('竹林溪涧');
   await scene({nodeId:'se_gate',mobility:{weather:{rain:true}}});await playing('若我不曾见过太阳');await heard('ambient_rain_loop');
   await p.waitForFunction(()=>NLGG.systems.audio.rain?.level===1);
   assert(await p.evaluate(()=>{const a=NLGG.systems.audio;return a.rain.el.loop&&Math.abs(a.rain.el.volume-.61*.21)<.001}));
   await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
   assert(await p.evaluate(()=>[...NLGG.systems.audio.voices].every(v=>v.el.paused)));
   await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
   await playing('若我不曾见过太阳');
   await scene({slotKey:'evening',nodeId:'d17',mobility:{weather:{rain:false}}});await playing('屋顶上的东南山');
   await p.evaluate(()=>{const a=NLGG.systems.audio;a.cfg.holdMs=1300;a.playBGM('rain');a.playBGM('campus');a.playBGM('dorm')});
   await p.waitForTimeout(1400);
   assert.equal(await p.evaluate(()=>NLGG.systems.audio.title),'屋顶上的东南山');
   await p.evaluate(()=>NLGG.systems.audio.stopBGM(50));
   await p.waitForFunction(()=>NLGG.systems.audio.voices.size===0);
   console.log('PASS 真实地图到馆、六首 BGM、循环、淡入淡出、雨声、模拟后台恢复、取消过期切歌');
   assert.deepEqual(warnings,[]);
   await p.evaluate(()=>{
     const a=NLGG.systems.audio;
     a.cfg.tracks.menu.src='assets/audio/bgm/__test_missing__.mp3';
     a.fadeTo('menu',0);
   });
   await p.waitForFunction(()=>NLGG.systems.audio.state==='音频暂不可用');
   assert.equal(warnings.length,1);
   await click('#btn-wait');
   assert.equal(await p.evaluate(()=>NLGG.game.engine.state().timeIndex),1);
   if(process.env.FFMPEG){
     const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'nlg-aac-'));
     const dest=path.join(dir,'fallback.m4a');
     require('node:child_process').execFileSync(process.env.FFMPEG,['-loglevel','error','-i',path.join(root,'assets/audio/sfx/ui_confirm.mp3'),'-c:a','aac',dest]);
     await p.evaluate(src=>{const a=NLGG.systems.audio;a.cfg.sfx.ui_click.src=src;a.playSFX('ui_click')},pathToFileURL(path.join(dir,'fallback.mp3')).href);
     await p.waitForFunction(()=>heard.includes('fallback.m4a'));
     await p.waitForFunction(()=>![...NLGG.systems.audio.voices].some(v=>v.src?.endsWith('fallback.m4a')));
     fs.unlinkSync(dest);fs.rmdirSync(dir);
     console.log('PASS MP3 缺失后实际播放 AAC/M4A');
   }
   await p.goto(pathToFileURL(path.join(root,'assign.html')).href);
   await click('#audio-open');await playing('The Happy Troll');
   await p.setViewportSize({width:320,height:670});assert(await noOverflow());
   const touch=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:800}});
   await touch.goto(start);
   await touch.tap('#btn-phone');await touch.tap('#audio-open');
   await touch.waitForFunction(()=>NLGG.systems.audio.current?.el.currentTime>0,null,{timeout:5000});
   await touch.close();
   assert.deepEqual(errors,[]);
   console.log('PASS 两种格式均缺失仍可推进，报到页播放、模拟手机触摸解锁，无未捕获异常');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
