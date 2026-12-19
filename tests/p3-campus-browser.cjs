// 使用独立浏览器上下文，播放项目文件，不读取用户的浏览器记录。
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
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
   await p.goto(start);
   const pins=kind=>p.evaluate(k=>NLGG.game.campusUI.markers.filter(m=>m.kind===k).map(m=>m.nodeId),kind);
   assert.deepEqual(await pins('home'),['d17']);
   assert.deepEqual(await pins('course'),['se_teach14']);
   assert.deepEqual(await pins('bus'),['link_nw_se','link_se_e']);
   assert.deepEqual(await pins('run'),['nw_field','se_stadium','e_field']);
   assert((await pins('npc')).includes('se_lib'));
   assert((await pins('event')).includes('nw_field'));
   assert(await p.evaluate(()=>{
     const {systems:S,game:G}=NLGG,s=G.engine.state(),before=JSON.stringify(s);
     for(let i=0;i<30;i++)G.campusUI.sync(s,S.phone.runStatus(s));
     return JSON.stringify(s)===before&&G.campusUI.markers.every(m=>S.map.campus().hotspotOf(m.nodeId));
   }));
   await click('[data-layer=course]');
   assert.equal(await p.getAttribute('[data-layer=course]','aria-pressed'),'false');
   await click('[data-layer=course]');
   for(const width of [1366,390,360,320]){
     await p.setViewportSize({width,height:800});
     await p.locator('#map').scrollIntoViewIfNeeded();
     assert(await p.evaluate(()=>{
       const m=document.querySelector('#map'),box=m.getBoundingClientRect();
       return document.documentElement.scrollWidth<=innerWidth+1&&
         document.querySelector('#campus-key').getBoundingClientRect().bottom<=box.top&&
         document.elementFromPoint(box.left+box.width*.62,box.top+box.height*.75)===m;
     }),'地图被挡 '+width);
   }
   const rect=await p.locator('#map').boundingBox();
   await p.mouse.click(rect.x+1265/2048*rect.width,rect.y+1012/1346*rect.height);
   await heard('ambient_library_loop');
   assert.equal(await p.evaluate(()=>NLGG.game.engine.state().nodeId),'se_lib');
   await p.setViewportSize({width:1366,height:870});
   await p.evaluate(()=>{
     const s=NLGG.game.engine.state();
     NLGG.audioUI.sync({...s,mobility:{weather:{rain:true}}});
   });
   await heard('ambient_rain_loop');
   await p.waitForFunction(()=>{const a=NLGG.systems.audio;return [a.rain,a.room,a.current].every(v=>v?.el.loop&&!v.el.paused&&v.el.volume>0)});
   await click('#btn-phone');await click('#audio-open');
   assert.equal(await p.innerText('#ambient-now'),'雨声 · 图书馆');
   await click('#ambient-switch');
   assert(await p.evaluate(()=>{const a=NLGG.systems.audio;return !a.room&&!a.rain&&!a.current.el.paused&&!JSON.parse(localStorage.nlgg_audio_v1).ambient}));
   await click('#ambient-switch');await click('#audio-close');await click('#phone-close');
   const scene=id=>p.evaluate(nodeId=>NLGG.audioUI.sync({...NLGG.game.engine.state(),nodeId}),id);
   await scene('se_stadium');await heard('ambient_playground_loop');
   await scene('se_canteen2');await heard('ambient_canteen_loop');
   assert(await p.evaluate(()=>{
     const a=NLGG.systems.audio;
     for(let i=0;i<100;i++){
       a.setAmbience(true,i%2?'library':'canteen',i%3===0);
       a.playSFX(i%2?'ui_click':'ui_confirm');
       a.playSFX(i%2?'bike_bell':'ebike_beep');
       if([...a.voices].filter(v=>v.loop&&v.channel==='ambient').length>3)return false;
     }
     return ['ui','campus'].every(k=>[...a.voices].filter(v=>v.group===k).length===1);
   }));
   console.log('PASS 六层标记、预览不写档、四种宽度、图书馆点击、四条环境音、独立开关和连续切换');
   await p.goto(start);
   await click('#go-class');
   await heard('class_bell_start');await heard('class_bell_end');
   assert.deepEqual(await p.evaluate(()=>heard.filter(n=>n.startsWith('class_'))),['class_bell_start.mp3','class_bell_end.mp3']);
   await p.goto(start);
   const go=async id=>{await p.selectOption('#sel-goto',id);await click('#btn-goto')};
   await click('[data-mode=bus]');await go('se_lib');
   await heard('ambient_library_loop');
   assert(!await p.evaluate(()=>heard.some(n=>n.startsWith('bus_'))));
   await go('nw_teach1');
   await heard('bus_door_close');await heard('bus_start');
   assert.deepEqual(await p.evaluate(()=>NLGG.game.campusUI.commute),['nw_teach1','link_nw_se','se_teach14']);
   for(const [mode,name] of [['bike','bike_bell'],['ebike','ebike_beep']]){
     await p.evaluate(mode=>NLGG.audioUI.depart(NLGG.game.engine.state(),{mode}),mode);
     await heard(name);
   }
   await p.evaluate(()=>{
     const ui=NLGG.audioUI,s=window.fixture=structuredClone(NLGG.game.engine.state());
     Object.assign(s,{slotKey:'evening',slotMinutes:224,timeIndex:2});
     ui.sync(s);ui.depart(s,{mode:'walk',to:s.dorm});
   });
   await heard('dorm_curfew');
   await p.evaluate(()=>{
     const s=window.fixture;
     s.nodeId=s.dorm;NLGG.audioUI.sync(s);
     s.timeIndex++;s.slotKey='morning';NLGG.audioUI.sync(s);
   });
   await heard('dorm_lights_out');
   await p.evaluate(()=>{
     window.fixture.pendingEvent={eventId:'ev_g2_fitness_test'};
     for(let i=0;i<8;i++)NLGG.audioUI.sync(window.fixture);
   });
   await heard('pe_whistle');
   assert.equal(await p.evaluate(()=>heard.filter(n=>n==='pe_whistle.mp3').length),1);
   assert.deepEqual(warnings,[]);
   console.log('PASS 早八上下课、同校区步行、跨校区校车、车铃、门禁、熄灯、体测提示去重');
   await p.waitForTimeout(420); // 校车启动音的同名冷却
   await p.evaluate(()=>{
     const a=NLGG.systems.audio;
     a.cfg.ambient.library.src='missing-library.mp3';a.cfg.sfx.bus_start.src='missing-start.mp3';
     a.setAmbience(true,'library',false);a.playSFX('bus_start');
   });
   await p.waitForFunction(()=>['missing-library.mp3','missing-start.mp3'].every(n=>NLGG.systems.audio.sources.get(n)===false));
   await p.waitForFunction(()=>NLGG.systems.audio.rain?.started);
   assert.deepEqual(errors,[]);
   console.log('PASS 环境和短音效 MP3/M4A 同时缺失，雨层继续，无未捕获错误');
   // 独立无头浏览器临时上下文，清空测试数据以再次触发首次成就。
   await p.evaluate(()=>localStorage.clear());
   await p.emulateMedia({reducedMotion:'no-preference'});
   await p.goto(start);
   await p.evaluate(()=>{
     const play=Element.prototype.animate;
     window.pulses=[];
     Element.prototype.animate=function(...args){
       pulses.push(this.id||this.parentElement.id);
       return play.apply(this,args);
     };
   });
   await click('#go-class');
   await p.waitForFunction(()=>['phone-badge','collection-toast','s3-slot','s3-clock'].every(id=>pulses.includes(id)));
   const settlements=await p.evaluate(()=>{
     const G=NLGG.game,E=G.engine,s=E.state();
     E.setAutoEvents(true);
     while(s.timeIndex<64){
       if(!E.wait().ok)throw Error('无法推进');
       G.mobilityUI.render(s);
     }
     return [s.termIndex,pulses.filter(id=>id==='s3-settle').length];
   });
   assert.deepEqual(settlements,[2,4]);
   assert.deepEqual(errors,[]);
   console.log('PASS 时钟、时间槽、手机未读、成就、前三次周结和首次学期结算动画');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
