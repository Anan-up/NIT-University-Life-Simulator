(function(N){
  'use strict';
  const cfg=N.data.cultivation, sys=N.systems;
  const tree=s=>cfg.trees[cfg.schools[s.college]];
  const node=(s,id)=>tree(s)?.nodes.find(n=>n.id===id);
  const enabled=s=>s.cultivation?.enabled===true && !!tree(s);
  const points=s=>{
    const c=s.cultivation;
    return c ? Math.max(0,Math.min(6,1+Math.floor(c.actions/cfg.actionsPerPoint))-c.unlocked.length) : 0;
  };
  const remaining=(s,n)=>Math.max(0,s.cultivation.nextEvent-s.timeIndex,(s.cultivation.ready[n.id]||0)-s.timeIndex);
  const describe=d=>Object.entries(d).filter(([,v])=>v).map(([k,v])=>sys.settlement.describe(k,v)).join(' · ');
  function setMode(s,on){
    if(typeof on!=='boolean'||!tree(s)||s.ended||enabled(s)===on)return false;
    // 未开启的旧档和新档不写占位数据。开关不会重发技能点或清空冷却。
    const c=s.cultivation??={version:1,actions:0,unlocked:[],equipped:null,nextPassive:0,
      nextEvent:0,ready:{},count:0,wildLosses:0,history:[],medals:{}};
    if(!on)sys.lenses?.switchTo(s,'human');
    c.enabled=on;
    sys.factions?.switchMode(s,on);
    return true;
  }
  function award(s){
    const c=s.cultivation;
    for(const m of cfg.medals){
      if(Object.hasOwn(c.medals,m.id)||!m.test(c))continue;
      c.medals[m.id]=s.timeIndex;
      sys.phone.push(s,{app:'skills',kind:'achievement',goto:'skills',title:'流派成就 · '+m.name,text:m.description});
      N.game.collectionUI?.announce({...m,notice:'流派成就'},s);
    }
  }
  function equip(s,id){
    const c=s.cultivation,n=node(s,id);
    if(!enabled(s)||!n||s.ended||s.pendingEvent||s.pendingFinal||c.equipped===id)return false;
    if(!c.unlocked.includes(id)){
      if(!points(s)||(n.requires&&!c.unlocked.includes(n.requires)))return false;
      c.unlocked.push(id);
    }
    c.equipped=id;
    award(s);
    return true;
  }
  // 每次成功行动只调用一次。先走普通活动结算，再单独记录技能带来的实际增减。
  function onAction(s,slot){
    const c=s.cultivation;
    if(!enabled(s)||s.ended||s.pendingEvent||s.pendingFinal||c.lastAction===slot.position)return null;
    c.lastAction=slot.position;
    c.actions++;
    const n=node(s,c.equipped);
    if(!n||!c.unlocked.includes(n.id))return null;
    const at=slot.position,delta={};
    function apply(changes){
      const out=sys.settlement.applyDeltas(s.attrs,changes);
      s.attrs=out.attrs;
      for(const [key,v] of Object.entries(out.deltas))delta[key]=Math.round(((delta[key]||0)+v)*1000)/1000;
    }
    const debuff=node(s,c.aftershock?.id)?.aftershock;
    if(debuff && c.aftershock.left>0){
      apply(debuff.delta);
      if(--c.aftershock.left===0)delete c.aftershock;
    }
    if(at>=c.nextPassive){
      c.nextPassive=at+cfg.passiveGap;
      apply(n.passive);
    }
    let result='',bad=false;
    if(!remaining(s,n)){
      bad=N.util.mulberry32([s.seed,'cultivation',n.id,at,c.count].join('|'))()*100<n.risk;
      c.count++;
      c.nextEvent=at+cfg.eventGap;
      c.ready[n.id]=at+n.cooldown;
      apply(bad?n.loss:n.win);
      const visit=bad&&n.path==='wild';
      if(visit)c.wildLosses++;
      result=bad?n.backlash:n.success;
      if(bad&&n.aftershock){
        c.aftershock={id:n.id,left:n.aftershock.actions};
        result+=' 后续 '+n.aftershock.actions+' 次活动各'+describe(n.aftershock.delta)+'。';
      }
      const entry={id:n.id,at,term:slot.termLabel,week:slot.weekIndex,bad,visit,
        wall:n.path!=='study',changes:describe(delta)||'属性已达边界'};
      c.history.unshift(entry);
      c.history.length=Math.min(10,c.history.length);
      const text=n.story+result+' '+entry.changes;
      if(visit)sys.phone.postGroup(s,'counselor','辅导员','查水表 · '+n.title+'。'+text+' 下课来办公室聊聊。');
      else sys.phone.push(s,{app:'skills',kind:'notice',goto:'skills',
        title:(bad?'反噬 · ':'奇遇 · ')+n.title,text});
      award(s);
    }
    if(delta.money)sys.phone.cardLog(s,'流派 · '+n.title,delta.money,slot);
    if(!result&&!describe(delta))return null;
    return {title:n.title,result,bad,delta};
  }
  sys.cultivation={tree,node,enabled,points,remaining,describe,setMode,equip,onAction};
})(window.NLGG);
