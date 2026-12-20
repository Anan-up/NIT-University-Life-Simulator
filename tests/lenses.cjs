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
const L=S.lenses,{roles,stats}=N.data.lenses;
function human(s){
 const snapshot=structuredClone(s);
 if(snapshot.cultivation)delete snapshot.cultivation.lens;
 return snapshot;
}
let s=fresh(),orig=structuredClone(s);
assert.equal(L.active(s),'human');
assert(!L.switchTo(s,'cat'));assert(!L.act(s,'bold'));assert.deepEqual(s,orig);
K.setMode(s,true);assert(!L.data(s));
assert(!L.switchTo(s,'other'));assert(!L.switchTo(s,'__proto__'));
const before=human(s);
for(const [id,r] of Object.entries(roles)){
 assert(L.switchTo(s,id));
 const p=L.progress(s);
 assert.equal(p.turn,0);assert.equal(p.done.length,0);assert.equal(L.active(s),id);
 assert.deepEqual(Object.keys(p.stats),Object.keys(stats));assert(!L.select(s,3));
 assert(!L.select(s,4));assert(!L.select(s,-1));assert(!L.act(s,'bogus'));
 assert.equal(new Set(r.scenes.map(x=>x.node)).size,4);
 for(let i=0;i<4;i++){
  assert(L.select(s,i));
  const v=L.inspect(s);assert(v.scene.secret);assert(L.tip(s));
  const h=S.map.campus().hotspotOf(v.scene.node);assert(h.anchor[0]>0&&h.anchor[1]>0);
  assert.equal(v.owner,s.cultivation.war.owners[v.scene.node]);
  const res=L.act(s,'safe');assert(res.ok);assert.equal(res.crowned,i===3);
  assert.equal(p.done.length,i+1);assert.equal(p.turn,i+1);
  assert.equal(L.data(s).memory.text,L.tip(s));
 }
 assert(!L.act(s,'safe').crowned);
 for(let i=0;i<50;i++){
  const res=L.act(s,'bold');assert(res.text);assert(!res.crowned);
  assert(Object.values(p.stats).every(n=>n>=0&&n<=100));
 }
 assert.equal(p.history.length,8);
 assert(L.switchTo(s,'human'));assert(!L.inspect(s));assert(!L.act(s,'safe'));assert(!L.select(s,1));
 assert.deepEqual(human(s),before);
}
assert.equal(L.data(s).posts.length,4);assert.equal(new Set(L.data(s).posts.map(x=>x.id)).size,4);
assert(L.switchTo(s,'cat'));assert.equal(L.progress(s).turn,55);
assert.equal(L.progress(s).scene,3);
const saved=structuredClone(L.data(s));
assert(E.save('slot1').ok);const expected=L.act(s,'bold');
s=E.load('slot1').state;assert.deepEqual(L.data(s),saved);
assert.deepEqual(L.act(s,'bold'),expected);
K.setMode(s,false);assert.equal(L.data(s).active,'human');assert(!L.act(s,'safe'));
K.setMode(s,true);assert(L.switchTo(s,'dog'));assert.equal(L.progress(s).done.length,4);
s=begin();assert(K.equip(s,'code_wild1'));
const skill=K.onAction(s,S.time.now());assert(skill);
const ref=human(s);
assert(L.switchTo(s,'dog'));
const echo=L.inspect(s).echo;assert(echo);assert.equal(echo.name,skill.title);
const act=L.act(s,'safe');assert(act.echo.includes(skill.title));assert(!L.inspect(s).echo);
assert.deepEqual(human(s),ref);
s=begin();assert(L.switchTo(s,'cat'));assert(L.inspect(s).support);
const odds=L.inspect(s).odds,warning=L.tip(s).includes('露馅');
L.switchTo(s,'human');assert(E.moveTo('se_teach14').ok);assert(F.command(s,'capture'));
L.switchTo(s,'cat');assert(!L.inspect(s).support);assert.equal(L.inspect(s).odds,odds-12);
assert(!L.tip(s).includes('露馅'));L.switchTo(s,'human');
s=begin();assert(F.command(s,'proxy'));assert.equal(E.wait().proxy.caught,warning);
const seen=new Set();
for(let i=0;i<40;i++){
 s=begin(String(i));L.switchTo(s,'ai');const res=L.act(s,'bold');seen.add(res.ok);
 if(!res.ok){assert.equal(L.progress(s).done.length,0);assert(L.act(s,'safe').ok);}
 if(seen.size===2)break;
}
assert.equal(seen.size,2);
s=begin();L.switchTo(s,'bike');L.act(s,'safe');L.switchTo(s,'human');
const retained=structuredClone(L.data(s));step(448);assert(s.ended);assert(!L.switchTo(s,'cat'));
assert.deepEqual(L.data(s),retained);
console.log('PASS 五视角、16 个事件、地图锚点、冒险与稳妥、情报、奇遇、支援、存读档、人类数据隔离与毕业');
