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

const {overview,graduation}=S.share, cfg=N.data.collection;
const stamp={at:'2026-01-01T00:00:00Z',position:1};
const empty=overview({});
assert.deepEqual(empty.rows.map(x=>x.total),[32,67,11,7]);
assert.deepEqual([empty.count,empty.total,empty.percent],[0,117,0]);
const full={};
for(const k of ['achievements','events','endings','plans']){
  full[k]=Object.fromEntries(cfg[k].map(x=>[x.id,stamp]));
}
full.achievements.retired=stamp;
const all=overview(full);
assert.deepEqual([all.count,all.total,all.percent,all.rare.length,all.rareTotal],[117,117,100,10,10]);
const sample={
  achievements:{first:stamp,challenge_cross:{...stamp,position:4},early:{at:null}},
  events:{[cfg.events[0].id]:{first:{at:'2026-02-01T00:00:00Z'},count:19}},
  endings:{[cfg.endings[0].id]:{first:stamp,best:{at:'2026-04-01T00:00:00Z'}}}
};
const part=overview(sample);
assert.deepEqual(part.rows.map(x=>x.done),[2,1,1,1]);
assert.equal(part.percent,4.3);
assert.deepEqual(part.recent.map(x=>x.id),[cfg.events[0].id,'challenge_cross','first',cfg.endings[0].id]);
assert.equal(part.rare.length,2);
assert(!JSON.stringify(part).includes('月光族'));
for(const challengeId of ['', 'slacker','attendance']){
  const s=E.start({collegeId:'cs',majorId:'m_cs',gender:'男',seed:'NLG-2026-TEST',challengeId}).state;
  E.setAutoEvents(true);
  for(let i=0;i<448;i++)assert(E.wait().ok);
  const r=s.graduationReport,c=s.collection;
  const saved=JSON.stringify([r,c,S.collection.archive()]);
  const card=graduation(r,c),stats=overview(c);
  assert.equal(JSON.stringify([r,c,S.collection.archive()]),saved);
  assert.equal(card.mode,challengeId==='slacker'?'摆烂到底 · 挑战成功':challengeId?'全勤王 · 挑战失败':'标准模式');
  assert.equal(stats.rows[3].done,challengeId==='slacker'?1:0);
  assert.equal(card.badges[0].name==='松弛到底',challengeId==='slacker');
  assert.equal(new Set(card.badges.map(x=>x.name)).size,3);
  assert.equal(card.years.length,4);
  assert(card.filename.includes(r.major+'-'+r.seed));
  const custom={...r,seed:'私人/种子?',name:'真实姓名',logs:['私人日志'],timeline:[],dorms:[]};
  const hidden=graduation(custom,c);
  assert(!/私人|真实姓名/.test(JSON.stringify(hidden)));
  assert(hidden.years.every(y=>y.text==='暂无记录'));
  const shown=graduation(custom,c,true);
  assert.equal(shown.seed,custom.seed);
  assert(shown.filename.includes('私人_种子_'));
  assert(E.save('slot1').persisted);
  const loaded=E.load('slot1').state;
  assert.deepEqual(graduation(loaded.graduationReport,loaded.collection),card);
  assert.deepEqual(overview(loaded.collection),stats);
}
assert.equal(overview(S.collection.archive()).rows[3].done,1);
console.log('PASS 117 项去重、旧档、日期、稀有、三种模式、隐私、无写入及读档一致');
