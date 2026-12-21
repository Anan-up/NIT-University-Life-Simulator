const assert=require('node:assert/strict');
global.window=global;
for(const p of ['core/ns','config/mapData','config/mapCalibration','config/mapOverrides','config/campusMap','game/chaosPhysics','game/chaosRun'])require('../js/'+p+'.js');
const C=NLGG.chaos;

const step=(g,n,cmd)=>{for(let i=0;i<n&&!g.ending;i++)g.tick(1/120,cmd)};
const spawn=new Set(),decks=new Set(),used=new Set();
for(let i=0;i<60;i++){
 const plan=C.draft(i);assert.deepEqual(plan,C.draft(i));
 assert.equal(new Set(plan.deck).size,3);assert.equal(new Set(plan.order).size,3);assert.equal(new Set(plan.events).size,4);
 spawn.add(plan.spawn[2]);decks.add(plan.deck.join());
}
assert.equal(spawn.size,6);assert(decks.size>15);
for(let i=0;i<30;i++){
 const g=C.create('student',i,1),r=g.run;
 for(const [j,key] of r.deck.entries()){
   if(used.has(key))continue;
   g.action('skill'+j,.2);
   if(!r.cd[j])continue;
   const lock=r.cd[j];
   assert.equal(lock,C.skills[key][2]*(j===1 ? .65 : 1));
   g.action('skill'+j,.2);assert.equal(r.cd[j],lock);
   if(key==='wall')assert(g.walls.some(o=>o.temporary==='wall'));
   if(key==='pot')assert(g.items.some(o=>o.skill&&o.fuse>0));
   if(key==='rush')assert(g.p.dash>0);
   if(key==='sigil')assert(r.fx.some(o=>o.type==='sigil'));
   if(key==='cats')assert.equal(r.fx.filter(o=>o.type==='cats').length,3);
   if(key==='bait')assert(g.fields.some(o=>o.type==='bait'));
   used.add(key);
 }
}
assert.equal(used.size,6);
let g=C.create('student',4);
g.clock=59.998;step(g,2);assert.equal(g.ending,'miss');assert.equal(g.run.grade,'C');
g=C.create('cat',5);g.left=.004;step(g,1);assert.equal(g.ending,'timeout');
for(let k=0;k<3;k++){
 g=C.create('cat',1);g.clock=8;g.run.breaks=2-k;
 const chaser=g.guards[0],p=g.p;
 Object.assign(chaser,{x:p.x+15,y:p.y,angle:Math.PI,down:0,slip:0,state:'chase',seen:g.clock});
 g.stars=1;p.grip=1.199;g.combo=8;g.last=g.clock;g.run.safe=0;g.freeze=0;g.chaos=80;step(g,1);
 assert.equal(g.combo,0);assert.equal(g.chaos,50);
}
assert.equal(g.ending,'caught');
for(const [n,rank] of [[0,'B'],[25000,'A'],[50000,'S']]){
 g=C.create('cat',3);g.run.wave=3;g.run.task='home';g.run.target={x:g.p.x,y:g.p.y};g.score=n;step(g,1);
 assert.equal(g.ending,'win');assert.equal(g.run.grade,rank);
}
// 一整局只发送方向与动作指令，不跳帧或修改局内进度。
function play(seed,role='cat',verbose=false){
 let g=C.create(role,seed),p=g.p,r=g.run;
 const events=new Set(),roster=new Set(),waves=new Set();let multi=1;
 for(let i=0;i<29000&&!g.ending;i++){
  if(i%6===0){
   let d=C.dist(p,r.target),q=r.target;
   if(!g.walkable(p,q,8)||d>125)q=r.route.filter(o=>C.dist(p,o)<95&&g.walkable(p,o,7)).at(-1)||r.route[0]||q;
   let a=C.axis(p,q),hold=r.task==='claim'&&d<19;
   if(p.grip>.2||r.task==='blast'&&d<51&&!r.fuse||!hold&&d>68&&C.dist(p,q)>68&&g.walkable(p,q,9))g.action('dash',a);
   if(i%240===0&&g.hunt)g.action('skill'+(i/240%3),a);
   g.input={x:hold?0:Math.cos(a),y:hold?0:Math.sin(a),aim:a};
   if(verbose&&i%1200===0)console.log(Math.floor(g.clock),r.task,r.count,Math.round(p.x),Math.round(p.y),Math.round(d),r.breaks,g.score);
  }
  g.tick(1/120,g.input);g.events.length=0;
  if(r.incident)events.add(r.incident);
  multi=Math.max(multi,g.multiplier());waves.add(g.stars);
  for(const o of g.guards)roster.add(o.name);
 }
 assert.equal(g.ending,'win');assert(g.clock>=180&&g.clock<=240);
 assert(r.stolen>=5&&r.claims>=5&&r.blasts>=5);assert(multi>1&&multi<=3);
 assert.equal(events.size,4);assert.equal(waves.size,4);
 for(const k of ['保安','宿管','辅导员','巡逻猫','巡逻狗','阿姨'])assert(roster.has(k),k);
 assert(g.bodies.every(o=>[o.x,o.y,o.vx,o.vy].every(Number.isFinite)));
 console.log('真实运行触发连锁',Array.from(g.chains));
 assert(g.chains.size>=3);
 console.log(seed,role,g.ending,Math.floor(g.clock),r.task,r.count,r.breaks,g.score,r.grade,r.claims,r.stolen,r.blasts,g.escapes,r.eventIndex);
}
play(3,'cat');console.log('PASS 抽签、六技能、三波追兵、四事件、失败、脱身、评级与整局撤离');
