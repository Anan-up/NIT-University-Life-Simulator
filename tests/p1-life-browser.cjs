const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const b=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
  try {
    const p=await b.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'});
    const errors=[];
    p.on('pageerror',e=>errors.push(String(e)));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
    const click=q=>p.locator(q).first().click({timeout:3500});
    const state=()=>p.evaluate(()=>NLGG.game.engine.state());
    const shot=async name=>{if(process.env.P1_SHOTS)await p.screenshot({path:path.join(process.env.P1_SHOTS,name+'.png')})};
    const open=()=>click('#open-life');
    await p.goto(url+'?college=comm&major=m_bd&seed=2026');
    await open();
    assert.equal(await p.locator('.mate').count(),3);
    await click('[data-mate=npc_chenchen]');
    assert.equal((await state()).npcFavor.npc_chenchen,22);
    assert(await p.locator('[data-mate=npc_chenchen]').isDisabled());
    await click('[data-life-chat=dorm]');
    assert((await p.innerText('.ph-head-title')).includes('22#'));
    assert(await p.evaluate(()=>NLGG.game.engine.isPaused()));
    await click('#phone-close');
    await click('#btn-wait');
    await open();
    await click('[data-life-act=act_life_plant]');
    assert((await state()).life.dorm.plant);
    await p.evaluate(()=>{
      const E=NLGG.game.engine,s=E.state();
      for(let i=0;i<100;i++){
        if(s.pendingEvent?.eventId==='ev_g1_club_fair')break;
        if(s.pendingEvent) E.resolveEvent(); else E.wait();
      }
      E.save('auto');
    });
    await p.goto(url);
    await click('.stage-more > summary');
    await click('[data-choice="3"]');await click('#s3-modal [data-close]');
    await open();await click('[data-life-go=e_club]');
    assert.equal((await state()).nodeId,'e_club');
    for(let i=0;i<3 && (await state()).slotKey!=='afternoon';i++)await click('#btn-wait');
    await open();
    await click('[data-life-act=act_life_plan]');
    await p.reload();
    assert((await state()).life.club.planned);
    await p.setViewportSize({width:360,height:780});
    await open();
    await shot('life-small');
    assert(await p.evaluate(()=>{const m=document.querySelector('.s3-modal-box');return m.scrollWidth<=m.clientWidth && document.documentElement.scrollWidth<=innerWidth}));
    await click('[data-life-act=act_life_sponsor]');
    assert((await state()).life.club.sponsored);
    await open();await click('[data-life-chat=club]');
    assert((await p.innerText('.ph-head-title')).includes('校园影像社'));
    assert((await p.innerText('.ph-bubbles')).includes('打印店'));
    await click('#phone-close');
    await p.reload();
    assert.equal((await state()).phone.groups.club.unread,0);
    assert.equal((await state()).life.club.sponsors,1);
    assert.equal((await state()).npcFavor.npc_chenchen,22);
    assert(!await p.evaluate(()=>NLGG.game.engine.isPaused()));
    assert.deepEqual(errors,[]);
    console.log('PASS 桌面与 360px 宿舍面板、聊天、绿植、招新创办、策划与赞助、群聊已读、刷新');
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

