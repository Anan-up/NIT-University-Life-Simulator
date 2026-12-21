const assert=require('node:assert/strict');
global.window=global;
for(const file of ['core/ns','config/mapData','config/mapCalibration','config/mapOverrides','config/campusMap'])require('../js/'+file);
const {mapGeometry:G,data:{mapData:M}}=NLGG;
// 通过旧格式创建学苑餐厅侧路样例，保证旧版校准数据仍可导入。
const v1=G.insert(G.load(G.exportData(M)),'dormLane',3,445.5,680);
const C=G.project(G.exportData(v1));
const src=G.exportData(C),base=G.load(src);
const paths=doc=>doc.roadPaths.map(r=>r.waypointIds);
const ids=(doc,road)=>doc.roadPaths.find(r=>r.id===road).waypointIds;
// 校准图在学苑餐厅侧路增加弯折，其他原有路点次序不变。
assert.deepEqual(base.waypoints.find(w=>w.id==='pt_1'),{id:'pt_1',x:445.5,y:680,campus:'nw'});
let through=0;
for(const a of M.nodes)for(const b of M.nodes){
  const route=M.pixelPath(a.id,b.id).wpIds.flatMap((id,i,seq)=>{
    const pair=[id,seq[i+1]].sort().join(',');
    if(pair==='p458_675,p505_706'){through++;return [id,'pt_1']}
    return [id];
  });
  assert.deepEqual(C.pixelPath(a.id,b.id).wpIds,route);
}
assert(through>0);
let segments=0;
for(const r of base.roadPaths)for(let i=0;i<r.waypointIds.length-1;i++){
  const doc=G.insert(base,r.id,i,100,100);
  assert.equal(doc.waypoints.length,base.waypoints.length+1);
  const id=ids(doc,r.id)[i+1];
  assert.deepEqual(G.exportData(G.remove(doc,id)),src);
  segments++;
}
const shared=G.insert(base,'north2',5,601,622);
const extra=shared.waypoints.at(-1).id;
assert(ids(shared,'westBridge').includes(extra));
assert.deepEqual(G.exportData(G.remove(shared,extra)),src);
let removed=0;
for(const w of base.waypoints){
  if(G.protectedReason(base,w.id)){assert.throws(()=>G.remove(base,w.id));continue}
  const doc=G.remove(base,w.id);
  assert(!paths(doc).flat().includes(w.id));
  assert.equal(G.project(G.exportData(doc)).waypoints.length,base.waypoints.length-1);
  removed++;
}
assert(removed>0);
const doc=G.remove(G.insert(base,'access',0,1673,789),'p375_350');
const edited=G.edit(doc,extra,0,1674,790);
const layer=G.project(G.exportData(edited));
assert.deepEqual(G.exportData(layer),G.exportData(edited));
assert(layer.roadEdges.every(([a,b])=>a!=='p375_350'&&b!=='p375_350'));
assert(layer.roadEdges.some(([a,b])=>b===extra));
for(const [a,b] of [['d22','nw_teach1'],['nw_teach1','d22']]){
  const path=layer.pixelPath(a,b);
  assert(path.points.some(p=>p.join()==='1674,790'));
  assert(!path.wpIds.includes('p375_350'));
}
for(const a of M.nodes)for(const b of M.nodes){
  const route=layer.pixelPath(a.id,b.id);
  assert(Number.isFinite(route.length));
  assert.deepEqual(route.viaLinks,C.pixelPath(a.id,b.id).viaLinks);
}
assert.throws(()=>G.insert(base,'access',0,1661,821));
assert.throws(()=>G.insert(base,'access',0,-1,200));
for(const fn of [
  d=>ids(d,'access').splice(1,0,'unknown'),
  d=>ids(d,'gate').splice(1,0,extra),
  d=>ids(d,'access').pop(),
  d=>d.waypoints.push({id:'pt_99',x:1,y:2}),
  d=>d.waypoints.push({id:extra,x:1,y:2}),
  d=>ids(d,'access').splice(1,1)
]){
 const d=G.exportData(edited);fn(d);assert.throws(()=>G.load(d));
}
assert.deepEqual(G.exportData(C),src);assert.deepEqual(G.exportData(base),src);
console.log('PASS',segments,'segments,',removed,'removable points, shared section sync, 6561 paths and import guards');

