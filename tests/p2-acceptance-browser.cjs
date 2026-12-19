// 同一浏览器上下文内重开，跨真实刷新比较每个时段。有独立的临时存储。
const {chromium}=require('playwright');
const path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 try{
   const page=await browser.newPage({viewport:{width:360,height:780},reducedMotion:'reduce'});
   page.setDefaultTimeout(6000);
   const errors=[],click=q=>page.locator(q).first().click();
   page.on('pageerror',e=>errors.push(String(e)));
   const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
   const profile=url+'?college=cs&major=m_cs&gender=男&seed=NLG-2026-TEST&challenge=attendance';
   const snapshot=()=>page.evaluate(()=>{
     const N=NLGG,s=N.game.engine.state();
     return {seed:s.seed,challenge:s.challenge,loc:s.nodeId,dorm:s.dorm,weather:s.mobility,slot:s.timeIndex,
       schedule:s.academics,collection:s.collection,pending:s.pendingEvent,phone:s.phone,
       report:s.graduationReport,archive:N.systems.collection.archive()};
   });
   await page.goto(profile);await click('#btn-wait');
   const failed=await snapshot();
   assert.equal(failed.challenge.status,'failed');
   assert.equal(failed.phone.unread.byApp.collection,1);
   await page.reload();
   assert.deepEqual(await snapshot(),failed);
   await page.evaluate(()=>{const E=NLGG.game.engine;if(E.state().pendingEvent)E.resolveEvent();NLGG.game.ui.autosave()});
   await click('#btn-phone');
   const app='[data-open-app=collection]';
   assert.equal(await page.innerText(app+' .ph-dot'),'1');
   const before=(await snapshot()).phone;
   await click(app);await page.waitForSelector('.hall');
   const after=(await snapshot()).phone;
   assert.equal(after.unread.total,before.unread.total-1);
   assert.equal(after.unread.byApp.collection||0,0);
   await click('[data-jump=challenges]');
   assert((await page.innerText('#collection')).includes('挑战失败'));
   await click('#book-close');await page.reload();
   assert.deepEqual((await snapshot()).phone,after);
   await click('#btn-phone');assert.equal(await page.locator(app+' .ph-dot').count(),0);
   await click('#phone-close');
   console.log('PASS 手机图鉴角标、失败状态、仅读取图鉴通知、刷新后未读数一致');
   async function play(stops){
     await page.goto(profile);
     const trace=[];
     for(const end of stops){
       const slice=await page.evaluate(limit=>{
         const N=NLGG,E=N.game.engine,s=E.state(),S=N.systems,rows=[];
         while(s.timeIndex<limit&&!s.ended){
           if(s.pendingEvent){if(!E.resolveEvent().ok)throw Error('事件');continue}
           const course=E.context().scheduledClass;
           if(course&&s.nodeId!==course.nodeId&&!E.moveTo(course.nodeId).ok)throw Error('通勤');
           const row=[s.timeIndex,s.dorm,s.nodeId,course?.id,course?.nodeId,S.mobility.weather(s).rain,S.phone.runStatus(s).rules.dailyPoint];
           let res;
           if(course)res=E.act('act_class');
           else if(s.slotKey==='evening'){
             if(s.nodeId!==s.dorm&&!E.moveTo(s.dorm).ok)throw Error('回寝');
             res=E.act('act_early_sleep');
           }
           if(!course&&!res?.ok)res=E.wait();
           if(!res.ok)throw Error('行动失败 '+res.reasons);
           rows.push([...row,res.late?.roll,res.late?.late,s.pendingEvent?.eventId]);
         }
         if(limit===448&&s.pendingEvent&&!E.resolveEvent().ok)throw Error('毕业事件');
         N.game.ui.autosave();
         return rows;
       },end);
       trace.push(...slice);
       const pre=await snapshot();
       assert.equal(pre.slot,end);
       if(stops.length>1&&end===stops[0])assert(pre.pending);
       await page.reload();
       assert.deepEqual(await snapshot(),pre);
     }
     const s=await snapshot();
     assert.equal(s.challenge.status,'passed');
     assert.equal(s.report.challenge.status,'passed');
     assert(s.collection.achievements.challenge_attendance);
     return {trace,report:s.report,challenge:s.challenge};
   }
   const baseline=await play([448]);
   const pending=baseline.trace.find(row=>row.at(-1));
   assert(pending&&pending[0]<14);
   const replay=await play([pending[0]+1,15,16,47,64,193,224,332,447,448]);
   assert.deepEqual(replay,baseline);
   assert.equal(replay.trace.length,448);
   assert.deepEqual(errors,[]);
   console.log('PASS 两局 448 格对比，含挂起事件、周界、毕业前后共 10 次刷新，课程、跑点、天气、迟到掷点、事件、挑战、报告一致');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
