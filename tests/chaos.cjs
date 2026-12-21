const assert=require('node:assert/strict');
global.window=global;
for(const p of ['core/ns','config/mapData','config/mapCalibration','config/mapOverrides','config/campusMap','game/chaosPhysics'])require('../js/'+p+'.js');
const C=NLGG.chaos;
const step=(g,n,input)=>{for(let i=0;i<n&&!g.ending;i++)g.tick(1/120,input)};
const make=()=>C.create('cat',1);
let g=make();
assert.equal(new Set(g.items.map(o=>o.id)).size,7);
step(g,3602);assert.equal(g.ending,'timeout');assert.equal(g.chaos,0);
g=make();step(g,1,{x:1});const v=C.speed(g.p);step(g,6,{x:1});
assert(v>0&&C.speed(g.p)>v);const x=g.p.x;step(g,1);assert(g.p.x>x);
g=make();g.action('ride');assert(g.p.bike);step(g,22,{x:0,y:1});assert(C.speed(g.p)>100);g.action('ride');assert(!g.p.bike);
g=make();const wall=g.walls.find(o=>o.id==='se_canteen2'),cy=(wall.t+wall.b)/2;
assert(!g.visible({x:wall.l-15,y:cy},{x:wall.r+15,y:cy}));
Object.assign(g.p,{x:wall.l-9,y:cy});
g.action('dash',0);step(g,15,{x:1});assert(g.p.x<=wall.l-g.p.radius+.1);
g=make();g.action('use');assert.equal(g.p.held.id,'soup');g.action('use',0);
const modes=new Set(),fields=new Set();let freeze=false;
for(let i=0;i<3602&&!g.ending;i++){
 step(g,1);for(const o of [...g.kids,...g.guards])modes.add(o.state);
 for(const f of g.fields)fields.add(f.type);freeze||=g.freeze>0;
}
assert(freeze&&fields.has('soup'));assert.equal(g.ending,'caught');assert(g.guards.length>3&&g.stars);
for(const name of ['patrol','detect','chase','call','flee','film'])assert(modes.has(name),name);
g=make();const guard=g.guards[0];
Object.assign(g.p,g.bushes[0]);g.heat=15;g.hunt=true;
Object.assign(guard,{state:'chase',goal:{x:g.p.x,y:g.p.y},seen:0});
step(g,340);assert(g.p.hidden);assert.equal(g.escapes,1);assert(['return','patrol'].includes(guard.state));
g=make();const bike=g.items.find(o=>o.id==='bike');Object.assign(bike,g.gates[0],{hot:.9});step(g,1);assert(bike.block>0);
for(const [id,field] of [['foam','smoke'],['meal','bait'],['food','bait'],['pot','flash']]){
 g=make();const item=g.nearby();item.id=id;g.action('use');g.action('use',0);
 if(id==='pot'){assert(item.fuse>0);step(g,45);assert(!item.dead)}
 let seen=false;for(let j=0;j<260;j++){step(g,1);if(g.fields.some(f=>f.type===field)){seen=true;break}}
 assert(seen,id);
}
g=make();g.action('use');g.action('use',0);let d=0;
for(let i=0;i<3602&&!g.ending;i++){
 if(!(i%160)){d+=1.65;g.action('dash',d)}
 if(!(i%80))g.action('use',d);
 step(g,1,{x:Math.cos(d),y:Math.sin(d)});
}
assert.equal(g.ending,'win');assert.equal(g.chaos,100);
assert(g.bodies.every(b=>[b.x,b.y,b.vx,b.vy].every(Number.isFinite)));
console.log('PASS 加速、惯性、建筑遮挡、骑行、七类物品、视线、警戒与追捕、甩脱、通关和两种失败');
