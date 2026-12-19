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
const cfg=N.data.collection, book=S.collection, globalBook=()=>book.archive();
const start=(seed=2026)=>E.start({collegeId:'cs',majorId:'m_cs',gender:'男',seed}).state;
const awards=s=>s.phone.msgs.filter(m=>m.kind==='achievement');
const pops=[];
N.game.collectionUI={announce:a=>pops.push(a.id)};
function move(node){if(E.state().nodeId!==node)assert(E.moveTo(node).ok,node)}
function reload(s){
  const before=structuredClone([s.collection,s.pendingEvent,s.phone,globalBook()]);
  assert(E.save('slot1').persisted);
  const r=E.load('slot1');assert(r.ok);s=r.state;
  assert.deepEqual([s.collection,s.pendingEvent,s.phone,globalBook()],before);
  return s;
}
assert.deepEqual(['achievements','events','plans','endings'].map(t=>new Set(cfg[t].map(e=>e.id)).size),[39,67,6,11]);
assert(cfg.achievements.every(a=>a.name&&a.description&&a.icon&&typeof a.hidden==='boolean'&&a.condition));
let s=start();
assert.deepEqual(s.collection.achievements,{});
assert(E.save('slot2').persisted);
move('se_teach14');assert(E.act('act_class').ok);
assert.deepEqual(pops,['first']);
assert.equal(awards(s).length,1);
assert.equal(awards(s)[0].goto,'collection');
const first=structuredClone(globalBook().achievements.first);
assert(Date.parse(first.at)>0&&first.position===0);
s=reload(s);
assert(E.act('act_class').ok);
assert.equal(awards(s).length,1);
s=E.load('slot2').state;
assert.deepEqual(s.collection.achievements,{});
assert.deepEqual(globalBook().achievements.first,first);
move('se_teach14');assert(E.act('act_class').ok);
assert(s.collection.achievements.first && !awards(s).length);
S.save.remove('slot1');S.save.remove('slot2');
assert.equal(S.save.list().length,0);
assert.deepEqual(JSON.parse(storage.get(cfg.key)).achievements.first,first);
assert.deepEqual(pops,['first']);
console.log('PASS 图鉴配置、首次提示与通知、早期存档回滚、删除存档后独立保留');
s=start(33);
E.setAutoEvents(false);move('se_teach14');assert(E.act('act_class').ok);
const id=s.pendingEvent.eventId;
assert.equal(s.collection.events[id].count,1);
s=reload(s);
assert(E.resolveEvent().ok);
assert.equal(s.collection.events[id].count,1);
assert(!E.resolveEvent().ok);
s=reload(s);
const old=structuredClone(s);
delete old.collection;
const oldPhone=structuredClone(old.phone);
E.init(old);
assert.deepEqual(oldPhone,old.phone);
assert.equal(old.collection.events[id].first.position,0);
assert(old.collection.achievements.first);
s=start();E.setAutoEvents(true);
for(let i=0;i<16;i++){
  const lesson=E.context().scheduledClass;
  if(lesson){move(lesson.nodeId);assert(E.act('act_class').ok)}
  else assert(E.wait().ok);
}
assert(s.collection.achievements.attendance);
assert(s.collection.achievements.frugal);
assert.equal(s.collection.events.ev_p1_code.count,1);
assert(!globalBook().events.ev_p1_code_t1);
assert.equal(s.collection.attended,0);
assert.deepEqual(JSON.parse(storage.get(cfg.key)),globalBook());
s=start();
assert(P.orderFood(s,{kind:'canteen',shopId:'c1',dishId:'d1'}).ok);
s=reload(s);
for(let i=0;i<16;i++)assert(E.wait().ok);
assert(!s.collection.achievements.frugal && !s.collection.achievements.attendance);
console.log('PASS 事件挂起与结算只记一次、旧档静默补齐、专业故事归并、全勤和消费周界');
s=start();
assert(M.choose(s,'bus',false).ok);
for(let i=0;i<10;i++)move(i%2?'se_lib':'nw_teach1');
assert(s.collection.achievements.cross&&s.collection.achievements.bus);
assert.equal(s.collection.cross,10);
assert(!E.moveTo(s.nodeId).ok);
assert.equal(s.collection.cross,10);
s=reload(s);
s=start();
move('se_lib');
for(let n=0;n<96&&!s.collection.achievements.library;n++){
  if(!E.act('act_library').ok)assert(E.wait().ok);
  if(s.collection.actions.act_library===5 && s.slotKey==='evening')s=reload(s);
}
assert.equal(s.collection.actions.act_library,10);
assert(s.collection.achievements.library);
s=start();
s.phone.run.runs=9;move('se_stadium');
for(let i=0;i<16 && !P.runCheckin(s).ok;i++)assert(E.wait().ok);
assert(s.collection.achievements.run);
assert(awards(s).some(m=>m.title.includes('校园跑达人')));
console.log('PASS 真实校车、跨区、图书馆活动与手机打卡即时解锁');
s=start();
while(!s.ended)assert(E.wait().ok);
const ending=s.ending.id, best=globalBook().endings[ending];
assert(s.collection.achievements.grad && s.collection.plans[s.plan]);
assert.deepEqual(best.highs,s.graduationReport.attrs);
assert.equal(best.best.major,s.majorName);
assert(best.best.dorms[0].includes(s.dormNo+'#'));
assert(best.first.at);
s=reload(s);
const second=structuredClone(s);
delete second.collection;
second.graduationReport.seed='another';
second.graduationReport.attrs.gpa=4;
second.graduationReport.attrs.money=0;
E.init(second);
assert.equal(best.best.seed,'another');
assert.equal(best.first.seed,'2026');
assert.equal(best.highs.money,s.graduationReport.attrs.money);
assert.equal(best.highs.gpa,4);
assert.equal(new Set(pops).size,pops.length);
assert.deepEqual(JSON.parse(storage.get(cfg.key)),globalBook());
console.log('PASS 四年结局、去向、完成时间、首局与最高绩点局分离、逐项最佳值');
const fixtures=start();
const c=fixtures.collection;
Object.assign(c,{early:10,actions:{act_library:10,act_sleep_in:5,act_drama:6},fullWeek:true,frugalWeek:true,
  skips:32,modes:{bike:5,bus:1},cross:10,places:[...Array.from({length:10},(_,i)=>'d'+(i+1)),'d11','d22']});
fixtures.academics.progress={attended:15,practice:8};
Object.assign(fixtures.attrs,{money:2,gpa:4,social:100});
fixtures.flags=['job_offer','duty_done'];
fixtures.phone.run.runs=10;
fixtures.phone.food.orders=[{state:'stolen'}];
fixtures.life={dorm:{plant:true},club:{kind:'own',activity:80,hosted:2}};
fixtures.npcFavor.npc_roommate=70;
fixtures.ended=true;fixtures.termsFinished=8;
for(const a of cfg.achievements){
  if(a.category==='挑战')fixtures.challenge={id:a.id.slice('challenge_'.length),status:'passed'};
  assert(cfg.endings.some(e=>{fixtures.ending=e;return a.condition(fixtures,c)}),a.id);
}
s=start();
const previous=localStorage.setItem;
localStorage.setItem=()=>{throw Error('模拟存储空间不足')};
s.attrs.social=99;book.sync(s);
localStorage.setItem=previous;
assert(!book.persisted()&&globalBook().achievements.social);
assert(E.wait().ok);
console.log('PASS 39 项条件样本和存储失败降级');
