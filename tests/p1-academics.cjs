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
const A=S.academics, majors=N.data.colleges.majors;
const buildings={cs:14,ai:14,chem:9,med:11,ie:12,biz:1,civil:5,ime:6,arch:7,dma:8,sci:17,lang:19,comm:20,edu:22,eea:6};
function start(id,seed=2026) {
  const major=majors.find(m=>m.id===id);
  const r=E.start({collegeId:major.collegeId,majorId:id,gender:'男',seed});
  assert(r.ok,r.error);
  return r.state;
}
function saveLoad(s) {
  const before=structuredClone([s.academics,s.nodeId,s.phone,s.pendingEvent,s.firedEvents]);
  assert(E.save('slot1').persisted);
  const r=E.load('slot1'); assert(r.ok);
  s=r.state;
  assert.deepEqual([s.academics,s.nodeId,s.phone,s.pendingEvent,s.firedEvents],before);
  return s;
}
const schedules=new Set(), stories=new Set(), examples=[];
for(const m of majors){
  let s=start(m.id);
  const no=buildings[m.collegeId], a=s.academics;
  assert.equal(a.homeNodeId,S.map.getNode('teach_'+no).id);
  assert.equal(a.shared,m.collegeId==='eea');
  assert.equal(E.context().scheduledClass.building,no);
  assert.equal(E.context().scheduledClass.campus,no<=8?'nw':no<=14?'se':'e');
  assert.deepEqual(P.timetableOf(s).grid,a.grid);
  schedules.add(a.grid.flat().map(c=>c?.name).join('|'));
  stories.add(a.story);
  for(let t=1;t<=8;t++){
    const plan=A.generate(s,t);
    const cells=plan.grid.flat().filter(Boolean);
    assert.equal(cells.length,7-Math.ceil(t/2));
    assert.equal(cells.filter(c=>c.kind==='practice').length,1);
    assert(cells.some(c=>c.kind==='public'));
    assert(cells.some(c=>c.kind==='major'));
    for(const c of cells){
      assert.equal(c.nodeId,S.map.getNode('teach_'+c.building).id);
      assert.equal(S.map.getNode(c.nodeId).type,'teach');
      if(c.kind!=='public')assert.equal(c.building,no);
      assert.equal(plan.grid[c.dayIndex][c.slot==='morning'?0:1],c);
      if(c.type==='早读') assert.equal(c.slot,'morning');
      assert(S.move.preview(s,c.nodeId).ok);
      assert(S.activity.locationsOf('act_class',E.context()).includes(c.nodeId));
    }
  }
  assert(s.phone.msgs.some(n=>n.app==='edu' && n.text.includes(a.grid[0][0].place)));
  const practice=a.grid.flat().findIndex(c=>c?.kind==='practice');
  if(['m_cs','m_bd'].includes(m.id)){
    examples.push({major:m.name,plan:structuredClone(a),event:A.eventById('ev_p1_'+a.story+'_t1')});
  }
  assert(!E.act('act_class').ok);
  const wrong=no===1?'se_teach14':'nw_teach1';
  assert(!E.optionsAt(wrong).find(o=>o.activity.id==='act_class').ok);
  const route=S.move.preview(s,a.homeNodeId);
  assert(E.moveTo(a.homeNodeId).ok);
  const result=E.act('act_class');
  assert(result.ok);
  assert.equal(result.late.minutes,route.cost);
  assert.equal(result.late.teachId,a.homeNodeId);
  assert.equal(a.progress.attended,1);
  assert(s.phone.msgs.some(n=>n.app==='edu' && n.title.includes(result.course.name) && n.text.includes(result.course.place)));
  while(s.timeIndex<practice)assert(E.wait().ok);
  assert(s.phone.msgs.some(n=>n.app==='edu' && n.text.includes(a.grid.flat()[practice].name)));
  E.setAutoEvents(false);
  if(s.nodeId!==a.homeNodeId)assert(E.moveTo(a.homeNodeId).ok);
  const lesson=E.act('act_class');
  assert(lesson.ok);
  const id='ev_p1_'+a.story+'_t1';
  assert.equal(s.pendingEvent?.eventId,id,m.id+' practice');
  assert.equal(a.progress.practice,1);
  assert(s.phone.groups.class.msgs.some(n=>n.eventId===id));
  assert.equal(s.phone.msgs.filter(n=>n.eventId===id).length,1);
  s=saveLoad(s);
  const choice=majors.indexOf(m)%2;
  const rr=E.resolveEvent(choice);
  assert(rr.ok,rr.reason);
  assert.equal(rr.deltas.energy,-2);
  assert(A.storyDone(s));
  assert.equal(rr.deltas[choice?'mood':'social'],2);
  assert(s.phone.groups.class.msgs.find(n=>n.eventId===id).text.includes(rr.result));
  assert(s.phone.msgs.find(n=>n.eventId===id).text.includes(rr.result));
  assert(!E.resolveEvent(choice).ok);
  s=saveLoad(s);
  E.setAutoEvents(true);
  while(s.timeIndex<practice+16)assert(E.wait().ok);
  if(s.nodeId!==a.homeNodeId)assert(E.moveTo(a.homeNodeId).ok);
  assert(E.act('act_class').ok);
  assert.equal(s.academics.progress.practice,2);
  assert.equal(s.firedEvents[id].count,1);
}
assert.equal(majors.length,60);
assert.equal(schedules.size,majors.length);
assert.equal(stories.size,Object.keys(N.data.academics.stories).length);
console.log('PASS 54 个本科专业与 6 个旧版专业 × 8 学期，全部主楼、课表、通勤、11 个故事、未决与已结算存档、班级群及跨周防重');
let s=start('m_cs');
const before=structuredClone(s);
delete before.academics;
s=E.init(before);
assert.equal(s.academics.homeNodeId,'se_teach14');
assert.deepEqual(s.academics.progress,{attended:0,practice:0,late:0});
assert(E.moveTo('nw_teach1').ok);
assert(!E.act('act_class').ok);
assert.equal(s.timeIndex,0);
assert(E.moveTo('se_teach14').ok);
const minutes=s.slotMinutes;
assert.equal(E.act('act_class').late.minutes,minutes);
assert(E.act('act_class').ok);
assert(!E.act('act_class').ok);
while(s.timeIndex<4)assert(E.wait().ok);
assert(E.act('act_class').ok);
assert(s.firedEvents.ev_p1_code_t1);
while(s.timeIndex<64)assert(E.wait().ok);
assert.equal(s.academics.termIndex,2);
assert.equal(s.academics.progress.attended,3);
assert(P.gradesOf(s).list[0].courses.some(c=>c.name==='程序设计基础'));
s=saveLoad(s);
while(E.context().scheduledClass?.kind!=='practice')assert(E.wait().ok);
if(s.nodeId!==s.academics.homeNodeId) assert(E.moveTo(s.academics.homeNodeId).ok);
assert(E.act('act_class').ok);
assert(!s.firedEvents.ev_p1_code_t2);
console.log('PASS 旧档补齐、空课与错楼、绕路累计通勤、换学期进度与成绩、跨学期防重');
s=start('m_cs');
assert(E.moveTo('se_teach14').ok);
while(s.timeIndex<12)assert(E.wait().ok);
assert.equal(E.act('act_class').late.minutes,0);
s=start('m_cs');
while(s.timeIndex<4)assert(E.wait().ok);
assert(E.moveTo('se_teach14').ok);
assert(E.wait().ok);
assert(!A.storyDone(s));
assert(E.moveTo(s.dorm).ok);
assert(E.wait().ok);
const pub=E.context().scheduledClass;
assert.equal(pub.kind,'public');
assert.equal(pub.building,17);
const trip=E.moveTo(pub.nodeId);
assert(trip.crossCampus);
const pubAction=E.act('act_class');
assert.equal(pubAction.late.minutes,trip.cost);
assert(!A.storyDone(s));
console.log('PASS 原地早八、跳过实践无剧情、跨区公共课真实通勤');
if(process.argv.includes('--examples'))fs.writeFileSync(path.join(root,'docs/P1-examples.json'),JSON.stringify(examples,null,2)+'\n');

