const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href+'?college=cs&major=m_cs&seed=2026';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 try{
  for(const width of [1440,390]){
   const mobile=width<500,errors=[];
   const p=await browser.newPage({viewport:{width,height:mobile?780:900},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
   p.setDefaultTimeout(7200);
   p.on('pageerror',err=>errors.push(err.message));
   const click=async(...selectors)=>{for(const q of selectors)await (mobile?p.tap(q):p.click(q));};
   const state=()=>p.evaluate(()=>NLGG.game.engine.state());
   const check=async()=>{
    assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.nit_music_v1)),{mode:'single',track:'library',paused:false});
    assert.equal(await p.getAttribute('html','data-cursor-theme'),'naiwa');
    assert.equal(await p.getAttribute('[data-goal=work]','aria-pressed'),'true');
    assert.doesNotMatch(await p.locator('body').innerText(),/\u5357\u9633\u7406\u5de5|\u5357\u7406|\u5357\u5de5\u9662|\bNYIST\b|Nanyang\s+Institute\s+of\s+Technology/i);
   };
   await p.goto(url);
   await click('[data-goal=work]','#btn-phone','[data-view=cursor]','[data-theme-choice=naiwa]','#audio-open','[data-track=library]');
   await p.waitForFunction(()=>NLGG.systems.audio.current?.trackId==='library'&&!NLGG.systems.audio.current.el.paused);
   await click('#btn-system','[data-cult-mode=true]','[data-cult-open]','[data-cult-path=wild]','[data-cult-equip=code_wild1]','[data-cult-return]','#war-open','[data-war=route][data-target=march]','[data-war=back]','[data-lens-open=cat]','[data-choice=safe]');
   await check();
   assert.equal((await state()).timeIndex,0);
   await p.reload();await p.waitForSelector('#lens-dialog[open]');
   assert.equal((await state()).cultivation.lens.roles.cat.turn,1);
   await click('[data-role=human]','#btn-system');
   assert.match(await p.innerText('.lens-memory'),/校园猫/);
   await click('#phone-close');
   await check();
   await p.evaluate(()=>{
     const e=NLGG.game.engine;
     e.setAutoEvents(true);
     while(e.state().timeIndex<16)if(!e.wait().ok)throw Error('周结算中断');
     e.setAutoEvents(false);NLGG.game.ui.refresh();
   });
   await click('#btn-phone','#btn-save','[data-slot-op=save][data-slot=slot1]','#btn-system','[data-cult-mode=false]','#phone-close');
   assert(!await p.isVisible('[data-layer=war]'));
   await click('[data-goal=rest]','#btn-phone','#btn-save','[data-slot-op=load][data-slot=slot1]','[data-slot-confirm]','#btn-system');
   const after=await state();
   assert.equal(after.cultivation.war.route,'march');
   assert.equal(after.cultivation.equipped,'code_wild1');
   assert.equal(after.cultivation.war.reports.length,1);
   assert.equal(after.cultivation.lens.memory.id,'cat');
   assert.equal(after.timeIndex,16);
   await check();
   await click('#phone-close');
   await p.waitForFunction(()=>NLGG.systems.audio.current?.trackId==='library'&&!NLGG.systems.audio.current.el.paused);
   const layout=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight,NLGG.game.engine.isPaused()]);
   assert(layout[0]<=width+1);assert(mobile?layout[1]>780:layout[1]<=901);
   assert.equal(layout[2],false);assert.deepEqual(errors,[]);
   await p.close();console.log('PASS',width,'音乐、光标、技能、势力、情报、跨周与跨模式读档');
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

