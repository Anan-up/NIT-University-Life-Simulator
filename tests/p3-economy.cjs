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

const W=S.economy;
function fresh(){
 const s=E.start({collegeId:'cs',majorId:'m_cs',gender:'男',seed:2026}).state;
 E.setAutoEvents(true);return s;
}
fresh();
const slots=Array.from({length:S.time.total()},(_,i)=>S.time.peek(i));
function at(s,term,slot,node,week=1){
 const when=slots.find(t=>t.termIndex===term&&t.weekIndex===week&&t.slot===slot);
 assert(when,'测试时段');s.timeIndex=when.index;s.nodeId=node;
 s.attrs.energy=100;E.init(s);E.setAutoEvents(true);
}
function reload(s){
 assert(E.save('slot1').persisted);
 const copy=JSON.parse(JSON.stringify(s));
 const restored=E.load('slot1').state;
 for(const k of ['npcFavor','economy','attrs','graduationReport'])
   assert.deepEqual(restored[k],copy[k],k);
 assert.deepEqual(P.cardInfo(restored).entries,copy.economy.ledger);
 E.setAutoEvents(true);return restored;
}
function balanced(s){
 let balance=0;
 for(const x of [...P.cardInfo(s).entries].reverse()){
   balance+=x.delta;assert.equal(balance,x.balance,x.text);
 }
 assert.equal(s.attrs.money,balance);
}
const cases=[
 ['npc_roommate','morning','d17','afternoon','d17','act_laundry','evening','d17','act_room_game'],
 ['npc_lin','morning','se_lib','afternoon','se_lib','act_library','evening','se_lib','act_library'],
 ['npc_su','afternoon','nw_club','evening','nw_club','act_club','evening','nw_club','act_club'],
 ['npc_chen','afternoon','se_center','morning','se_teach14','act_class','afternoon','se_center','act_errand'],
 ['npc_boss','evening','se_gate','weekend','se_gate','act_parttime','evening','se_gate','act_parttime']
];
for(const [id,d,n,d2,n2,a2,d3,n3,a3] of cases){
 let s=fresh();at(s,1,d,n);
 const status=()=>W.status(s,id);
 assert.equal(W.progress(s,a3).length,0);
 assert(E.talkTo(id).ok,id);
 assert.equal(status().done.length,1);
 const seq=s.phone.seq;
 assert(!E.talkTo(id).ok);assert.equal(s.phone.seq,seq);
 assert.equal(W.progress(s,a2).length,0);
 s=reload(s);at(s,1,d2,n2,id==='npc_chen'?2:1);
 if(id==='npc_chen')s.nodeId=E.context().scheduledClass.nodeId;
 const result=E.act(a2);
 assert(result.ok,id+' '+result.reasons);
 assert.equal(status().done.length,2,id);
 assert.equal(W.progress(s,a3).length,0);
 s=reload(s);s.plan='job';
 at(s,5,d3,n3);
 const last=E.act(a3);
 assert(last.ok,id+' '+last.reasons);
 assert.equal(status().done.length,3);
 assert(s.attrs.job>=1);
 const group=status().line.group;
 if(group)assert(s.phone.groups[group].msgs.some(m=>m.from===S.npc.get(id).name));
 else assert(s.economy.ledger.some(x=>x.delta===40));
 s=reload(s);balanced(s);
 const before=JSON.stringify(s.economy);W.progress(s,a3);assert.equal(JSON.stringify(s.economy),before);
 s.npcFavor[id]=40;
 const adjusted=W.choice(s,{}, {effects:{mood:1},favor:{[id]:1},result:'测试'});
 assert.equal(adjusted.effects.mood,2);
}
console.log('PASS 5 人 × 3 段实测行动、年级门槛、聊天冷却、好感事件、群消息、去向进度及存读档');
{
 let s=fresh();
 assert(W.buy(s,'exam').ok);assert(!W.buy(s,'exam').ok);assert(W.buy(s,'notes').ok);
 assert(P.orderFood(s,{kind:'canteen',shopId:'c1',dishId:'d1'}).ok);
 assert(M.choose(s,'bike',true).ok);assert(M.choose(s,'ebike',true).ok);
 assert(M.choose(s,'bus').ok);assert(E.moveTo('nw_teach1').ok);
 assert(s.lastMove.fare>0);
 assert(E.wait().ok);
 assert(P.orderFood(s,{kind:'delivery',shopId:'o1'}).ok);
 balanced(s);s=reload(s);
 const old=structuredClone(s);delete old.economy;E.init(old);
 assert(old.economy.legacy);assert.deepEqual(old.economy.ledger,old.phone.card.log);
}
{
 let s=fresh();at(s,1,'weekend',s.dorm,4);
 s.weeksFinished=3;s.attrs.money=30;s.economy.ledger=[{text:'测试期初',delta:30,balance:30}];
 s.attrs.gpa=3.9;s.termStats.classes=15;
 for(const id of N.data.timeline.terms[0].keyEventIds)s.firedEvents[id]={count:1,lastSlot:1};
 assert(!W.buy(s,'exam').ok);assert(!M.choose(s,'ebike',true).ok);
 assert(S.event.choiceReason({effects:{money:-60}},s));
 assert(!S.event.choiceReason({effects:{money:-10}},s));
 assert(E.wait().ok);
 assert.equal(s.economy.months[0].changes.mood,-2);
 assert.equal(s.collection.events.ev_wallet_low.count,1);
 assert(s.collection.achievements.broke);
 assert(s.phone.msgs.some(m=>m.title==='月底吃土'));
 assert.equal(s.attrs.money,510);
 balanced(s);
 s=reload(s);
 const old=s.phone.seq;W.week(s,{deltas:{money:300}});W.term(s,15,{termIndex:1,lines:[]});
 assert.equal(s.phone.seq,old);
 assert.equal(s.attrs.money,510);
}
console.log('PASS 考证、资料、餐饮、装备、校车、低余额拦截、月底吃土、奖学金、月光成就、旧档迁移');
{
 let s=fresh();
 while(!s.ended){
   if(s.timeIndex%5===0&&s.attrs.money>50)P.orderFood(s,{kind:'canteen',shopId:'c1',dishId:'d1'});
   assert(E.wait().ok);balanced(s);
 }
 assert.equal(s.economy.months.length,7);
 assert.equal(s.economy.ledger.filter(x=>x.text.endsWith('周生活费')).length,28);
 assert.equal(s.phone.card.log.length,30);assert(s.economy.ledger.length>30);
 assert.equal(s.graduationReport.campus.comments.length,5);
 assert.equal(s.graduationReport.campus.balance,s.attrs.money);
 assert(!W.buy(s,'exam').ok);
 s=reload(s);balanced(s);
}
console.log('PASS 448 时段逐笔余额、28 次发放、7 个月末、完整账单与毕业报告恢复');
