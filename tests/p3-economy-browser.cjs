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
   const openCard=async()=>{await click('#btn-phone');await click('[data-open-app="card"]')};
   await p.goto(start);
   await click('[data-talk=npc_roommate]');
   await click('#btn-npcs');
   assert.equal(await p.locator('.s4-roster .bond-task').count(),5);
   assert((await p.innerText('.s4-roster')).includes('寝室大扫除'));
   await click('#s3-modal-body [data-close]');
   await openCard();
   await click('[data-act=campus-buy][data-id=notes]');
   await click('[data-act=campus-buy][data-id=exam]');
   assert.equal(await p.innerText('.ph-bank-num'),'¥1422');
   await click('[data-act=bill-filter][data-id=out]');
   assert.equal(await p.locator('.ph-card-log li').count(),2);
   await p.waitForTimeout(320);
   await p.reload();
   assert(await p.evaluate(()=>{const s=NLGG.game.engine.state();return s.economy.lines.npc_roommate.done.length===1&&s.attrs.money===1422}));
   await openCard();
   assert.equal(await p.locator('[data-act=campus-buy]:disabled').count(),2);
   for(const width of [1366,390,320]){
     await p.setViewportSize({width,height:800});
     assert(await p.evaluate(()=>[document.documentElement,document.querySelector('#phone-screen .ph-scroll')].every(e=>e.scrollWidth<=e.clientWidth+1)),'校园卡溢出 '+width);
   }
   console.log('PASS 人物志、宿舍聊天、校园卡办理与明细过滤、自动读档、手机及桌面宽度');
   await p.setViewportSize({width:1366,height:870});
   for(const [id,names,group] of [
     ['ev_g4_photo',['camera_shutter','graduation_cheer'],'class'],
     ['ev_g4_farewell',['farewell_dinner_ambience'],'dorm']
   ]){
     await p.goto(start);
     await p.evaluate(id=>{
       const N=NLGG,E=N.game.engine,S=N.systems,s=E.state(),ev=S.event.get(id);
       const t=Array.from({length:S.time.total()},(_,i)=>S.time.peek(i-s.timeIndex)).find(t=>
         t?.termIndex===8&&t.weekIndex===ev.weekRange[0]&&t.slot===ev.slots[0]);
       s.timeIndex=t.index;s.nodeId=ev.locationIds[0];s.flags=[...(ev.require?.flags||[])];
       for(const k of N.data.timeline.terms[7].keyEventIds)if(k!==id)s.firedEvents[k]={count:1,lastSlot:t.index-32};
       E.init(s);E.setAutoEvents(false);N.game.ui.refresh();
       if(S.event.trigger(s,E.context())?.event.id!==id)throw Error('未满足毕业事件前置 '+id);
     },id);
     await click('#btn-wait');
     for(const name of names)await heard(name);
     assert(await p.evaluate(([id,group])=>{
       const s=NLGG.game.engine.state();
       for(let i=0;i<8;i++)NLGG.game.ui.refresh();
       return s.pendingEvent?.eventId===id&&s.economy.cues[id]&&
         s.phone.msgs.filter(m=>m.eventId===id).length===1&&s.phone.groups[group].msgs.some(m=>m.eventId===id);
     },[id,group]));
     for(const name of names)assert.equal(await p.evaluate(n=>heard.filter(f=>f===n+'.mp3').length,name),1);
     if(id==='ev_g4_farewell')assert(await p.evaluate(()=>[...NLGG.systems.audio.voices].some(v=>v.group==='dinner'&&!v.el.loop&&v.channel==='ambient')));
     await p.reload();
     await click('[data-choice="0"]');
     await p.waitForTimeout(600);
     assert(await p.evaluate(([id,names])=>{
       const s=NLGG.game.engine.state();
       return !s.pendingEvent&&s.economy.cues[id]&&!names.some(n=>heard.includes(n+'.mp3'))&&
        s.phone.msgs.filter(m=>m.eventId===id).length===1;
     },[id,names]));
   }
   assert.deepEqual(warnings,[]);
   console.log('PASS 实际毕业照、散伙饭、班级群与宿舍群，3 个一次性音源，挂起读档与选择不重播');
   await p.goto(start);await click('#btn-phone');await click('#audio-open');await click('#audio-close');await click('#phone-close');
   await p.evaluate(()=>{
     const cfg=NLGG.data.audio;
     cfg.special.farewell.src='no-dinner.mp3';cfg.sfx.camera_shutter.src='no-camera.mp3';cfg.sfx.graduation_cheer.src='no-cheer.mp3';
     NLGG.audioUI.milestone('ev_g4_photo');NLGG.audioUI.milestone('ev_g4_farewell');
   });
   await p.waitForFunction(()=>['no-dinner','no-camera','no-cheer'].every(n=>NLGG.systems.audio.sources.get(n+'.mp3')===false));
   await click('#btn-wait');
   assert.equal(await p.evaluate(()=>NLGG.game.engine.state().timeIndex),1);
   assert.deepEqual(errors,[]);
   console.log('PASS 3 个特殊音源同时缺失仍可推进，无浏览器异常');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
