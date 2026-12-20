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
const pulse=S.pulse;
const fresh=(seed=2026)=>E.start({collegeId:'comm',majorId:'m_bd',gender:'男',seed}).state;
function reload(s){
 const copy=structuredClone(s.pulse),seq=s.phone.seq;
 assert(E.save('slot1').persisted);
 const loaded=E.load('slot1').state;
 assert.deepEqual(loaded.pulse,copy);
 assert.equal(loaded.phone.seq,seq);
 return loaded;
}
const first=fresh().pulse.terms[0].ids;
assert.deepEqual(fresh().pulse.terms[0].ids,first);
assert([...Array(6)].some((_,i)=>fresh(i+77).pulse.terms[0].ids.join()!==first.join()));
for(const [id,a] of Object.entries(N.data.pulse.actors)){
 const s=fresh(),n=S.npc.get(id);
 s.nodeId=S.npc.scheduleNode(n.schedule.find(x=>x.slot==='any'||x.slot===a.slot).nodeId,s);
 const c={...S.time.now(),slot:a.slot};
 pulse.slot(s,c,null,false);
 const i=pulse.active(s);
 assert.equal(i?.id,id);assert.equal(i.here,true);
 assert(s.phone.msgs.some(m=>m.goto==='pulse'&&m.text.includes(a.lines[0][1])));
 if(a.group)assert(s.phone.groups[a.group].msgs.some(m=>m.text.includes(a.lines[0][1])));
 assert(pulse.reply(s,i.at,0));assert(!pulse.reply(s,i.at,0));
 assert.equal(s.npcFavor[id],n.favor.initial+4);
}
let s=fresh();
for(let k=0;k<4;k++)assert(E.wait().ok);
const old=structuredClone(s);delete old.pulse;
const orig=old.phone.seq;
E.init(old);assert.equal(old.phone.seq,orig);
assert.deepEqual(old.pulse.terms[0].ids.slice().sort(),['grant','sport','study']);
s=fresh();
const t=pulse.current(s);
t.ids=['attend','sleep','club'];
const c=S.time.now();
s.academics.lastClass={position:0,courseId:S.academics.current(s,c).id,late:false};
pulse.slot(s,c,null,true);pulse.slot(s,c,null,true);
assert.equal(t.present,1);assert.equal(t.due,1);
for(let n=0;n<3;n++)pulse.slot(s,{...c,position:n*3+2,slot:'evening'},'act_early_sleep',true);
for(let n=0;n<2;n++)pulse.slot(s,{...c,position:n+10,slot:'afternoon'},'act_club',true);
assert(!pulse.progress(s)[0].passed);
assert(pulse.progress(s).slice(1).every(r=>r.passed));
t.present=t.due=s.academics.grid.flat().filter(Boolean).length*S.time.termMeta(1).weeks.length;
assert(pulse.progress(s)[0].passed);
t.present--;assert(pulse.progress(s)[0].missed);assert(!pulse.progress(s)[0].passed);
t.ids=['save','study','sport'];s.attrs.money=t.opening+300;s.termStats.study=5;s.termStats.sport=4;
assert(pulse.progress(s).every(r=>r.passed));
t.ids=['grant','study','sport'];s.termStats.classes=6;s.attrs.gpa=3.8;
assert(!pulse.progress(s)[0].passed);
s.economy.awards['study-1']={amount:180};assert(pulse.progress(s)[0].passed);
s=fresh();
for(let k=0;k<3;k++)assert(E.wait().ok);
const expired=pulse.active(s);
while(s.timeIndex<=expired.until)E.wait();
assert(!pulse.reply(s,expired.at,0));
s=fresh();
E.setAutoEvents(false);
let done=0,unresolved=0;
while(!s.ended && done++<600){
 if(s.pendingEvent){
  const q=s.pendingEvent;
  const item=[s.pulse.daily[0],s.pulse.weekly[0]].find(x=>x?.at===q.triggeredAt);
  if(item){
    assert(item.events.some(e=>e.id===q.eventId&&e.choice===''));
    unresolved++;
  }
  const r=E.resolveEvent();
  assert(r.ok);
  if(item)assert(item.events.find(e=>e.id===q.eventId).choice);
  continue;
 }
 if(s.timeIndex%37===0){s=reload(s);E.setAutoEvents(false)}
 const i=pulse.active(s);
 if(i){
   const prev=s.timeIndex;
   assert(pulse.reply(s,i.at,0));assert(!pulse.reply(s,i.at,1));assert.equal(s.timeIndex,prev);
 }
 assert(E.wait().ok);
}
assert(s.ended&&s.timeIndex===448&&s.ending);
assert(unresolved>0);
assert.equal(s.pulse.invites.length,16);
assert.equal(new Set(s.pulse.invites.map(i=>i.week)).size,16);
for(const i of s.pulse.invites.filter(x=>x.part%2)){
 const earlier=s.pulse.invites.find(x=>x.id===i.id&&x.part===i.part-1);
 assert(earlier.term<i.term&&earlier.answer===0&&i.at-earlier.at>=16);
}
assert.equal(s.pulse.terms.length,8);
for(const term of s.pulse.terms){
 assert.equal(new Set(term.ids).size,3);assert.equal(term.results.length,3);
 assert(term.results.every(x=>typeof x.passed==='boolean'));
}
assert.equal(s.pulse.daily.length,15);assert.equal(s.pulse.weekly.length,28);
for(const list of [s.pulse.daily,s.pulse.weekly]){
 assert(list.every((x,i)=>x.stats&&x.joke&&x.joke!==list[i+1]?.joke));
 assert.equal(new Set(list.map(x=>x.at)).size,list.length);
}
assert(s.phone.msgs.length<=60);
reload(s);
console.log('PASS 4 NPCs, 16 letters, 7 goals, 8 terms, 28 weeklies, 448 slots, pending choices',unresolved);

