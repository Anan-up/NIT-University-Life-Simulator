// 使用首页的实际脚本顺序，排除依赖 DOM 的 UI。
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname,'..');
global.window = global;
const storage = new Map();
global.localStorage = {
  get length(){return storage.size;}, key:i=>[...storage.keys()][i],
  setItem:(k,v)=>storage.set(k,String(v)), getItem:k=>storage.get(k) ?? null, removeItem:k=>storage.delete(k)
};
for (const [,f] of fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script src="([^"]+)"/g)) {
  if (!f.endsWith('UI.js')) require(path.join(root,f));
}
const N=global.NLGG, S=N.systems, E=N.game.engine, P=S.phone;
S.dorm.init(N.data.dorms);
S.map.initData(N.data.mapData);
S.move.init(); S.assign.init(); S.activity.init(N.data.activities);
S.settlement.init(N.data.timeline,N.data.colleges);
S.save.init({prefix:'test_run_',version:2}); P.init(N.data.phone);

const D=N.data, CM=D.campusMap, CS=S.campusMap, BASE=CM.base, M=D.mapData;
const W=BASE.width,H=BASE.height;
assert.deepEqual(N.mapGeometry.exportData(CM),require('../docs/mapData.json'),'当前覆盖层与本版校准文件一致');
const groups = [];
function group(name, fn) {
  const checks = [];
  function ok(cond, text) { checks.push({ ok: !!cond, text: text }); }
  try { fn(ok); } catch (e) { checks.push({ ok: false, text: '异常：' + e.message }); }
  groups.push({ name: name, checks: checks });
}

const hotspots = CS.getHotspots();
const waypoints = CS.getWaypoints();
const byId = {};
hotspots.forEach(function (h) { byId[h.buildingId] = h; });

// ---------------------------------------------------------------------------
group('A1 · 热区与节点一一对应', function (ok) {
  const nodeIds = new Set(M.nodes.map(function (n) { return n.id; }));
  const hsIds = new Set(hotspots.map(function (h) { return h.buildingId; }));
  const missing = M.nodes.filter(function (n) { return !hsIds.has(n.id); }).map(function (n) { return n.id; });
  const extra = hotspots.filter(function (h) { return !nodeIds.has(h.buildingId); }).map(function (h) { return h.buildingId; });
  ok(hotspots.length === 81, '热区 81 个（当前 ' + hotspots.length + '）');
  ok(missing.length === 0, 'mapData 的 81 个节点都有热区（缺 ' + missing.length + (missing.length ? '：' + missing.join(',') : '') + '）');
  ok(extra.length === 0, '没有多余热区（多 ' + extra.length + '）');
  const mismatch = hotspots.filter(function (h) {
    const n = M.nodes.find(function (x) { return x.id === h.buildingId; });
    return !n || n.name !== h.name || n.type !== h.type || (n.campus || null) !== (h.campus || null);
  }).map(function (h) { return h.buildingId; });
  ok(mismatch.length === 0, '名称 / 类型 / 校区与节点一致（不一致 ' + mismatch.length + (mismatch.length ? '：' + mismatch.join(',') : '') + '）');
  const badField = hotspots.filter(function (h) {
    return !h.buildingId || !h.name || !('campus' in h) || !Array.isArray(h.rect) || h.rect.length !== 4;
  }).length;
  ok(badField === 0, '每个热区都有 buildingId / name / campus / rect（缺字段 ' + badField + '）');
});

