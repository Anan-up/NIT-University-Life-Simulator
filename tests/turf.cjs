const assert=require('node:assert/strict');
global.window=global;for(const id of ['core/ns','config/mapData','config/mapCalibration','config/mapOverrides','config/campusMap','game/chaosPhysics','game/turf'])require('../js/'+id+'.js');const T=NLGG.turf;

function pilot(g,i){
 const p=g.p,{dist,axis}=NLGG.chaos;
 if(i%6===0){
   if(!g.dest||g.dest.owner===p.team||g.dest.lock>g.clock||i>=g.next){
     const list=g.nodes.filter(n=>n.owner!==p.team&&n.lock<=g.clock).sort((a,b)=>dist(a,p)-dist(b,p));
     g.dest=list[0]||g.nodes[0];g.next=i+480;
   }
   const q=g.waypoint(p,g.dest),d=dist(p,g.dest),a=axis(p,q),close=d<17;
   g.cmd={x:close?0:Math.cos(a),y:close?0:Math.sin(a),attack:g.actors.some(b=>b.team!==p.team&&dist(b,p)<39),mark:true};
   if(d>71&&dist(p,q)>66)g.action('dash',a);
   if(g.near&&g.near.clash)g.action('call',a);
 }
 g.step(1/60,g.cmd)
}
function advance(g,n,input={}){while(n-->0)g.step(1/60,input)}
for(const role of [0,1]){
 const g=T.create(role,role),visited=new Set(),events=new Set(),owners=new Set();
 assert.equal(g.nodes.length,7);
 assert.equal(g.p.team,role);
 for(let i=0;i<10800;i++){
   pilot(g,i);
   if(g.near)visited.add(g.near.i);
   for(const n of g.nodes)if(n.owner>=0)owners.add(n.owner);
   if(g.bikes.length)events.add('block');
   for(const a of g.actors)if(['proxy','escort','ally'].includes(a.job))events.add(a.job);
   if(g.nodes.some(n=>n.clash))events.add('clash');
   g.fx.length=0;
 }
 assert.equal(visited.size,7);
 assert.equal(g.left,0);assert(g.ended&&g.win);
 assert(g.marks>=5&&g.fights>10&&g.stolen>0);
 assert(g.actors.every(o=>Number.isFinite(o.x+o.y)&&g.clear(o.x,o.y)));
 for(const e of ['proxy','escort','ally','block','clash'])assert(events.has(e),e);
 assert(owners.size>=4);
 const s=JSON.stringify(g.score);g.action('call');advance(g,10);assert.equal(JSON.stringify(g.score),s);
 console.log(role?'狗':'猫',visited.size,'点',g.marks,'次亲占',g.stolen,'单',g.score[role]);
}
let g=T.create(0,0);
advance(g,30,{mark:true});assert(g.nodes[0].amount>0&&g.nodes[0].owner===-1);
advance(g,20);assert(g.nodes[0].amount<.42);
advance(g,95,{mark:true});assert.equal(g.nodes[0].owner,0);
assert(g.align('join',3));assert.equal(g.p.team,3);assert.equal(g.nodes[0].owner,0);
assert(!g.align('spy',1));
advance(g,430);assert(g.align('spy',4));assert.equal(g.mask,4);assert.equal(g.p.team,3);
advance(g,2);g.action('attack');assert(g.reveal>g.clock);
advance(g,430);assert(g.align('flip',0));assert.equal(g.p.team,0);assert.equal(g.mask,-1);assert(g.p.food>0);
g=T.create();g.score[4].chaos=100;assert.equal(g.rank()[0].team,4);
g.nodes[0].owner=2;assert.equal(g.rank()[0].team,2);
g.nodes[1].owner=4;assert.equal(g.rank()[0].team,4);
g=T.create();advance(g,10800);assert.equal(g.win,false);
// 独立验证四类地盘的作用，仅保留测试所需的实体。
for(const node of [0,1,2,3]){
 g=T.create();const n=g.nodes[node],p=g.p;
 g.actors.splice(1);g.food.length=0;p.x=n.x;p.y=n.y;
 n.owner=node===1?0:1;n.seat=10;
 const prior=p.food;advance(g,1);
 if(node===0)assert(p.stun>0&&g.score[1].chaos>0);
 if(node===1)assert(p.food>prior);
 if(node===2)assert(p.food<prior&&g.score[1].chaos===4);
 if(node===3)assert(p.stun>0);
}
console.log('PASS 涂标、实战、阵营、三事件、据点收益、胜负与排名');

