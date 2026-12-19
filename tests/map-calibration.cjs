// 离线数据回归。只使用 Node 内置库。
const assert=require('node:assert/strict');
global.window=global;
for(const f of ['core/ns','config/mapData','config/mapCalibration','config/mapOverrides','config/campusMap','systems/campusMapSystem','systems/mapSystem']){
  require('../js/'+f);
}
const N=global.NLGG,G=N.mapGeometry,M=N.data.mapData,C=N.systems.campusMap;
const source=G.exportData(M),before=JSON.stringify(source);
const initial=G.load(source);
assert.equal(initial.buildingSpots.length,81);
assert.equal(initial.waypoints.length,160);
assert.equal(source.roadPaths.length,35);
assert.deepEqual(G.exportData(initial),source);
assert.equal(source.buildingSpots.filter(s=>s.type==='dorm').length,25);
assert.equal(source.buildingSpots.filter(s=>s.type==='teach').length,23);
for(const id of ['se_lib','se_gym','nw_canteen1','se_canteen2','e_canteen3','nw_gate','e_gate','se_gate','nw_field','se_stadium','e_field','link_nw_se','link_se_e']){
  assert(source.buildingSpots.some(h=>h.id===id),id);
}
let handles=0;
for(const [i,h] of initial.buildingSpots.entries()){
  const next=G.edit(initial,h.id,0,h.x+1,h.y-1);
  const shifted=next.buildingSpots[i];
  assert.deepEqual(shifted.anchor,[h.x+1,h.y-1]);
  assert.equal(shifted.shape,h.shape);
  assert.equal(shifted.id,h.id);
  const original=G.handles(h);
  const moved=G.handles(shifted);
  for(const [k,[x,y]] of original.entries()){
    assert(Math.abs(moved[k][0]-(x+1))<1e-6&&Math.abs(moved[k][1]-(y-1))<1e-6);
    handles++;
    if(k){
      const resized=G.edit(initial,h.id,k,x+.25,y+.25).buildingSpots[i];
      const pos=G.handles(resized)[k];
      assert(Math.abs(pos[0]-x-.25)<1e-6&&Math.abs(pos[1]-y-.25)<1e-6);
      assert.deepEqual(resized.anchor,h.anchor);
    }
  }
}
console.log('PASS 81 个热区，'+handles+' 个控制点，矩形、多边形、椭圆');
for(const [id,wpId] of Object.entries(M.links)){
  const w=initial.waypoints.find(w=>w.id===wpId);
  for(const key of [id,wpId]){
    const next=G.edit(initial,key,0,w.x+2,w.y-3),data=G.exportData(next);
    const layer=G.project(data);
    C.init({...N.data.campusMap,...layer});
    const dest=[w.x+2,w.y-3];
    assert.deepEqual(C.anchorOf(id),dest);
    const affected=G.roads.filter(r=>r.waypointIds.includes(wpId));assert(affected.length>=2);
    for(const r of affected){
      const p=layer.roadPaths.find(path=>path.id===r.id);
      assert.deepEqual(p.points[r.waypointIds.indexOf(wpId)],dest);
    }
    assert(C.pixelPath('d22','nw_teach1').points.some(p=>p.join()===dest.join()));
  }
}
for(const w of initial.waypoints){
  const next=G.edit(initial,w.id,0,w.x+.5,w.y+.5);
  assert.equal(next.waypoints.find(v=>v.id===w.id).x,w.x+.5);
}
console.log('PASS 160 个路点与两条通道，双向同步、覆盖后路线');
const bad=modify=>{const payload=structuredClone(source);modify(payload);assert.throws(()=>G.load(payload));};
bad(p=>p.buildingSpots.pop());bad(p=>p.buildingSpots[0].id='wrong');
bad(p=>p.waypoints[0].x=-1);bad(p=>p.roadPaths[0].waypointIds.reverse());
bad(p=>p.buildingSpots[0].poly.reverse().splice(0,2,...p.buildingSpots[0].poly.slice(0,2).reverse()));
bad(p=>p.buildingSpots[0].anchor=[1,1]);bad(p=>p.buildingSpots.find(h=>h.type==='link').anchor[0]++);
assert.equal(JSON.stringify(G.exportData(M)),before);
assert.equal(JSON.stringify(G.exportData(initial)),before);
console.log('PASS 拒绝缺项、越界、交叉、拓扑或通道不一致，原数据完整');
