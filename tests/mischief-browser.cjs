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
   await go('[data-trick=steal]');await go('[data-stay]');
   const cv=p.locator('#map');await cv.scrollIntoViewIfNeeded();
   const r=await cv.boundingBox(),v=await p.evaluate(()=>NLGG.systems.map.viewport());
   const x=r.x+(1197-v.x)*v.z*r.width/2048,y=r.y+(714-v.y)*v.z*r.height/1346;
   if(mobile)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
   await p.waitForSelector('#riot[data-node=se_teach14]');
   await go('[data-trick=meow]');await go('[data-stay]');
   await go('[data-trick=call]');await go('[data-ally=rider]');
   await go('[data-trick=fight]');
   assert.match(await p.innerText('#riot-title'),/抢下了/);
   await go('[data-read]');
   assert.match(await p.innerText('.ft-body'),/亲占 1 处/);
   await go('#phone-close');
   await go('[data-transform=human]');await go('[data-trick=blast]');
   assert.match(await p.innerText('#riot-title'),/炸教学楼/);
   await go('[data-stay]');
   assert(await p.isDisabled('[data-trick=blast]'));
   assert.equal((await state()).cultivation.mischief.sites.se_teach14.mark,'cat');
   await go('[data-bulletin]');assert.match(await p.innerText('.ft-body'),/NIT 广播站/);
   await go('[data-hub=home]');await go('[data-open-app=wall]');await p.waitForSelector('.riot-post');
   await go('#phone-close');
   await go('[data-transform=dog]');
   assert.equal((await state()).cultivation.mischief.form,'dog');
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(!mobile)assert(await p.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1));
   assert(await p.evaluate(()=>NLGG.game.campusUI.markers.some(m=>m.stamp==='cat'&&m.anomaly&&m.nodeId==='se_teach14')));
   const prior=(await state()).cultivation.mischief;
   await p.reload();await p.waitForSelector('#riot:not([hidden])');
   assert.deepEqual((await state()).cultivation.mischief,prior);
   await go('#btn-phone');await go('#btn-system');await go('[data-cult-mode=false]');await go('#phone-close');
   assert(await p.isHidden('#riot'));assert(!await p.evaluate(()=>NLGG.game.campusUI.markers.some(m=>m.kind==='war')));
   assert.deepEqual(errors,[]);
   await p.close();console.log('PASS',width,'变身、地图、摇人、占点、通缉、手机战报');
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
