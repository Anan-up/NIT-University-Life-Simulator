const assert=require('node:assert/strict');
global.window=global;
for(const p of ['core/ns','config/mapData','config/mapCalibration','config/mapOverrides','config/campusMap','game/chaosPhysics','game/chaosRun'])require('../js/'+p+'.js');
const C=NLGG.chaos;

const make=()=>C.create('cat',4);
function step(g,n){while(n-->0)g.tick(1/120)}
let g=make(),o=g.nearby();
o.id='desk';g.action('use');g.action('use',Math.PI);
step(g,155);assert(o.block>0&&o.mass===Infinity);
const observer={x:o.x-19,y:o.y};
assert(g.ray(observer,0,39)<=10);
step(g,660);assert(o.block<=0&&Number.isFinite(o.mass));
g=make();o=g.nearby();o.id='foam';g.action('use');g.action('use',0);
step(g,145);
const f=g.fields.find(v=>v.type==='smoke');assert(f);assert.equal(g.ray(f,.2,90),0);
step(g,600);assert(!g.fields.some(v=>v.type==='smoke'));
g=make();
const guard=g.guards[0];
Object.assign(guard,{x:g.p.x+72,y:g.p.y,angle:Math.PI,base:Math.PI,state:'chase',goal:{...g.p},seen:0});
g.heat=15;g.stars=1;g.hunt=true;
g.fields.push({x:g.p.x+32,y:g.p.y,r:46,type:'smoke',age:0,life:5});
step(g,130);assert.equal(guard.state,'search');assert.equal(g.pressure,0);
g=make();g.action('use');g.action('use',0);
const states=new Set(),sounds=new Set();
for(let i=0;i<550;i++){
 step(g,1);assert(g.feed.length<=3);assert(g.events.length<=128);
 for(const k of g.kids)states.add(k.state);
 for(const e of g.events)if(e.type==='sound')sounds.add(e.id);
 g.events.length=0;
}
for(const k of ['walk','startle','flee','watch','film'])assert(states.has(k),k);
for(const k of ['skid','spill','aunt','alarm','snap'])assert(sounds.has(k),k);
assert(g.chains.has('slip'));
g=make();g.action('skill2',0);assert(g.walls.some(w=>w.temporary==='wall'));
step(g,660);assert(!g.walls.some(w=>w.temporary==='wall'));
console.log('PASS 掩体与烟幕、追击丢失、学生五态、阿姨暴走、连锁音效和反馈上限');

