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
const L=S.life, cfg=N.data.campusLife;
const fresh=(seed=2026)=>E.start({collegeId:'comm',majorId:'m_bd',gender:'男',seed}).state;
const snapshot=s=>structuredClone([s.life,s.npcFavor,s.flags,s.firedEvents,s.pendingEvent,s.dorm,s.phone]);
function reload(s) {
  const before=snapshot(s);
  assert(E.save('slot1').persisted);
  const r=E.load('slot1');
  assert(r.ok);assert.deepEqual(snapshot(r.state),before);
  return r.state;
}
function next(s,pred) {
  for(let i=0;i<=448;i++) {
    if(pred())return;
    assert(E.wait().ok);
  }
  assert.fail('missing slot');
}
function act(id) {
  const r=E.act(id);
  assert(r.ok,id+' '+r.reasons);
  return r;
}
let s=fresh();
const here=()=>E.presentNpcs().filter(p=>cfg.mates.includes(p.npc.id)).map(p=>p.npc.id);
assert.deepEqual(here(),['npc_roommate','npc_chenchen']);
assert(E.talkTo('npc_chenchen').ok);
assert(!E.talkTo('npc_chenchen').ok);
assert(E.wait().ok);
assert.deepEqual(here(),['npc_roommate','npc_fangjie']);
s.attrs.money=17;
assert(!E.act('act_life_plant').ok);
assert.equal(s.timeIndex,1);
s.attrs.money=18;
act('act_life_plant');
assert.equal(s.attrs.money,0);
assert(!E.act('act_life_plant').ok);
assert.equal(here().length,3);
assert.equal(S.activity.preview('act_dorm_study',E.context()).effects.mood,2);
const lo=L.summary(s).score;
for(const id of cfg.mates)S.npc.addFavor(s,id,45);
assert(L.summary(s).score>lo);
assert.equal(S.activity.preview('act_dorm_study',E.context()).effects.mood,3);
s=reload(s);
assert(s.life.dorm.plant);
assert(!E.act('act_life_join').ok);
console.log('PASS 三位室友作息、聊天冷却、氛围、绿植一次性与余额不足');
const seen=new Set();
let high=false,low=false;
for(let seed=1;seed<21;seed++){
  s=fresh(seed);
  E.setAutoEvents(false);
  for(let n=0;n<600 && !s.ended;n++){
    const pending=s.pendingEvent;
    if(!pending){assert(E.wait().ok);continue;}
    const id=pending.eventId, ev=S.event.get(id);
    const gid=ev.phone?.group;
    if(gid!=='dorm' && gid!=='club'){assert(E.resolveEvent().ok);continue;}
    seen.add(id);
    const find=g=>g.msgs.filter(m=>m.eventId===id && m.at===pending.triggeredAt);
    assert.equal(find(s.phone).length,1);
    assert.equal(find(s.phone.groups[gid]).length,1);
    assert.equal(find(s.phone)[0].group,gid);
    assert(!E.wait().ok);
    const pick=id==='ev_g1_club_fair'?3:0;
    if(id==='ev_g1_borrow_notes'){
      const bonus=seed%2===1;
      s.npcFavor.npc_roommate=bonus?40:25;
      s.attrs.mood=40;
      if(bonus)high=true;else low=true;
    }
    P.markRead(s,find(s.phone)[0].id);
    P.groupMessages(s,gid);
    if(id==='ev_life_order'||id==='ev_g1_borrow_notes'||id==='ev_g1_club_fair')s=reload(s);
    const seq=s.phone.seq;
    const rr=E.resolveEvent(pick);
    assert(rr.ok,rr.reason);
    assert.equal(s.phone.seq-seq,s.phone.msgs.filter(m=>Number(m.id.slice(1))>seq && m.kind==='achievement').length);
    assert.equal(s.phone.groups[gid].unread,0);
    assert(find(s.phone)[0].read);
    assert(find(s.phone.groups[gid])[0].text.includes(rr.result));
    assert(find(s.phone)[0].text.includes(rr.result));
    if(id==='ev_g1_borrow_notes')assert.equal(rr.deltas.mood,seed%2===1?3:1);
    assert(!E.resolveEvent(0).ok);
    if(id==='ev_g2_move_campus'){
      assert.notEqual(s.dorm,'d22');
      assert.equal(s.nodeId,s.dorm);
      assert(here().includes('npc_roommate'));
      assert(P.groupList(s).find(g=>g.id==='dorm').name.includes(s.dormNo+'#'));
      s=reload(s);
    }
    if(ev.once)assert.equal(s.firedEvents[id].count,1);
    assert(Object.values(s.attrs).every(v=>v>=0));
  }
  assert(s.ended&&s.timeIndex===448);
  assert(s.phone.msgs.length<=60 && Object.values(s.phone.groups).every(g=>g.msgs.length<=40 && g.unread<=g.msgs.length));
  assert.equal(s.life.club.role,'leader');
  assert(s.graduationReport.badges.includes('社团创办人'));
}
for(const id of ['ev_g1_borrow_notes','ev_g2_dorm_team','ev_g1_inspection','ev_life_meal','ev_life_duty','ev_life_order','ev_life_snore','ev_life_quiet','ev_life_appliance','ev_g1_club_fair','ev_g2_club_election'])assert(seen.has(id),id);
assert(high && low);
console.log('PASS 20 局 × 448 槽，真实触发、关系分支、群通知与已读、挂起读档、回迁、结局',seen.size);
for(const branch of [0,1,2,3]){
  s=fresh();
  E.setAutoEvents(false);
  for(let n=0;n<100 && s.pendingEvent?.eventId!=='ev_g1_club_fair';n++){
    if(s.pendingEvent)assert(E.resolveEvent().ok);
    else assert(E.wait().ok);
  }
  assert(E.resolveEvent(branch).ok);E.setAutoEvents(true);
  assert.equal(s.life.club.kind,['union','photo',null,'own'][branch]);
  assert(E.moveTo('e_club').ok);
  next(s,()=>s.slotKey==='afternoon');
  if(branch===2)act('act_life_found');
  assert(!E.act('act_life_join').ok);
  assert(!E.act('act_life_sponsor').ok);
  act('act_life_plan');
  assert(!E.act('act_life_plan').ok);
  s=reload(s);
  next(s,()=>s.slotKey==='evening');
  const money=s.attrs.money;
  act('act_life_sponsor');
  assert.equal(s.attrs.money,money);
  assert(!E.act('act_life_sponsor').ok);
  s=reload(s);
  next(s,()=>s.slotKey==='afternoon');
  const q=S.activity.preview('act_club',E.context());
  assert(q.effects.social>=8 && q.effects.mood>=6);
  act('act_club');
  assert.equal(s.life.club.hosted,1);
  assert(!s.life.club.planned&&!s.life.club.sponsored);
  assert(!E.act('act_life_plan').ok);
  const pts=s.life.club.activity;
  act('act_club');
  assert.equal(s.life.club.activity,pts);
  assert(s.phone.groups.club.msgs.some(m=>m.text.includes('第 1 场影展')));
  assert(s.phone.msgs.some(m=>m.group==='club'&&m.text.includes('第 1 场影展')));
  s=reload(s);
  assert.equal(s.life.club.sponsors,1);
  if(branch===3){
    for(let i=0;i<3;i++){
      next(s,()=>s.life.club.planWeek!==L.summary(s).week && s.slotKey==='afternoon');
      act('act_life_plan');
      if(i===0)assert.equal(S.activity.preview('act_club',E.context()).effects.mood,6);
      act('act_club');
    }
    assert.equal(s.life.club.activity,100);
    assert.equal(s.life.club.hosted,4);
    assert(L.badges(s).includes('校园策展人'));
    assert.equal(S.activity.preview('act_club',E.context()).effects.social,7);
  }
}
console.log('PASS 招新四分支、创办、策划、物料赞助、办展、周限与活跃度加成');

