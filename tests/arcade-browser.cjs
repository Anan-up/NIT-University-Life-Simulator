const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const url=mode=>pathToFileURL(path.resolve(__dirname,'../'+mode+'.html')).href;
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 try{
 for(const [width,height,mode] of [[1440,900,'chaos'],[360,740,'turf']]){
   const turf=mode==='turf',p=await b.newPage({viewport:{width,height},isMobile:turf,hasTouch:turf}),err=[];
   p.on('pageerror',e=>{console.error(e);err.push(e.message)});p.setDefaultTimeout(8000);
   const go=q=>turf?p.tap(q):p.click(q);
   const shot=async k=>{if(process.env.ARC_SHOT)await p.screenshot({path:path.resolve(process.env.ARC_SHOT,mode+k+'.png')})};
   await p.goto(url(mode));
   await p.waitForSelector(turf?'#kitty:enabled':'#student:enabled');
   await p.evaluate(()=>{
     const a=NLGG.arcade,begin=a.begin;
     a.begin=(g,...args)=>{window.round=g;return begin(g,...args)};
     localStorage.setItem('original','v37');
   });
   await shot('Intro');
   await go('#arcSeed');await go('#arcDaily');
   assert((await p.inputValue('#arcCode')).startsWith('D-'));
   await go('#arcRandom');const s=await p.inputValue('#arcCode');await go('#arcRandom');
   assert.notEqual(await p.inputValue('#arcCode'),s);
   await p.fill('#arcCode','3');await go('#arcApply');await shot('Dialog');
   await go('#arcClose');
   await go(turf?'#puppy':'#cat');
   if(!turf)await go('#deal button:first-child');
   const state=()=>p.evaluate(()=>[round.meta.seed,round.meta.role,round.run?.deck||round.nodes.map(n=>[n.x,n.y])]);
   const setup=await state();
   assert.equal(setup[0],'3');
   if(turf){
     const source=fs.readFileSync(path.join(__dirname,'turf.cjs'),'utf8');
     await p.evaluate('(()=>{'+source.slice(source.indexOf('function pilot'),source.indexOf('function advance'))+'let g=round;for(let i=0;i<10802&&!g.ended;i++){pilot(g,i);NLGG.arcade.observe(g);g.fx.length=0;}})()');
   }else{
     await p.keyboard.press('2');await p.evaluate(()=>{round.left=.002});
   }
   await p.waitForSelector('#arcShare');await shot('End');
   const result=await p.evaluate(()=>round.meta.result.row);
   assert.equal(result.role,turf?'dog':'cat');assert(result.grade);
   if(turf)assert(result.top.length&&result.seconds===180);
   await go('#arcShare');await shot('Share');
   const [dl]=await Promise.all([p.waitForEvent('download'),go('#arcExport')]);
   const bytes=fs.readFileSync(await dl.path());assert.equal(bytes.toString('ascii',1,4),'PNG');
   assert.equal(bytes.readUInt32BE(16),960);assert.equal(bytes.readUInt32BE(20),1280);
   if(process.env.ARC_SHOT)await dl.saveAs(path.resolve(process.env.ARC_SHOT,mode+'Report.png'));
   await go('#arcTab3');assert.equal(await p.locator('.arc-rank').count(),1);
   await go('#arcTab2');await shot('Closet');
   await p.locator('#archive .arc-grid').nth(turf?1:0).locator('button').nth(1).click();
   await go('#arcClose');await go('#arcRetry');
   assert.deepEqual(await state(),setup);assert.equal(await p.evaluate(()=>round.coat),'#43e6cc');
   await p.reload();await p.waitForSelector('#arcBook');
   assert.equal(await p.evaluate(()=>NLGG.arcade.data.matches),1);
   assert.equal(await p.evaluate(()=>localStorage.getItem('original')),'v37');
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(err,[]);await p.close();console.log('PASS',mode,result);
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

