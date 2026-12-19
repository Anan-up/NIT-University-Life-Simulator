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

   await p.goto(start);
   await click('#btn-phone');await click('#audio-open');await click('#audio-close');await click('#phone-close');
   await p.evaluate(()=>{
     const a=NLGG.systems.audio;
     a.fadeTo('campus',200);a.fadeTo('library',200);
     a.setAmbience(false,'canteen',false);a.setAmbience(false,'library',false);
   });
   await heard('ambient_library_loop');await heard('杯中明月');
   await p.waitForTimeout(930);
   assert.deepEqual(await p.evaluate(()=>[...NLGG.systems.audio.voices].filter(v=>v.loop).map(v=>v.spec.title).sort()),
     ['ambient_library_loop','杯中明月']);
   console.log('PASS 同帧切换已加载、加载中的 BGM 与环境音，淡出后只留目标曲目和地点');
   await p.goto(start);await click('[data-mode=bus]');
   await p.selectOption('#sel-goto','nw_teach1');await click('#btn-goto');
   await heard('bus_start');await p.waitForTimeout(500);
   await p.evaluate(()=>heard.length=0);
   await click('#go-class');
   for(const name of ['bus_door_close','bus_start','class_bell_start','class_bell_end'])await heard(name);
   const ride=await p.evaluate(()=>[NLGG.game.engine.state().lastMove.mode,heard]);
   assert.equal(ride[0],'bus');
   assert(ride[1].indexOf('bus_start.mp3')>ride[1].indexOf('bus_door_close.mp3'));
   assert(ride[1].indexOf('class_bell_end.mp3')>ride[1].indexOf('class_bell_start.mp3'));
   console.log('PASS 减少动态效果下跨区一键上课，校车关门、启动和早八上下课铃');

   await p.goto(start);
   const go=async id=>{await p.selectOption('#sel-goto',id);await click('#btn-goto')};
   for(const [mode,target,cue,place] of [['bike','se_canteen2','bike_bell','canteen'],['ebike','se_stadium','ebike_beep','playground']]){
     await click('[data-mode='+mode+']');await click('[data-buy='+mode+']');
     await click('[data-mode='+mode+']');await go(target);
     await heard(cue);await heard('ambient_'+place+'_loop');
     assert.equal(await p.evaluate(()=>NLGG.game.engine.state().lastMove.mode),mode);
   }
   await click('[data-mode=walk]');await go('se_lib');await heard('ambient_library_loop');
   await p.evaluate(()=>{
     const G=NLGG.game,E=G.engine,s=E.state();
     s.timeIndex=2;s.slotMinutes=222;E.init(s);E.setAutoEvents(false);
     s.mobility.weather.rain=true;G.ui.refresh();
   });
   await heard('ambient_rain_loop');
   assert(await p.evaluate(()=>{
     const a=NLGG.systems.audio;
     return a.rain.mix===.24&&a.room.mix===.62*.78&&a.night&&a.room.spec===a.cfg.ambient.library;
   }));
   await click('[data-mode=bus]');await go('nw_teach1');
   await heard('dorm_curfew');
   assert.equal(await p.evaluate(()=>NLGG.game.engine.state().lastMove.mode),'walk');
   await click('#btn-back-dorm');await click('#btn-wait');await heard('dorm_lights_out');
   assert.equal(await p.evaluate(()=>heard.filter(n=>n==='dorm_curfew.mp3').length),1);
   console.log('PASS 实际购车、移动、三种地点、雨夜混音、校车停运回退、门禁去重与宿舍熄灯');
   await p.goto(start);
   await p.evaluate(()=>{
     const G=NLGG.game,E=G.engine,S=NLGG.systems,s=E.state();
     const t=Array.from({length:S.time.total()},(_,i)=>S.time.peek(i-s.timeIndex))
       .find(t=>t?.termIndex===3&&t.weekIndex===2&&t.slot==='morning');
     s.timeIndex=t.index;s.nodeId='se_stadium';
     for(const id of NLGG.data.timeline.terms[2].keyEventIds)s.firedEvents[id]={count:1,lastSlot:t.index-32};
     E.init(s);E.setAutoEvents(false);
     for(let n=0;n<256;n++){
       s.seed='fitness-'+n;
       if(S.event.trigger(s,E.context())?.event.id==='ev_g2_fitness_test')break;
     }
     G.ui.refresh();
   });
   await click('#btn-wait');await heard('pe_whistle');
   assert.equal(await p.evaluate(()=>NLGG.game.engine.state().pendingEvent?.eventId),'ev_g2_fitness_test');
   console.log('PASS 大二体测通过真实事件判定后播放哨声');
   await p.goto(start+'&challenge=runner');
   for(const width of [1366,390,320]){
     await p.setViewportSize({width,height:870});
     await p.locator('#map').evaluate(el=>el.scrollIntoView({block:'center'}));
     const hit=await p.evaluate(()=>{
       const M=NLGG.systems.map,cnv=document.querySelector('#map'),box=cnv.getBoundingClientRect();
       const scan=()=>M.getNodes().filter(n=>{
         const [ax,ay]=M.campus().hotspotOf(n.id).anchor;
         const x=box.left+ax*box.width/2048,y=box.top+ay*box.height/1346;
         return document.elementFromPoint(x,y)!==cnv||M.hitTest(x,y)!==n.id;
       }).map(n=>n.id);
       const output=[scan()];
       for(let i=0;i<2;i++){document.querySelectorAll('[data-layer]').forEach(b=>b.click());output.push(scan())}
       return output;
     });
     assert.deepEqual(hit,[[],[],[]],'节点遮挡 '+width+' '+JSON.stringify(hit));
   }
   console.log('PASS 三种视口六图层开关，81 个中心坐标命中及页面遮挡检测');
   const reads=await p.evaluate(()=>{
     const N=NLGG,S=N.systems,G=N.game,E=G.engine,s=E.state(),all=S.map.getNodes(),ui=G.campusUI;
     let cycles=0,slots=0;
     const equal=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
     E.setAutoEvents(true);
     while(!s.ended){
       const ctx=E.context(),run=S.phone.runStatus(s),before=JSON.stringify(s);
       ui.sync(s,run);
       if(before!==JSON.stringify(s))throw Error('标记写档');
       const get=k=>ui.markers.filter(m=>m.kind===k).map(m=>m.nodeId);
       if(!equal(get('run'),run.rules.points)||run.rules.points.length!==1||get('course')[0]!==ctx.scheduledClass?.nodeId||
          !equal(get('home').sort(),[...new Set([s.dorm,s.spawnNode])].sort())||
          !equal(get('bus'),['link_nw_se','link_se_e']))throw Error('图层偏差 '+s.timeIndex);
       const events=get('event');
       for(const {id:nodeId} of all){
         const c={...ctx,nodeId,dayIndex:s.dayIndex,lateCount:s.dayStats?.lates||0,futureSlotsInWeek:15-s.timeIndex%16,isWeekEnd:s.slotKey==='weekend'};
         const hit=S.event.trigger({...s,nodeId},c);
         const valid=hit&&!hit.forced&&(!hit.event.locationIds?.includes('@campus')||nodeId===s.nodeId);
         if(!!valid!==events.includes(nodeId))throw Error('事件点 '+nodeId+' '+s.timeIndex);
         const names=S.npc.presentAt(s,c).map(it=>it.npc.name).sort();
         const drawn=ui.markers.find(m=>m.kind==='npc'&&m.nodeId===nodeId)?.labels||[];
         if(!equal(names,[...drawn].sort()))throw Error('人物 '+nodeId+' '+s.timeIndex);
         cycles++;
       }
       if(!E.wait().ok)throw Error('无法推进');slots++;
     }
     return [slots,cycles];
   });
   assert.deepEqual(reads,[448,36288]);
   assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
   console.log('PASS 定点挑战 448 格 × 81 节点，对照事件与人物出场判定，校验课表、宿舍、校车及跑点');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
