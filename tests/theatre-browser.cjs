// 隔离浏览器上下文。用已有 pendingEvent 接口定点重现，触发概率、周计划另由原回归套件覆盖。
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href+'?college=cs&major=m_cs&seed=2026';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 const errors=[];
 try{
  const p=await browser.newPage({viewport:{width:360,height:720},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(5000);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  await p.goto(url);
  await p.waitForSelector('#plan-start');
  const tap=q=>p.locator(q).first().tap(),mini=k=>tap('[data-mini="'+k+'"]');
  const state=()=>p.evaluate(()=>NLGG.game.engine.state());
  const check=await p.evaluate(()=>{
    const d=NLGG.data,all=d.events.list,schools=Object.entries(d.academics.schools);
    return [all.length,all.filter(e=>e.stage?.micro).length,all.filter(e=>!e.stage?.scene||
      ![2,3].includes(e.choices.length)||e.choices.flatMap(c=>c.options||[c]).some(c=>!c.result.includes('\n'))).map(e=>e.id),
      new Set(schools.map(([id,c])=>NLGG.systems.event.get('ev_p1_'+c.story+'_t1',id).desc)).size];
  });
  assert.deepEqual(check,[55,8,[],15]);
  async function show(id){
   await p.evaluate(id=>{
    const n=NLGG,s=n.game.engine.state(),ev=n.systems.event.get(id,s.college);
    s.pendingEvent={eventId:id,ctx:{termIndex:ev.term,grade:ev.grade,slot:ev.slots[0],termLabel:s.termLabel,
      weekIndex:1,position:s.timeIndex,collegeId:s.college,nodeId:s.nodeId},triggeredAt:s.timeIndex};
    n.systems.phone.onEventTriggered(s,ev,{});
    n.game.ui.refresh();
    document.querySelector('[data-reopen-event]').click();
   },id);
   await p.waitForSelector('.stage-frame');
   assert(await p.evaluate(()=>{const m=document.querySelector('.s3-modal-box');return m.scrollWidth<=m.clientWidth+1}));
  }
  async function choose(expected){
   const before=await state(),key=before.pendingEvent.eventId;
   assert.equal(before.pendingEvent.ctx.micro,expected);
   await tap('[data-choice="0"]');
   await p.waitForSelector('.s4-ev-result');
   const s=await state(),e=s.eventHistory.at(-1);
   assert.equal(s.pendingEvent,null);
   assert.equal(e.id,key);
   assert.equal(s.eventHistory.length,before.eventHistory.length+1);
   const delta=await p.evaluate(id=>NLGG.systems.event.get(id).choices[0].effects.mood||0,key);
   assert.equal(e.requested.mood||0,delta+(expected==='win'?2:expected==='lose'?-1:0));
   const msgs=s.phone.msgs.filter(m=>m.eventId===key);
   assert.equal(msgs.length,1);
   assert(msgs[0].text.includes(e.result));
   if(msgs[0].group==='class')assert(s.phone.groups.class.msgs.some(m=>m.text.includes(e.result)));
   await tap('#s3-modal [data-close]');
  }
  async function three(){
    for(let i=0;i<3;i++){
      await tap('[data-mini=hit].lit');
      if(i<2)await p.waitForSelector('[data-mini=hit]:not(.lit)');
    }
  }
  await show('ev_g1_first8');
  const start=await state();
  await p.evaluate(()=>NLGG.game.ui.autosave());
  await mini('start');await mini(0);
  await p.reload();await p.waitForSelector('[data-mini=start]');
  assert.deepEqual((await state()).pendingEvent,start.pendingEvent);
  await mini('start');await mini(0);await mini(1);
  await p.waitForSelector('.mini-feedback.win');
  await p.reload();await p.waitForSelector('.mini-feedback.win');
  assert.deepEqual((await state()).attrs,start.attrs);
  await choose('win');
  await show('ev_g1_rollcall');await mini('start');await mini('hit');await choose('lose');
  await show('ev_g1_quiz');await mini('start');await tap('[data-mini=hit].lit');await choose('win');
  await show('ev_g1_late');await mini('start');await mini('skip');await choose('skip');
  await show('ev_g2_course_crash');await mini('start');
  await p.waitForSelector('.mini-feedback.lose',{timeout:6500});await choose('lose');
  await show('ev_g2_fitness_test');await mini('start');await three();await choose('win');
  await show('ev_g2_takeout');await mini('start');await mini(2);await choose('win');
  await show('ev_g1_shaky_spoon');await mini('start');await mini(1);await choose('win');
  await p.evaluate(()=>NLGG.game.phoneUI.open());
  await tap('[data-open-app=wall]');await p.waitForSelector('.stage-post');
  await p.evaluate(()=>NLGG.game.phoneUI.openSchedule());
  await tap('[data-tab=courses]');
  const attempts=async()=> (await state()).phone.courses.attempts;
  const a=await attempts();
  await tap('[data-act=mini-pick]');await mini('skip');assert.equal(await attempts(),a);
  await tap('[data-act=mini-pick]');await tap('[data-mini=hit].lit');assert.equal(await attempts(),a+1);
  await tap('[data-act=mini-pick]');await p.evaluate(()=>NLGG.game.phoneUI.close());
  await p.evaluate(()=>{
   const n=NLGG,s=n.game.engine.state();
   s.nodeId=n.systems.phone.runStatus(s).rules.dailyPoint;
   s.attrs.mood=60;
   n.game.phoneUI.openRun();
  });
  await tap('[data-act=mini-run]');await three();
  const end=await state();
  assert.equal(end.phone.run.runs,1);assert.equal(end.attrs.mood,61);
  assert.equal(end.phone.courses.attempts,a+1);
  assert.deepEqual(errors,[]);
  console.log('PASS 55 events / 15 colleges / 8 prompts / touch, reload, skip, timeout, wall, courses and run');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
