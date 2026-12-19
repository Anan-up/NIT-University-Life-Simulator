// 独立浏览器上下文验证界面，保留站点数据。
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const file=name=>pathToFileURL(path.resolve(__dirname,'..',name)).href;
const start=file('index.html')+'?college=cs&major=m_cs&seed=2026';
(async()=>{
  const b=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
  try{
    const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    p.setDefaultTimeout(6500);
    const errors=[];
    p.on('pageerror',e=>errors.push(String(e)));
    const old=/\u5357\u9633\u7406\u5de5|\u5357\u7406|\u5357\u5de5\u9662|Nanyang\s+Institute\s+of\s+Technology/i;
    for(const page of ['assign','dev','map','test','index']){
      await p.goto(page==='index'?start:file(page+'.html'));
      assert.match(await p.title(),/NIT/);
      assert.doesNotMatch(await p.locator('body').textContent(),old);
    }
    await p.waitForSelector('#player-avatar img');
    for(const [width,height] of [[1440,900],[1920,1080],[1366,768],[1280,800],[1024,768],[820,1000],[768,680],[390,844],[360,720],[320,640]]){
      await p.setViewportSize({width,height});
      const m=await p.evaluate(()=>{
        const rect=q=>document.querySelector(q).getBoundingClientRect();
        const doc=document.documentElement;
        return [doc.scrollWidth,doc.scrollHeight,rect('.s3-timebar').height,
          Math.max(...['.s3-side','#map','#btn-goto','#btn-wait','#s3-npcs'].map(q=>rect(q).bottom))];
      });
      assert(m[0]<=width,'overflow '+width+' '+m);
      if(width>=1440)assert(m[1]<=height&&m[2]<=48&&m[3]<=height,'fit '+width+' '+m);
      if(width<=390){
        assert(m[1]>height);
        assert(await p.evaluate(()=>{window.scrollTo(0,550);return scrollY>400}));
        await p.evaluate(()=>window.scrollTo(0,0));
      }
    }
    console.log('PASS 5 个入口、10 种视口、46px 时间栏、首屏与窄屏滚动');
    await p.setViewportSize({width:1440,height:900});
    await p.click('#btn-npcs');
    const roster=p.locator('.s4-roster .nit-face');
    assert.equal(await roster.count(),13);
    await roster.evaluateAll(list=>Promise.all(list.map(i=>i.decode())));
    await p.click('#s3-modal [data-close]');
    await p.click('.study-details summary');
    assert(await p.locator('#s3-grade-desc').isVisible());
    await p.click('.study-details summary');
    await p.locator('.action-info summary').first().click();
    assert(await p.locator('.s2-act-meta').first().isVisible());
    await p.goto(start+'&gender=女');
    assert.match(await p.locator('#player-avatar img').getAttribute('src'),/female/);
    const shapes=await p.evaluate(async()=>{
      const names=['pointer','link_select','handwriting','move','busy','help_select'];
      const results=[];
      for(const n of names){
        const img=new Image();
        img.src='assets/cursors/'+n+'.cur';
        await img.decode();
        results.push([img.naturalWidth,img.naturalHeight]);
      }
      return results;
    });
    assert(shapes.every(([w,h])=>w===96&&h===96));
    const cursor=q=>p.locator(q).first().evaluate(el=>getComputedStyle(el).cursor);
    for(const [q,n,sys] of [['body','pointer','auto'],['#btn-save','link_select','pointer'],['#game-seed','handwriting','text'],['#map','move','grab'],['#s3-campus','help_select','help']]){
      const style=await cursor(q);assert(style.includes(n+'.cur')&&style.endsWith(sys),q+' '+style);
    }
    await p.click('[data-map-action=plus]');
    const r=await p.locator('#map').boundingBox();
    await p.mouse.move(r.x+220,r.y+220);await p.mouse.down();
    await p.mouse.move(r.x+180,r.y+180,{steps:6});
    assert.match(await cursor('#map'),/move\.cur.*grabbing/);
    await p.mouse.up();
    await p.locator('#map').evaluate(el=>el.setAttribute('aria-busy','true'));
    assert.match(await cursor('#map'),/busy\.cur.*wait/);
    console.log('PASS 档案和活动详情、人物志 13 人、男女头像、6 种光标解码及拖拽样式');
    await p.route('**/assets/avatars/**',route=>route.abort());
    await p.route('**/assets/cursors/**',route=>route.abort());
    await p.goto(start+'&seed=2027');
    await p.waitForFunction(()=>!document.querySelector('#player-avatar img,#s3-npcs img'));
    assert.match(await p.innerText('#player-avatar'),/男/);
    assert.match(await p.locator('#s3-npcs .s4-npc-avatar').first().textContent(),/许|陈|方/);
    await p.click('#btn-phone');
    assert(await p.locator('#phone-panel').isVisible());
    await p.click('#phone-close');
    assert.deepEqual(errors,[]);
    console.log('PASS 缺头像时回退原字标、光标缺失仍可开关手机');
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
