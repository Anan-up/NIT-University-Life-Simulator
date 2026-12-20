// 校园圈只消费已经推进的时间槽，不向事件池追加抽签，不拦截行动。
(function(N){
  'use strict';
  const sys=N.systems,{actors,goals,quips}=N.data.pulse;
  const random=(s,key)=>N.util.mulberry32(s.seed+'|pulse|'+key);
  const week=(s)=>s.termIndex+'-'+s.weekIndex;
  const stamp=c=>c.termLabel+' · 第'+c.weekIndex+'周';
  function ensure(s){
    const p=s.pulse??={version:1,terms:[],invites:[],daily:[],weekly:[]};
    if(s.ended || s.pendingFinal)return p;
    if(!p.terms.some(t=>t.index===s.termIndex)){
      const rng=random(s,'flags|'+s.termIndex);
      const pool=Object.keys(goals),ids=[];
      const partial=s.weekIndex!==1||s.dayIndex!==0||s.slotKey!=='morning';
      // 旧档中途升级没有完整的早睡、社团活动或期初余额记录。
      if(partial)pool.splice(0,pool.length,'grant','study','sport');
      while(ids.length<3)ids.push(pool.splice(Math.floor(rng()*pool.length),1)[0]);
      p.terms.unshift({index:s.termIndex,label:s.termLabel,ids,opening:s.attrs.money,
        sleep:0,club:0,due:0,present:0,last:-1,results:null});
    }
    return p;
  }
  function current(s){
    return s.pulse?.terms.find(t=>t.index===s.termIndex);
  }
  function progress(s,t=current(s),stats=s.termStats){
    if(!t)return [];
    if(t.results)return t.results;
    const q=N.data.economy.scholarship;
    const classes=stats.classes,delta=s.attrs.money-t.opening;
    const grid=s.academics?.grid||[];
    const all=grid.flat().filter(Boolean).length*sys.time.termMeta(t.index).weeks.length;
    const values={
      attend:[t.present,all,'准时 '+t.present+'/'+t.due+' · 全期 '+all+' 节',t.present===all && t.due===all && all>0],
      grant:[Math.min(classes/q.classes,s.attrs.gpa/q.gpa),1,classes+' 节 · 绩点 '+Number(s.attrs.gpa).toFixed(2),!!s.economy.awards['study-'+t.index]],
      save:[delta,300,'净增 ¥'+delta],
      sport:[stats.sport,4],club:[t.club,2],sleep:[t.sleep,3],study:[stats.study,5]
    };
    return t.ids.map(id=>{
      const [n,max,text,ok]=values[id];
      return {id,text:text||n+' / '+max+' 次',percent:Math.min(100,Math.max(0,Math.round(100*n/(max||1)))),
        passed:ok??(n>=max),missed:id==='attend'&&t.due>t.present};
    });
  }
  function settle(s,rep){
    const t=current(s);
    if(!t||t.results)return;
    t.results=progress(s,t,rep.stats);
    const lines=t.results.map(r=>{
      const [name,,title,joke]=goals[r.id];
      return name+(r.passed?' · 获得「'+title+'」':' · '+joke);
    });
    rep.lines.push(...lines.map(line=>'Flag · '+line));
    sys.phone.push(s,{app:'pulse',kind:'flag',goto:'pulse',title:t.label+' · 学期 Flag 结算',
      text:lines.join(' / ')});
  }

  function active(s){
    const i=s.pulse?.invites[0];
    return i && !s.ended && !s.pendingFinal && i.answer==null && s.timeIndex<=i.until ? i:null;
  }
  function details(i){
    const actor=actors[i.id],npc=sys.npc.get(i.id);
    return {npc,group:actor.group,script:actor.lines[i.part]};
  }
  function invite(s,c){
    const list=s.pulse.invites,last=list[0];
    if(c.kind!=='action'||active(s)||last?.week===week(s)||c.position-(last?.at??-100)<8)return;
    const candidates=[];
    for(const [id,a] of Object.entries(actors)){
      const npc=sys.npc.get(id);
      if(!npc||c.slot!==a.slot||c.grade<npc.unlockGrade)continue;
      const first=c.grade>=3?2:0,prior=list.find(i=>i.id===id && i.part>=first);
      if(prior&&(prior.part!==first||prior.answer!==0||c.position-prior.at<16||
          c.termIndex<=prior.term||sys.npc.favorOf(s,id)<npc.favor.initial+4))continue;
      const loc=sys.npc.scheduleNode(npc.schedule.find(x=>x.slot===c.slot||x.slot==='any')?.nodeId,s);
      if(!loc||!sys.npc.isPresent(npc,s,{...c,nodeId:loc}))continue;
      const here=loc===s.nodeId;
      // 每两学年一轮来信。首封可在现场提前碰到，续篇仍需到指定学期。
      const semester=(c.termIndex-1)%4+1;
      if((prior||!here) && semester<a.terms[prior?1:0])continue;
      // 前两天只在现场相遇，周三起允许 NPC 从自己的值班位置发来私信。
      if(!here && (c.dayIndex<2 || c.dayIndex===4&&s.weekIndex===sys.time.termMeta(c.termIndex).weeks.length))continue;
      candidates.push({id,here,loc,part:prior?first+1:first,rank:(here?5:0)+(prior?1:0)+random(s,id+'|'+c.position)()});
    }
    if(!candidates.length)return;
    const {id,here,loc,part}=candidates.sort((a,b)=>b.rank-a.rank)[0];
    const i={id,part,term:c.termIndex,week:week(s),label:stamp(c)+' '+c.dayLabel,at:c.position,
      until:Math.min(c.position+16,sys.time.total()-1),here,loc,answer:null};
    list.unshift(i);
    const {npc,group,script}=details(i);
    const text=script[1]+'（手机 · 校园圈可回复）';
    if(group)sys.phone.postGroup(s,group,npc.name,text,'pulse');
    else sys.phone.push(s,{app:'pulse',kind:'notice',title:npc.name+' · '+script[0],text,goto:'pulse'});
  }
  function reply(s,at,index){
    const i=active(s);
    if(!i||i.at!==at||![0,1].includes(index)||s.pendingEvent)return null;
    const {npc,script}=details(i);
    const accept=index===0,close=sys.npc.favorOf(s,i.id)>=40;
    const favor=sys.npc.addFavor(s,i.id,accept?4:1);
    const bonus=sys.settlement.applyDeltas(s.attrs,{mood:accept&&close?2:1});
    s.attrs=bonus.attrs;
    i.answer=index;i.answered=s.timeIndex;
    i.result=script[3+index*2]+(close?' '+npc.name+'又发来一个专属表情。':'');
    i.gain='好感 +'+favor.delta+' · 心情 +'+(bonus.deltas.mood||0);
    N.game.engine.recordUpdate(npc.name+' · '+i.result+' '+i.gain);
    return i;
  }
  function slot(s,c,act,busy){
    const t=current(s);
    if(!t||t.results||t.last>=c.position)return;
    t.last=c.position;
    if(t.ids.includes('attend')){
      const lesson=sys.academics.current(s,c),last=s.academics.lastClass;
      if(lesson){
        t.due++;
        if(last?.position===c.position&&last.courseId===lesson.id&&!last.late)t.present++;
      }
    }
    if(act==='act_early_sleep'&&c.slot==='evening')t.sleep++;
    if(['act_life_plan','act_life_sponsor','act_club'].includes(act))t.club++;
    if(!busy)invite(s,c);
  }

  function paper(s,c,rep){
    const weekly=rep.type==='week',list=weekly?s.pulse.weekly:s.pulse.daily;
    if(list[0]?.at===c.position)return;
    const st=rep.stats,keys=Object.keys(quips).filter(k=>st[k]>0),rng=random(s,'news|'+c.position);
    const topic=st.lates?'lates':keys[Math.floor(rng()*keys.length)]||'calm';
    const recent=list.slice(0,2).map(p=>p.joke);
    const options=quips[topic].filter(line=>!recent.includes(line));
    const joke=N.util.pick(options.length?options:quips.calm.filter(line=>!recent.includes(line)),rng);
    const start=c.position-(weekly?15:2);
    const events=s.eventHistory.filter(e=>e.position>=start&&e.position<=c.position)
      .map(e=>({id:e.id,at:e.position,title:e.title,choice:e.choiceText}));
    const pending=s.pendingEvent;
    if(pending)events.push({at:c.position,id:pending.eventId,title:sys.event.get(pending.eventId)?.title||'校园事件',choice:''});
    for(const i of s.pulse.invites){
      if(i.answered>=start && i.answered!=null && i.answered<=c.position){
        const {npc,script}=details(i);
        events.push({at:i.answered,title:npc.name+' · '+script[0],choice:i.result});
      }
    }
    events.sort((a,b)=>a.at-b.at);
    const stats='到课 '+st.classes+' · 自习 '+st.study+' · 运动 '+st.sport+' · 心情 '+s.attrs.mood;
    const issue={at:c.position,weekly,label:stamp(c)+(weekly?'':' '+c.dayLabel),stats,
      sky:s.mobility.weather.rain?'雨':'晴',joke,events};
    list.unshift(issue);
    if(list.length>(weekly?28:15))list.pop();
  }
  // 当晚或周末的分支可能在结算和读档后才选择，只回填同一格的报道。
  function resolved(s,r){
    for(const list of [s.pulse?.daily,s.pulse?.weekly]){
      const item=list?.[0]?.events.find(e=>e.at===r.position&&e.id===r.id);
      if(item)item.choice=r.choiceText;
    }
  }
  sys.pulse={ensure,current,progress,settle,slot,active,details,reply,paper,resolved};
})(window.NLGG);