group('A2 · 热区边界及覆盖层点击优先级', function (ok) {
  const badAnchor = hotspots.filter(function (h) { return !CS.contains(h, h.anchor[0], h.anchor[1]); }).map(function (h) { return h.buildingId; });
  ok(badAnchor.length === 0, '81 个 anchor 都落在自己热区内（越界 ' + badAnchor.length + (badAnchor.length ? '：' + badAnchor.join(',') : '') + '）');
  const oob = hotspots.filter(function (h) {
    const r = h.rect;
    return r[0] < 0 || r[1] < 0 || r[0] + r[2] > W || r[1] + r[3] > H;
  }).map(function (h) { return h.buildingId; });
  ok(oob.length === 0, '热区都在世界 ' + W + '×' + H + ' 内（越界 ' + oob.length + '）');
  function scan(spots,active){
  const overlaps = [];
  for(const a of spots)for(const b of spots){
    if(a.id>=b.id)continue;
    const [ax,ay,aw,ah]=a.rect,[bx,by,bw,bh]=b.rect;
    let area=0;
    for(let x=Math.max(ax,bx);x<Math.min(ax+aw,bx+bw);x++)
      for(let y=Math.max(ay,by);y<Math.min(ay+ah,by+bh);y++)
        if(CS.contains(a,x,y)&&CS.contains(b,x,y)){
          area++;
          if(active){
            const expected=aw*ah<=bw*bh?a:b;
            assert.equal(CS.hitTest(x,y)?.id,expected.id,'重叠区应按较小热区优先命中');
          }
        }
    if(area)overlaps.push(a.id+' / '+b.id+' '+area+' px²');
  }
  return overlaps;
  }
  const overlaps=scan(M.buildingSpots,false);
  ok(!overlaps.length,'原始热区逐像素采样，无争用 '+overlaps.join(', '));
  const shared=scan(hotspots,true);
  if(shared.length)console.warn('注意：当前覆盖层有重叠，点击优先选中较小热区。'+shared.join(', '));
  ok(hotspots.every(h=>hotspots.filter(o=>CS.contains(o,h.x,h.y)).length===1),'覆盖层的所有中心点均无争用');
  const shapes = { rect: 0, ellipse: 0, poly: 0 };
  hotspots.forEach(function (h) { const s = h.shape || 'rect'; shapes[s] = (shapes[s] || 0) + 1; });
  ok(shapes.rect>0 && shapes.ellipse===3 && shapes.poly>=48, '三种形状与三个操场（当前 ' + JSON.stringify(shapes) + '）');
});

