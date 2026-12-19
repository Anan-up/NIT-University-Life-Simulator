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
const targets={kaoyan:'end_kaoyan',civil:'end_civil',job:'end_job',teacher:'end_teacher',startup:'end_startup'};
const B=S.career, cfg=N.data.career;
function reload(s) {
  const copy=structuredClone([s.career,s.plan,s.phone,s.graduationReport,s.ending,s.pendingEvent]);
  assert(E.save('slot1').persisted);
  const load=E.load('slot1');
  assert(load.ok);
  s=load.state;
  assert.deepEqual([s.career,s.plan,s.phone,s.graduationReport,s.ending,s.pendingEvent],copy);
  return s;
}
for(const [plan,id] of Object.entries(targets)) {
  let s=E.start({collegeId:'comm',majorId:'m_bd',gender:'男',seed:2026}).state;
  E.setAutoEvents(false);
  const t=cfg.tracks[plan];
  assert(!E.act(t.tasks[0].actionId).ok);
  assert(!B.status(s));
  let reloaded=false;
  for(let n=0;!s.ended && n<600;n++) {
    if(s.pendingEvent) {
      const eid=s.pendingEvent.eventId;
      if(eid==='ev_g3_branch'){
        assert.equal(s.pendingEvent.ctx.termIndex,5);
        s=reload(s);
        assert(E.resolveEvent(N.data.timeline.plans.findIndex(p=>p.id===plan)).ok);
        assert.equal(s.plan,plan);
        assert.equal(s.career.legacy,false);
        assert(!E.act(t.tasks.at(-1).actionId).ok);
        assert(!E.act(cfg.tracks[plan==='teacher'?'job':'teacher'].tasks[0].actionId).ok);
      } else {
        const rr=E.resolveEvent();
        assert(rr.ok,eid+' '+rr.reason);
      }
      continue;
    }
    const x=B.status(s);
    if(x?.ready && (!x.finished||x.value<x.target) && s.attrs.energy>=12) {
      if(s.nodeId!==x.nodeId) {
        assert(!E.act(x.actionId).ok);
        assert(E.moveTo(x.nodeId).ok);
      }
      const pre=s.timeIndex, res=E.act(x.actionId);
      assert(res.ok,x.actionId+' '+res.reasons);
      assert.equal(s.timeIndex,pre+1);
      if(!x.finished) {
        assert(s.career.done.some(d=>d.id===x.task.id));
        assert(!E.act(x.actionId).ok);
        assert(s.phone.msgs.some(m=>m.goto==='career'&&m.title.includes(x.label)));
        if(!reloaded){s=reload(s);reloaded=true;}
      }
    } else assert(E.wait().ok);
  }
  assert(s.ended && s.timeIndex===448);
  assert(reloaded && B.complete(s),JSON.stringify(s.career));
  assert.equal(s.ending.id,id,plan+' '+JSON.stringify(s.attrs));
  const r=s.graduationReport;
  assert.equal(r.terms,8);
  assert.equal(r.weeks,28);
  assert.equal(r.college,s.collegeName);
  assert.equal(r.major,s.majorName);
  assert.equal(r.gender,s.gender);
  assert.equal(r.dorms.length,s.dormHistory.length);
  assert.deepEqual(r.attrs,s.attrs);
  assert.equal(r.plan,plan);
  assert(r.badges.length);
  assert(Array.isArray(r.certs));
  if(plan==='teacher')assert(r.certs.includes('教师资格证')&&r.certs.includes('普通话测试合格'));
  assert.equal(r.progress.completed,t.tasks.length);
  for(const e of ['ev_g4_defense','ev_g4_thesis','ev_g4_autumn','ev_g4_spring','ev_g4_photo','ev_g4_farewell']){
    assert.equal(s.firedEvents[e].count,1);
    assert(r.timeline.some(row=>row.title===S.event.get(e).title));
  }
  assert(r.timeline.every((row,i)=>!i||row.position>=r.timeline[i-1].position));
  assert.equal(s.phone.msgs.filter(m=>m.title==='毕业报告已生成').length,1);
  s=reload(s);
  assert(!E.wait().ok && !E.act(t.practice.actionId).ok);
  console.log('PASS',plan,s.ending.name,r.progress.value,r.timeline.length+' 条时间线',r.dorms.map(d=>d.name).join('→'));
}
const old=structuredClone(E.state());
delete old.graduationReport;delete old.career;delete old.attrs.teacher;
const before=old.ending.id;
E.init(old);
assert.equal(old.graduationReport.ending.id,before);
assert.equal(old.attrs.teacher,0);
assert.equal(old.phone.msgs.filter(m=>m.title==='毕业报告已生成').length,1);
let last=E.start({collegeId:'cs',majorId:'m_cs',gender:'男',seed:33}).state;
E.setAutoEvents(false);
for(let i=0;i<600 && !last.ended && !last.pendingFinal;i++){
  if(last.pendingEvent)assert(E.resolveEvent().ok);
  else{
    if(last.termIndex===8 && last.weekIndex===3 && last.nodeId!=='se_lib')assert(E.moveTo('se_lib').ok);
    assert(E.wait().ok);
  }
}
assert(last.pendingFinal && !last.graduationReport);
last=reload(last);
assert(E.resolveEvent(2).ok);
assert(last.ended && last.graduationReport.timeline.at(-1).title==='毕业散伙饭');
assert.equal(last.graduationReport.attrs.social,last.attrs.social);
reload(last);
console.log('PASS 毕业最后一槽挂起、选择后生成报告、最终属性与结局读档');
const sample=E.start({collegeId:'cs',majorId:'m_cs',gender:'男',seed:33}).state;
sample.plan='civil';sample.attrs.civil=100;
assert(!B.complete(sample));
assert.notEqual(S.settlement.settleFinal(sample).ending.id,'end_civil');
console.log('PASS 缺任务不能只靠高进度上岸，旧毕业档补齐并保留结局');
