const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 try{
 for(const [width,height] of [[1440,900],[360,740]]){
  const mobile=width<700,p=await b.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile});
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});p.setDefaultTimeout(4500);
  const q=k=>p.locator('[data-cal="'+k+'"]'),btn=k=>mobile?q(k).tap():q(k).click();
  const data=()=>p.evaluate(()=>NLGG.systems.map.exportCalibration());
  const shot=async k=>{if(process.env.ROAD_SHOT)await p.screenshot({path:path.resolve(process.env.ROAD_SHOT,'network'+width+k+'.png')})};
  const point=async(x,y)=>{
    const v=await p.evaluate(()=>NLGG.systems.map.viewport()),r=await p.locator('#map').boundingBox();
    const a=r.x+(x-v.x)*v.z*r.width/2048,c=r.y+(y-v.y)*v.z*r.height/1346;
    assert(a>=r.x&&a<r.x+r.width&&c>=r.y&&c<r.y+r.height);
    if(mobile)await p.touchscreen.tap(a,c);else await p.mouse.click(a,c);
  };
  const dbl=async k=>{await btn(k);await btn(k)};
  await p.goto(pathToFileURL(path.resolve(__dirname,'../map.html')).href+'?calibrate=1');
  await p.waitForFunction(()=>NLGG.systems.campusMap.isImageReady());
  const live=await data();assert.equal(live.waypoints.length,85);assert.equal(live.roadPaths.length,30);
  assert(live.buildingSpots.every(h=>h.waypoint));
  await btn('roads');await dbl('clear');
  const original=await data();assert.equal(original.waypoints.length,0);assert.equal(original.buildingSpots.length,81);
  await btn('roads');await shot('Empty');
  await btn('new-road');await point(550,600);await point(1000,600);await point(1500,600);await btn('finish');
  assert.equal((await data()).waypoints.length,3);
  await q('road-name').fill('主干道');await btn('rename');
  await btn('extend');await point(1800,900);await btn('finish');
  assert.equal((await data()).roadPaths[0].name,'主干道');
  assert.equal((await data()).waypoints.length,4);
  await btn('new-road');await point(770,600);await point(780,900);await btn('finish');
  const branch=await data();
  assert.equal(branch.roadPaths[0].waypointIds.length,5);assert.equal(branch.waypoints.length,6);
  assert.equal(branch.roadPaths[1].waypointIds[0],branch.roadPaths[0].waypointIds[1]);
  await btn('new-road');await point(1000,600);await point(1200,880);await btn('finish');
  assert.equal((await data()).waypoints.length,7);
  await btn('undo');assert.deepEqual(await data(),branch);await btn('redo');
  await shot('Road');
  await btn('spots');await p.locator('[data-map-action=reset]').click();
  await btn('bind');await point(1800,900);
  assert.equal((await data()).buildingSpots.find(h=>h.id==='d19').waypoint,'pt_4');
  await dbl('autobind');await btn('inspect');await btn('preview');
  assert.match(await q('result').textContent(),/px/);
  assert(await p.evaluate(()=>Array.from(document.querySelectorAll('.cal-panel,.cal-dialog,.cal-stage')).every(e=>e.scrollWidth<=e.clientWidth+1)));
  const saved=await data();assert(saved.buildingSpots.every(h=>h.waypoint));
  await btn('save');await dbl('clear');assert.deepEqual(await data(),original);
  await btn('undo');assert.deepEqual(await data(),saved);
  await p.reload();await p.waitForFunction(()=>NLGG.systems.campusMap.isImageReady());
  assert.deepEqual(await data(),live);
  await dbl('recover');assert.deepEqual(await data(),saved);
  const [dl]=await Promise.all([p.waitForEvent('download'),btn('override')]);
  const override=fs.readFileSync(await dl.path(),'utf8');
  await btn('roads');await dbl('delete-road');assert.equal((await data()).roadPaths.length,2);
  await btn('undo');assert.deepEqual(await data(),saved);
  await p.route('**/js/config/mapOverrides.js',r=>r.fulfill({body:override,contentType:'application/javascript'}));
  await p.reload();await p.waitForFunction(()=>NLGG.systems.campusMap.isImageReady());
  assert.deepEqual(await data(),saved);
  assert(await p.evaluate(()=>NLGG.systems.campusMap.pixelPath('d19','se_teach14').wpIds.includes('pt_4')));
  assert.deepEqual(errors,[]);await p.close();console.log('PASS',width,'blank / draw / branch / bind / preview / save / clear / undo / reload / override');
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

