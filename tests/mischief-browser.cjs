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

   await go('[data-enter=cat]');
   const latest=async()=>(await state()).cultivation.mischief.news[0];
   await go('[data-cast]');assert.equal((await latest()).key,'steal');
   const cv=p.locator('#map');await cv.scrollIntoViewIfNeeded();
   const r=await cv.boundingBox(),v=await p.evaluate(()=>NLGG.systems.map.viewport());
   const x=r.x+(1197-v.x)*v.z*r.width/2048,y=r.y+(714-v.y)*v.z*r.height/1346;
   if(mobile)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
   await p.waitForSelector('#riot[data-node=se_teach14]');
   await go('[data-cast]');assert.equal((await latest()).key,'meow');
   await go('[data-call]');assert.equal((await latest()).key,'call');
   const claim=p.locator('[data-claim]');
   await claim.scrollIntoViewIfNeeded();
   const box=await claim.boundingBox(),tx=box.x+box.width/2,ty=box.y+box.height/2;
   const touch=mobile?await p.context().newCDPSession(p):null;
   if(mobile)await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:tx,y:ty}]});
   else {await p.mouse.move(tx,ty);await p.mouse.down()}
   await p.waitForFunction(()=>NLGG.game.engine.state().cultivation.mischief.news[0]?.key==='fight');
   if(mobile)await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   else await p.mouse.up();
   assert.match((await latest()).title,/抢下了/);
   await go('[data-bulletin]');
   assert.match(await p.innerText('.ft-body'),/亲占 1 处/);
   await go('#phone-close');
   await go('button[data-form]');await go('button[data-form]');
   await go('[data-cast]');assert.match((await latest()).title,/炸教学楼/);
   assert((await state()).cultivation.mischief.liveReady.blast>Date.now());
   assert.equal((await state()).cultivation.mischief.sites.se_teach14.mark,'cat');
   await go('[data-bulletin]');assert.match(await p.innerText('.ft-body'),/NIT 广播站/);
   await go('[data-hub=home]');await go('[data-open-app=wall]');await p.waitForSelector('.riot-post');
   await go('#phone-close');
   await go('button[data-form]');await go('button[data-form]');
   assert.equal((await state()).cultivation.mischief.form,'dog');
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(!mobile)assert(await p.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1));
   assert(await p.evaluate(()=>NLGG.game.campusUI.markers.some(m=>m.stamp==='cat'&&m.anomaly&&m.nodeId==='se_teach14')));
   await go('#btn-phone');const prior=(await state()).cultivation.mischief;
   await p.reload();await p.waitForSelector('#riot:not([hidden])');
   assert.deepEqual((await state()).cultivation.mischief,prior);
   await go('#btn-phone');await go('#btn-system');await go('[data-cult-mode=false]');await go('#phone-close');
   assert(await p.isHidden('#riot'));assert(!await p.evaluate(()=>NLGG.game.campusUI.markers.some(m=>m.kind==='war')));
   assert.deepEqual(errors,[]);
   await p.close();console.log('PASS',width,'变身、地图、摇人、占点、通缉、手机战报');
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
