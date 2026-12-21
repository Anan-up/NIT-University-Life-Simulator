// 本地浏览器回归。临时浏览器上下文，所有下载均读入内存。
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
(async()=>{
  const b=await chromium.launch({headless:true,...process.env.P0_BROWSER?{executablePath:process.env.P0_BROWSER}:{}});
  try{
    const errors=[];
    const p=await b.newPage({viewport:{width:1440,height:920},deviceScaleFactor:1.25,reducedMotion:'reduce'});
    p.setDefaultTimeout(5000);p.on('pageerror',e=>errors.push(String(e)));
    const url=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
    const q=k=>p.locator('[data-cal="'+k+'"]');
    const btn=k=>q(k).click();
    const debug=()=>p.click('[data-map-action=debug]');
    const cv=p.locator('#map');
    const current=()=>p.evaluate(()=>NLGG.systems.map.exportCalibration());
    const state=()=>p.evaluate(()=>JSON.stringify({game:NLGG.game.engine.state(),slots:{...localStorage},
      geometry:NLGG.mapGeometry.exportData(NLGG.data.mapData),plan:NLGG.systems.map.path('d22','nw_teach1')}));
    const point=async(x,y)=>{
      const v=await p.evaluate(()=>NLGG.systems.map.viewport()),r=await cv.boundingBox();
      return [r.x+(x-v.x)*v.z*r.width/2048,r.y+(y-v.y)*v.z*r.height/1346];
    };
    async function drag([x,y],dx,dy){
      await p.mouse.move(...await point(x,y));await p.mouse.down();
      await p.mouse.move(...await point(x+dx,y+dy),{steps:6});await p.mouse.up();
    }
    async function download(key,name){
      const pending=p.waitForEvent('download');await btn(key);const dl=await pending;
      assert.equal(dl.suggestedFilename(),name);
      return fs.readFileSync(await dl.path(),'utf8');
    }
    const spot=async id=>(await current()).buildingSpots.find(h=>h.id===id);
    const load=async data=>q('file').setInputFiles({name:'mapData.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
    // 在单独的浏览器上下文加载 v1 旧路网，验证向后兼容。
    await p.route('**/js/config/mapOverrides.js',route=>route.fulfill({
      contentType:'application/javascript',body:'window.NLGG.data.mapOverrides=NLGG.mapGeometry.exportData(NLGG.data.mapData);'
    }),{times:1});
    await p.goto(url+'?fresh=1');await p.waitForFunction(()=>NLGG.systems.campusMap.isImageReady());
    const before=await state();
    await debug();
    await q('target').selectOption('d19');
    const origin=await spot('d19');
    await p.mouse.click(...await point(...origin.anchor));
    assert.match(await q('live').innerText(),/X 1669\s+Y 942/);
    assert.equal(await q('pinned').inputValue(),'[1669, 942]');
    await btn('copy-point');
    await p.waitForFunction(()=>/已复制|手动复制/.test(document.querySelector('[data-cal=status]').textContent));
    await drag(origin.anchor,7,-4);
    const next=await spot('d19');
    assert.deepEqual(next.anchor,[1676,938]);
    assert.deepEqual(next.poly[0],[origin.poly[0][0]+7,origin.poly[0][1]-4]);
    await drag(next.poly[0],-4,-3);
    const changed=await spot('d19');
    assert.deepEqual(changed.poly[0],[next.poly[0][0]-4,next.poly[0][1]-3]);
    assert.deepEqual(changed.anchor,next.anchor);
    await btn('undo');assert.deepEqual(await spot('d19'),next);
    await btn('redo');assert.deepEqual(await spot('d19'),changed);
    console.log('PASS 点击与坐标复制、中心平移、多边形顶点、撤销和重做');
    await q('target').selectOption('se_stadium');
    const [l,t,w,h]=(await spot('se_stadium')).rect;
    await drag([l,t],3,4);
    assert.deepEqual((await spot('se_stadium')).rect,[l+3,t+4,w-3,h-4]);
    await q('target').selectOption('nw_gate');
    await q('x').fill('380');await q('y').fill('323');await btn('apply');
    await btn('right');assert.deepEqual((await spot('nw_gate')).anchor,[381,323]);
    await q('target').selectOption('link_nw_se');const initialLink=(await spot('link_nw_se')).anchor;await drag(initialLink,3,4);
    const link=await spot('link_nw_se');
    assert.deepEqual(link.anchor,[initialLink[0]+3,initialLink[1]+4]);
    await btn('roads');await q('target').selectOption('access');
    await drag([1681,804],4,-3);
    const s=await current(),j=s.waypoints.find(v=>v.id===s.links.link_se_e);
    assert.deepEqual([j.x,j.y],[1685,801]);assert.deepEqual((await spot('link_se_e')).anchor,[j.x,j.y]);
    console.log('PASS 操场缩放、矩形输入、单像素微调、两处跨区通道');
    const json=JSON.parse(await download('export','mapData.json'));
    assert.deepEqual(json,s);assert.equal(json.buildingSpots.length,81);
    const override=await download('override','mapOverrides.js');
    await btn('reset');await btn('reset');assert.deepEqual(await spot('d19'),origin);
    await load(json);
    await p.waitForFunction(()=>document.querySelector('[data-cal=status]').textContent.includes('已载入'));
    assert.deepEqual(await current(),s);
    await load({...json,waypoints:[]});
    await p.waitForFunction(()=>document.querySelector('[data-cal=status]').textContent.includes('导入失败'));
    assert.deepEqual(await current(),s);
    await p.keyboard.press('Escape');assert(!await p.locator('dialog.cal-dialog').isVisible());
    assert.equal(await state(),before);
    await debug();assert.deepEqual(await current(),s);
    await btn('exit');assert.equal(await state(),before);
    console.log('PASS 下载、重置、回导、无效文件拒绝、面板重开，游戏和存档未变');
    // 用本次导出内容替换测试页此次资源响应，不写入项目。
    await p.route('**/js/config/mapOverrides.js',route=>route.fulfill({body:override,contentType:'application/javascript'}));
    await p.reload();await p.waitForFunction(()=>NLGG.systems.campusMap.isImageReady());
    assert.deepEqual(await current(),s);
    const info=await p.evaluate(()=>{
      const c=NLGG.systems.campusMap;
      return [c.anchorOf('d19'),c.hitTest(1676,938)?.id,c.pixelPath('d22','nw_teach1').points.some(v=>v.join()==='1685,801'),
        NLGG.systems.map.pathMinutes('d22','nw_teach1'),NLGG.systems.map.getNode('d19').anchor];
    });
    assert.deepEqual(info,[[1676,938],'d19',true,43,[1669,942]]);
    for(const [width,height] of [[1366,768],[768,680],[390,844],[360,640]]){
      await p.setViewportSize({width,height});await debug();
      await q('target').selectOption('se_teach14');
      await btn('locate');
      assert(await p.evaluate(()=>Array.from(document.querySelectorAll('.cal-dialog,.cal-panel,.cal-stage')).every(n=>n.scrollWidth<=n.clientWidth+1)));
      await p.mouse.click(...await point(1197,714));
      assert.match(await q('pinned').inputValue(),/1197, 714/);
      await btn('exit');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS 离线覆盖后命中和路线，通勤保持 43 分钟，四种视口无横向溢出');
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
