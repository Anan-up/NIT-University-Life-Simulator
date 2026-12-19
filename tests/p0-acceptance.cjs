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
const fresh = (seed=2026) => E.start({collegeId:'cs',majorId:'m_cs',gender:'男',seed}).state;
const advance = n => { for (let i=0;i<n;i++) assert(E.wait().ok); };
const raw = () => JSON.parse(storage.get(S.save.getPrefix()+'slot1')).state;
const save = () => {assert(E.save('slot1').persisted);return raw()};
const load = () => {const r=E.load('slot1');assert(r.ok);return r.state};
const snapshot = s => structuredClone({
  msgs:s.phone.msgs, unread:s.phone.unread, run:s.phone.run, mobility:s.mobility,
  pending:s.pendingEvent, counters:s.firedEvents, week:s.eventWeek, attrs:s.attrs,
  pos:s.timeIndex, minutes:s.slotMinutes, last:s.lastMove, node:s.nodeId
});
function roundTrip(s) {
  const before=snapshot(s);
  assert.deepEqual(snapshot(save()),before);
  const back=load();
  assert.deepEqual(snapshot(back),before);
  assert.equal(back.phone.unread.total, back.phone.msgs.filter(m=>!m.read).length);
  return back;
}

// 同一档案串联购买、校园跑、待选事件、已读状态、结算与冷却。
let s=fresh();
assert(M.choose(s,'bike',true).ok && M.choose(s,'umbrella',true).ok);
assert(E.moveTo('se_stadium').ok);
for(let i=0;i<3;i++) {
  const before=s.attrs.fitness;
  assert(P.runCheckin(s).ok);
  assert.equal(s.attrs.fitness,before+(i===2?1:0));
  s=roundTrip(s);
  assert(!P.runCheckin(s).ok);
  advance(3);
}
advance(7);
const week=s.recentReports.find(r=>r.type==='week');
assert.equal(week.stats.sport,3);
assert(!week.lines.some(x=>x.includes('没运动')));
assert(week.lines.some(x=>x.includes('校园跑 3/3 次（已达标）')));
assert.equal(s.phone.msgs.filter(m=>m.title==='校园跑周目标达成').length,1);
assert.equal(P.runStatus(s).weekCount,0);
assert.equal(P.runStatus(s).km,6);
assert.equal(s.mobility.weather.day,'1-2-0');
assert(M.weather(s).rain);
assert(E.moveTo('se_teach14').ok);
advance(1);
E.setAutoEvents(false);
while(!s.pendingEvent && s.timeIndex<32) advance(1);
const id='ev_g1_rollcall', ev=S.event.get(id);
assert.equal(s.pendingEvent?.eventId,id);
const pending=structuredClone(s.pendingEvent);
const msg=s.phone.msgs.find(m=>m.eventId===id);
assert(msg && !msg.read);
assert(P.markRead(s,msg.id));
s=roundTrip(s);
assert(!E.wait().ok);
const outcome=E.resolveEvent(0);
assert(outcome.ok && !E.resolveEvent(0).ok);
s=roundTrip(s);
const copies=s.phone.msgs.filter(m=>m.eventId===id);
assert.equal(copies.length,1);
assert(copies[0].read && copies[0].text.includes(outcome.result));
const ctx=pending.ctx;
for(const gap of [1,23,24]) assert.equal(S.event.canFire(ev,{...ctx,position:ctx.position+gap},s).ok,gap>=24);
assert.equal(s.mobility.mode,'bike');
assert.equal(s.phone.run.km,6);
console.log('PASS 同档联调：3 次跑步、周报、雨天、装备、事件通知、未读与冷却 23/24 槽');

