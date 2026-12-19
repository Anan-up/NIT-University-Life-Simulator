// 独立的离线浏览器上下文，验证真实点击、手机跳转、关闭及跨档收藏。
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const b=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
  try{
    const p=await b.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'});
    const errors=[];
    p.setDefaultTimeout(4000);
    p.on('pageerror',e=>errors.push(String(e)));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const click=q=>p.locator(q).first().click();
    const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
    const run=()=>p.evaluate(()=>NLGG.game.engine.state());
    const shot=async name=>{if(process.env.P2_SHOTS)await p.screenshot({path:path.join(process.env.P2_SHOTS,name+'.png')})};
    const tab=id=>click('[data-book="'+id+'"]');
    const open=()=>click('#open-collection');
    const close=async()=>{await click('#book-close');await p.waitForFunction(()=>!NLGG.game.engine.isPaused())};
    const count=async selector=>p.locator('#collection '+selector).count();
    const fit=()=>p.evaluate(()=>[document.querySelector('#collection'),document.querySelector('.bk-scroll'),document.documentElement]
      .every(el=>el.scrollWidth<=el.clientWidth+1));
    await p.goto(url+'?college=cs&major=m_cs&seed=2026');
    await open();
    assert.equal(await count('.bk-item'),39);
    assert.equal(await count('.earned'),0);
    assert(!(await p.innerText('#collection')).includes('月光族'));
    await tab('events');
    assert.equal(await count('.locked'),67);
    assert(await p.evaluate(()=>{
      const html=document.querySelector('#collection').innerHTML;
      return NLGG.data.collection.events.every(e=>!html.includes(e.description)&&!html.includes(e.name));
    }));
    await tab('endings');
    assert.equal(await count('.locked'),11);
    assert.equal(await count('.bk-plans span'),6);
    await p.keyboard.press('Escape');
    await p.waitForFunction(()=>!NLGG.game.engine.isPaused());
    await click('#go-class');
    await p.waitForSelector('#collection-toast:not([hidden])');
    const first=await run();
    assert.equal(first.phone.msgs.filter(m=>m.kind==='achievement').length,1);
    const msg=first.phone.msgs.find(m=>m.kind==='achievement');
    assert((await p.innerText('#collection-toast')).includes('第一节课'));
    await p.goto(url);
    assert.deepEqual((await run()).collection,first.collection);
    assert(await p.isHidden('#collection-toast'));
    await click('#btn-phone');
    await click('[data-msg-id="'+msg.id+'"]');
    assert(await p.isVisible('#collection'));
    assert.equal(await count('.earned'),1);
    assert((await run()).phone.msgs.find(m=>m.id===msg.id).read);
    await close();
    await click('#btn-phone');await click('#btn-system');await click('#btn-restart');await click('[data-do-restart]');
    assert.deepEqual((await run()).collection.achievements,{});
    await p.reload();
    await open();
    assert.equal(await count('.earned'),1);
    await click('[data-scope="run"]');
    assert.equal(await count('.earned'),0);
    await close();
    await click('#go-class');
    assert((await run()).collection.achievements.first);
    assert(!(await run()).phone.msgs.some(m=>m.kind==='achievement'));
    assert(await p.isHidden('#collection-toast'));
    await p.evaluate(()=>{
      const E=NLGG.game.engine,s=E.state();E.setAutoEvents(true);
      while(!s.ended)if(!E.wait().ok)throw Error('推进失败');
      E.save('auto');
    });
    await p.reload();
    await click('.grad [data-close]');
    await open();
    assert(await fit());
    await shot('collection');
    await tab('events');
    await click('.bk-item summary');
    assert(await count('details[open] p'));
    await p.selectOption('#book-filter','no');
    assert.equal(await count('.earned'),0);
    await tab('endings');
    assert.equal(await count('.earned'),1);
    await click('.bk-item summary');
    assert.equal(await count('dd'),14);
    assert((await p.innerText('details[open]')).includes(first.majorName));
    for(const width of [390,360,320]){
      await p.setViewportSize({width,height:670});
      assert(await fit(),'结局横向溢出 '+width);
      await tab('achievements');assert(await fit(),'成就横向溢出 '+width);
      await tab('events');assert(await fit(),'事件横向溢出 '+width);
      await tab('endings');await click('.bk-item summary');
    }
    await close();
    assert.deepEqual(errors,[]);
    console.log('PASS 手机跳转、解锁单次提示、重开刷新、隐藏防剧透、三图鉴、窄屏 320/360/390、关闭恢复');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
