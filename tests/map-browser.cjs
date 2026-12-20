// 独立临时浏览器。NODE_PATH 指向 playwright，P0_BROWSER 可指定 Edge 或 Chrome。
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const b=await chromium.launch({headless:true,...process.env.P0_BROWSER?{executablePath:process.env.P0_BROWSER}:{}});
  try{
    const errors=[];
    const p=await b.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce',deviceScaleFactor:1.25});
    p.setDefaultTimeout(5000);
    p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const url=f=>pathToFileURL(path.resolve(__dirname,'..',f+'.html')).href;
    const btn=a=>p.locator('[data-map-action="'+a+'"]').click();
    const cv=p.locator('#map');
    const state=()=>p.evaluate(()=>NLGG.game.engine.state().nodeId);
    const view=()=>p.evaluate(()=>NLGG.systems.map.viewport());
    async function point(x,y){
      await cv.scrollIntoViewIfNeeded();
      const r=await cv.boundingBox(),v=await view();
      return [r.x+(x-v.x)*v.z*r.width/2048,r.y+(y-v.y)*v.z*r.height/1346];
    }
    async function open(f,q=''){
      await p.goto(url(f)+q);await p.waitForFunction(()=>window.NLGG?.systems.campusMap?.isImageReady());
      assert.equal(await p.locator('.map-tools').count(),1);
    }
    for(const f of ['dev','assign','map']){await open(f);await btn('plus');assert.equal((await view()).z,1.5);console.log('PASS',f,'底图与缩放');}
    for(const [college,major,seed,id] of [['cs','m_cs',13,'d11'],['cs','m_cs',4,'d12'],['cs','m_cs',2,'d17'],['comm','m_chn',1,'d22']]){
      await open('index','?college='+college+'&major='+major+'&seed='+seed);
      assert.equal(await state(),id);
      assert.equal(await p.evaluate(()=>NLGG.systems.map.getPlayerNode()),id);
      await btn('me');assert.equal((await view()).z,3);
      console.log('PASS',college,seed,id);
    }
    await btn('reset');await btn('bounds');assert((await view()).bounds);
    await btn('debug');
    let pt=await point(1197,714);await p.mouse.move(...pt);
    const read=p.locator('.map-readout');
    assert.match(await read.innerText(),/X \d+.*Y \d+.*14#教学楼.*计算机与软件学院/);
    await p.mouse.click(...pt);assert.equal(await state(),'d22');
    await p.mouse.wheel(0,-100);await p.waitForFunction(()=>NLGG.systems.map.viewport().z>1);
    const wc=await p.evaluate(([x,y])=>NLGG.systems.map.toWorld(x,y),pt);
    assert(Math.abs(wc.x-1197)<4&&Math.abs(wc.y-714)<4);
    await btn('debug');await btn('plus');
    const before=await view();
    pt=await point(1197,714);await p.mouse.move(...pt);await p.mouse.down();await p.mouse.move(pt[0]-62,pt[1]-32,{steps:5});await p.mouse.up();
    assert((await view()).x>before.x);assert.equal(await state(),'d22');
    console.log('PASS 调试模式、滚轮定点缩放、拖拽不触发移动');
    for(const [id,x,y,text] of [['se_teach14',1197,714,'去上课'],['se_lib',1265,1012,'图书馆自习'],['d19',1669,942,'你的宿舍'],['e_gate',1706,775,'兼职'],['se_gate',1683,895,'兼职'],['nw_gate',375,324,'兼职'],['teach_20',1809,630,'去上课']]){
      if(id!=='se_teach14')await btn('reset');
      pt=await point(x,y);await p.mouse.click(...pt);
      assert.equal(await state(),id);
      if(await p.isVisible('.plan-more > summary'))await p.click('.plan-more > summary');
      assert((await p.locator('#s3-acts').innerText()).includes(text),id+' 活动');
      console.log('PASS 点击到达',id,text);
    }
    await p.click('#btn-phone');await p.click('#btn-save');await p.click('[data-slot-op=save][data-slot=slot1]');
    await p.click('#phone-close');
    await p.mouse.click(...await point(375,324));assert.equal(await state(),'nw_gate');
    await p.click('#btn-phone');await p.click('#btn-save');await p.click('[data-slot-op=load][data-slot=slot1]');await p.click('[data-slot-confirm]');await p.click('#phone-close');
    assert.equal(await state(),'teach_20');assert.equal(await p.evaluate(()=>NLGG.systems.map.getPlayerNode()),'teach_20');
    console.log('PASS 新增教学楼存档、离开、读档还原');
    await p.emulateMedia({reducedMotion:'no-preference'});
    await open('index','?college=comm&major=m_chn&seed=1');
    await p.mouse.click(...await point(375,324));
    await p.waitForFunction(()=>NLGG.systems.map.getPlayerNode()==='nw_gate'&&!document.querySelector('#map').classList.contains('is-moving'));
    assert.equal(await state(),'nw_gate');
    await open('index');assert.equal(await state(),'nw_gate');
    assert.deepEqual(errors,[]);
    console.log('PASS 跨两区完整动画、自动读档、无浏览器错误');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