// 模拟异常档。已结算事件仍挂起时，读档需解除阻塞且不得二次发奖。
s.pendingEvent=pending;
const attrs=structuredClone(s.attrs);
save();s=load();
assert(!s.pendingEvent);
assert.deepEqual(s.attrs,attrs);
assert.equal(s.firedEvents[id].count,1);
assert(E.wait().ok);
E.setAutoEvents(true); advance(64-s.timeIndex);
const immediate=save();
assert.equal(immediate.phone.run.termKey,2);
assert.equal(immediate.phone.run.km,0);
assert.equal(immediate.phone.run.runs,3);
assert.equal(immediate.phone.run.weeks['1-1'],3);
assert(immediate.phone.msgs.some(m=>m.title==='本周校园跑未达标'));
console.log('PASS 异常待选已解锁，切学期立即存档 0 km，历史保留');

// 反向修改抽签概率，已存的同日天气不变，换日后重新抽签；无快照的旧档仍可加载。
s=fresh(2037);
const original=C.rainChance;
assert(M.weather(s).rain);
save(); C.rainChance=0; s=load();
assert(M.weather(s).rain);
advance(2);
assert.equal(M.weather(s).label,'雨夜');
advance(1);
assert.equal(M.weather(s).label,'晴天');
C.rainChance=original;
s=fresh(2037);
delete s.mobility.weather; save();s=load();
assert(M.weather(s).rain);
console.log('PASS 当日天气持久化、雨夜、换日与旧档补齐');

// 相同路径比较四种工具。通过真实上课入口读取掷骰使用的风险值。
const rows=[];
for (const seed of [2026,2037]) {
  for (const mode of Object.keys(C.modes)) {
    s=E.start({collegeId:'biz',majorId:'m_biz',gender:'男',seed}).state;assert(S.move.changeDorm(s,'d22').ok);
    assert(M.choose(s,mode,!!C.modes[mode].price).ok);
    const q=S.move.preview(s,'nw_teach1');
    const trip=E.moveTo('nw_teach1');
    assert.equal(q.cost,trip.cost);
    s=roundTrip(s);
    const act=E.act('act_class');
    assert.equal(act.late.minutes,trip.cost);
    rows.push([q.weather,mode,trip.cost,act.late.risk]);
  }
}
assert.deepEqual(rows.slice(0,4).map(r=>r.slice(2)),[[43,.55],[23,.43],[15,.27],[12,.21]]);
for(let i=0;i<4;i++) assert(rows[i+4][2]>rows[i][2] && rows[i+4][3]>rows[i][3]);
console.table(rows);

s=fresh();
assert(E.moveTo('se_stadium').ok);
for(let i=0;i<2;i++){assert(P.runCheckin(s).ok);advance(3);}
s.attrs.fitness=100;
assert(P.runCheckin(s).ok);
assert.equal(s.attrs.fitness,100);
assert.match(s.phone.msgs[0].text,/体质已达上限/);
console.log('PASS 达标通知与实际体质上限一致');

// 手动游玩，遇到事件就保存、读取后再选择，含周末、学期末与毕业。
let events=0, across=0;
for(const seed of [2026,2037]) {
  s=fresh(seed);E.setAutoEvents(false);
  for(let i=0;i<448;i++) {
    assert.equal(s.timeIndex,i);
    if(i%8===0) {
      const dest=['se_stadium','se_teach14','nw_field',s.dorm][(i/8)%4];
      if(s.nodeId!==dest) assert(E.moveTo(dest).ok);
      P.runCheckin(s);
    }
    advance(1);
    if(s.pendingEvent) {
      if(s.pendingEvent.ctx.weekIndex!==s.weekIndex) across++;
      s=roundTrip(s);
      assert(E.resolveEvent().ok); events++;
      assert(!E.resolveEvent().ok);
    }
    assert(Object.values(s.attrs).every(x=>Number.isFinite(x)&&x>=0));
    assert.equal(s.phone.unread.total,s.phone.msgs.filter(m=>!m.read).length);
    assert(s.phone.msgs.length<=60);
  }
  assert(s.ended && s.ending);
  assert.equal(new Set(s.eventHistory.map(h=>h.position)).size,s.eventHistory.length);
}
assert(across>0);
console.log('PASS 手动 2 × 448 槽，挂起读档',events,'次，跨周',across,'次，无重复结算、负数或卡死');
