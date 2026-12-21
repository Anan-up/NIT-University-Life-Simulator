// Run against a clean profile. Check the guide on actual game pages.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 try{
  for(const [width,height] of [[1440,900],[1366,768],[390,844],[320,640]]){
   const mobile=width<700,errors=[];
   const p=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile});
   p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5000);
   const go=s=>mobile?p.tap(s):p.click(s);
   const shot=async name=>{if(process.env.NIT_SHOT)await p.screenshot({path:path.join(process.env.NIT_SHOT,name+width+'.png')});};
   for(const [name,total] of [['index',7],['assign',4],['chaos',3],['turf',3]]){
    const main=name==='index',arcade=name==='chaos'||name==='turf';
    await p.goto(pathToFileURL(path.resolve(__dirname,'../'+name+'.html')).href);
    await p.waitForTimeout(450);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' overflow '+width);
    if(main){
     assert(await p.isVisible('#orientation'));
     if(mobile){
      assert((await p.locator('#orientation').boundingBox()).y<110);
      await go('.map-extras');assert(await p.isVisible('[data-map-action=bounds]'));await go('.map-extras');
     }else assert(await p.evaluate(()=>document.documentElement.scrollHeight<=innerHeight));
     await shot('campus');
    }
    const time=()=>p.evaluate(()=>NLGG.game.engine.state().timeIndex);
    const before=main?await time():null;
    await go('[data-tour-start]:visible');
    await go('[data-guide-next]');await go('[data-guide-prev]');
    if(arcade)await p.keyboard.press('1');
    for(let i=1;i<=total;i++){
     await p.waitForTimeout(90);
     const d=await p.evaluate(()=>{
      const box=q=>document.querySelector(q).getBoundingClientRect();
      const a=box('#orientation-tour article'),b=box('.tour-ring');
      return {label:document.querySelector('#orientation-tour b').textContent,
       fits:a.left>=0&&a.right<=innerWidth+1&&a.top>=0&&a.bottom<=innerHeight+1,
       target:b.width>10&&b.height>10&&b.top<innerHeight&&b.bottom>0};
     });
     assert(d.label.includes(i+' / '+total)&&d.fits&&d.target,name+' '+width+' '+JSON.stringify(d));
     if(main&&i===3)await shot('guide');
     await go('[data-guide-next]');
    }
    assert(await p.isHidden('#orientation-tour'));
    if(main){
     assert.equal(await time(),before);
     await p.reload();assert(await p.isHidden('#orientation'));
     await go('#btn-phone');
     assert.equal(await p.locator('.ph-app-icon svg').count(),8);
     await p.waitForTimeout(420);await shot('phone');
     await go('#btn-system');await go('#less-motion');
     await go('#phone-system [data-tour-start]');await p.keyboard.press('Escape');
     assert(await p.isHidden('#orientation-tour'));
     assert(!await p.evaluate(()=>NLGG.game.engine.isPaused()));
     await p.reload();assert(await p.evaluate(()=>document.documentElement.classList.contains('minimal-motion')));
     await go('#btn-phone');await go('#btn-system');await go('#less-motion');await go('#phone-close');
     await go('.tour-link');await go('[data-guide-exit]');
     assert.equal(await time(),before);
    }else if(arcade){
     assert.equal(await p.getAttribute('body','data-stage'),'intro');
     await go('#intro .card');assert(await p.isHidden('.howto'));
    }else{
     await go('#btn-assign');await p.waitForTimeout(900);
     assert(await p.isVisible('#result-body a[href*="index.html"]'));
    }
   }
   assert.deepEqual(errors,[]);console.log('PASS',width,'four guides, touch / keyboard, persistence, phone, first action');await p.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