// 拒绝招新后可以补报。换届退社要取消未办的影展，并停止社团周消息。
s=fresh(2006);E.setAutoEvents(false);
for(let i=0;i<110 && s.pendingEvent?.eventId!=='ev_g1_club_fair';i++){
  if(s.pendingEvent)assert(E.resolveEvent().ok);else assert(E.wait().ok);
}
assert(E.resolveEvent(2).ok);
E.setAutoEvents(true);
assert(E.moveTo('e_club').ok);
next(s,()=>s.slotKey==='afternoon');
act('act_life_join');
act('act_life_plan');
assert.equal(s.life.club.kind,'photo');
assert(s.flags.includes('club_joined'));
next(s,()=>s.termIndex===4);
E.setAutoEvents(false);
for(let i=0;i<35 && s.pendingEvent?.eventId!=='ev_g2_club_election';i++){
  if(s.pendingEvent)assert(E.resolveEvent().ok);else assert(E.wait().ok);
}
assert.equal(s.pendingEvent.eventId,'ev_g2_club_election');
s=reload(s);
assert(E.resolveEvent(2).ok);
assert.equal(s.life.club.role,'left');
assert(!s.life.club.planned&&!s.life.club.sponsored);
const club=structuredClone(s.life.club), group=structuredClone(s.phone.groups.club);
E.setAutoEvents(true);
next(s,()=>s.termIndex===5 && s.slotKey==='afternoon');
assert.deepEqual(s.phone.groups.club,group);
for(const actId of ['act_life_plan','act_life_found','act_life_join','act_life_sponsor'])assert(!E.act(actId).ok);
act('act_club');
assert.deepEqual(s.life.club,club);
const old=structuredClone(s);
delete old.life;delete old.npcFavor.npc_chenchen;delete old.npcFavor.npc_fangjie;
const seq=old.phone.seq;
E.init(old);
assert.equal(old.life.club.role,'left');
assert.equal(old.npcFavor.npc_chenchen,20);
assert.equal(old.npcFavor.npc_fangjie,20);
assert.equal(old.npcFavor.npc_roommate,s.npcFavor.npc_roommate);
assert.equal(old.phone.seq,seq);
console.log('PASS 补报、退社、清除筹备状态、停止周推送、旧档恢复');
