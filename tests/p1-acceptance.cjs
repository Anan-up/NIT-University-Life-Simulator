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
// P1 联调。使用与课程测试相同的离线引擎和隔离存储。
const map=N.data.mapData, campus=['nw','se','e'];
let paths=0, cross=0, loads=0;
for (const a of map.nodes) for (const b of map.nodes) {
  if(a.id===b.id)continue;
  const r=S.move.travelCost(a.id,b.id), p=map.pixelPath(a.id,b.id);
  assert(r?.ok && r.base>0 && p.length>0);
  assert.equal(r.base,S.move.travelCost(b.id,a.id).base);
  assert.equal(r.path.distance,Math.round(p.length));
  assert.deepEqual(p.points[0],a.anchor);
  assert.deepEqual(p.points.at(-1),b.anchor);
  if(a.campus && b.campus) {
    assert.equal(r.crossCount,Math.abs(campus.indexOf(a.campus)-campus.indexOf(b.campus)));
    assert.equal(r.crossCampus,a.campus!==b.campus);
    if(r.crossCampus)cross++;
  }
  paths++;
}
console.log('PASS',paths,'条有向路径，含',cross,'条跨区建筑路线');
function roundTrip(s) {
  const fields=['major','college','nodeId','lastMove','mobility','slotMinutes','dorm','dormHistory','academics',
    'lateCount','career','plan','life','npcFavor','phone','pendingEvent','flags','eventHistory','firedEvents',
    'attrs','graduationReport','ended','ending','timeIndex','pendingFinal'];
  const snapshot=t=>fields.map(k=>t[k]);
  const before=structuredClone(snapshot(s));
  assert(E.save('slot1').persisted);
  const r=E.load('slot1');
  assert(r.ok);
  assert.deepEqual(snapshot(r.state),before);
  assert.equal(S.time.now().position,r.state.timeIndex);
  assert.equal(S.time.isFinished(),!!s.ended);
  loads++;
  return r.state;
}
let lessons=0;
for (const m of N.data.colleges.majors) {
  for(const [i,mode] of ['walk','bike','ebike','bus'].entries()){
    let s=E.start({collegeId:m.collegeId,majorId:m.id,seed:2026,gender:i%2?'女':'男'}).state;
    assert(M.choose(s,mode,!!C.modes[mode].price).ok);
    s.mobility.weather.rain=i>=2;
    const c=E.context().scheduledClass, alias='teach_'+c.building;
    assert.deepEqual(c,P.timetableOf(s).grid[0][0]);
    assert(E.optionsAt(alias).some(o=>o.activity.id==='act_class'&&o.ok));
    const quote=S.move.preview(s,alias), trip=E.moveTo(alias);
    assert(trip.ok && trip.cost===quote.cost);
    assert.equal(s.nodeId,c.nodeId);
    assert(!E.moveTo(c.nodeId).ok);
    assert(!E.moveTo(alias).ok);
    s=roundTrip(s);
    const r=E.act('act_class');
    assert.equal(r.course.id,c.id);
    assert.equal(r.late.minutes,quote.cost);
    assert.equal(r.late.teachId,c.nodeId);
    const base=Math.min(.55,Math.max(.02,.02+Math.max(0,quote.cost-4)*.02+(S.dorm.get(s.dorm).morningBias||0)));
    assert.equal(r.late.risk,Math.round(Math.min(.95,base+quote.lateBonus)*1000)/1000);
    assert.equal(s.academics.progress.late,Number(r.late.late));
    assert(s.phone.msgs.some(n=>n.app==='edu' && n.title.includes(c.name) && n.text.includes(c.place)
      && n.text.includes('通勤 '+quote.cost+' 分钟')));
    lessons++;
  }
}
console.log('PASS',lessons,'次早八，兼容楼号、四种出行、晴雨和到楼后读档');
let s=E.start({collegeId:'cs',majorId:'m_cs',gender:'男',seed:33}).state;
assert(E.moveTo('se_teach14').ok);
const mins=s.slotMinutes;
s.nodeId=s.lastMove.to='teach_14';
s.dorm='dorm_'+s.dormNo;
assert(E.save('slot1').persisted);
s=E.load('slot1').state;
assert.equal(s.nodeId,'se_teach14');
assert.equal(s.dorm,'d11');
assert.equal(E.act('act_class').late.minutes,mins);
console.log('PASS 旧别名存档保留实际通勤分钟');
s=E.start({collegeId:'comm',majorId:'m_bd',gender:'男',seed:2026}).state;
E.setAutoEvents(false);
assert(E.talkTo('npc_chenchen').ok);
const move=id=>{if(s.nodeId!==id)assert(E.moveTo(id).ok,id)};
const act=id=>{const r=E.act(id);assert(r.ok,id+' '+r.reasons)};
const seen=new Set(), dates=new Set();
for(let n=0;n<600&&!s.ended;n++){
  assert.deepEqual(s.attrs,S.settlement.normalizeAttrs(s.attrs));
  assert([...Object.values(s.npcFavor),s.life.club.activity].every(v=>v>=0&&v<=100));
  assert.equal(s.phone.unread.total,s.phone.msgs.filter(m=>!m.read).length);
  assert.equal(s.academics.termIndex,s.termIndex);
  const pending=s.pendingEvent;
  if(pending) {
    const id=pending.eventId, ev=S.event.get(id), group=ev.phone?.group;
    assert.equal(ev.grade,pending.ctx.grade);
    assert.equal(ev.term,pending.ctx.termIndex);
    assert(!dates.has(pending.triggeredAt));
    dates.add(pending.triggeredAt);
    assert(!(seen.has(id)&&ev.once));seen.add(id);
    const find=box=>box.msgs.filter(m=>m.eventId===id&&m.at===pending.triggeredAt);
    assert.equal(find(s.phone).length,1);
    const chat=['class','dorm','club'].includes(group);
    P.markRead(s,find(s.phone)[0].id);
    if(chat){
      assert.equal(find(s.phone.groups[group]).length,1,id);
      P.groupMessages(s,group);
    }
    s=roundTrip(s);
    const index=id==='ev_g1_club_fair'?3:id==='ev_g3_branch'?N.data.timeline.plans.findIndex(p=>p.id==='teacher'):undefined;
    const r=E.resolveEvent(index);
    assert(r.ok,id);
    assert(!E.resolveEvent().ok);
    assert(find(s.phone)[0].read);
    if(chat){
      assert.equal(find(s.phone.groups[group]).length,1);
      assert(find(s.phone.groups[group])[0].text.includes(r.result));
      assert.equal(s.phone.groups[group].unread,0);
    }
    s=roundTrip(s);
    continue;
  }
  const c=E.context().scheduledClass,x=S.career.status(s);
  if(s.timeIndex===447) {
    const cash=s.attrs.money;
    assert(!P.orderFood(s,{kind:'delivery',shopId:'o1'}).ok);
    assert.equal(cash,s.attrs.money);
    assert(P.orderFood(s,{kind:'canteen',shopId:'c1',dishId:'d1'}).ok);
    assert(E.wait().ok);assert(s.pendingFinal);continue;
  }
  if(s.termIndex===8&&s.weekIndex===3)move('se_lib');
  else if(s.termIndex===1&&s.timeIndex<12&&c){move(c.nodeId);act('act_class');continue}
  else if(s.life.club.kind==='own'&&!s.life.club.hosted&&s.slotKey!=='morning'&&s.attrs.energy>=18){
    move('e_club');
    act(!s.life.club.planned?'act_life_plan':!s.life.club.sponsored?'act_life_sponsor':'act_club');
    s=roundTrip(s);continue;
  } else if(x?.ready&&(!x.finished||x.value<x.target)&&s.attrs.energy>=18){
    move(x.nodeId);act(x.actionId);s=roundTrip(s);continue;
  } else move(s.dorm);
  assert(E.wait().ok);
}
assert(s.ended&&S.time.isFinished()&&s.timeIndex===448);
assert.equal(s.phone.food.orders[0].state,'done');
assert.equal(s.termsFinished,8);assert.equal(s.weeksFinished,28);
const report=s.graduationReport;
assert.equal(report.ending.id,'end_teacher');
assert.equal(report.progress.completed,5);
assert.equal(report.progress.value,s.attrs.teacher);
assert.equal(report.late,s.academics.progress.late);
assert(s.academics.progress.practice>0);
assert.equal(s.life.club.hosted,1);
assert(report.badges.includes('社团创办人'));
assert.equal(report.dorms.length,2);
for(const id of ['thesis','autumn','spring','defense','photo','farewell']){
  const ev=S.event.get('ev_g4_'+id);
  assert.equal(report.timeline.filter(e=>e.title===ev.title).length,1);
}
assert.deepEqual(s.attrs,report.attrs);
assert.equal(s.phone.msgs.filter(m=>m.title==='毕业报告已生成'&&m.at===448).length,1);
s=roundTrip(s);
const old=structuredClone(s);
assert(!P.orderFood(s,{kind:'delivery',shopId:'o1'}).ok);
assert(!P.buyPost(s,'m1').ok);
assert(!P.claimPost(s,'l1').ok);
assert(!P.appealOrder(s,'fo1','giveup').ok);
assert.deepEqual(s,old);
console.log('PASS 同档四年',dates.size,'次事件，回迁、影展、教资、末槽到餐、群消息、毕业快照，共',loads,'次存读档');
