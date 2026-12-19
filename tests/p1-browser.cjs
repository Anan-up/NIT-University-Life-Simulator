// 用独立浏览器上下文，file:// 加载实际页面。可选 P1_SHOTS 指向已有截图目录。
const {chromium} = require('playwright');
const path=require('node:path'), {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
  try {
    for(const [college,major,width,building,story] of [
      ['cs','m_cs',1440,14,'code'],['comm','m_bd',390,20,'film']
    ]) {
      const p=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
      const errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',m=>{if(m.type()==='error') errors.push(m.text())});
      const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
      const click=q=>p.locator(q).first().click({timeout:3500});
      const state=()=>p.evaluate(()=>NLGG.game.engine.state());
      const shot=async name=>{
        if(process.env.P1_SHOTS)await p.screenshot({path:path.join(process.env.P1_SHOTS,major+name+'.png')});
      };
      await p.goto(pathToFileURL(path.resolve(__dirname,'../assign.html')).href);
      await p.selectOption('#sel-college',college);
      await p.selectOption('#sel-major',major);
      assert((await p.innerText('#major-info')).includes(building+'#教学楼'));
      await p.goto(url+'?college='+college+'&major='+major+'&seed=2026');
      const s=await state();
      assert.equal(s.major,major);
      const home=s.academics.homeNodeId;
      const practice=s.academics.grid.flat().findIndex(c=>c?.kind==='practice');
      const first=s.academics.grid[0][0];
      assert((await p.innerText('#course-strip')).includes(building+'#教学楼'));
      const quote=await p.evaluate(()=>NLGG.systems.move.preview(NLGG.game.engine.state(),NLGG.game.engine.context().scheduledClass.nodeId));
      assert((await p.innerText('#course-strip')).includes(quote.cost+' 分钟'));
      await shot('start');
      await click('#open-schedule');
      assert.equal(await p.locator('.ph-day').count(),5);
      assert((await p.innerText('.ph-course.is-now')).includes(first.name));
      await click('[data-act=edu-day][data-day="'+Math.floor(practice/3)+'"]');
      assert((await p.innerText('.ph-courses')).includes(s.academics.grid.flat()[practice].name));
      assert(!await p.locator('[data-act=attend-course]').count());
      await click('[data-act=edu-day][data-day="0"]');
      await shot('phone');
      if(major==='m_cs') await click('[data-act=attend-course]');
      else { await click('#phone-close'); await click('#go-class'); }
      assert(await p.isHidden('#phone-panel'));
      let after=await state();
      assert.equal(after.nodeId,home);
      assert.equal(after.timeIndex,1);
      assert.equal(after.lastMove.cost,quote.cost);
      assert.equal(after.academics.progress.attended,1);
      assert(after.phone.msgs.some(m=>m.app==='edu' && m.title.includes(first.name)));
      async function dismiss(){
        if((await state()).pendingEvent) await click('[data-choice="0"]');
        if(await p.isVisible('#s3-modal [data-close]')) await click('#s3-modal [data-close]');
      }
      await dismiss();
      await click('#go-class');
      assert.equal((await state()).travelMinutes,after.travelMinutes);
      await dismiss();
      assert(!await p.locator('#go-class').count());
      for(let i=2;i<practice;i++){await click('#btn-wait');await dismiss();}
      await click('#go-class');
      const pending=await state();
      const id='ev_p1_'+story+'_t1';
      assert.equal(pending.pendingEvent.eventId,id);
      await p.goto(url);
      await p.waitForSelector('[data-choice]',{timeout:3000});
      const restored=await state();
      assert.deepEqual(restored.academics,pending.academics);
      assert.deepEqual(restored.phone,pending.phone);
      await click('[data-choice="1"]');
      await click('#s3-modal [data-close]');
      await p.reload();
      const end=await state();
      assert.equal(end.firedEvents[id].count,1);
      assert.equal(end.academics.progress.practice,1);
      assert(end.phone.groups.class.msgs.some(m=>m.eventId===id && m.text.includes('你选了')));
      await click('#open-schedule');
      assert((await p.innerText('.ph-study')).includes('实践 1 次'));
      assert(!await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
      assert.deepEqual(errors,[]);
      console.log('PASS',major,width+'px',s.dorm,'→',home,quote.cost+' 分钟，课表、到课、挂起读档、选择与进度');
      await p.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});

