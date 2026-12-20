// 独立的离线浏览器上下文。可选 P1_SHOTS 目录接收实际导出的 PNG 和页面预览。
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const b=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
  try {
    const p=await b.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce',acceptDownloads:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(String(e)));
    p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
    const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
    const click=q=>p.locator(q).first().click({timeout:3200});
    const state=()=>p.evaluate(()=>NLGG.game.engine.state());
    const shot=async name=>{if(process.env.P1_SHOTS) await p.screenshot({path:path.join(process.env.P1_SHOTS,name+'.png')})};
    await p.addInitScript(()=>{
      window.campusDay=()=>{
        const E=NLGG.game.engine, s=E.state(), c=E.context().scheduledClass;
        function tryAct(node,id){
          if(s.nodeId!==node && !E.moveTo(node).ok) return false;
          return E.act(id).ok;
        }
        if(c && s.attrs.energy>=21 && tryAct(c.nodeId,'act_class'))return;
        if((s.slotKey==='afternoon'||s.slotKey==='evening') && !s.dayStats.meals && tryAct('se_canteen2','act_meal'))return;
        if(s.slotKey==='evening' && s.attrs.energy>55 && s.attrs.fitness<85 && tryAct('se_stadium','act_run'))return;
        if(s.slotKey==='evening' && tryAct(s.dorm,'act_early_sleep'))return;
        if(s.grade===4 && s.attrs.energy>=40 && s.attrs.thesis<65 && tryAct('se_lib','act_thesis'))return;
        E.wait();
      };
    });
    await p.goto(url+'?college=comm&major=m_bd&seed=2026');
    await click('#open-career');
    assert.equal(await p.locator('.path-list li').count(),5);
    await click('[data-close]');
    await p.evaluate(()=>{
      const E=NLGG.game.engine,s=E.state();
      for(let i=0;i<400;i++){
        if(s.pendingEvent?.eventId==='ev_g3_branch')break;
        if(s.pendingEvent)E.resolveEvent();else window.campusDay();
      }
      E.save('auto');
    });
    await p.goto(url);
    await click('.stage-more > summary');await click('.stage-extra > summary');
    await click('[data-choice="5"]');
    await click('#s3-modal [data-close]');
    assert.equal((await state()).plan,'teacher');
    await click('#open-career');
    await shot('career-tasks');
    await click('#do-career');
    assert.equal((await state()).career.done.length,1);
    await p.reload();
    assert.equal((await state()).career.done.length,1);
    await p.evaluate(()=>{
      const E=NLGG.game.engine,s=E.state();
      E.setAutoEvents(true);
      for(let i=0;i<450&&!s.ended;i++){
        if(s.pendingEvent){E.resolveEvent();continue;}
        const x=NLGG.systems.career.status(s);
        if(x.ready && (!x.finished || x.value<x.target) && s.attrs.energy>=12){
          if(x.nodeId!==s.nodeId) E.moveTo(x.nodeId);
          if(!E.act(x.actionId).ok)throw Error(x.label);
        } else window.campusDay();
      }
      NLGG.game.ui.refresh();
      E.save('auto');
    });
    const report=(await state()).graduationReport;
    assert.equal(report.ending.id,'end_teacher');
    await p.reload();
    await p.waitForSelector('.grad');
    assert.equal(await p.locator('.grad li').count(),report.timeline.length);
    assert.equal(await p.locator('.grad dd').count(),14);
    assert((await p.innerText('.grad')).includes('教师资格证'));
    // 记录本次下载实际绘制的文字，排除页面之外的地图画布。
    await p.evaluate(()=>{
      const proto=CanvasRenderingContext2D.prototype, fill=proto.fillText;
      window.exportLines=[];
      proto.fillText=function(str,x,y,...args){
        if(this.canvas.width===1080 && this.canvas.height>2500)
          window.exportLines.push({str,x,y,right:x+this.measureText(str).width});
        return fill.call(this,str,x,y,...args);
      };
    });
    await shot('graduation-desktop');
    const [file]=await Promise.all([p.waitForEvent('download',{timeout:5000}),click('#save-report')]);
    assert.equal(await file.failure(),null);
    const data=fs.readFileSync(await file.path());
    assert.equal(data.toString('hex',0,8),'89504e470d0a1a0a');
    assert.equal(data.readUInt32BE(16),1080);
    assert(data.readUInt32BE(20)>2500);
    const lines=await p.evaluate(()=>window.exportLines);
    const compact=t=>t.replace(/\s+/g,'');
    const pageText=compact(await p.innerText('.grad'));
    const canvasText=compact(lines.map(l=>l.str).join(''));
    assert(lines.every(l=>l.x>=0&&l.right<=1080&&l.y>=0&&l.y<data.readUInt32BE(20)));
    const content=await p.locator('.grad header p,.grad h2,.grad-paper p,.grad blockquote,.grad dt,.grad dd,.grad-note span,.grad time,.grad li b,.grad li span').allTextContents();
    for(const t of [...content,report.ending.name,report.major,...report.badges,...report.certs,
      ...report.timeline.flatMap(e=>[e.title,e.detail])]){
      assert(pageText.includes(compact(t)) && canvasText.includes(compact(t)),t);
    }
    if(process.env.P1_SHOTS) await file.saveAs(path.join(process.env.P1_SHOTS,'graduation-example.png'));
    for(const width of [390,360]){
      await p.setViewportSize({width,height:780});
      assert(await p.evaluate(()=>{const box=document.querySelector('.grad-box');return box.scrollWidth<=box.clientWidth && document.documentElement.scrollWidth<=innerWidth}));
      assert(await p.evaluate(()=>[...document.querySelectorAll('.grad-tools>*')].every(el=>el.getBoundingClientRect().height<45)));
      await shot('graduation-'+width);
      await p.locator('.grad footer').scrollIntoViewIfNeeded();
      assert(await p.locator('#save-report').isVisible());
      await p.locator('#save-report').click({trial:true,timeout:2500});
      await click('.grad [data-close]');
      await click('#open-career');
      assert.equal(await p.locator('.grad-box').evaluate(el=>el.scrollTop),0);
    }
    await click('.grad [data-close]');
    await click('#btn-phone');
    await click('[data-open-app="food"]');
    assert(await p.locator('[data-act="order-canteen"]').first().isDisabled());
    await click('[data-tab="delivery"]');
    assert(await p.locator('[data-act="order-delivery"]').first().isDisabled());
    await click('[data-back]');
    await click('[data-open-app="wall"]');
    await click('[data-tab="market"]');
    assert(await p.locator('[data-act="buy"]').first().isDisabled());
    await click('[data-back]');
    assert.deepEqual((await state()).attrs,report.attrs);
    const msg=(await state()).phone.msgs.find(m=>m.title==='毕业报告已生成');
    await click('[data-msg-id="'+msg.id+'"]');
    assert(await p.isVisible('.grad'));
    assert.deepEqual((await state()).graduationReport,report);
    assert.deepEqual(errors,[]);
    console.log('PASS 分流、任务、刷新、手机入口、报告与 PNG',data.readUInt32BE(16)+'×'+data.readUInt32BE(20), data.length+' bytes');
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

