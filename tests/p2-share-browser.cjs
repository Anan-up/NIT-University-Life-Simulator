// 使用隔离的浏览器上下文和真实下载，不访问玩家存档。
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
  try{
    const p=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce',acceptDownloads:true});
    const errors=[],click=q=>p.locator(q).first().click();
    p.setDefaultTimeout(6000);
    p.on('pageerror',e=>errors.push(String(e)));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
    const shots=process.env.P2_SHOTS;
    const shot=async name=>{if(shots)await p.screenshot({path:path.join(shots,name+'.png')});};
    const fit=async selectors=>assert(await p.evaluate(q=>[...document.querySelectorAll(q)].every(el=>
      el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1),selectors),'布局溢出 '+selectors);
    const download=async(name,includes)=>{
      const [d]=await Promise.all([p.waitForEvent('download'),click('#card-save')]);
      const bytes=fs.readFileSync(await d.path());
      assert.equal(bytes.subarray(1,4).toString(),'PNG');
      assert.equal(bytes.readUInt32BE(16),1080);assert.equal(bytes.readUInt32BE(20),1440);
      assert(d.suggestedFilename().includes(includes),d.suggestedFilename());
      if(shots)await d.saveAs(path.join(shots,name+'.png'));
    };
    await p.goto(url+'?college=comm&major=m_bd&gender=女&seed=NLG-2026-TEST&challenge=slacker');
    await p.evaluate(()=>{
      const E=NLGG.game.engine;E.setAutoEvents(true);
      for(let i=0;i<448;i++)if(!E.wait().ok)throw Error('推进失败');
      E.save('auto');
    });
    await p.goto(url);await p.waitForSelector('.grad');
    const report=await p.evaluate(()=>{
      const proto=CanvasRenderingContext2D.prototype,fill=proto.fillText;
      window.cardText=[];
      proto.fillText=function(t,...args){
        if(this.canvas.width===1080&&this.canvas.height===1440)window.cardText.push(String(t));
        return fill.call(this,t,...args);
      };
      return NLGG.game.engine.state().graduationReport;
    });
    await click('#open-share');
    const text=await p.evaluate(()=>window.cardText.join('|'));
    for(const value of [report.major,report.college,report.gender,report.seed,report.ending.name,
      report.planName,report.challenge.name,report.challenge.badge,'挑战成功',...report.dorms.flatMap(x=>[x.campus,x.name]),
      report.attrs.gpa,'大一','大二','大三','大四','军训第一天','毕业散伙饭'])assert(text.includes(value),value);
    await download('graduation-card',report.major+'-'+report.seed+'.png');
    for(const width of [390,360,320]){
      await p.setViewportSize({width,height:670});
      await fit('#share-card,.grad-tools,.card-frame');
      assert(await p.evaluate(()=>document.querySelector('#card-save').getBoundingClientRect().bottom<=innerHeight));
    }
    await p.evaluate(()=>{HTMLCanvasElement.prototype.toBlob=cb=>cb(null)});
    await click('#card-save');await p.waitForSelector('.card-frame img');
    assert((await p.innerText('#card-status')).includes('长按'));
    await p.evaluate(()=>{HTMLCanvasElement.prototype.toDataURL=()=>{throw Error('blocked')}});
    await click('#card-save');assert((await p.innerText('#card-status')).includes('截屏'));
    await p.keyboard.press('Escape');await p.waitForSelector('#share-card',{state:'detached'});
    assert(await p.isVisible('.grad'));
    await p.evaluate(()=>{
      window.cardText=[];
      const s=NLGG.game.engine.state();
      NLGG.game.shareUI.open({...s.graduationReport,seed:'custom-seed'},s.collection);
    });
    assert(!await p.evaluate(()=>window.cardText.join('').includes('custom-seed')));
    await click('#card-reveal');
    assert(await p.evaluate(()=>window.cardText.join('').includes('custom-seed')));
    await click('#card-close');await p.waitForSelector('#share-card',{state:'detached'});
    await click('.grad [data-close]');
    await p.setViewportSize({width:1366,height:900});
    await p.reload();await click('.grad [data-close]');
    await click('#btn-phone');await click('[data-open-app="collection"]');
    const counts=()=>p.locator('.hall-rows b').allTextContents();
    const record=await counts();
    assert.equal(record.length,4);assert.equal(record[3],'1 / 7');
    await shot('collection-hall');
    await click('#overview-card');await download('collection-card','全部存档.png');
    await click('#card-close');await p.waitForSelector('#share-card',{state:'detached'});
    assert(await p.evaluate(()=>NLGG.game.engine.isPaused()));
    await click('[data-jump=challenges]');assert.equal(await p.inputValue('#book-group'),'挑战');
    assert.equal(await p.locator('.bk-item.earned').count(),1);
    await click('[data-book=hall]');await click('[data-jump=achievements]');
    assert.equal(await p.locator('.bk-item.earned').count(),parseInt(record[0]));
    await click('[data-book=hall]');
    for(const width of [390,360,320]){
      await p.setViewportSize({width,height:670});
      await fit('#collection,.bk-scroll,.hall,.hall-main,.hall-rows');
      if(width===360)await shot('collection-hall-mobile');
    }
    await click('#book-close');await p.waitForFunction(()=>!NLGG.game.engine.isPaused());
    await click('#btn-phone');await click('#btn-system');await click('#btn-restart');await click('[data-do-restart]');await p.reload();
    await click('#open-collection');await click('[data-book=hall]');
    assert.deepEqual(await counts(),record);
    await click('[data-scope=run]');assert.equal(await p.innerText('.hall-ring strong'),'0%');
    await click('#overview-card');await download('collection-empty','本局.png');
    await click('#card-close');await click('#book-close');
    await p.waitForFunction(()=>!NLGG.game.engine.isPaused());
    await click('#btn-wait');assert.equal(await p.evaluate(()=>NLGG.game.engine.state().timeIndex),1);
    assert.deepEqual(errors,[]);
    console.log('PASS 双卡 PNG、降级、手机入口、跨档、分类、三种窄屏、关闭恢复');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
