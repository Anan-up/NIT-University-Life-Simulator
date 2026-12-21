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
   const snap=()=>p.evaluate(()=>JSON.stringify({...localStorage}));
   await p.evaluate(()=>localStorage.setItem('test-save','unchanged'));const pre=await snap();
   await go(mobile?'#cat':'#student');await stage('play');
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
   await go('#retry');await stage('play');await p.waitForTimeout(100);
   assert.equal(await p.textContent('#value'),'0');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.equal(await snap(),pre);assert.deepEqual(err,[]);await p.close();
   console.log('PASS',width);
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
