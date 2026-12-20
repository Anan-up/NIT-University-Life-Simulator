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

const R=S.mischief;
let s=fresh();
const act=(key,ally)=>E.mischief(s.nodeId,key,ally);
const go=id=>{if(id!==s.nodeId)assert(E.moveTo(id).ok,id)};
assert(!R.menu(s)&&!act('blast')&&!s.cultivation);
for(const [id,name] of Object.entries({d17:'宿舍',se_teach14:'教学楼',teach_13:'教务',nw_admin:'教务',se_canteen2:'食堂',se_stadium:'操场'})){
 s=begin();go(id);
 assert(!E.mischief('d1','blast'));
 const a=act('blast');assert(a.title.startsWith('炸'+name));
 assert(a.chat&&a.wall&&a.radio&&a.text);
 assert.deepEqual(s.phone.msgs.slice(0,3).map(m=>m.group),[null,'class','dorm']);
 assert(R.site(s,id).hp===45&&R.heat(s)===38);
 assert(!act('blast'));assert(!act('steal'));
 R.setForm(s,'cat');R.setForm(s,'human');assert(!act('blast'));
}
s=begin();const first=act('blast');step(2);const second=act('blast');
assert.notEqual(first.title,second.title);assert.match(second.chase,/辅导员/);
assert.equal(R.site(s,s.nodeId).hp,0);assert.match(second.text,/充气模型/);
act('brew');act('cyber');R.setForm(s,'dog');assert.match(act('raid').chase,/保安/);
assert.equal(R.heat(s),30);step(3);assert.equal(R.site(s,s.nodeId).hp,100);
assert.equal(R.site(s,s.nodeId).status,'');
s=begin();go('se_canteen2');R.setForm(s,'cat');
for(const key of ['steal','nap','scratch']){assert(act(key));assert(!act(key));}
assert(act('call','aunt'));assert.equal(R.menu(s).odds,100);assert(act('fight').success);
assert.equal(F.claim(s,s.nodeId).team,'cat');assert.match(F.meal(s,s.nodeId,0).text,/鸡腿/);
assert(!F.command(s,'capture'));assert(!act('fight'));assert(!act('call','rider'));
step(2);assert(act('call','bus'));assert.match(act('fight').title,/守住/);
const snapshot=structuredClone(R.data(s));
assert(E.save('slot1').ok);s=E.load('slot1').state;
assert.deepEqual(R.data(s),snapshot);K.setMode(s,false);assert(!R.held(s,s.nodeId)&&!act('fight'));
K.setMode(s,true);assert.deepEqual(R.data(s),snapshot);
s=begin();go('se_teach14');R.setForm(s,'cat');assert(act('meow'));assert(act('call','rider'));assert(act('fight').success);
const risk=()=>M.risk(s,{teachId:s.nodeId,minutes:30,bias:0}).risk;
assert.equal(risk(),0);K.setMode(s,false);assert(risk()>0);
s=begin();go('se_stadium');assert(act('build'));R.setForm(s,'dog');assert(act('patrol'));assert(act('howl'));
s=begin();go('e_gate');R.setForm(s,'dog');
for(const key of ['bite','escort','raid','block'])assert(act(key));
assert.match(F.order(s,{kind:'delivery'},0),/亲自护送/);
assert(act('call','bus'));assert(act('fight').success);assert.equal(R.site(s,s.nodeId).mark,'dog');
const flags=structuredClone(s.cultivation.war.owners);step(16);
assert.deepEqual(flags,s.cultivation.war.owners);
assert.match(s.cultivation.war.reports[0].text,/本周出战 1 次.*到账 ¥6/);
assert(R.data(s).pack>=0&&Object.values(s.attrs).every(n=>n>=0));
console.log('PASS 现场门槛、五类施法、通缉反噬、重建、猫狗专属行动、抢守、增援、占座、周结算、存档隔离');
