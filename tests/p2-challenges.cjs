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

const setup={collegeId:'cs',majorId:'m_cs',gender:'男'};
function play(challengeId,seed='NLG-2026-TEST',reload=false,strategy=challengeId){
  let s=E.start({...setup,seed,challengeId}).state;
  const move=node=>{if(s.nodeId!==node)assert(E.moveTo(node).ok,node)};
  E.setAutoEvents(false);
  const dorm=s.dorm, weather=[],points=[],rolls=[];
  function restore(){
    const before=structuredClone([s.challenge,s.nodeId,s.mobility,s.phone,s.pendingEvent,s.academics,s.graduationReport]);
    assert(E.save('slot1').persisted);
    s=E.load('slot1').state;
    assert.deepEqual([s.challenge,s.nodeId,s.mobility,s.phone,s.pendingEvent,s.academics,s.graduationReport],before);
  }
  if(strategy==='cross')assert(M.choose(s,'bus',false).ok);
  for(let i=0;!s.ended&&i<600;i++){
    if(s.pendingEvent){
      if(reload)restore();
      const ev=S.event.get(s.pendingEvent.eventId);
      let choice;
      if(strategy==='frugal')choice=ev.choices.findIndex(o=>!(o.effects?.money<0)&&S.event.choiceAvailable(o,s,s.pendingEvent.ctx));
      if(strategy==='wrong'&&ev.id==='ev_g3_branch')choice=1;
      assert(E.resolveEvent(choice).ok,ev.id+' '+choice);
      continue;
    }
    if(reload && s.timeIndex%41===7)restore();
    const c=E.context().scheduledClass, r=P.runStatus(s);
    weather.push(M.weather(s).rain);
    points.push(r.rules.dailyPoint);
    if(strategy==='runner'&&r.runs<12&&s.slotKey==='morning'&&r.weekCount<4){
      move(r.rules.dailyPoint);
      assert(P.runCheckin(s).ok);
    }
    if(strategy==='postgrad'){
      const x=S.career.status(s);
      if(x?.ready && (!x.finished || x.value<x.target) && s.attrs.energy>=15){
        move(x.nodeId);assert(E.act(x.actionId).ok);continue;
      }
    }
    const full=['clean','attendance','courses'].includes(strategy);
    const cross=strategy==='cross'&&c?.slot==='morning'&&s.challenge.cross<5;
    if(c&&(full||cross)){
      if(cross)move(c.campus==='nw'?'se_lib':'nw_teach1');
      move(c.nodeId);
      if(reload&&s.timeIndex===0)restore();
      const result=E.act('act_class');
      assert(result.ok,result.reasons?.join());
      if(result.late)rolls.push(result.late.roll);
      continue;
    }
    if(full && s.slotKey==='evening'){
      move(s.dorm);
      if(E.act('act_early_sleep').ok)continue;
    }
    assert(E.wait().ok);
  }
  assert(s.ended&&s.timeIndex===448);
  if(reload)restore();
  const events=s.eventHistory.map(v=>[v.position,v.id,v.choiceIndex]);
  return {s,sequence:{dorm,weather,points,rolls,events,attrs:s.attrs,ending:s.ending.id}};
}

