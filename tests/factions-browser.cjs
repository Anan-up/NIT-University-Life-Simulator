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
   await go('[data-cult-mode=true]');await go('#phone-close');
   const flags=()=>p.evaluate(()=>NLGG.game.campusUI.markers.filter(x=>x.kind==='war'));
   assert.equal((await flags()).length,30);
   await go('[data-layer=war]');assert.equal(await p.getAttribute('[data-layer=war]','aria-pressed'),'false');
   await go('[data-layer=war]');
   const cv=p.locator('#map');await cv.scrollIntoViewIfNeeded();
   const r=await cv.boundingBox(),v=await p.evaluate(()=>NLGG.systems.map.viewport());
   const x=r.x+(1197-v.x)*v.z*r.width/2048,y=r.y+(714-v.y)*v.z*r.height/1346;
   if(mobile)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
   await p.waitForFunction(()=>NLGG.game.engine.state().nodeId==='se_teach14'&&!document.querySelector('#map.is-moving'));
   await go('#btn-phone');await go('#btn-system');await go('#war-open');
   assert(await p.locator('.ft-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await go('[data-war=tab][data-target=side]');await go('[data-war=spy][data-target=dog]');
   assert(await p.isDisabled('[data-war=defect]'));
   await go('[data-war=tab][data-target=map]');await go('[data-war=capture]');
   // 手机据点入口只负责回到地图。必须在场长按才能占领。
   assert(await p.isHidden('#phone-panel'));
   await go('[data-call]');await p.keyboard.down('f');
   await p.waitForFunction(()=>NLGG.game.engine.state().cultivation.mischief?.sites.se_teach14?.mark==='human');
   await p.keyboard.up('f');
   await go('#btn-phone');await go('#btn-system');await go('#war-open');
   await go('[data-war=route][data-target=march]');
   const saved=(await state()).cultivation.war;
   assert(saved.spy);assert.equal(saved.route,'march');assert.equal(saved.owners.se_teach14,'se');
   assert.equal((await state()).timeIndex,0);
   await go('#phone-close');
   await p.reload();await p.waitForSelector('#plan-start');
   assert.deepEqual((await state()).cultivation.war,saved);
   assert.equal(await p.getAttribute('[data-goal=work]','aria-pressed'),'true');
   assert((await state()).cultivation.enabled);await go('#btn-phone');
   await go('#btn-save');await go('[data-slot-op=save][data-slot=slot1]');
   await go('#btn-system');await go('[data-cult-mode=false]');
   await go('#btn-save');await go('[data-slot-op=load][data-slot=slot1]');await go('[data-slot-confirm]');
   assert.deepEqual((await state()).cultivation.war,saved);
   await go('#phone-close');
   assert.equal((await flags()).find(m=>m.nodeId==='se_teach14').team.name,'东南校区');
   await p.evaluate(()=>{
    const e=NLGG.game.engine;e.setAutoEvents(true);
    while(e.state().timeIndex<16)if(!e.wait().ok)throw Error('无法进入下一周');
    e.setAutoEvents(false);NLGG.game.ui.refresh();
   });
   const msg=(await state()).phone.msgs.find(m=>m.goto==='war'&&m.text.includes('南苑'));
   assert(msg);await go('#btn-phone');await go('[data-hub=messages]');
   await go('[data-msg-id="'+msg.id+'"]');assert.match(await p.innerText('.ft-body'),/猫狗争旗/);
   await go('[data-hub=home]');await go('[data-open-app=wall]');
   assert.equal(await p.locator('.ft-report').count(),1);
   await go('#btn-system');await go('[data-cult-mode=false]');await go('#phone-close');
   assert.equal((await flags()).length,0);assert(!await p.isVisible('[data-layer=war]'));
   assert.equal((await state()).timeIndex,16);
   assert(!await p.evaluate(()=>NLGG.game.engine.isPaused()));
   const layout=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight]);
   assert(layout[0]<=width+1);assert(mobile?layout[1]>734:layout[1]<=901);
   assert.deepEqual(errors,[]);
   console.log('PASS',width,'旗帜、移动、卧底、占领、读档、周报跳转、表白墙、正常模式、布局');
   await p.close();
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
