// P0 阶段 9 · 校园故事集成验收。Node 18+，无外部依赖。
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname,'..');
global.window = global;
const store = new Map();
global.localStorage = {
  get length(){return store.size;}, key:i=>[...store.keys()][i],
  setItem:(k,v)=>store.set(k,String(v)), getItem:k=>store.get(k) ?? null, removeItem:k=>store.delete(k)
};
for (const [,f] of fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script src="([^"]+)"/g)) {
  if (!f.endsWith('UI.js')) require(path.join(root,f));
}
const N=global.NLGG, S=N.systems, E=N.game.engine, P=S.phone, es=S.event;
S.dorm.init(N.data.dorms);
S.map.initData(N.data.mapData);
S.move.init(); S.assign.init(); S.activity.init(N.data.activities);
S.settlement.init(N.data.timeline,N.data.colleges);
S.save.init({prefix:'event_test_',version:2}); P.init(N.data.phone);
const fresh = seed => E.start({collegeId:'cs',majorId:'m_cs',gender:'男',seed}).state;
const base=fresh(2026);
assert.deepEqual(N.dev.validator.run().errors,[]);
const list=N.data.events.list, ids=new Set(list.map(e=>e.id));
assert.equal(ids.size,list.length);
assert(list.length>=24);
const byYear=[
  'military late club_fair inspection shaky_spoon borrow_notes lost_card',
  'course_crash cet4 fitness_test dorm_team big_homework takeout wall',
  'intern seat lab_shift exam parttime_dispute',
  'autumn thesis defense farewell photo'
];
byYear.forEach((line,i)=>line.split(' ').forEach(name=>{
  const id='ev_g'+(i+1)+'_'+name;
  assert.equal(es.get(id)?.grade,i+1,id);
  assert(N.data.events.meta.coreByGrade[i+1].some(x=>x.id===id));
}));
console.log('PASS 校验器与 24 个指定主题，事件数',list.length);
const allSlots=Array.from({length:S.time.total()},(_,i)=>S.time.peek(i));
let choices=0;
const applications=new Set();
for (const ev of list) {
  const label=ev.id;
  assert(ev.choices.length>=2 && ev.choices.length<=3,label);
  assert(ev.title && ev.desc && ev.weekRange && ev.slots.length && ev.locationIds.length,label);
  assert(ev.chance>0 && ev.chance<=1,label);
  assert(ev.once || (ev.maxTimes>=1 && ev.cooldownSlots>1),label);
  const req=ev.require||{};
  // 只预置前置剧情、人物属性和同学期其他主线的已完成状态。用真实种子搜索概率，不改配置。
  const s=structuredClone(base);
  const slot=allSlots.find(t=>t.termIndex===ev.term && t.weekIndex===ev.weekRange[0] && t.slot===ev.slots[0]);
  assert(slot,label);
  s.timeIndex=slot.index;
  s.nodeId=ev.locationIds[0]==='@dorm'?s.dorm:ev.locationIds[0];
  if(req.colleges) s.college=req.colleges[0];
  Object.assign(s.attrs,req.minAttrs,req.maxAttrs);
  Object.assign(s.npcFavor,req.minFavor);
  s.flags=[...(req.flags||[])];
  s.dayStats.lates=s.lateCount=req.minLate||0;
  s.termStats.parttime=req.minWork||0;
  for(const id of [...(req.preEvents||[]),...N.data.timeline.terms[ev.term-1].keyEventIds]) {
    if (id!==label) s.firedEvents[id]={count:1,lastSlot:slot.index-32};
  }
  E.init(s);
  const ctx=E.context();
  assert(es.canFire(ev,ctx,s).ok,label);
  for (const wrong of [{grade:0},{termIndex:0},{weekIndex:0},{slot:'x'},{nodeId:'x'}])
    assert(!es.matches(ev,{...ctx,...wrong},s),label+JSON.stringify(wrong));
  if(ev.grade>1) {
    assert(!es.matches(ev,{...ctx,grade:1},base),label);
    assert.equal(es.trigger(base,ctx),null,label);
  }
  if(req.flags) assert(!es.matches(ev,{...ctx,flags:[]},s),label);
  if(req.preEvents) assert(!es.matches(ev,ctx,{...s,firedEvents:{}}),label);
  if(req.minGap) {
    const copy=structuredClone(s);
    copy.firedEvents[req.preEvents[0]].lastSlot=slot.index-req.minGap+1;
    assert(!es.matches(ev,ctx,copy),label);
  }
  if(req.minAttrs) {
    const [k,v]=Object.entries(req.minAttrs)[0];
    assert(!es.matches(ev,{...ctx,attrs:{...s.attrs,[k]:v-1}},s),label);
  }
  if(req.minWork) assert(!es.matches(ev,ctx,{...s,termStats:{parttime:0}}),label);
  if(req.minLate) assert(!es.matches(ev,{...ctx,lateCount:0},s),label);
  let hit;
  for(let n=0;n<256;n++) {
    s.seed='case'+n;
    const trig=es.trigger(s,ctx);
    if(trig?.event.id===label && !trig.forced){hit=trig;break;}
  }
  assert(hit,'未在正常地点抽到 '+label);
  assert(es.chancePass(ev,s,ctx),label);
  assert(!es.chancePass({...ev,chance:0},s,ctx),label);
  E.setAutoEvents(false);
  assert(E.wait().ok);
  assert.equal(s.pendingEvent?.eventId,label,label);
  const msg=s.phone.msgs.find(m=>m.eventId===label);
  assert(msg && !msg.read,label);
  assert.equal(msg.app,ev.phone?.app||'wechat');
  applications.add(msg.app);
  assert(P.markRead(s,msg.id));
  assert(E.save('slot1').persisted);
  const options=es.get(label).choices;
  for(let i=0;i<options.length;i++){
    const ch=options[i];
    assert(ch.text && ch.result && ch.effects,label);
    const st=E.load('slot1').state;
    const expected=S.settlement.applyDeltas(st.attrs,ch.effects).attrs;
    const favor={...st.npcFavor};
    const seq=st.phone.seq;
    const outcome=E.resolveEvent(i);
    assert(outcome.ok,label+' '+i);
    assert.deepEqual(st.attrs,expected,label+' 属性');
    for(const [id,delta] of Object.entries(ch.favor||{}))
      assert.equal(st.npcFavor[id],Math.min(100,Math.max(0,favor[id]+delta)),label+' 好感');
    for(const flag of ch.flags||[]) assert(st.flags.includes(flag),label);
    const record=st.eventHistory.at(-1);
    assert.equal(record.choiceIndex,i);
    assert.equal(record.result,ch.result);
    assert(st.log.some(l=>l.eventId===label && l.text.includes(ch.result)),label);
    assert.equal(st.phone.seq-seq,st.phone.msgs.filter(m=>Number(m.id.slice(1))>seq && m.kind==='achievement').length);
    const notifications=st.phone.msgs.filter(m=>m.eventId===label);
    assert.equal(notifications.length,1);
    assert(notifications[0].read && notifications[0].text.includes(ch.result),label);
    assert(!E.resolveEvent(i).ok);
    assert(!es.canFire(ev,{...ctx,position:ctx.position+1},st).ok,label+' 连续触发');
    assert(!es.resolve(label,i,st,{...ctx,position:ctx.position+1}).ok,label+' 重复结算');
    if(!ev.once) assert(es.canFire(ev,{...ctx,position:ctx.position+ev.cooldownSlots},st).ok,label);
    choices++;
  }
}
console.log('PASS 全部事件正常触发，逐项验证',choices,'个选项结果、挂起读档、日志、去重、冷却');
console.log('PASS 通知入口', [...applications].join(' / '));
assert.equal(applications.size,6);
for(const seed of [23,77,2026,2027]) {
  const s=fresh(seed);
  const weekCount={},slots=new Set(),last={};
  for(let i=0;i<448;i++){
    if(i%4===0) E.moveTo(['se_canteen2',s.dorm,'se_stadium','se_lib','se_lab','se_gate','nw_teach1'][Math.floor(i/4)%7]);
    const r=E.wait();
    assert(r.ok);
    for(const item of r.events||[]) {
      const ev=item.event, rec=item.result.record, t=allSlots[i];
      assert.equal(ev.grade,t.grade); assert.equal(ev.term,t.termIndex);
      assert(!slots.has(i)); slots.add(i);
      if(ev.type==='random'){
        const wk=t.termIndex+'-'+t.weekIndex;
        weekCount[wk]=(weekCount[wk]||0)+1;
        assert(weekCount[wk]<=N.data.events.meta.defaults.maxRandomPerWeek);
      }
      if(last[ev.id]!=null) assert(!ev.once && i-last[ev.id]>=es.cooldownOf(ev));
      last[ev.id]=i;
      assert.equal(s.phone.msgs.filter(m=>m.eventId===ev.id && m.at===i && m.text.includes(rec.result)).length,1);
    }
  }
  assert(s.ended);
}
console.log('PASS 4 个种子 × 448 槽，自动结算、跨年级隔离、每周随机上限、每槽一次');
