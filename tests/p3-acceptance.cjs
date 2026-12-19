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

function fixture(balance){
  const s=fresh();
  s.attrs.money=balance;
  const entry={text:'测试期初',t:'开学',delta:balance,balance};
  s.phone.card.log=[entry];s.economy.ledger=[{...entry}];
  return s;
}
function reconcile(s){
  const c=P.cardInfo(s);
  let bal=0;
  for(const tx of c.entries.slice().reverse()){
    bal+=tx.delta;assert.equal(bal,tx.balance,tx.text);
  }
  assert.equal(c.income-c.spent,bal);
  assert.equal(bal,s.attrs.money);
  assert.equal(bal,c.balance);
}
for(const [money,gpa,classes,award] of [[49,3.9,10,180],[50,3.9,5,0],[99995,3.9,15,0],[99695,3.9,15,4]]){
  const s=fixture(money);
  s.timeIndex=63;s.weeksFinished=3;s.attrs.gpa=gpa;s.termStats.classes=classes;
  for(const id of N.data.timeline.terms[0].keyEventIds)s.firedEvents[id]={count:1,lastSlot:1};
  E.init(s);const step=E.wait();assert(step.ok);
  const week=step.reports.find(r=>r.type==='week'),term=step.reports.find(r=>r.type==='term');
  const paid=Math.min(99999-money,300);
  assert.equal(week.deltas.money,paid);
  assert(week.lines.includes('家里打来生活费：¥+'+paid));
  assert(s.phone.msgs.some(m=>m.title==='本周生活费到账 ¥'+paid));
  assert.equal(week.after.money,money+paid);
  assert.equal(term.before.money,money+paid);
  assert.equal(term.deltas.money||0,award);
  assert.equal(term.after.money,money+paid+award);
  assert.equal(term.after.money,s.attrs.money);
  assert.equal(s.economy.months.length,1);
  assert.equal(s.economy.months[0].low,money<50);
  assert.equal(s.collection.events.ev_wallet_low?.count||0,money<50?1:0);
  reconcile(s);
  assert(E.save('slot1').persisted);
  const r=E.load('slot1').state;
  assert.deepEqual(r.economy,s.economy);assert.equal(r.phone.seq,s.phone.seq);
  assert.equal(r.recentReports.find(x=>x.type==='term').after.money,r.attrs.money);reconcile(r);
}
console.log('PASS 月底 ¥49/50、生活费到账上限、实际奖学金、结算快照、账单和读档');
for(const balance of [1400,99998,99999]){
  const s=fixture(balance);
  let hit=false;
  for(let i=0;i<50&&!hit;i++){
    const o={id:'order'+i,name:'测试餐',state:'stolen',price:30,readyAt:5};
    s.phone.food.orders=[o];
    const r=P.appealOrder(s,o.id,'appeal');
    if(o.state!=='refunded')continue;
    hit=true;
    const paid=Math.min(99999-balance,15);
    assert.equal(r.refund,paid);
    assert(s.phone.msgs[0].text.includes('赔付 ¥'+paid+' 已退回校园卡'));
    assert.equal(s.attrs.money,balance+paid);
    assert(!P.appealOrder(s,o.id,'appeal').ok);
    reconcile(s);
  }
  assert(hit);
}
console.log('PASS 外卖赔付 ¥15/1/0，提示、流水与实际余额一致，重复申诉无效');
{
  const s=fixture(0);
  s.nodeId='se_gate';s.timeIndex=2;E.init(s);
  const before=JSON.stringify(s.economy);
  assert(!E.act('act_party').ok);
  assert(!P.orderFood(s,{kind:'delivery',shopId:'o1'}).ok);
  assert(!M.choose(s,'ebike',true).ok);
  assert(M.choose(s,'bus').ok);assert(!E.moveTo('nw_teach1').ok);
  assert(!W.buy(s,'exam').ok);
  assert.equal(before,JSON.stringify(s.economy));
  assert.equal(s.attrs.money,0);assert.equal(s.nodeId,'se_gate');
  assert(E.act('act_parttime').ok);
  assert(s.economy.ledger.some(x=>x.delta===100));reconcile(s);
}
console.log('PASS 低余额拦截聚餐、外卖、购车、乘校车和考证，仍能兼职入账');