assert.equal(N.data.challenges.length,7);
assert.match(N.util.newSeed(),/^NIT-2026-[A-Z2-9]{4}$/);
const fixed='NLG-2026-TEST',other='NLG-2026-ABCD';
// 模拟期间禁用未播种的随机数；对比玩法数据，不将现实解锁时间和跨局收藏计入随机序列。
Math.random=()=>{throw Error('游戏流程调用了 Math.random')};
const first=play(null,fixed,false,'courses'), replay=play(null,fixed,true,'courses');
assert.deepEqual(first.sequence,replay.sequence);
assert.equal(first.sequence.weather.length,448);
assert.equal(first.sequence.rolls.length>0,true);
assert.equal(new Set(first.sequence.points).size,3);
const second=play(null,other,false,'courses');
for(const k of ['dorm','points','weather','events','rolls'])assert.notDeepEqual(first.sequence[k],second.sequence[k],k);
assert(!first.s.challenge && !first.s.graduationReport.challenge);
const older=structuredClone(first.s);
delete older.challenge;
const before=structuredClone(older.graduationReport);
E.init(older);assert.equal(older.challenge,null);assert.deepEqual(older.graduationReport,before);
console.log('PASS 两次完整四年含存读档，448 槽天气与跑点、宿舍、事件选择、早八掷点与结局可复现；不同种子有差异');
for(const q of N.data.challenges){
  const seed=q.id==='cross'?'NLG-2026-BETA':fixed;
  const win=play(q.id,seed,true);
  const lose=play(q.id,fixed,true,({postgrad:'wrong',slacker:'courses',cross:'cross'})[q.id]||'idle');
  if(q.id==='attendance'){
    assert.deepEqual(win.sequence,first.sequence);
    assert.equal(win.s.challenge.attended,127);
  }
  for(const [s,status] of [[win.s,'passed'],[lose.s,'failed']]){
    const passed=status==='passed';
    assert.equal(s.challenge.status,status,q.id+' '+s.challenge.reason);
    const r=s.graduationReport, badge='challenge_'+q.id;
    assert.equal(r.challenge.status,status);
    assert.equal(r.challenge.id,q.id);
    assert.equal(!!r.challenge.reason,!passed);
    assert.equal(r.badges.includes(q.badge),passed);
    assert.equal(!!s.collection.achievements[badge],passed);
    assert.equal(s.collection.endings[s.ending.id].challenge.status,status);
    const global=S.collection.archive();
    assert(global.achievements[badge]);
    assert.equal(global.endings[s.ending.id].challenges[q.id+'_'+status].seed,s.seed);
    if(passed)assert.equal(s.phone.msgs.filter(m=>m.title==='挑战成功 · '+q.badge).length,1);
  }
  console.log('PASS',q.name,win.s.graduationReport.challenge.progress,'｜失败原因',lose.s.challenge.reason);
}
let s=E.start({...setup,challengeId:'runner',seed:fixed}).state;
const point=P.runStatus(s).rules.dailyPoint;
const otherPoint=C.run.points.find(v=>v!==point);
assert(E.moveTo(otherPoint).ok);
assert(!P.runCheckin(s).ok);
assert(E.moveTo(point).ok&&P.runCheckin(s).ok);
assert.equal(P.runStatus(s).rules.dailyPoint,point);
assert(!P.runCheckin(s).ok);
s=E.start({...setup,seed:fixed}).state;
assert(E.moveTo(otherPoint).ok&&P.runCheckin(s).ok);
assert.equal(P.runStatus(s).rules.points.length,3);
for(const pay of [
  s=>P.orderFood(s,{kind:'canteen',shopId:'c1',dishId:'d1'}),
  s=>M.choose(s,'bike',true),
  s=>{M.choose(s,'bus',false);return E.moveTo('nw_teach1')},
  s=>{E.moveTo('se_canteen2');return E.act('act_breakfast')}
]){
  s=E.start({...setup,challengeId:'frugal',seed:fixed}).state;
  const r=pay(s);
  assert(r.ok,JSON.stringify(r));
  assert.equal(s.challenge.status,'failed');
  assert.equal(s.phone.msgs.filter(m=>m.kind==='challenge').length,1);
  assert(E.wait().ok);
  assert.equal(s.phone.msgs.filter(m=>m.kind==='challenge').length,1);
}
s=E.start({...setup,challengeId:'attendance',seed:fixed}).state;
assert(!E.act('act_class').ok);
assert.equal(s.challenge.status,'active');
assert(E.wait().ok);
assert.equal(s.challenge.position,0);
assert.equal(s.challenge.status,'failed');
assert(E.save('slot2').persisted);
const once=s.phone.seq;
s=E.load('slot2').state;
assert.equal(once,s.phone.seq);
assert(E.wait().ok);
assert.equal(s.phone.msgs.filter(m=>m.kind==='challenge').length,1);
console.log('PASS 定点拦截、标准任选、点餐/装备/车费/活动支出、无效动作、失败后继续及读档防重');
