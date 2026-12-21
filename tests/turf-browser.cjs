const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const url=f=>pathToFileURL(path.resolve(__dirname,'../'+f)).href;
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 try{for(const [width,height] of [[1440,900],[320,650],[740,372]]){
   const mobile=width<800,p=await b.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile}),err=[];
   p.on('pageerror',e=>err.push(e.message));p.setDefaultTimeout(6000);
   const go=q=>mobile?p.tap(q):p.click(q);
   if(!mobile){
     await p.goto(url('index.html')+'?college=cs&major=m_cs&seed=2026');
     await go('#btn-phone');await go('#btn-system');await go('.turf-entry');
   }else await p.goto(url('turf.html'));
   await p.waitForSelector('#kitty:enabled');
   const snap=()=>p.evaluate(()=>{const state={...localStorage};delete state.nit_arcade_v1;return JSON.stringify(state)});
   await p.evaluate(()=>{
     localStorage.setItem('test-save','unchanged');
     const create=NLGG.turf.create;NLGG.turf.create=role=>window.testGame=create(role,0);
   });
   const pre=await snap();
   await go(mobile?'#kitty':'#puppy');
   const cd=await p.context().newCDPSession(p);
   async function touch(id,dx=0){
     const box=await p.locator(id).boundingBox();
     return {x:box.x+box.width*.5+dx,y:box.y+box.height*.5};
   }
   const send=(type,touchPoints)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints});
   if(mobile)await send('touchStart',[await touch('#mark')]);else await p.keyboard.down('e');
   await p.waitForFunction(()=>testGame.marks>0);
   if(mobile){
     await send('touchEnd',[]);
     const stick=await touch('#stick',32);
     await send('touchStart',[{...stick,id:1},{...await touch('#attack'),id:2}]);
     await p.waitForTimeout(300);await send('touchEnd',[]);
   }else{
     await p.keyboard.down('d');await p.keyboard.press('Space');await p.waitForTimeout(300);await p.keyboard.up('d');
   }
   await p.waitForFunction(()=>testGame.p.x>1420);
   await go('#flag');await go('#teams div:nth-child(3) button:first-of-type');
   assert.equal(await p.evaluate(()=>testGame.p.team),2);
   await go('#audio');await go('#audio');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await p.evaluate(()=>{testGame.clock=179.96});
   await p.waitForSelector('#again');await go('#again');await p.waitForSelector('#mark');
   assert.equal(await p.evaluate(()=>testGame.marks),0);
   assert.equal(await snap(),pre);assert.deepEqual(err,[]);await p.close();console.log('PASS',width,height);
 }}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
