const assert=require('node:assert/strict');
global.window=global;
for(const f of ['core/ns','config/mapData','config/mapCalibration','config/mapOverrides','config/campusMap'])require('../js/'+f);
const {mapGeometry:G,data:{campusMap:C,mapData:M}}=NLGG;
const live=G.exportData(C),empty=G.clearRoads(G.load(live)),raw=G.exportData(empty),blank=G.project(raw);
assert.deepEqual([C.roadPaths.length,C.waypoints.length,C.roadEdges.length,C.parts],[30,85,106,1]);
assert(C.buildingSpots.every(h=>h.waypoint));
for(const a of C.buildingSpots)for(const b of C.buildingSpots)if(a!==b){
 const route=C.pixelPath(a.id,b.id);
 assert(route&&route.length>0&&Number.isFinite(route.length));
 assert.deepEqual(route.points[0],a.anchor);
 assert.deepEqual(route.points.at(-1),b.anchor);
}
assert.deepEqual(live,require('../docs/mapData.json'));
assert(C.freeRoads&&!C.overrideError);
assert.equal(blank.roadPaths.length+blank.waypoints.length+blank.roadEdges.length,0);
assert.equal(C.buildingSpots.length,81);
assert(blank.buildingSpots.every(h=>h.waypoint===null));
assert.equal(blank.pixelPath('d19','teach_14'),null);
const p=(x,y)=>({x,y}),link=id=>({id});
let d=G.extend(empty,null,p(100,100),p(200,100));
d=G.extend(d,'road_1',null,p(200,200));
d=G.extend(d,null,p(400,300),p(550,300));
d=G.bind(d,'d19','pt_1');d=G.bind(d,'se_teach14','pt_5');
assert.equal(G.network(d).parts,2);
assert.equal(G.network(d).pixelPath('d19','teach_14'),null);
d=G.extend(d,null,{x:150,y:100,edge:['pt_1','pt_2']},link('pt_4'));
const route=G.network(d).pixelPath('d19','teach_14');
assert.deepEqual(route.wpIds,['pt_1','pt_6','pt_4','pt_5']);
const detached=G.prune(d,'road_3');
assert.equal(G.network(detached).parts,2);
assert.equal(G.network(detached).pixelPath('d19','teach_14'),null);
assert.equal(G.network(G.prune(d,'road_2')).buildingSpots.find(h=>h.id==='se_teach14').waypoint,null);
d=G.extend(d,'road_1',null,link('pt_1'));
d=G.autoBind(d);
assert.equal(d.buildingSpots.find(h=>h.id==='d19').waypoint,'pt_1');
const layer=G.project(G.exportData(d));
assert.deepEqual(G.exportData(layer),G.exportData(d));
for(const a of M.nodes)for(const b of M.nodes){
 const r=layer.pixelPath(a.id,b.id);assert(Number.isFinite(r.length));
 assert.deepEqual(r.points[0],layer.hotspots.find(h=>h.id===a.id).anchor);
}
assert.deepEqual(G.exportData(G.clearRoads(d)),raw);
assert.deepEqual(G.exportData(C),live);
assert.throws(()=>G.rename(d,'road_1','道路 2'));
assert.throws(()=>G.bind(d,'d19','missing'));
assert.throws(()=>G.extend(empty,null,p(-1,0),p(200,200)));
assert.throws(()=>G.extend(empty,null,p(50,50),p(50,50)));
assert.throws(()=>G.load({...raw,waypoints:[{id:'pt_1',x:1,y:1}]}));
assert.throws(()=>G.load({...raw,links:{link_se_e:'pt_1'}}));
console.log('PASS blank, disconnected and connected routes, closed loops, cleanup, import guards, 6561 route queries');

