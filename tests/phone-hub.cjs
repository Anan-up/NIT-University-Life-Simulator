// 手机入口、存档和确认流程。Playwright 新建隔离上下文，不读取个人存档。
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href+'?college=cs&major=m_cs&seed=2026';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 try{
  const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5000);
  const click=q=>p.click(q);
  const paused=()=>p.evaluate(()=>NLGG.game.engine.isPaused());
  const snapshot=()=>p.evaluate(()=>JSON.stringify(NLGG.game.engine.state()));
  const shown=q=>p.isVisible(q);
  const time=()=>p.evaluate(()=>NLGG.game.engine.state().timeIndex);
  await p.goto(url);
  assert.equal(await p.locator('.topbar, a[href="assign.html"]').count(),0);
  assert.deepEqual(await p.locator('.s3-timebar :is(button,a)').evaluateAll(l=>l.map(e=>e.id)),['btn-phone']);
  assert.equal(await p.locator('#phone-nav button').count(),5);
  for(const [width,height] of [[1920,1080],[1440,900],[1366,768],[1280,800],[1200,768],[1024,768],[768,680],[390,844],[360,720],[320,640]]){
    await p.setViewportSize({width,height});
    await p.waitForTimeout(120);
    const fit=await p.evaluate(()=>{
      const doc=document.documentElement,rect=q=>document.querySelector(q).getBoundingClientRect();
      const inside=r=>r.left>=0&&r.right<=innerWidth;
      return [doc.scrollWidth,doc.scrollHeight,rect('.s3-timebar').height,
       ['#btn-phone','#trip-weather','#s3-campus','#s3-clock','#s3-progress-text'].every(q=>inside(rect(q))),
       rect('#btn-wait').bottom];
    });
    assert(fit[0]<=width&&fit[2]>=44&&fit[2]<=52&&fit[3],width+'px '+fit);
    if(width>=1200)assert(fit[1]<=height&&fit[4]<=height,width+'px '+fit);
    const beforeMap=await p.locator('#map').boundingBox();
    await click('#phone-fab');
    if(width>=1200)assert.deepEqual(await p.locator('#map').boundingBox(),beforeMap);
    assert(await paused());
    const free=await p.evaluate(()=>{
      const r=s=>document.querySelector(s).getBoundingClientRect(),m=r('#map'),phone=r('#phone-panel');
      return phone.left>=m.right||phone.bottom<=m.top;
    });
    assert(free,'map '+width);
    await click('#btn-system');
    assert(!await shown('#btn-selfcheck'));
    await click('#phone-close');assert(!await paused());
  }
  console.log('PASS compact bar, both phone launchers, 10 viewports, map and scroll');
  await p.setViewportSize({width:1440,height:900});
  await p.goto(url);
  const t0=await time();
  await click('#btn-phone');
  const badges=await p.evaluate(()=>['phone-badge','phone-fab-badge','phone-nav-badge'].map(id=>document.getElementById(id).textContent));
  assert.equal(new Set(badges).size,1);assert(+badges[0]>0);
  await click('[data-hub=messages]');await click('[data-view=unread]');
  assert.equal(await p.locator('.ph-msg.is-unread').count(),+badges[0]);
  await click('[data-open-app=wechat]');assert(await shown('[data-group]'));
  await click('[data-hub=messages]');await click('[data-mark-all]');
  assert(await p.isHidden('#phone-badge')&&await p.isHidden('#phone-nav-badge'));
  await click('#audio-open');await click('[data-track=library]');
  await p.waitForFunction(()=>NLGG.systems.audio.current?.started&&NLGG.systems.audio.trackId==='library');
  await click('#btn-system');assert(await paused());assert.equal(await time(),t0);
  assert(await p.evaluate(()=>!NLGG.systems.audio.current.el.paused));
  await click('#hub-debug summary');await click('#btn-selfcheck');
  assert.match(await p.innerText('#hub-check'),/自检通过/);
  const [test]=await Promise.all([p.waitForEvent('popup'),click('#hub-debug a')]);
  await test.waitForLoadState();assert.match(test.url(),/test\.html$/);await test.close();
  await click('[data-hub=home]');await click('#btn-system');
  assert(!await shown('#btn-selfcheck'));
  console.log('PASS pause, message badges, unread, groups, music, self-check and test page');
  const before=await snapshot();
  await click('#btn-enroll');assert(await shown('[data-do-enroll]'));
  await click('#s3-modal [data-close]');assert.equal(await snapshot(),before);
  await click('#btn-restart');assert(await shown('[data-do-restart]'));
  await p.keyboard.press('Escape');assert(await p.isHidden('#s3-modal'));
  assert.equal(await snapshot(),before);assert(await paused());
  await click('#btn-save');assert.match(await p.innerText('.s5-storage-note'),/自动保存/);
  await click('[data-slot-op=save][data-slot=slot1]');
  assert(await paused());await click('#phone-close');assert(!await paused());
  await click('#btn-wait');
  if(await shown('[data-choice]'))await click('[data-choice]');
  assert(await time()>t0);
  await click('#btn-phone');await click('#btn-save');await click('[data-slot-op=load][data-slot=slot1]');await click('[data-slot-confirm]');await click('#phone-close');
  assert(!await paused());assert.equal(await time(),t0);
  await click('#btn-wait');if(await shown('[data-choice]'))await click('[data-choice]');
  assert(await time()>t0);
  await click('#btn-phone');await click('#btn-system');await click('#btn-restart');
  assert(await time()>t0);await click('[data-do-restart]');assert.equal(await time(),0);assert(!await paused());
  await click('#btn-phone');await click('#btn-system');await click('#btn-enroll');await click('[data-do-enroll]');
  await p.waitForURL('**/assign.html');assert.match(await p.title(),/NIT/);
  assert.deepEqual(errors,[]);
  console.log('PASS cancel/confirm restart and enrollment, pause after save, resume after load');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
