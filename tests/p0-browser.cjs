// 可选浏览器回归。使用独立的临时浏览器上下文，不读取或改动玩家的存档。
const {chromium}=require('playwright');
const path=require('node:path'), {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({
    headless:true,
    ...(process.env.P0_BROWSER ? {executablePath:process.env.P0_BROWSER} : {})
  });
  try {
    const p=await browser.newPage({reducedMotion:'reduce'});
    const errors=[];
    p.on('pageerror',err=>errors.push(String(err)));
    p.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text())});
    const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
    const click=selector=>p.locator(selector).click({timeout:5000});
    const state=()=>p.evaluate(()=>NLGG.game.engine.state());
    await p.goto(url);
    for(const [width,height] of [[1440,900],[1366,768],[1280,800],[1024,768],[820,1024],[768,680],[390,844],[360,640]]){
      await p.setViewportSize({width,height});
      await p.evaluate(()=>window.scrollTo(0,0));
      await p.waitForTimeout(120);
      for(const open of [false,true]){
        if(open) await click('#btn-phone');
        const ui=await p.evaluate(()=>{
          const rect=k=>document.querySelector(k).getBoundingClientRect();
          function overlaps(x,y){
            const a=rect(x),b=rect(y);
            return Math.min(a.right,b.right)>Math.max(a.left,b.left) &&
                   Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top);
          }
          const blocked=[...document.querySelectorAll('.s3-timebar button, #run-do, [data-mode], #btn-goto, #trip-shop, #phone-close')].filter(el=>{
            const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
            return r.width && y>=0 && y<innerHeight && !el.contains(document.elementFromPoint(x,y));
          }).map(el=>el.id||el.textContent);
          return {wide:document.documentElement.scrollWidth>innerWidth,blocked,
            covered:['#phone-panel','#phone-fab','#phone-paused-tag'].some(k=>overlaps(k,'#map')),
            hud:overlaps('#phone-panel','.s3-timebar'),paused:NLGG.game.engine.isPaused()};
        });
        assert.deepEqual(ui,{wide:false,blocked:[],covered:false,hud:false,paused:open},String(width)+' px');
      }
      await click('[data-open-app=run]');
      await click('#phone-close');
      assert(!await p.evaluate(()=>NLGG.game.engine.isPaused()));
      console.log('PASS',width+'×'+height,'地图、时间栏与按钮，开关手机');
    }
    await p.setViewportSize({width:1280,height:800});
    await p.goto(url+'?college=cs&major=m_cs&seed=2037');
    await click('[data-mode=bike]'); await click('[data-buy=bike]');
    await click('#trip-shop'); await click('[data-buy=umbrella]');
    await click('#btn-phone');
    const map=p.locator('#map');
    await map.scrollIntoViewIfNeeded();
    const r=await map.boundingBox();
    await p.mouse.click(r.x+r.width*1406/2048,r.y+r.height*841/1346);
    assert.equal((await state()).nodeId,'se_stadium');
    assert(await p.isHidden('#phone-panel'));
    await click('#run-open');await click('[data-act=run]');await click('#phone-close');
    const before=await state();
    assert.equal(before.phone.run.km,2);
    assert(before.mobility.weather.rain);
    assert.equal(before.mobility.mode,'bike');
    await click('#btn-phone');await click('#btn-save');
    await click('[data-slot-op=save][data-slot=slot1]');
    await click('#phone-close');
    await click('[data-mode=walk]');
    await click('#btn-phone');
    await click('#btn-save');
    await click('[data-slot-op=load][data-slot=slot1]');await click('[data-slot-confirm]');await click('#phone-close');
    assert.deepEqual((await state()).mobility,before.mobility);
    assert(!await p.evaluate(()=>NLGG.game.engine.isPaused()));
    await click('#btn-wait');
    const pending=await state();
    assert.equal(pending.pendingEvent.eventId,'ev_g1_military');
    await p.reload();
    await p.waitForSelector('[data-choice]');
    const after=await state();
    for(const k of ['phone','mobility','pendingEvent','firedEvents']) assert.deepEqual(after[k],pending[k]);
    assert.equal(await p.innerText('#phone-badge'),String(after.phone.unread.total));
    const n=after.phone.seq;
    await click('[data-choice="0"]');await click('#s3-modal [data-close]');
    const final=await state();
    assert.equal(final.phone.seq,n);
    const records=final.phone.msgs.filter(m=>m.eventId==='ev_g1_military');
    assert.equal(records.length,1);
    assert(records[0].text.includes(final.eventHistory.at(-1).result));
    await click('#btn-phone'); await click('.ph-link[data-view=messages]');
    await click('[data-msg-id="'+records[0].id+'"]');
    await p.reload();
    const read=await state();
    assert(read.phone.msgs.find(m=>m.id===records[0].id).read);
    assert.equal(read.phone.unread.total,read.phone.msgs.filter(m=>!m.read).length);
    assert.equal(read.pendingEvent,null);
    assert.equal(read.firedEvents.ev_g1_military.count,1);
    assert.deepEqual(errors,[]);
    console.log('PASS 真实点击、雨天出行、跑步、手动存读、挂起刷新、结果与已读恢复，无浏览器错误');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
