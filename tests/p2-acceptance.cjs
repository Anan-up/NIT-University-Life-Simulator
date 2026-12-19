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

const vm=require('node:vm');
const input={collegeId:'cs',majorId:'m_cs',gender:'男',seed:'NLG-2026-TEST'};
const source=fs.readFileSync(path.join(root,'js/systems/collectionSystem.js'),'utf8');
const archive=()=>JSON.parse(storage.get(N.data.collection.key));
// 两页先后写入，故意不派发 storage 事件，覆盖缓存尚未更新的窗口。
function page(){
  const app={...N,systems:{...S}};
  vm.runInNewContext(source,{window:{NLGG:app},localStorage});
  return app.systems.collection;
}
const a=page(),b=page(),s1=E.start(input).state,s2=structuredClone(s1);
s1.attrs.social=90;a.sync(s1);
s2.attrs.gpa=4;b.sync(s2);
assert.deepEqual(Object.keys(archive().achievements).sort(),['honors','social']);
assert.deepEqual(Object.keys(s1.collection.achievements),['social']);
assert.deepEqual(Object.keys(s2.collection.achievements),['honors']);
s2.attrs.social=90;b.sync(s2);
assert(s2.collection.achievements.social);
assert.equal(s2.phone.msgs.filter(m=>m.kind==='achievement').length,1);
console.log('PASS 两页延迟接收 storage 事件，跨档保留、单局隔离、同成就不重复推送');

const pop=[];
N.game.collectionUI={announce:x=>pop.push(x.id)};
let pupil=E.start(input).state;
E.setAutoEvents(false);
assert(E.moveTo('se_teach14').ok);assert(E.act('act_class').ok);
const first=pupil.collection.achievements.first,notice=pupil.phone.msgs.find(m=>m.kind==='achievement');
assert.equal(first.position,0);assert.equal(notice.at,first.position);
assert.equal(notice.atLabel,S.collection.label(first));
assert.equal(pop.filter(id=>id==='first').length,1);
assert(E.save('slot1').persisted);
pupil=E.load('slot1').state;
assert.deepEqual(pupil.phone.msgs.find(m=>m.id===notice.id),notice);
assert.deepEqual(pupil.collection.achievements.first,first);
assert.equal(pop.filter(id=>id==='first').length,1);
console.log('PASS 第一节课提示、手机、图鉴和手动读档，保留第 0 格');

const frugal=E.start({...input,challengeId:'frugal'}).state;
E.setAutoEvents(false);
while(!frugal.ended&&frugal.challenge.status==='active'){
  if(!frugal.pendingEvent){assert(E.wait().ok);continue}
  const {eventId,ctx}=frugal.pendingEvent;
  const index=S.event.get(eventId).choices.findIndex(o=>o.effects?.money<0&&S.event.choiceAvailable(o,frugal,ctx));
  assert(E.resolveEvent(index<0?undefined:index).ok);
}
const failure=frugal.phone.msgs.find(m=>m.kind==='challenge');
assert.equal(frugal.challenge.position,37);
assert.equal(failure.at,frugal.challenge.position);
assert.match(failure.atLabel,/周二.*晚上/);
console.log('PASS 周二晚事件扣费后，挑战失败通知与事件同一时段');

for(const auto of [false,true]){
  let s=E.start(input).state;
  E.setAutoEvents(auto);
  let second=0,pair=0,restored=0;
  while(!s.ended){
    if(s.pendingEvent){
      const ctx=s.pendingEvent.ctx,id=s.pendingEvent.eventId;
      const before=structuredClone(s.collection.events[id]);
      assert.equal(before.last,ctx.position);
      assert(E.save('slot2').persisted);
      s=E.load('slot2').state;restored++;
      assert(E.resolveEvent().ok);
      assert.deepEqual(s.collection.events[id],before);
      continue;
    }
    if(s.grade>=3 && s.slotKey==='morning'){
      if(s.nodeId!=='se_center')assert(E.moveTo('se_center').ok);
      const start=s.timeIndex,run=E.act('act_intern');
      if(run.ok){
        if(run.events.length===2)pair++;
        if(run.events.some(v=>(v.result?.record?.position??s.pendingEvent?.ctx.position)===start+1))second++;
        continue;
      }
    }
    assert(E.wait().ok);
  }
  assert(second>0);
  if(auto)assert(pair>0);
  for(const [id,info] of Object.entries(s.firedEvents)){
    const item=s.collection.events[id];
    assert(item,id);
    assert.deepEqual([item.first.position,item.count,item.last],[info.firstSlot,info.count,info.lastSlot],id);
    assert.equal(item.first.slot,s.eventHistory.find(e=>e.id===id).slot);
  }
  const earned=pop.filter(Boolean);
  assert.equal(new Set(earned).size,earned.length);
  console.log('PASS',auto?'自动':'手动','实习第 2 格触发',second,'两格各有事件',pair,'挂起读档',restored,'条目',Object.keys(s.firedEvents).length);
}
