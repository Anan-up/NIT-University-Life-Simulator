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
const posts=N.data.factions.posts;
assert.equal(Object.keys(posts).length,30);
for(const id in posts)assert.equal(S.map.getNode(id).id,id);
for(const [college,expected] of [['ime','nw'],['cs','se'],['comm','e']]){
 const s=fresh(college);assert.equal(s.campus,expected);
 assert(S.move.changeDorm(s,expected==='e'?'d1':'d22').ok);
 K.setMode(s,true);assert.equal(s.cultivation.war.home,expected);
}
let s=begin(),w=s.cultivation.war;
const original=structuredClone(s.academics.grid);
assert.equal(w.shift,1);
const grid=S.academics.visibleGrid(s);
assert.equal(grid[1][0].id,original[1][1].id);assert(!grid[1][1]);
assert.deepEqual(s.academics.grid,original);
assert(F.command(s,'proxy'));
assert(E.moveTo('se_teach14').ok);assert(F.command(s,'capture'));
assert.equal(w.proxy,undefined);assert.notEqual(w.shift,1);
assert.equal(w.power,2);assert(!F.command(s,'capture'));assert.equal(F.claim(s,'teach_14').team,'se');
assert(F.command(s,'spy','dog'));assert.equal(F.side(w),'se');
assert(!F.command(s,'defect'));assert.equal(s.timeIndex,0);
assert(F.command(s,'route','march'));
assert(E.save('slot1').ok);
const record=structuredClone(w);
s=E.load('slot1').state;w=s.cultivation.war;
assert.deepEqual(w,record);step(2);assert(F.command(s,'defect'));
assert.equal(w.allegiance,w.home);
step(2);assert(F.command(s,'join','dog'));assert(E.moveTo('nw_canteen1').ok);
assert(F.command(s,'capture'));assert.equal(w.owners.nw_canteen1,'dog');
step(2);assert(F.command(s,'defect'));assert.equal(w.owners.nw_canteen1,'se');
const snapshot=F.perspective(s,'dog');snapshot.owners.se_gate='se';assert.equal(w.owners.se_gate,'bus');
assert.equal(F.perspective(s,'cat').kind,'cat');assert(!F.perspective(s,'rider'));
s=begin();w=s.cultivation.war;
assert(E.moveTo('se_canteen2').ok);assert(F.command(s,'provoke'));
assert(!F.command(s,'capture'));assert(F.command(s,'route','march'));step(16);
assert(!w.dispute);assert.equal(w.owners.se_canteen2,w.home);
assert.equal(w.reports.length,1);assert.match(w.reports[0].text,/南苑/);
assert.equal(s.phone.groups.dorm.msgs.filter(m=>m.from==='势力战报').length,1);
assert(s.phone.msgs.some(m=>m.goto==='war'&&m.text.includes('南苑')));
const rep={lines:[]};F.weekly(s,{termIndex:1,weekIndex:1},rep);assert.deepEqual(rep.lines,[]);
assert.equal(w.reports.length,1);
s=begin();w=s.cultivation.war;
assert(M.choose(s,'bike',true).ok);assert.match(S.move.preview(s,'se_gate').warNote,/堵东门/);
assert(E.moveTo('se_gate').ok);assert(F.command(s,'capture'));assert.match(S.move.preview(s,'se_canteen2').warNote,/放行/);
assert(M.choose(s,'walk').ok);
const before=s.attrs.money,copy=structuredClone(w);
assert.equal(S.move.preview(s,'e_gate').fare,2);
assert.equal(S.move.preview(s,'e_gate').fare,2);
assert.deepEqual(w,copy);
assert(E.moveTo('e_gate').ok);assert.equal(s.attrs.money,before+8);
assert(E.moveTo('nw_canteen1').ok);assert.equal(s.attrs.money,before+8);
assert.equal(w.feed.filter(e=>e.key==='trip').length,1);
assert(F.command(s,'route','march'));step(4);
assert(E.moveTo('se_teach14').ok);assert.equal(w.power,4);
s.attrs.money=0;assert.match(S.move.preview(s,'e_gate').warNote,/绕行/);
s.attrs.money=30;assert(F.command(s,'detour'));assert.equal(S.move.preview(s,'e_gate').fare,0);
s=begin();assert(M.choose(s,'bus').ok);
assert.match(S.move.preview(s,'nw_canteen1').warNote,/落败/);
assert(F.command(s,'join','bus'));s.attrs.money=1;
const bus=S.move.preview(s,'nw_canteen1');assert(bus.ok);assert.equal(bus.fare,1);assert.match(bus.warNote,/抢座成功/);
assert(E.moveTo('nw_canteen1').ok);assert.equal(s.attrs.money,10);
assert.match(F.meal(s,'nw_canteen1',0).text,/手一抖/);
assert(!F.meal(s,'nw_canteen1',1));assert(F.command(s,'capture'));assert.match(F.meal(s,'nw_canteen1',3).text,/鸡腿/);
s=begin();assert(P.orderFood(s,{kind:'delivery',shopId:'o1'}).ok);step(3);
assert(s.phone.msgs.some(m=>m.text.includes('狗派护送')));assert(!F.order(s,{kind:'delivery'},3));
const outcomes=new Set();
for(let i=0;i<30&&outcomes.size<2;i++){
 s=begin(String(2026+i));assert(F.command(s,'proxy'));assert.equal(s.timeIndex,0);
 const result=E.wait().proxy;assert(result);outcomes.add(result.caught);
 assert.equal(s.academics.progress.attended,Number(!result.caught));
 assert.equal(s.collection.attended,Number(!result.caught));
 assert.equal(F.left(s,'proxy'),7);
}
assert.equal(outcomes.size,2);
s=begin();step(3);const lesson=E.context().scheduledClass;assert.equal(lesson.slot,'morning');
assert(E.moveTo(lesson.nodeId).ok);assert(E.act('act_class').ok);K.setMode(s,false);
assert(!E.context().scheduledClass);
s=begin();K.setMode(s,false);step(4);K.setMode(s,true);assert(E.context().scheduledClass);
s=begin();w=s.cultivation.war;K.setMode(s,false);
const frozen=structuredClone(w);assert.equal(S.academics.visibleGrid(s),s.academics.grid);
assert(!F.command(s,'join','dog'));assert(!F.perspective(s,'dog'));assert(!S.move.preview(s,'e_gate').warNote);
step(16);assert.deepEqual(w,frozen);
s=begin();w=s.cultivation.war;step(16);assert.match(w.reports[0].text,/猫狗争旗/);
step(432);assert(s.ended);assert.equal(w.reports.length,8);assert.equal(w.reports[0].at,447);
assert.equal(new Set(w.reports.map(r=>r.key)).size,8);assert(!F.command(s,'join','cat'));
assert(E.save('slot1').ok);assert.deepEqual(E.load('slot1').state.cultivation.war,w);
console.log('PASS 3 校区 · 30 据点 · 阵营与冷却 · 调课替课 · 门禁车费 · 跑商远征 · 餐饮 · 周报 · 存读档 · 四年毕业');
