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
const N=global.NLGG, S=N.systems, E=N.game.engine, P=S.phone, M=S.mobility, C=N.data.mobility;
S.dorm.init(N.data.dorms);
S.map.initData(N.data.mapData);
S.move.init(); S.assign.init(); S.activity.init(N.data.activities);
S.settlement.init(N.data.timeline,N.data.colleges);
S.save.init({prefix:'test_run_',version:2}); P.init(N.data.phone);

const K=S.cultivation, cfg=N.data.cultivation;
const majors=N.data.colleges.majors.filter(m=>!m.legacyOnly);
function fresh(college='cs',seed='2026'){
 const major=majors.find(m=>m.collegeId===college);
 return E.start({collegeId:college,majorId:major.id,gender:'男',seed}).state;
}
function run(s,pos){
 s.timeIndex=pos;
 const slot={...S.time.now(),position:pos};
 return K.onAction(s,slot);
}
assert.equal(Object.keys(cfg.schools).length,15);
for(const m of majors){
 const s=E.start({collegeId:m.collegeId,majorId:m.id,gender:'男',seed:'2026'}).state;
 assert(s,m.id);assert.equal(s.major,m.id);
 const t=K.tree(s);
 assert.equal(t.nodes.length,6);
 assert(!K.enabled(s));assert(!Object.hasOwn(s,'cultivation'));
 const snapshot=JSON.stringify(s);
 assert.equal(run(s,0),null);assert.equal(JSON.stringify(s),snapshot);
 assert(K.setMode(s,true));assert.equal(K.points(s),1);
 for(const p of cfg.paths){
  const pair=t.nodes.filter(n=>n.path===p.id);
  assert.equal(pair.length,2);assert.equal(pair[1].requires,pair[0].id);
  assert(!K.equip(s,pair[1].id));
 }
 assert(!K.equip(s,'bad'));
}
console.log('PASS',majors.length,'专业 / 15 学院 / 6 组，正常档无附加字段，不能跳级');
const ids=new Set();
for(const [name,t] of Object.entries(cfg.trees)){
 const college=Object.keys(cfg.schools).find(k=>cfg.schools[k]===name);
 for(const n of t.nodes){
  assert(!ids.has(n.id));ids.add(n.id);
  const outcomes=new Set();
  for(let i=1;i<160&&outcomes.size<2;i++){
   const s=fresh(college,'try'+i);
   assert(K.setMode(s,true));
   if(n.requires){
    assert(K.equip(s,n.requires));assert(!K.equip(s,n.id));s.cultivation.actions=4;
   }
   assert(K.equip(s,n.id));
   const before=structuredClone(s),r=run(s,0),c=s.cultivation;
   assert.equal(r.title,n.title);
   assert.deepEqual(r,run(before,0));
   assert.deepEqual(before.cultivation,c);
   assert.equal(c.count,1);assert.equal(c.history[0].bad,r.bad);
   assert.equal(K.remaining(s,n),12);
   const seq=s.phone.seq;
   assert.equal(run(s,0),null);assert.equal(run(s,1)?.result||'','');
   assert.equal(s.phone.seq,seq);assert.equal(c.count,1);
   assert(s.phone.msgs.some(m=>m.text.includes(n.story)));
   if(r.bad&&n.path==='wild'){
    assert(s.phone.groups.counselor.msgs.some(m=>m.text.includes('查水表')));
    assert.equal(c.medals.rebound,0);
    assert.equal(s.phone.msgs.filter(m=>m.title.includes('渡劫现场')).length,1);
   }
   if(r.bad&&n.aftershock){
    assert.equal(c.aftershock.left,1);
    assert(E.save('slot1').ok);const restored=E.load('slot1').state;
    assert.equal(restored.cultivation.aftershock.left,1);
    K.setMode(restored,false);assert.equal(run(restored,2),null);
    K.setMode(restored,true);run(restored,3);
    assert(!restored.cultivation.aftershock);
   }
   if(!r.bad&&n.win.money)assert(s.economy.ledger.find(x=>x.delta===n.win.money&&x.text.includes(n.title)));
   for(const [key,v] of Object.entries(s.attrs)){
    const limit=N.data.colleges.attributeBounds[key];
    if(limit)assert(v>=limit.min&&v<=limit.max,key);
   }
   outcomes.add(r.bad);
  }
  assert.equal(outcomes.size,2,n.id);
 }
}
assert.equal(ids.size,36);
console.log('PASS 36 节点共 72 种成功和反噬结果、同种子、查水表、账单、临时状态与限幅');
let s=fresh();
assert(E.save('slot3').ok);K.setMode(s,true);
assert(K.equip(s,'code_wild1'));assert(!K.equip(s,'code_study1'));
for(let i=0;i<4;i++)run(s,i);
assert.equal(K.points(s),1);assert(K.equip(s,'code_wild2'));
const saved=structuredClone(s.cultivation);
assert(E.save('slot1').ok);
K.setMode(s,false);assert.equal(run(s,4),null);assert.equal(s.cultivation.actions,4);
assert(K.setMode(s,true));assert.deepEqual(saved,s.cultivation);
s=E.load('slot1').state;assert.deepEqual(saved,s.cultivation);
for(let i=4;i<8;i++)run(s,i);
assert.equal(s.cultivation.count,1);
run(s,8);assert.equal(s.cultivation.count,2);
for(let i=9;i<20;i++)run(s,i);
assert.equal(s.cultivation.count,2);
run(s,20);assert.equal(s.cultivation.count,3);
for(const id of ['code_study1','code_study2','code_prank1','code_prank2'])assert(K.equip(s,id));
assert.equal(s.cultivation.medals.expert,20);assert.equal(K.points(s),0);
for(let i=21;i<201;i++)run(s,i);
assert.equal(K.points(s),0);
assert.equal(s.cultivation.history.length,10);
assert.equal(s.phone.msgs.filter(m=>m.title.includes('专业大宗师')).length,1);
assert(!K.enabled(E.load('slot3').state));
console.log('PASS 共享与独立冷却、技能点、切换、旧档与成就去重');
s=fresh();K.setMode(s,true);K.equip(s,'code_wild1');
const lesson=E.context().scheduledClass;
assert(E.moveTo(lesson.nodeId).ok);
assert(E.save('slot1').ok);
const a=E.act('act_class');assert(a.ok&&a.skill);
assert.equal(s.cultivation.actions,1);
assert.equal(s.cultivation.count,1);
const loaded=E.load('slot1').state;
K.setMode(loaded,false);
const b=E.act('act_class');assert(b.ok&&!b.skill);
assert.equal(loaded.cultivation.actions,0);assert.equal(loaded.cultivation.count,0);
assert.equal(s.timeIndex,loaded.timeIndex);
assert.deepEqual(a.late,b.late);
assert(!loaded.phone.msgs.some(m=>m.app==='skills'));
console.log('PASS 正常上课与周计划共用行动入口，停用后无新奖励、消息或额外时间');
