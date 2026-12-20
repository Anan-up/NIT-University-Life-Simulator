// 独立浏览器上下文，覆盖手机内确认、异常存储、周计划与转场中断。
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const start=pathToFileURL(path.resolve(__dirname,'../index.html')).href+'?college=cs&major=m_cs&seed=2026';
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 const errors=[];
 async function fresh(width,height,touch=false){
   const p=await b.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
   p.setDefaultTimeout(7000);
   p.on('pageerror',e=>errors.push(e.message));
   await p.goto(start);
   await p.waitForSelector('#plan-start');
   return p;
 }
 try{
  const p=await fresh(1440,900);
  const click=q=>p.click(q),open=async()=>{await click('#btn-phone');await click('#btn-save');};
  const goal=()=>p.getAttribute('[data-goal][aria-pressed=true]','data-goal');
  const slot=(op,id='slot1')=>click('[data-slot-op='+op+'][data-slot='+id+']');
  const confirm=()=>click('[data-slot-confirm]'),close=()=>click('#phone-close');
  const saved=()=>p.evaluate(()=>NLGG.systems.save.load('slot1').state.phone.marks.weekGoal);
  const time=()=>p.evaluate(()=>NLGG.game.engine.state().timeIndex);
  assert.equal(await goal(),'study');
  await p.evaluate(()=>NLGG.game.engine.save('slot3')); // 模拟不带目标的旧存档
  await click('[data-goal=work]');
  await p.reload();await p.waitForSelector('#plan-start');
  assert.equal(await goal(),'work');
  await open();
  assert.equal(await p.locator('#phone-panel .slot-card').count(),4);
  assert.equal(await p.locator('#btn-save:visible').count(),1);
  assert.match(await p.innerText('.slot-card.auto'),/自动存档.*\n?.*月/s);
  await slot('save');
  assert.match(await p.innerText('.slot-result'),/已保存/);
  await close();
  await click('[data-goal=rest]');await open();
  await slot('save');assert.equal(await saved(),'work');
  assert(!await p.isVisible('#s3-modal'));
  await click('[data-slot-cancel]');assert.equal(await saved(),'work');
  await slot('load');await click('[data-slot-cancel]');assert.equal(await goal(),'rest');
  await slot('save');await confirm();assert.equal(await saved(),'rest');
  await slot('load','slot3');await confirm();assert.equal(await goal(),'study');
  assert(await p.evaluate(()=>NLGG.game.engine.isPaused()));
  await slot('load');await confirm();assert.equal(await goal(),'rest');
  assert.match(await p.innerText('.slot-result'),/已读取/);
  assert.equal(await time(),0);
  await p.evaluate(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k.endsWith('slot2'))throw Error('模拟存储空间不足');
      return write.call(this,k,v);
    };
  });
  await slot('save','slot2');assert.match(await p.innerText('.slot-result.error'),/空间不足/);
  await slot('delete','slot3');await click('[data-slot-cancel]');
  await slot('load','slot3');
  await p.evaluate(()=>NLGG.systems.save.remove('slot3'));
  await confirm();assert.match(await p.innerText('.slot-result.error'),/失败/);
  await close();
  assert(!await p.evaluate(()=>NLGG.game.engine.isPaused()));
  assert.equal(await goal(),'rest');
  console.log('PASS 手机四槽、确认与取消、跨槽目标、刷新、缺字段旧档、写入失败和槽位变化');

  const q=await fresh(390,844,true);
  for(const sel of ['#btn-phone','#btn-save','[data-slot-op=save][data-slot=slot3]','[data-slot-op=load][data-slot=slot3]','[data-slot-confirm]']){
    await q.tap(sel);
    assert(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1 &&
      (!document.querySelector('.pocket-saves') || document.querySelector('.pocket-saves').scrollWidth<=document.querySelector('.pocket-saves').clientWidth+1)));
  }
  await q.tap('#phone-close');
  assert(await q.evaluate(()=>document.documentElement.scrollHeight>innerHeight && !NLGG.game.engine.isPaused()));
  await q.close();
  console.log('PASS 触摸操作、末槽滚动、页面宽度与关闭恢复');

  await p.evaluate(()=>{
    const a=NLGG.systems.audio,m=NLGG.systems.map;
    const move=m.movePlayerAlong,sfx=a.playSFX,ramp=a.ramp;
    window.trace={steps:[],sounds:[],ramps:[]};
    m.movePlayerAlong=function(nodes,ms,fn){trace.steps.push(ms);return move.call(m,nodes,ms,fn);};
    a.playSFX=function(id){trace.sounds.push(id);return sfx.call(a,id);};
    a.ramp=function(v,level,ms,...args){if(v.channel==='bgm')trace.ramps.push([level,ms]);return ramp.call(a,v,level,ms,...args);};
    a.selectTrack('library');
  });
  await click('[data-goal=study]');
  await click('#plan-start');await open();
  await p.waitForTimeout(1150);
  assert.equal(await time(),1);
  assert(await p.evaluate(()=>trace.steps[0]>0 && NLGG.systems.map.getPlayerNode()===NLGG.game.engine.state().nodeId));
  assert.equal(await p.evaluate(()=>NLGG.systems.audio.current.trackId),'library');
  await slot('load','auto');await confirm();await close();
  assert.equal(await goal(),'study');
  await p.evaluate(()=>{
    NLGG.data.audio.holdMs=200;
    NLGG.systems.audio.setMode('auto');
  });
  await click('#plan-start');
  await p.waitForFunction(()=>document.querySelector('#plan-status').textContent.startsWith('即将进入'));
  assert(!await p.isVisible('#s3-modal'));
  const t=await time();
  await p.waitForSelector('[data-choice]');
  assert.equal(await time(),t);
  assert(await p.evaluate(()=>trace.ramps.some(([level,ms])=>level===0&&ms>=500) &&
    trace.ramps.some(([level,ms])=>level===1&&ms>=500) &&
    !trace.sounds.some(id=>/^class_bell|^bus_|^bike_|^ebike_/.test(id))));
  const r=await fresh(1366,768);
  await r.click('[data-goal=social]');
  await r.click('#plan-start');
  await r.waitForFunction(()=>NLGG.game.engine.state().pendingEvent);
  await r.click('#btn-phone');await r.click('#btn-save');
  const pending=await r.evaluate(()=>NLGG.game.engine.state().pendingEvent.eventId);
  await r.waitForTimeout(780);
  assert(!await r.isVisible('#s3-modal'));
  await r.click('[data-slot-op=save][data-slot=slot2]');
  await r.click('[data-slot-op=load][data-slot=slot2]');
  await r.click('[data-slot-confirm]');
  assert.match(await r.innerText('.slot-result'),/待选事件/);
  assert(!await r.isVisible('#s3-modal'));
  await r.click('#phone-close');
  await r.waitForSelector('[data-choice]');
  assert.equal(await r.evaluate(()=>NLGG.game.engine.state().pendingEvent.eventId),pending);
  assert.equal(await r.getAttribute('[data-goal][aria-pressed=true]','data-goal'),'social');
  assert(!await r.isVisible('#week-plan.running'));
  assert.deepEqual(errors,[]);
  console.log('PASS 路径动画、打断无多走、手动锁歌、自动淡入淡出、常规铃声合并、事件预告后停下');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
