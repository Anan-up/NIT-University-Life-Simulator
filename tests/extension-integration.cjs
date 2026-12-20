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
const F=S.factions;
function begin(seed='2026',college='cs'){
 const s=fresh(college,seed);
 assert(!s.cultivation);assert(!S.move.preview(s,'e_gate').warNote);
 K.setMode(s,true);assert(F.live(s));
 return s;
}
function step(n){for(let i=0;i<n;i++)assert(E.wait().ok);}
const L=S.lenses;
function roundTrip(){
 assert(E.save('slot1').ok);return E.load('slot1').state;
}
let s=begin();
s.challenge=S.challenge.create('attendance');
step(4);assert.equal(s.challenge.due,3);
K.setMode(s,false);s=roundTrip();
assert(!E.context().scheduledClass);
K.setMode(s,true);assert(!E.context().scheduledClass);
K.setMode(s,false);step(1);assert.equal(s.challenge.due,3);
// 若上午到来前就切回正常，仍须保留原下午课。
s=begin();step(3);K.setMode(s,false);step(1);s=roundTrip();
assert(E.context().scheduledClass);K.setMode(s,true);assert(E.context().scheduledClass);
s=begin('case0');step(3);assert(E.moveTo('se_teach14').ok);
assert(F.command(s,'proxy'));assert(!E.wait().proxy.caught);
assert.equal(s.academics.progress.practice,0);assert(!S.academics.storyDone(s));
assert.equal(s.academics.progress.attended,1);
for(let i=0;i<30;i++){
 s=begin('cs'+i);s.challenge=S.challenge.create('cross');
 assert(E.moveTo('nw_canteen1').ok);assert(F.command(s,'proxy'));
 if(!E.wait().proxy.caught){assert.equal(s.challenge.cross,0);break;}
 assert(i<29);
}
console.log('PASS 早八缺勤不重复计课，真实课程保留，替课不冒领实践和跨区到课');
s=begin();assert(M.choose(s,'bus').ok);assert(F.command(s,'join','bus'));
s.attrs.money=2;assert.match(S.move.preview(s,'e_gate').warNote,/绕行/);
s.attrs.money=3;const ticket=S.move.preview(s,'e_gate');
assert.equal(ticket.fare,3);assert.match(ticket.warNote,/过路费/);
assert(E.moveTo('e_gate').ok);assert.equal(s.attrs.money,10);
s=begin();assert(F.command(s,'route','march'));
assert(E.moveTo('link_nw_se').ok);s=roundTrip();assert.equal(s.cultivation.war.power,3);
assert(E.moveTo('se_teach14').ok);assert.equal(s.cultivation.war.power,3);
assert(E.moveTo('link_nw_se').ok);s=roundTrip();assert(E.moveTo('nw_canteen1').ok);
assert.equal(s.cultivation.war.power,5);assert(E.moveTo('se_teach14').ok);
assert.equal(s.cultivation.war.power,5);assert.equal(s.cultivation.war.feed.filter(a=>a.key==='trip').length,1);
step(4);assert(F.command(s,'route','trade'));const money=s.attrs.money;
for(const dest of ['link_nw_se','link_se_e','e_canteen3'])assert(E.moveTo(dest).ok);
assert.equal(s.attrs.money,money+10);
s=begin();assert(E.moveTo('se_canteen2').ok);assert(F.command(s,'provoke'));
K.setMode(s,false);step(16);K.setMode(s,true);assert(!s.cultivation.war.dispute);
assert.equal(s.cultivation.war.reports.length,0);
assert(F.command(s,'spy','dog'));assert(F.command(s,'capture'));
const w=s.cultivation.war;
step(2);w.owners.se_canteen2='dog'; // 模拟对方夺走卧底此前为原校区插旗的据点
assert(F.command(s,'defect'));assert.equal(w.owners.se_canteen2,'dog');
console.log('PASS 车费折扣、换乘折返、中途读档、跑商远征、卧底与跨周挑拨');
assert.match(N.util.newSeed(),/^NIT-2026-[A-Z2-9]{4}$/);
for(const seed of ['NIT-2026-TEST','NLG-2026-TEST']){
 assert(!S.share.privateSeed(seed));s=begin(seed);s=roundTrip();assert.equal(s.seed,seed);
}
assert(S.share.privateSeed('private-id'));
assert.equal(N.util.displayText('NYIST'),'NIT');
let runs=0,events=0,skills=0,reports=0;
for(const college of Object.keys(cfg.schools)){
 s=begin('integrate-'+college,college);
 assert(K.equip(s,K.tree(s).nodes.find(n=>n.path==='wild'&&!n.requires).id));
 const weeks=new Set(),fired=new Map();
 let lastSkill=-100;
 s.phone.marks.weekGoal='social';
 while(!s.ended){
  const pos=s.timeIndex;
  if(pos%16===0){
   const r=['dog','bike','ai','cat'][(pos/16)%4];
   const before=structuredClone(s.attrs);
   assert(L.switchTo(s,r));assert(L.act(s,'safe'));L.switchTo(s,'human');
   assert.deepEqual(s.attrs,before);assert.equal(s.timeIndex,pos);
   if((pos/16)%3===0)s=roundTrip();
   assert.equal(s.phone.marks.weekGoal,'social');
   assert.equal(L.data(s).memory.id,r);
   F.command(s,'route',(pos/16)%2?'trade':'march');
   E.moveTo(['nw_canteen1','se_canteen2','e_canteen3'][pos/16%3]);
   F.command(s,'capture');
  }
  const c=E.context().scheduledClass;
  if(c&&s.nodeId!==c.nodeId)E.moveTo(c.nodeId);
  const action=E.optionsAt().find(x=>x.ok&&x.activity.cost?.time===1);
  const result=action?E.act(action.activity.id):E.wait();
  assert(result.ok);assert.equal(s.timeIndex,pos+1);
  if(result.skill?.result){
   assert(pos-lastSkill>=12);lastSkill=pos;skills++;
  }
  for(const rep of result.reports.filter(r=>r.type==='week')){
   const top=s.cultivation.war.reports[0];assert(!weeks.has(top.key));weeks.add(top.key);
   assert.equal(rep.lines.filter(t=>t.includes('势力周报')).length,1);reports++;
  }
  for(const {result:r} of result.events){
   if(!r?.record)continue;
   const h=r.record,e=S.event.get(h.id,s.college),previous=fired.get(h.id);
   if(e.grade!=null)assert.equal(e.grade,Math.ceil(h.termIndex/2),e.id);
   if(e.term!=null)assert.equal(e.term,h.termIndex,e.id);
   if(previous!=null)assert(!e.once&&h.position-previous>=S.event.cooldownOf(e),h.id);
   fired.set(h.id,h.position);events++;
  }
  for(const [key,{min,max}] of Object.entries(N.data.colleges.attributeBounds)){
    const v=s.attrs[key];if(v!==undefined)assert(Number.isFinite(v)&&v>=min&&v<=max,key);
  }
  assert(s.cultivation.war.power>=0&&s.cultivation.war.power<=6&&K.points(s)>=0);
 }
 assert.equal(s.timeIndex,448);assert.equal(weeks.size,28);assert(s.graduationReport);runs++;
}
assert(skills>0&&events>0);
console.log('PASS',runs,'学院',runs*448,'格',events,'主线事件',skills,'流派事件',reports,'周报');
