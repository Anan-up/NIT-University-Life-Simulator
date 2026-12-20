const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href+'?college=cs&major=m_cs&seed=2026';
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 try{
  for(const width of [1440,390,320]){
   const mobile=width<500,errors=[];
   const p=await b.newPage({viewport:{width,height:mobile?734:900},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
   const go=q=>mobile?p.locator(q).first().tap():p.locator(q).first().click();
   const state=()=>p.evaluate(()=>NLGG.game.engine.state());
   p.setDefaultTimeout(5500);
   p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
   await p.goto(url);await p.waitForSelector('#plan-start');
   await go('[data-goal=work]');
   await go('#btn-phone');await go('#btn-system');
   assert.equal(await p.getAttribute('[data-cult-mode=false]','aria-pressed'),'true');
   assert.equal((await state()).cultivation,undefined);
   assert.equal(await p.locator('[data-lens-open]').count(),0);
   await go('[data-cult-mode=true]');
   const baseline=await state(),current=async()=>(await state()).cultivation.lens;
   await go('[data-lens-open=cat]');
   const modal=p.locator('#lens-dialog[open]');
   const layoutOK=()=>modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().bottom<=innerHeight+1);
   assert(await layoutOK());assert(await p.evaluate(()=>NLGG.game.engine.isPaused()&&!NLGG.game.engine.wait().ok));
   assert(await p.isDisabled('.lens-stop[data-scene="3"]'));
   assert.equal(await p.locator('.lens-pin').count(),4);
   await go('[data-choice=safe]');assert.match(await p.innerText('.lens-outcome'),/行动成功/);
   await go('.lens-pin[data-scene="1"]');await go('[data-choice=safe]');
   await go('.lens-outcome button');await go('[data-choice=safe]');
   await go('.lens-outcome button');await go('[data-choice=safe]');
   assert.match(await p.innerText('.lens-outcome'),/荣誉校猫/);
   assert.equal((await current()).posts.length,1);
   for(const role of ['dog','bike','ai']){
    await go('[data-role='+role+']');assert.equal((await current()).active,role);
    assert.equal(await p.locator('.lens-bars strong').count(),5);
    await go('.lens-pin[data-scene="2"]');await go('[data-choice=bold]');
    assert(await layoutOK());assert.equal((await current()).roles[role].turn,1);
    assert.equal((await current()).roles[role].scene,2);
   }
   const record=await current();
   await p.reload();await modal.waitFor();assert.deepEqual(await current(),record);
   assert(await p.evaluate(()=>NLGG.game.engine.isPaused()));
   await go('[data-role=cat]');assert.match(await p.innerText('.lens-mission'),/荣誉校猫/);
   await go('[data-role=human]');assert.equal((await current()).active,'human');
   await go('#btn-system');assert.match(await p.innerText('.lens-memory'),/带回的情报/);
   const restored=await state();
   for(const k of ['timeIndex','nodeId','attrs','academics','dorm','weekStats','mobility','eventHistory']){
    assert.deepEqual(restored[k],baseline[k],k);
   }
   assert.deepEqual(restored.cultivation.war,baseline.cultivation.war);
   await go('[data-hub=home]');await go('[data-open-app=wall]');
   assert.equal(await p.locator('.lens-post').count(),1);
   assert.match(await p.innerText('.lens-post'),/荣誉校猫/);
   const hand=await current();
   await go('#btn-save');await go('[data-slot-op=save][data-slot=slot1]');
   await go('#btn-system');await go('[data-lens-open=dog]');await go('[data-choice=safe]');
   await p.keyboard.press('Escape');await modal.waitFor({state:'hidden'});assert(await p.isVisible('#phone-panel'));
   await go('#btn-save');await go('[data-slot-op=load][data-slot=slot1]');await go('[data-slot-confirm]');
   assert.deepEqual(await current(),hand);
   await go('#btn-system');await go('[data-cult-mode=false]');assert.equal(await p.locator('[data-lens-open]').count(),0);
   await go('#phone-close');
   assert.equal(await p.getAttribute('[data-goal=work]','aria-pressed'),'true');
   assert(!await p.evaluate(()=>NLGG.game.engine.isPaused()));
   const layout=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight]);
   assert(layout[0]<=width+1);assert(mobile?layout[1]>734:layout[1]<=901);
   assert.deepEqual(errors,[]);
   console.log('PASS',width,'非人视角、地图点击、刷新、结局、表白墙、恢复手动档、返回正常模式');
   await p.close();
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
