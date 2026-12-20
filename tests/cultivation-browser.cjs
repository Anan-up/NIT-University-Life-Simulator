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
   await go('[data-cult-mode=true]');await go('[data-cult-open]');
   for(const key of ['prank','study','wild']){
    await go('[data-cult-path='+key+']');
    assert.equal(await p.locator('.cult-node').count(),2);
    assert(await p.isDisabled('.cult-node:last-child button'));
   }
   await go('[data-cult-equip=code_wild1]');
   assert(await p.isDisabled('[data-cult-equip=code_wild1]'));
   assert.equal((await state()).timeIndex,0);
   assert(await p.locator('.cult-tree').evaluate(el=>{
    el.scrollTop=el.scrollHeight;
    return el.scrollTop>0 && el.scrollWidth<=el.clientWidth+1;
   }));
   await go('#phone-close');
   await p.reload();await p.waitForSelector('#plan-start');
   assert.equal((await state()).cultivation.equipped,'code_wild1');
   assert.equal(await p.getAttribute('[data-goal=work]','aria-pressed'),'true');
   await go('#plan-start');await go('#plan-start');
   const first=await state();
   assert.equal(first.timeIndex,1);assert.equal(first.cultivation.count,1);
   const msg=first.phone.msgs.find(m=>m.goto==='skills');
   assert(msg&&msg.title.includes('脚本刷钱'));
   assert(first.economy.ledger.some(x=>x.delta===32));
   await go('#btn-phone');await go('[data-hub=messages]');
   await go('[data-msg-id="'+msg.id+'"]');
   assert.match(await p.innerText('.cult-entry.cult-focus'),/脚本刷钱/);
   await go('[data-hub=home]');await go('[data-open-app=wall]');
   assert.match(await p.innerText('.ph-posts'),/脚本刷钱/);
   await go('#btn-save');await go('[data-slot-op=save][data-slot=slot1]');
   await go('#btn-system');await go('[data-cult-mode=false]');
   assert.equal((await state()).cultivation.enabled,false);
   await go('#btn-save');await go('[data-slot-op=load][data-slot=slot1]');
   assert(await p.isVisible('[data-slot-confirm]'));
   await go('[data-slot-confirm]');
   assert.deepEqual((await state()).cultivation,first.cultivation);
   await go('#btn-system');await go('[data-cult-open]');
   assert.match(await p.innerText('.cult-node.active'),/还需 11 格/);
   await go('[data-cult-return]');await go('[data-cult-mode=false]');await go('#phone-close');
   await p.reload();await p.waitForSelector('#plan-start');
   assert.equal((await state()).cultivation.enabled,false);
   assert(!await p.evaluate(()=>NLGG.game.engine.isPaused()));
   const layout=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight]);
   assert(layout[0]<=width+1);assert(mobile?layout[1]>734:layout[1]<=901);
   assert.deepEqual(errors,[]);
   console.log('PASS',width,'开关、三线技能、周计划、手机、墙、账单、存读档、冷却、布局');
   await p.close();
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
