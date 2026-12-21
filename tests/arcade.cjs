const assert=require('node:assert/strict');
global.window=global;
const db=new Map([['normal-save','keep']]);
global.localStorage={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)};
for(const name of ['core/ns','config/mapData','config/mapCalibration','config/mapOverrides','config/campusMap','game/chaosPhysics','game/chaosRun','game/turf','game/arcade'])require('../js/'+name+'.js');
const {arcade:A,chaos:C,turf:T}=NLGG;
assert.equal(A.day(new Date(2026,1,4)),'D-20260204');
assert.equal(A.normalize(' nit-12b '),'NIT-12B');
const daily=A.day();
assert.deepEqual(C.draft(daily),C.draft(daily));
assert.notDeepEqual(C.draft('NIT-333'),C.draft('NIT-200'));
function create(seed='abc'){
 const g=C.create('student',seed);A.begin(g,'chaos',seed);return g;
}
function done(g,score,outcome='win'){
 g.score=score;g.ending=outcome;g.run.grade='B';
 const result=A.finish(g),s=db.get(A.key);assert.equal(A.finish(g),result);assert.equal(db.get(A.key),s);return result;
}
let g=create();assert.equal(A.finish(g),undefined);
g.clock=6;g.stars=1;A.observe(g);
assert(!g.meta.extra);g.stars=2;A.observe(g);assert(g.meta.extra);
g.run.task='steal';A.observe(g);g.report('trick','boom');g.run.task='claim';A.observe(g);
g.hunt=true;g.p.down=.1;A.observe(g);g.p.down=0;g.hunt=false;g.escapes++;A.observe(g);
g.clock=30.001;g.report('trick','blast');
assert.deepEqual(done(g,888).row.badges,[]);
g=create();g.clock=30;g.report('trick','blast');g.report('trick','blast');
g.run.task='steal';A.observe(g);g.run.task='home';A.observe(g);
g.hunt=true;A.observe(g);g.hunt=false;g.escapes++;A.observe(g);
assert.deepEqual(done(g,222).row.badges.sort(),['clean','ghost','quick','takeaway']);
assert.equal(A.records('chaos').length,1);assert.equal(A.records('chaos')[0].score,888);
assert.equal(done(create(),999).better,true);assert.equal(A.data.matches,3);
assert.equal(A.total('skills'),0);
for(let i=0;i<40&&A.total('skills')<6;i++){
 const a=create(i),b=C.create('student',i);
 for(const q of [0,1,2])for(const group of [a,b])group.action('skill'+q,.2);
 for(let j=0;j<45;j++){a.tick(1/120,{});A.observe(a);b.tick(1/120,{})}
 assert.deepEqual([a.p.x,a.p.y,a.score,a.stars,a.run.deck,a.run.target],[b.p.x,b.p.y,b.score,b.stars,b.run.deck,b.run.target]);
 A.flush(a);
}
assert.equal(A.total('skills'),6);A.equip('wizard');assert.equal(A.read().title,'wizard');
const first=JSON.stringify(A.data.book['tricks.blast']);
for(const ending of ['miss','caught','timeout'])done(create(ending),120,ending);
assert(!A.canUse('ice','dog'));
for(const win of [true,false]){
 const t=T.create(1,daily);A.begin(t,'turf',daily);
 t.action('call');assert(t.meta.counts.call===1);t.action('call');assert.equal(t.meta.counts.call,1);
 assert(t.align('spy',3));assert.equal(t.align('flip',1),false);
 t.marks=1;t.report('mark',1);t.score[1].points=6;A.observe(t);assert(!t.meta.badges.size);
 if(win)t.score[1].points=7;
 t.clock=180;t.win=win;t.ended=true;
 const r=A.finish(t);assert.equal(r.better,win);
 assert.equal(A.finish(t),r);
}
A.equip('berry','dog');assert.equal(A.skin('dog'),'berry');assert.equal(A.skin('cat'),'basic');
assert.equal(A.read().rep[1],18);assert.equal(A.total('endings'),6);assert.equal(A.total('challenges'),5);
assert.equal(A.records('turf').length,1);assert.equal(A.records('turf')[0].points,7);
assert.equal(first,JSON.stringify(A.data.book['tricks.blast']));
assert.equal(db.get('normal-save'),'keep');
localStorage.setItem=()=>{throw Error('storage blocked')};
assert.doesNotThrow(()=>done(create(),42));assert(A.offline);
console.log('PASS seed parity, real skills, 5 badges, exclusions, idempotency, first discoveries, PB, reputation, wardrobe and storage fallback');

