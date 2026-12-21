const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 try{
  for(const [width,height] of [[1440,900],[360,740]]){
   const mobile=width<700,p=await b.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5000);
   const q=k=>p.locator('[data-cal="'+k+'"]');
   const btn=k=>mobile?q(k).tap():q(k).click();
   const data=()=>p.evaluate(()=>NLGG.systems.map.exportCalibration());
   const save=async k=>{
     const [dl]=await Promise.all([p.waitForEvent('download'),btn(k)]);
     return fs.readFileSync(await dl.path(),'utf8');
   };
    // 在单独的浏览器上下文加载 v1 旧路网，验证向后兼容。
    await p.route('**/js/config/mapOverrides.js',route=>route.fulfill({
      contentType:'application/javascript',body:'window.NLGG.data.mapOverrides=NLGG.mapGeometry.exportData(NLGG.data.mapData);'
    }),{times:1});
    await p.goto(pathToFileURL(path.resolve(__dirname,'../map.html')).href+'?calibrate=1');
   await p.waitForFunction(()=>NLGG.systems.campusMap.isImageReady());
   await btn('roads');
   await q('target').selectOption('access');
   const original=await data();
   assert.equal(await q('remove').isDisabled(),true);
   await btn('add');
   assert.equal((await data()).waypoints.length,original.waypoints.length+1);
   assert.equal(await q('handle').inputValue(),'1');
   assert.equal(await q('remove').isEnabled(),true);
   if(process.env.ROAD_SHOT)await p.screenshot({path:path.resolve(process.env.ROAD_SHOT,'road'+width+'.png')});
   await btn('right');await btn('remove');
   assert.deepEqual(await data(),original);
   await btn('undo');assert.equal((await data()).waypoints.at(-1).x,1672);
   await btn('redo');assert.deepEqual(await data(),original);
   await btn('place');
   const v=await p.evaluate(()=>NLGG.systems.map.viewport()),r=await p.locator('#map').boundingBox();
   const x=r.x+(1660-v.x)*v.z*r.width/2048,y=r.y+(793-v.y)*v.z*r.height/1346;
   if(mobile)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
   const inserted=(await data()).waypoints.at(-1);
   assert(!original.waypoints.some(w=>w.id===inserted.id));
   assert(Math.abs(inserted.x-1660)<=2&&Math.abs(inserted.y-793)<=2);
   await q('target').selectOption('north');await q('handle').selectOption('1');await btn('remove');
   const modified=await data();
   assert.equal(modified.waypoints.length,original.waypoints.length);
   assert.equal(modified.waypoints.some(w=>w.id==='p375_350'),false);
   assert(await p.evaluate(()=>Array.from(document.querySelectorAll('.cal-panel,.cal-dialog,.cal-stage')).every(e=>e.scrollWidth<=e.clientWidth+1)));
   const json=await save('export'),override=await save('override');
   assert.deepEqual(JSON.parse(json),modified);
   await btn('reset');await btn('reset');assert.deepEqual(await data(),original);
   await q('file').setInputFiles({name:'mapData.json',mimeType:'application/json',buffer:Buffer.from(json)});
   await p.waitForFunction(()=>document.querySelector('[data-cal=status]').textContent.includes('已载入'));
   assert.deepEqual(await data(),modified);
   await btn('exit');
   await p.route('**/js/config/mapOverrides.js',r=>r.fulfill({body:override,contentType:'application/javascript'}));
   await p.reload();await p.waitForFunction(()=>NLGG.systems.campusMap.isImageReady());
   assert.deepEqual(await data(),modified);
   assert(await p.evaluate(id=>NLGG.systems.campusMap.pixelPath('d22','nw_teach1').wpIds.includes(id),inserted.id));
   assert.deepEqual(errors,[]);
   await p.close();console.log('PASS',width,'road controls, tap, undo/redo, JSON import, override and travel');
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