group('A3 · 楼号与热区',ok=>{
  ok(W===2048&&H===1346&&[BASE.src,BASE.reference].every(f=>fs.existsSync(path.join(root,f))),'两张原图及画布尺寸');
  const legend=new Set(hotspots.map(h=>h.legend));
  ok(Array.from({length:69},(_,i)=>legend.has(i+1)).every(Boolean),'图例 1 至 69 完整');
  ok(hotspots.every(h=>CS.hitTest(h.x,h.y)?.id===h.id),'所有锚点唯一命中对应建筑');
  ok(!CS.hitTest(900,80)&&!CS.hitTest(1200,967),'校徽、湖中空白不命中');
  ok(hotspots.filter(h=>h.campus).every(h=>CS.contains(M.campusBounds.find(c=>c.id===h.campus),h.x,h.y)),'所有落点均在所属校区范围内');
  for(const [id,x,y,k] of [['d19',1669,942,50],['d20',1634,962,49],['d21',1589,979,48],['se_teach14',1197,714,30],['se_lib',1265,1012,36],['nw_gate',375,324,null],['e_gate',1706,775,null],['se_gate',1683,895,null],['d22',1884,571,61],['teach_20',1809,630,59]]){
    const h=CS.hitTest(x,y);ok(h?.id===id&&h.legend===k,id+' 命中 '+x+', '+y);
  }
  ok(S.map.getNode('teach_14').id==='se_teach14'&&S.map.findNode('14号教学楼').college==='计算机与软件学院'&&S.map.findNode('14#').id==='d14','14 教与 14# 宿舍分开');
  ok(Array.from({length:23},(_,i)=>S.map.getNode('teach_'+(i+1))?.name===(i+1)+'#教学楼').every(Boolean),'1 至 23 教学楼按楼号查询');
  ok(CS.calibrationReport().metersPerPixel===null,'不沿用旧图米制标定');
});
group('B1 · 路网与跨区',ok=>{
  if(CM.freeRoads){
    const network=N.mapGeometry.network(CM);
    ok(!CM.overrideError&&network.roadEdges.length===CM.roadEdges.length,'自绘路网载入成功');
    ok(CM.roadEdges.every(([a,b])=>network.component.get(a)===network.component.get(b)),'路段引用有效');
    ok(hotspots.every(h=>h.waypoint===null||network.component.has(h.waypoint)),'入口引用有效或待绑定');
    let bad=0;
    for(const a of hotspots)for(const b of hotspots)if(a!==b){
      const plan=S.map.path(a.id,b.id),draw=CS.routeForNodes(plan.nodes),r=CS.pixelPath(a.id,b.id);
      const expected=a.waypoint&&b.waypoint&&network.component.get(a.waypoint)===network.component.get(b.waypoint);
      if(Boolean(expected)!==!!r||(!r&&draw.length)||r&&(!Number.isFinite(r.length)||draw[0].join()!==a.anchor.join()||draw.at(-1).join()!==b.anchor.join()))bad++;
      const cost=plan.segments.reduce((sum,s)=>sum+Math.max(1,Math.ceil(M.pixelPath(s.from,s.to).length/M.pixelsPerMinute)),0);
      if(Math.round(M.pixelPath(a.id,b.id).length)!==plan.distance||cost!==plan.minutes||S.map.pathMinutes(b.id,a.id)!==cost)bad++;
    }
    ok(!bad,'6480 条路线检查，未连通不绘制，通勤分钟不变');
    ok(S.map.path('d22','nw_teach1').minutes===43,'跨区通勤时间不变');
    return;
  }
  const ids=new Set(waypoints.map(w=>w.id));
  ok(ids.size===waypoints.length&&hotspots.every(h=>ids.has(h.waypoint)),'每个入口有对应道路');
  ok(CM.roadEdges.every(([a,b])=>a!==b&&ids.has(a)&&ids.has(b)),'道路引用合法');
  ok(Object.values(CM.links).every(k=>ids.has(k)),'跨校区通道落在路网上');
  const p=CS.pixelPath('d22','nw_teach1');
  ok(p.viaLinks.join()==='link_se_e,link_nw_se'&&p.crossCampus,'东校区到西北校区经过两个通道');
  ok(S.map.path('d22','nw_teach1').minutes===43,'保留跨区步行参考时间');
  ok(!CS.pixelPath('dorm_19','teach_14').crossCampus,'19# 到 14 教同校区');
  ok(S.map.pathMinutes('d22','e_teach5')<S.map.pathMinutes('d22','se_lib')&&S.map.pathMinutes('d22','se_lib')<43,'东区近程、东南图书馆、西北校区耗时递增');
  let bad=0,total=0;
  for(const a of hotspots)for(const b of hotspots){
    if(a===b)continue;total++;
    const plan=S.map.path(a.id,b.id),px=CS.pixelPath(a.id,b.id),draw=CS.routeForNodes(plan.nodes);
    const len=draw.slice(1).reduce((sum,[x,y],i)=>sum+Math.hypot(x-draw[i][0],y-draw[i][1]),0);
    const cost=plan.segments.reduce((sum,s)=>sum+Math.max(1,Math.ceil(M.pixelPath(s.from,s.to).length/M.pixelsPerMinute)),0);
    if(Math.abs(px.length-len)>1e-6||Math.round(M.pixelPath(a.id,b.id).length)!==plan.distance||cost!==plan.minutes||
      S.map.pathMinutes(b.id,a.id)!==cost||draw[0].join()!=a.anchor.join()||draw.at(-1).join()!=b.anchor.join())bad++;
  }
  ok(!bad,total+' 条路线的动画匹配覆盖层，分段计费匹配原路网，反向对称，错误 '+bad);
});
group('C1 · 宿舍出生点', function (ok) {
  const spots = CS.dormSpots();
  const dormNodes = hotspots.filter(function (h) { return h.type === 'dorm'; });
  ok(spots.length === 25, '宿舍出生点 25 个（当前 ' + spots.length + '）');
  ok(spots.length === dormNodes.length, '与 type:dorm 的热区数量一致（' + dormNodes.length + '）');
  ok(D.dorms.list.length === 25, '与 dorms 配置 25 栋一致（当前 ' + D.dorms.list.length + '）');
  const ids = new Set(spots.map(function (s) { return s.dormId; }));
  ok(ids.size === 25, 'dormId 不重复（去重后 ' + ids.size + '）');
  const bad = spots.filter(function (s) { return !CS.contains(byId[s.dormId], s.x, s.y); }).length;
  ok(bad === 0, '每个出生点坐标都在对应宿舍热区内（异常 ' + bad + '）');
  const s19 = CS.dormSpawn('19#');
  ok(s19 && s19.dormId === 'd19' && s19.x === 1669 && s19.y === 942 && s19.campus === 'se',
    'dormSpawn("19#") → d19 / (1669,942) / 东南校区');
  ok(CS.dormSpawn('19').dormId === 'd19' && CS.dormSpawn('d19').dormId === 'd19' && CS.dormSpawn('十九号公寓').dormId === 'd19',
    'dormSpawn 兼容 "19" / "d19" / 楼名或别名（"十九号公寓"）三种写法');
  ok(!CS.dormSpawn('99#'), '不存在的楼号返回 null');
  const s22 = CS.dormSpawn('22#');
  ok(s22 && s22.campus === 'e' && s22.x===1884&&s22.y===571, 'dormSpawn("22#") 落在东校区（x=' + (s22 && s22.x) + '）');
  ok(spots.filter(function (s) { return s.campus === 'se'; }).length === 11 &&
     spots.filter(function (s) { return s.campus === 'nw'; }).length === 10 &&
     spots.filter(function (s) { return s.campus === 'e'; }).length === 4,
    '宿舍点按校区分布：东南 11 / 西北 10 / 东 4');
});

