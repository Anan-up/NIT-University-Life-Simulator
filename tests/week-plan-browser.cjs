// 真实页面与引擎。隔离存档，仅在五种倾向遍历时缩短两格之间的 UI 等待。
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href+'?college=cs&major=m_cs&seed=2026';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 const errors=[];
 async function fresh(width=1440,height=900){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   page.on('pageerror',e=>errors.push(e.message));
   page.setDefaultTimeout(4500);
   await page.goto(url);
   await page.waitForSelector('#plan-start');
   return page;
 }
 try{
   const p=await fresh();
   const click=q=>p.click(q), state=()=>p.evaluate(()=>NLGG.game.engine.state());
   const stopped=()=>p.waitForSelector('#week-plan:not(.running)');
   const initial=await state();
   assert.equal(await p.locator('#s3-acts > .is-ok').count(),3);
   assert.equal(await p.locator('#s3-acts .is-no:visible').count(),0);
   await click('.plan-more > summary');
   assert(await p.locator('#s3-acts .is-no:visible').count()>0);
   await click('.plan-more > summary');
   await click('#plan-fast');
   assert.equal((await state()).timeIndex,0);
   await click('#plan-start');
   await click('#plan-start');
   await p.waitForTimeout(650);
   const one=await state();
   assert.equal(one.timeIndex,1);
   assert.equal(one.nodeId,'se_teach14');
   assert.equal(one.weekStats.classes,1);
   assert(one.phone.msgs.find(m=>m.kind==='digest' && m.read && m.text===one.log[0].text));
   assert(await p.isVisible('#plan-float'));
   await click('#plan-start');
   await click('#btn-phone');
   await p.waitForTimeout(650);
   assert.equal((await state()).timeIndex,2);
   assert(await p.evaluate(()=>NLGG.game.engine.isPaused()));
   await click('#phone-close');
   await click('#plan-fast');
   await stopped();
   const gap=await state();
   assert.equal(gap.timeIndex,4);
   assert.equal(gap.weekStats.classes,2);
   assert.equal(gap.log.filter(i=>i.kind==='wait').length,2);
   await click('#plan-start');
   await p.waitForSelector('[data-choice]');
   const pending=await state();
   assert(pending.pendingEvent);
   await p.reload();
   await p.waitForSelector('[data-choice]');
   await p.waitForTimeout(650);
   const loaded=await state();
   assert.equal(loaded.timeIndex,pending.timeIndex);
   assert.equal(loaded.pendingEvent.eventId,pending.pendingEvent.eventId);
   assert.deepEqual(loaded.attrs,pending.attrs);
   assert.deepEqual(loaded.phone.msgs[0].text,pending.phone.msgs[0].text);
   assert.deepEqual(Object.keys(loaded).sort(),Object.keys(initial).sort());
   assert(!await p.isVisible('#week-plan.running'));
   await p.locator('[data-choice]:enabled:visible').first().click();
   assert(!await p.isVisible('#plan-resume'));
   await click('#s3-modal [data-close]');
   for(const [key,n] of [['energy',10],['mood',12],['money',14]]){
     const previous=await p.evaluate(([k,v])=>{const a=NLGG.game.engine.state().attrs,x=a[k];a[k]=v;return x;},[key,n]);
     await click('#plan-start');
     assert.equal((await state()).timeIndex,loaded.timeIndex);
     await p.evaluate(([k,v])=>NLGG.game.engine.state().attrs[k]=v,[key,previous]);
   }
   await p.close();
   console.log('PASS 课程阻拦、快进、手动暂停、手机打断、事件存读档、三类风险');
   const manual=await fresh(390,844);
   assert(await manual.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight>innerHeight));
   await manual.click('#s3-acts [data-act="act_class"]');
   await manual.waitForFunction(()=>NLGG.game.engine.state().timeIndex===1);
   assert(await manual.evaluate(()=>{
     const s=NLGG.game.engine.state();
     return s.weekStats.classes===1 && s.phone.msgs.some(m=>m.kind==='digest' && s.log.some(l=>l.text===m.text));
   }));
   await manual.click('#btn-wait');
   assert.equal(await manual.evaluate(()=>NLGG.game.engine.state().timeIndex),2);
   await manual.close();
   console.log('PASS 小屏滚动、推荐通勤、手动逐格、动态同步');
   for(const [goal,expect] of Object.entries({study:/library|dorm_study|online_course/,social:/club|ball|room_game/,sport:/_run|ball/,work:/parttime/,rest:/sleep|nap|drama/})){
     const page=await fresh(1366,768);
     await page.evaluate(()=>{
       const timer=window.setTimeout;
       window.setTimeout=(fn,ms,...args)=>timer(fn,[540,260].includes(ms)?40:ms,...args);
     });
     await page.click('[data-goal='+goal+']');
     await page.click('#plan-start');
     const seen=[];
     let batches=0;
     for(let i=0;i<16;i++){
       await page.waitForSelector('#week-plan:not(.running)');
       const snapshot=await page.evaluate(()=>{
         const s=NLGG.game.engine.state();
         return [s.timeIndex,s.pendingEvent?.eventId,document.querySelector('#plan-status').textContent];
       });
       batches++;
       const [pos,id]=snapshot;
       if(id){
         seen.push(id);
         await page.waitForTimeout(100);
         assert.equal(await page.evaluate(()=>NLGG.game.engine.state().timeIndex),pos);
         await page.locator('[data-choice]:visible:enabled').first().click();
         if(pos<16){assert(await page.isVisible('#plan-resume'),goal+' '+snapshot);await page.click('#plan-resume');continue;}
         assert(!await page.isVisible('#plan-resume'));
         await page.click('#s3-modal [data-close]');
       }
       assert.equal(pos,16,goal+' '+snapshot);
       break;
     }
     const result=await page.evaluate(()=>NLGG.game.engine.state());
     const acts=result.log.filter(l=>l.kind==='act').map(l=>l.activityId);
     assert.equal(result.weeksFinished,1);
     assert.equal(result.timeIndex,16);
     assert.equal(acts.filter(a=>a==='act_class').length,6);
     assert.equal(await page.getAttribute('[data-goal][aria-pressed=true]','data-goal'),goal);
     assert(acts.some(id=>expect.test(id)),goal+' '+acts);
     assert(seen.includes('ev_g1_military'));
     assert.equal(result.eventHistory.length,seen.length);
     assert.equal(result.phone.msgs.filter(m=>m.kind==='digest').length,batches);
     assert(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight && document.querySelector('#btn-wait').getBoundingClientRect().bottom<=innerHeight));
     console.log('PASS',goal,acts.length,'格',seen.join(','));
     await page.close();
   }
   const fork=await fresh();
   await fork.evaluate(()=>{
     const E=NLGG.game.engine,s=E.state();
     // 仅用引擎构建大三首个晚间的旧档，再从页面快进。
     E.setAutoEvents(true);
     while(s.termIndex<5 || s.slotKey!=='evening'){
       if(!E.wait().ok || s.timeIndex>300)throw Error('fixture');
     }
     E.setAutoEvents(false);
     if(s.nodeId!==s.dorm)E.moveTo(s.dorm);
     Object.assign(s.attrs,{energy:90,mood:85,money:1500});
     NLGG.game.ui.refresh();
   });
   await fork.click('#plan-fast');
   await fork.waitForSelector('[data-choice]');
   assert.deepEqual(await fork.evaluate(()=>{
     const s=NLGG.game.engine.state();
     return [s.pendingEvent?.eventId,s.plan,!!document.querySelector('#week-plan.running')];
   }),['ev_g3_branch',null,false]);
   await fork.click('[data-choice="1"]');
   assert.equal(await fork.evaluate(()=>NLGG.game.engine.state().plan),'job');
   await fork.close();
   const free=await fresh();
   await free.goto(url+'&challenge=frugal');
   await free.click('#plan-start');
   await free.waitForFunction(()=>NLGG.game.engine.state().timeIndex===3);
   await free.click('#plan-start');
   assert.deepEqual(await free.evaluate(()=>{
     const c=NLGG.game.engine.state().challenge;
     return [c.id,c.status,c.spent];
   }),['frugal','active',0]);
   await free.close();
   console.log('PASS 大三分流快进停顿、保留自主选择、不花生活费挑战');
   assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});