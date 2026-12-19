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
const fresh=()=>E.start({collegeId:'cs', majorId:'m_cs', gender:'男', seed:2026}).state;
function step(n) { while(n--) assert(E.wait().ok); }
function east(business=false) {
  const s=business ? E.start({collegeId:'biz',majorId:'m_biz',gender:'男',seed:2026}).state : fresh();
  assert(S.move.changeDorm(s,'d22').ok);
  assert.equal(s.nodeId,'d22');
  return s;
}
const chance=C.rainChance;
C.rainChance=0;
for (const mode of ['walk','bike','ebike','bus']) {
  const s=east(), m=C.modes[mode];
  if (m.price) assert(!M.choose(s,mode,false).ok);
  assert(M.choose(s,mode,!!m.price).ok);
  if (m.price) assert(!M.choose(s,mode,true).ok);
  const before=JSON.stringify(s);
  const q=S.move.preview(s,'nw_teach1');
  assert.equal(before,JSON.stringify(s));
  const trip=E.moveTo('nw_teach1');
  assert.equal(trip.cost,q.cost);
  assert.equal(trip.cost,({walk:43,bike:23,ebike:15,bus:12})[mode]);
  assert.equal(s.attrs.money,1500-(m.price||0)-m.fare);
  assert.equal(s.attrs.energy,75-q.energy);
  assert.equal(s.slotMinutes,trip.cost);
  assert.equal(s.timeIndex,0);
  assert.equal(trip.path.nodes.filter(n=>n.startsWith('link_')).length,2);
  if (m.fare) assert.equal(s.phone.card.log[0].delta,-m.fare);
  console.log(m.name, q.cost, '分钟，候车', q.wait);
}
let s=east();
M.choose(s,'bus');
s.slotMinutes=3;
assert.equal(S.move.preview(s,'nw_teach1').wait,11);
assert.equal(S.move.preview(s,'e_field').mode,'walk');
s.attrs.money=1;
const snapshot=JSON.stringify(s);
assert(!E.moveTo('nw_teach1').ok);
assert(!M.choose(s,'bike',true).ok);
assert.equal(JSON.stringify(s),snapshot);
s.attrs.money=100;
P.toggleCardLost(s);
assert(!E.moveTo('nw_teach1').ok);
assert(!M.choose(s,'umbrella',true).ok);
step(2);
s.slotMinutes=180;
assert.equal(S.move.preview(s,'nw_teach1').mode,'walk');
assert(M.weather(s).night);
assert(S.move.preview(s,'nw_teach1').cost>43);
s.attrs.energy=0; s.attrs.money=0;
assert(E.moveTo('nw_teach1').ok);
assert.equal(s.attrs.energy,0);
console.log('PASS 班次、挂失、余额、末班与夜间步行');
function morning(rain,item) {
  C.rainChance=rain;
  const s=east(true);
  if(item) assert(M.choose(s,item,true).ok);
  const cost=E.moveTo('nw_teach1').cost;
  const mood=s.attrs.mood;
  const act=E.act('act_class');
  assert(act.ok);
  assert.equal(act.late.minutes,cost);
  return {cost,mood,risk:act.late.risk};
}
const dry=morning(0), wet=morning(1), umbrella=morning(1,'umbrella'), coat=morning(1,'coat');
console.table({dry,wet,umbrella,coat});
for(const k of ['risk','cost']) assert(dry[k]<coat[k] && coat[k]<umbrella[k] && umbrella[k]<wet[k]);
assert(wet.mood<umbrella.mood && umbrella.mood<coat.mood);
C.rainChance=chance;
s=fresh();
assert(!P.runCheckin(s).ok);
assert(M.choose(s,'bike',true).ok);
assert(M.choose(s,'coat',true).ok);
assert(E.moveTo('se_stadium').ok);
const w=M.weather(s);
assert(P.runCheckin(s).ok);
assert.equal(s.weekStats.sport,1);
assert.equal(s.termStats.sport,1);
assert(!P.runCheckin(s).ok);
step(1);
assert(!P.runCheckin(s).ok);
assert(E.save('slot1').persisted);
s=E.load('slot1').state;
assert.deepEqual(M.weather(s),w);
assert.equal(s.mobility.mode,'bike');
assert.equal(P.runStatus(s).km,2);
assert(!P.runCheckin(s).ok);
step(2);
assert(P.runCheckin(s).ok);
step(3);
const before=s.attrs.fitness;
assert(P.runCheckin(s).ok);
assert.equal(s.attrs.fitness,before+C.run.weekFitness);
step(3);
assert(P.runCheckin(s).ok);
step(3);
assert(!P.runCheckin(s).ok);
step(4);
assert.equal(P.runStatus(s).weekCount,0);
assert.equal(P.runStatus(s).km,8);
console.log('PASS 位置、每日/周限额、周奖励、存读档');
s=fresh();
delete s.mobility;
s.phone.run.lastSlot=0;
s.timeIndex=1;
E.init(s);
assert.equal(s.mobility.mode,'walk');
assert(E.moveTo('nw_field').ok);
assert(!P.runCheckin(s).ok);
console.log('PASS 旧档迁移');
s=fresh();
step(448);
assert(s.ended);
assert(s.phone.msgs.some(x=>x.title==='大四下校园跑未达标'));
assert(s.phone.msgs.some(x=>x.title==='本周校园跑未达标'));
assert(!P.runCheckin(s).ok);
assert(!M.choose(s,'ebike',true).ok);
console.log('PASS 毕业周未达标提醒');
s=fresh();
let terms=0,weeks=0;
for(let i=0;i<448;i++) {
  const t=S.time.now(), r=P.runStatus(s);
  assert.equal(s.timeIndex,i);
  if(t.weekIndex===1 && t.dayIndex===0 && t.slot==='morning') assert.equal(r.km,0);
  if(t.slot==='morning' && t.dayIndex<3) {
    if (s.nodeId!=='se_stadium') assert(E.moveTo('se_stadium').ok);
    const f=s.attrs.fitness;
    assert(P.runCheckin(s).ok);
    const now=P.runStatus(s);
    const wk=now.weekCount===3, tm=now.km===now.termTargetKm;
    if(wk) weeks++;
    if(tm) terms++;
    assert.equal(s.attrs.fitness,Math.min(100,f+(wk?1:0)+(tm?3:0)));
  }
  step(1);
  for(const v of Object.values(s.attrs)) assert(Number.isFinite(v)&&v>=0);
  assert(s.phone.run.log.length<=10 && s.phone.msgs.length<=60);
}
assert(s.ended);
assert.equal(terms,8);
assert.equal(weeks,28);
assert.equal(s.phone.run.runs,84);
console.log('PASS 448 槽 · 28 周与 8 学期均达标 · 84 次打卡 · 属性非负');
