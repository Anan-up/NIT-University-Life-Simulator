const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const url=f=>pathToFileURL(path.resolve(__dirname,'../'+f)).href;
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 try{
  for(const width of [1440,390,320]){
   const mobile=width<500,p=await b.newPage({viewport:{width,height:mobile?700:900},isMobile:mobile,hasTouch:mobile}),err=[];
   p.on('pageerror',e=>err.push(e.message));p.setDefaultTimeout(6000);
   const go=q=>mobile?p.tap(q):p.click(q),stage=k=>p.waitForSelector('body[data-stage="'+k+'"]',{state:'attached'});
   if(!mobile){
    await p.goto(url('index.html')+'?college=cs&major=m_cs&seed=2026');
    await go('#btn-phone'); await go('#btn-system'); await go('.chaos-entry');
   }else await p.goto(url('chaos.html'));
   await p.waitForSelector('#student:enabled');
   // 固定抽签种子，保留起点旁的汤桶、单车回归用例。
   await p.evaluate(()=>{const draft=NLGG.chaos.draft;NLGG.chaos.draft=()=>draft(4)});
   const snap=()=>p.evaluate(()=>{const state={...localStorage};delete state.nit_arcade_v1;return JSON.stringify(state)});
   await p.evaluate(()=>localStorage.setItem('test-save','unchanged'));const pre=await snap();
   await go(mobile?'#cat':'#student');await stage('draft');
   assert.equal(await p.locator('#deal button').count(),3);
   await go('#deal button:nth-child(2)');await stage('play');
   assert.equal(await p.locator('#slots .ace').innerText().then(s=>s.includes('外卖诱饵')),true);
   assert.equal(await p.locator('#slots button').count(),3);
   if(mobile)await go('#slots button:nth-child(2)');else await p.keyboard.press('2');
   await p.waitForSelector('.slot.ace.cool');
   await go('#audio');assert(await p.evaluate(()=>document.body.classList.contains('muted')));
   await go('#audio');assert(!await p.evaluate(()=>document.body.classList.contains('muted')));
   await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
   if(!mobile){
    await p.keyboard.press('f');
    await p.waitForFunction(()=>document.querySelector('#ride span').textContent.includes('下车'));
    await p.keyboard.press('r');
   }
   const use=()=>mobile?go('#use'):p.keyboard.press('e');
   await use();await p.waitForTimeout(150);await use();
   await p.waitForFunction(()=>+document.querySelector('#value').textContent>0);
   if(mobile){
    const box=await p.locator('#stick').boundingBox();
    const cd=await p.context().newCDPSession(p),touch=(type,points)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    await touch('touchStart',[{x:box.x+box.width*.8,y:box.y+box.height*.5}]);
    await p.waitForTimeout(300);await touch('touchEnd',[]);await go('#dash');
   }else{
    await p.keyboard.down('s');await p.keyboard.press('Space');await p.waitForTimeout(300);await p.keyboard.up('s');
   }
   const usage=await p.evaluate(()=>{
     const c=NLGG.chaos,screen=document.createElement('canvas'),v=c.view(screen,screen);
     const a=c.sound(NLGG.data.audio,NLGG.data.audio.defaults);
     a.sync('play',true);
     for(let i=0;i<250;i++)v.effect({type:'burst',x:150,y:140,power:2,color:'#fff'});
     for(const id of ['start','spill','skid','snap','thud','meow','bark','fuse','bike','hiss','dash','throw','take','escape','beat','boom','alarm'])a.cue(id);
     const usage=[v.count,v.cap,a.count,a.limit];
     a.toggle('play');usage.push(a.count);return usage;
   });
   const cap=mobile?78:148,limit=mobile?8:12;
   assert.deepEqual(usage,[cap,cap,limit,limit,0]);
   await go('#retry');await stage('play');await p.waitForTimeout(100);
   assert.equal(await p.textContent('#value'),'0');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.equal(await snap(),pre);assert.deepEqual(err,[]);await p.close();
   console.log('PASS',width);
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
