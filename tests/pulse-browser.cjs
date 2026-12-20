const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href+'?college=cs&major=m_cs&seed=2026';
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 try{
  for(const width of [1440,360,320]){
   const mobile=width<500,errors=[];
   const p=await b.newPage({viewport:{width,height:mobile?690:900},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
   const go=q=>mobile?p.locator(q).first().tap():p.locator(q).first().click();
   const shot=async(key,q)=>{if(process.env.PULSE_SHOTS)await p.locator(q).screenshot({path:path.join(process.env.PULSE_SHOTS,key+width+'.png')});};
   p.setDefaultTimeout(5000);
   p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
   await p.goto(url);
   await p.waitForSelector('#plan-start');
   const layout=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight]);
   assert(layout[0]<=width+1);assert(mobile?layout[1]>690:layout[1]<=901);
   await go('#btn-phone');await go('.pulse-link');
   assert.equal(await p.locator('.pulse-goal').count(),3);
   await shot('flags','#phone-panel');
   await go('#phone-close');
   const data=await p.evaluate(()=>{
     const N=NLGG,E=N.game.engine,s=E.state(),x=[];
     const ctx=document.querySelector('#map').getContext('2d'),draw=ctx.fillText.bind(ctx);
     ctx.fillText=(t,...args)=>{x.push(t);draw(t,...args)};
     for(let k=0;k<3;k++){
       if(!E.wait().ok)throw Error('wait');
       if(s.pendingEvent)E.resolveEvent();
     }
     N.game.ui.refresh();
     return [s.timeIndex,s.pulse.invites[0],s.npcFavor.npc_roommate,N.systems.audio.scene,x.filter(t=>t.includes('闹钟合伙人'))];
   });
   assert.equal(data[1].id,'npc_roommate');assert(data[1].here);
   if(!mobile)assert(data[4].length>0,'bubble not drawn');
   assert.equal(await p.locator('.pulse-float').evaluate(e=>getComputedStyle(e).pointerEvents),'none');
   await shot('map','.canvas-wrap');
   await go('#btn-phone');await go('.pulse-link');
   await shot('mail','#phone-panel');
   await go('[data-act=pulse-reply]');
   await p.waitForSelector('.pulse-mail strong');
   const after=await p.evaluate(()=>{
      const s=NLGG.game.engine.state();
      return [s.timeIndex,s.npcFavor.npc_roommate,s.pulse.invites[0].answer,NLGG.systems.audio.scene];
   });
   assert.deepEqual(after,[data[0],data[2]+4,0,'social']);
   await go('[data-tab=daily]');await p.waitForSelector('.pulse-paper');
   await go('[data-back]');await go('[data-open-app=wall]');await p.waitForSelector('.pulse-post');
   await go('#phone-close');await p.reload();await p.waitForSelector('#plan-start');
   assert.equal(await p.evaluate(()=>NLGG.game.engine.state().pulse.invites[0].answer),0);
   await p.evaluate(()=>{
     const E=NLGG.game.engine;
     while(!E.state().ended){
       if(E.pendingEvent())E.resolveEvent();
       else if(!E.wait().ok)throw Error('wait');
     }
     NLGG.game.ui.refresh();
   });
   await go('#btn-phone');await go('.pulse-link');
   assert.equal(await p.locator('.pulse-paper').count(),28);
   await shot('weekly','#phone-panel');
   await go('[data-tab=flags]');
   assert.equal(await p.locator('.pulse-goal').count(),24);
   assert(await p.locator('.pulse-scroll').evaluate(e=>{
    e.scrollTop=800;return e.scrollTop>0&&e.scrollWidth<=e.clientWidth+1;
   }));
   assert.deepEqual(errors,[]);
   console.log('PASS campus feed',width,layout,data[4]);
   await p.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
