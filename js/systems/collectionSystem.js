(function(N){
  'use strict';
  const cfg=N.data.collection, sys=N.systems;
  const empty=()=>({version:1,achievements:{},events:{},plans:{},endings:{}});
  const demo=/(?:#|&)demo=/.test(globalThis.location?.hash||'');
  let archive=empty(), persisted=!demo, lastRaw=null;
  function read(){
    if(!persisted)return;
    try{
      const raw=localStorage.getItem(cfg.key);
      if(!raw||raw===lastRaw)return;
      const a=JSON.parse(raw);
      if(a.version!==1 || !['achievements','events','plans','endings'].every(k=>a[k]&&typeof a[k]==='object'))
        throw Error('图鉴格式不兼容');
      archive=a;lastRaw=raw;
    }catch{persisted=false;}
  }
  function write(){
    if(!persisted)return;
    try{
      const raw=JSON.stringify(archive);
      localStorage.setItem(cfg.key,raw);
      lastRaw=raw;
    }
    catch{persisted=false;}
  }
  read();
  globalThis.addEventListener?.('storage',e=>{if(e.key===cfg.key)read();});
  const key=id=>id.replace(/^(ev_p1_[a-z]+)_t[1-8]$/,'$1');
  function stamp(slot,legacy=false){
    return {at:legacy?null:new Date().toISOString(),term:slot.termIndex,week:slot.weekIndex,
      position:slot.position??slot.timeIndex,day:slot.dayIndex??null,slot:slot.slot||slot.slotKey};
  }
  function visit(c,id){
    const n=sys.map.getNode(id);
    if(n?.campus && !c.places.includes(n.id))c.places.push(n.id);
  }
  // 只在首次读取旧档时回填确实存在的事实，缺失的行动历史不做推算。
  function init(s){
    if(!s.collection){
      const c=s.collection={version:1,achievements:{},events:{},plans:{},endings:{},
        actions:{},places:[],modes:{},cross:0,early:0,skips:0,attended:0,
        partial:s.timeIndex!==0,spent:false,frugalWeek:false,fullWeek:false};
      visit(c,s.dorm);visit(c,s.nodeId);
      for(const [id,info] of Object.entries(s.firedEvents||{})){
        if(!info?.count)continue;
        const first=s.eventHistory.find(e=>e.id===id);
        c.events[key(id)]={first:stamp(first||{termIndex:info.lastTerm,weekIndex:info.lastWeek,position:info.firstSlot},true),
          count:info.count,last:info.lastSlot};
      }
    }
    sync(s,{silent:true});
  }
  function rememberEvent(c,id,slot,silent){
    const k=key(id), prior=c.events[k];
    if(prior?.last===slot.position)return;
    c.events[k]={first:prior?.first||stamp(slot,silent),count:(prior?.count||0)+1,last:slot.position};
  }
  // 最佳值逐项取最大值。每次毕业的种子、专业和宿舍属于同一份完整快照。
  function recordEnding(s,c,silent){
    const r=s.graduationReport, id=r.ending.id;
    if(c.endings[id])return;
    c.endings[id]={...stamp(s,silent),seed:r.seed,major:r.major,college:r.college,plan:r.planName,
      dorms:r.dorms.map(d=>d.campus+' '+d.name),attrs:{...r.attrs},
      ...(r.challenge?{challenge:{...r.challenge}}:{})};
  }
  function mergeEnding(id,item){
    let old=archive.endings[id];
    let changed=false;
    if(!old){
      old=archive.endings[id]={first:item,best:item,highs:{...item.attrs}};
      changed=true;
    }
    // 同一结局可能在标准模式和多个挑战中达成，保留每项挑战首次成功及失败。
    if(item.challenge){
      const key=item.challenge.id+'_'+item.challenge.status;
      old.challenges ||= {};
      if(!old.challenges[key]){
        old.challenges[key]={...item.challenge,seed:item.seed,at:item.at};
        changed=true;
      }
    }
    for(const [k,v] of Object.entries(item.attrs)){
      if(v>(old.highs[k]??-Infinity)){old.highs[k]=v;changed=true;}
    }
    if(item.attrs.gpa>old.best.attrs.gpa){old.best=item;changed=true;}
    return changed;
  }
  function merge(c,silent){
    // 另一页可能已写入收藏，但 storage 事件还在排队。
    read();
    const fresh=[];
    let changed=false;
    for(const field of ['events','plans','achievements']){
      for(const [id,item] of Object.entries(c[field])){
        if(archive[field][id])continue;
        archive[field][id]=field==='events'?item.first:item;
        if(field==='achievements'&&!silent)fresh.push(id);
        changed=true;
      }
    }
    for(const [id,item] of Object.entries(c.endings))if(mergeEnding(id,item))changed=true;
    if(changed)write();
    return fresh;
  }
  function sync(s,{slot=s,move,action,course,late,wait,event,events=[],manual=false,silent=false}={}){
    const c=s.collection;
    if(!c)return;
    if(move){
      visit(c,s.nodeId);
      if(move.crossCampus)c.cross++;
      const mode=move.lastMove.mode;
      c.modes[mode]=(c.modes[mode]||0)+1;
    }
    if(action){
      c.actions[action]=(c.actions[action]||0)+1;
      if(course)c.attended++;
      if(late && !late.late)c.early++;
    }
    if(wait)c.skips++;
    // 一次实习可覆盖同一天的两格。自动结算逐条取实际时段，手动挂起只按下方 ctx 收录。
    for(const entry of events){
      const record=entry.result?.record;
      if(record)rememberEvent(c,record.id,{...record,dayIndex:slot.dayIndex},silent);
    }
    if(events.length)visit(c,s.nodeId);
    if(event){
      rememberEvent(c,event.id,slot,silent);
      visit(c,s.nodeId); // 回迁时玩家可能随宿舍搬到新楼。
    }
    if(s.pendingEvent)rememberEvent(c,s.pendingEvent.eventId,s.pendingEvent.ctx,silent);
    // 手动事件可能跨周，等最后一个选择结算后再检查消费和全勤。
    if((action||wait||manual) && slot.slot==='weekend' && !s.pendingEvent){
      const required=sys.academics.generate(s,slot.termIndex).grid.flat().filter(Boolean).length;
      if(!c.partial && c.attended===required)c.fullWeek=true;
      if(!c.partial && !c.spent)c.frugalWeek=true;
      c.partial=false;c.spent=false;c.attended=0;
    }
    if(s.plan&&!c.plans[s.plan])c.plans[s.plan]=stamp(slot,silent);
    if(s.ended&&s.graduationReport)recordEnding(s,c,silent);
    for(const a of cfg.achievements){
      if(!c.achievements[a.id] && a.condition(s,c))c.achievements[a.id]=stamp(slot,silent);
    }
    for(const id of merge(c,silent)){
      const a=cfg.achievements.find(v=>v.id===id);
      sys.phone.push(s,{app:'collection',kind:'achievement',goto:'collection',title:(a.category==='挑战'?'挑战成功 · ':'成就解锁 · ')+a.name,
        text:a.description,at:c.achievements[id].position,atLabel:label(c.achievements[id])});
      N.game.collectionUI?.announce(a,s);
    }
  }
  function label(m){
    if(!m)return '';
    const term=N.data.timeline.terms[m.term-1]?.label;
    if(!term||!m.week)return '旧档收录';
    const slot={morning:'上午',afternoon:'下午',evening:'晚上',weekend:'周末',graduated:'毕业'}[m.slot]||'';
    const day=m.day==null?'':N.data.academics.days[m.day]||'';
    return term+' 第'+m.week+'周 '+day+slot;
  }
  function spend(s,delta,slot){
    sys.challenge?.spend(s,delta,slot);
    if(s.collection && delta<0){
      s.collection.spent=true;
      if(s.attrs.money<=10)sync(s,{slot});
    }
  }
  sys.collection={init,sync,spend,label,archive:()=>archive,persisted:()=>persisted};
})(window.NLGG);