// ---------------------------------------------------------------------------
group('D1 · 实际分配、地点和存读档',ok=>{
  const want={d11:[1615,837],d12:[1597,794],d17:[1539,663],d22:[1884,571]};
  const seen={};
  for(let i=1;i<150&&Object.keys(seen).length<4;i++){
    const comm=i===1;
    const st=E.start({collegeId:comm?'comm':'cs',majorId:comm?'m_chn':'m_cs',gender:'男',seed:i}).state;
    const id=st.dorm;
    if(seen[id])continue;
    seen[id]=i;
    ok(id===st.nodeId&&!!want[id]&&CS.anchorOf(id).join()===want[id].join()&&(comm?id==='d22':id!=='d22'),id+' 实际出生，seed '+i);
  }
  ok(Object.keys(want).every(id=>seen[id]),'三栋计软男宿舍和传媒男 22# 均有实测');
  ok(M.dormSpots.every(h=>CS.dormSpawn('dorm_'+h.id.slice(1)).dormId===h.id),'25 栋宿舍别名');
  for(const [id,act] of [['se_teach14','act_class'],['se_lib','act_library'],['teach_20','act_class'],['e_club','act_club'],['se_gym','act_ball'],['e_canteen3','act_meal']]){
    const mv=E.moveTo(id);ok(mv.ok&&E.optionsAt().some(o=>o.activity.id===act),id+' 有对应活动 '+act);
    const saved=E.save('slot1');const r=E.load('slot1');
    ok(saved.persisted&&r.ok&&r.state.nodeId===id&&CS.anchorOf(r.state.nodeId).join()===byId[id].anchor.join(),id+' 读档定位');
  }
});
let total = 0, passCount = 0;
groups.forEach(function (g) {
  const okCount = g.checks.filter(function (c) { return c.ok; }).length;
  console.log('\n=== 阶段7 · ' + g.name + ' === ' + (okCount === g.checks.length ? 'PASS' : 'FAIL'));
  g.checks.forEach(function (c) {
    total++;
    if (c.ok) passCount++;
    console.log((c.ok ? '  ✓ ' : '  ✗ ') + c.text);
  });
});
const allPass = passCount === total;
console.log('\n==============================');
console.log('阶段7 地图自检：' + (allPass ? 'PASS' : 'FAIL') + ' · ' + groups.filter(function (g) {
  return g.checks.every(function (c) { return c.ok; });
}).length + '/' + groups.length + ' 组 · ' + passCount + '/' + total + ' 条断言');
process.exit(allPass ? 0 : 1);
