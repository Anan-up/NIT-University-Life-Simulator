// 金额只来自 attrs.money。账单是流水快照，不作为第二个余额。
(function(N){
  'use strict';
  const sys=N.systems,cfg=N.data.economy;
  function ensure(s){
    if(!s.economy){
      const history=s.phone?.card?.log||[];
      const old=s.timeIndex>0||s.ended||history.length>1;
      s.economy={version:1,legacy:!!old,ledger:history.map(x=>({...x})),orders:{},awards:{},
        months:[],lastWeek:s.weeksFinished||0,lines:{},cues:{}};
      if(old){
        for(const id of ['ev_g4_farewell','ev_g4_photo'])
          if(s.firedEvents?.[id]||s.pendingEvent?.eventId===id)s.economy.cues[id]=true;
      }
    }
    const e=s.economy;
    for(const id in cfg.lines)e.lines[id]??={done:[]};
    return e;
  }
  function post(s,title,text){
    sys.phone.push(s,{app:'card',kind:'notice',title,text,goto:'card'});
  }
  function log(s,text){
    s.log.unshift({kind:'info',t:s.termLabel+' · 第'+s.weekIndex+'周',text});
    if(s.log.length>80)s.log.length=80;
  }
  function apply(s,title,changes){
    const result=sys.settlement.applyDeltas(s.attrs,changes);
    s.attrs=result.attrs;
    if(result.deltas.money)sys.phone.cardLog(s,title,result.deltas.money);
    return result.deltas;
  }
  function gainText(d){
    return Object.entries(d).filter(([,v])=>v).map(([k,v])=>
      (k==='favor'?'好感':k==='money'?'¥':N.ATTR_LABELS[k]||k)+(v>0?'+':'')+v).join(' · ');
  }
  function planBonus(s){
    const key=N.data.timeline.plans.find(p=>p.id===s.plan)?.progress;
    return s.grade>=3&&key?{[key]:1}:{};
  }
  function status(s,id){
    const line=cfg.lines[id];
    if(!line||!s.economy)return null;
    const done=s.economy.lines[id].done,step=line.steps[done.length];
    const favor=s.npcFavor[id]||0;
    const task=step?.actions.map(a=>a==='talk'?'当面聊两句':sys.activity.get(a)?.name).join(' / ');
    return {line,done,step,favor,task,total:line.steps.length,
      ready:!!step&&s.grade>=step.grade&&favor>=step.favor};
  }
  // 只响应新的成功操作。一次操作对同一人最多完成一段。
  function progress(s,action,talker){
    if(s.ended||s.pendingEvent)return;
    const results=[];
    for(const id of Object.keys(cfg.lines)){
      if(talker&&talker!==id)continue;
      const {line,step,done,ready}=status(s,id);
      if(!ready||!step.actions.includes(action)||done.at(-1)?.position===s.timeIndex)continue;
      const {favor=0,...attr}=step.reward;
      const final=done.length+1===line.steps.length;
      const npc=sys.npc.get(id),title=npc.name+' · '+step.title;
      const reward=apply(s,title,{...attr,...(final?planBonus(s):{})});
      reward.favor=sys.npc.addFavor(s,id,favor).delta;
      const rec={title,position:s.timeIndex,termIndex:s.termIndex,weekIndex:s.weekIndex,reward};
      done.push(rec);
      const next=line.steps[done.length],text=step.reply+' '+gainText(reward)+
        (next?'　下一步「'+next.title+'」见人物志。':'　这条任务线已完成。');
      if(line.group)sys.phone.postGroup(s,line.group,npc.name,text);
      else post(s,title,text);
      log(s,'【同行任务】'+title+'　'+text);
      results.push(rec);
    }
    return results;
  }
  function choice(s,ev,ch){
    if(!ch||!s?.economy)return ch;
    // 同一选项多人加好感也只给一份回馈。原有室友事件奖励仍由 life 处理。
    const id=Object.keys(cfg.lines).find(k=>ch.favor?.[k]>0&&s.economy.lines[k].done.length>=2&&s.npcFavor[k]>=40);
    if(!id)return ch;
    return {...ch,effects:{...ch.effects,mood:(ch.effects?.mood||0)+1},
      result:ch.result+' '+sys.npc.get(id).name+'给你发来一条鼓励，心情 +1。'};
  }
  function buy(s,id){
    const item=Object.hasOwn(cfg.shop,id)&&cfg.shop[id];
    if(!item||s.ended||s.pendingEvent)return {ok:false,msg:'当前不能办理，请先处理待选事件。'};
    if(s.phone.card.lost)return {ok:false,msg:'校园卡已挂失，请先解挂。'};
    const key=id+'-'+s.termIndex;
    if(s.economy.orders[key])return {ok:false,msg:'本学期已办理。'};
    if(s.attrs.money<item.price)return {ok:false,msg:cfg.short};
    const changes=apply(s,item.name,{money:-item.price,...item.effects,...planBonus(s)});
    s.economy.orders[key]={position:s.timeIndex,changes};
    const msg=item.name+' · '+gainText(changes);
    log(s,msg);post(s,'校园卡支付成功',msg);
    sys.collection.sync(s);
    return {ok:true,msg};
  }
  function award(s,key,title,amount){
    const e=s.economy;
    if(e.awards[key])return;
    const delta=apply(s,title,{money:amount}).money||0;
    e.awards[key]={position:s.timeIndex,amount:delta,title};
    const msg=title+'到账 ¥'+delta;
    log(s,msg);post(s,msg,'当前余额 ¥'+s.attrs.money);
    return msg;
  }
  function onEvent(s,rr,ctx){
    const prize=rr.flags.includes('contest_award');
    if(rr.deltas.money)sys.phone.cardLog(s,prize?'竞赛三等奖':rr.event.title,rr.deltas.money,ctx);
    if(prize)s.economy.awards.contest={position:ctx.position,title:'竞赛三等奖',amount:rr.deltas.money||0};
  }
  function milestone(s,id){
    if(!['ev_g4_farewell','ev_g4_photo'].includes(id)||s.economy.cues[id])return;
    s.economy.cues[id]=true;
    N.audioUI?.milestone(id);
  }
  function closeMonth(s,slot){
    const e=s.economy,week=(s.weeksFinished||0)+1;
    if(week%cfg.weeksPerMonth||e.months.at(-1)?.week>=week)return;
    const balance=s.attrs.money,low=balance<cfg.low;
    const record={week,balance,low,position:slot.position};
    e.months.push(record);
    if(!low)return;
    const ev=cfg.monthEvent;
    record.changes=apply(s,ev.name,{mood:-2});
    const msg='发放生活费前只剩 ¥'+balance+'。'+ev.description+' 心情 '+(record.changes.mood||0)+'。';
    log(s,'【'+ev.name+'】'+msg);
    post(s,ev.name,msg);
    sys.collection.sync(s,{slot,event:ev});
    return ev.name+' · '+msg;
  }
  function week(s,rep){
    const e=s.economy;
    if(e.lastWeek>=s.weeksFinished)return;
    e.lastWeek=s.weeksFinished;
    const amount=rep.deltas.money||0;
    if(amount)sys.phone.cardLog(s,'第 '+e.lastWeek+' 周生活费',amount);
    post(s,'本周生活费到账 ¥'+amount,'校园卡余额 ¥'+s.attrs.money+'，点击查看收支。');
  }
  function term(s,classes,rep){
    const q=cfg.scholarship;
    if(rep.termIndex!==s.termsFinished||classes<q.classes||s.attrs.gpa<q.gpa)return;
    const msg=award(s,'study-'+rep.termIndex,'学期奖学金',q.amount);
    if(msg){
      rep.lines.push(msg);
      rep.deltas.money=s.attrs.money-rep.before.money;
      rep.after=s.attrs;
    }
  }
  function report(s){
    const e=s.economy,c=sys.phone.cardInfo(s);
    const comments=Object.keys(cfg.lines).map(id=>{
      const npc=sys.npc.get(id),{done,line,favor,total}=status(s,id);
      const quote=done.length===total||favor>=75?line.comment:
        favor>=40?'下次回学校，记得来找我聊聊天。':done.length?'还记得那次「'+line.steps[done.length-1].title+'」。':'毕业快乐，前程似锦。';
      return npc.name+' · 好感 '+favor+' · 任务 '+done.length+'/'+total+'　「'+quote+'」';
    });
    return {balance:c.balance,spent:c.spent,income:c.income,low:e.months.filter(x=>x.low).length,
      awards:Object.values(e.awards).reduce((sum,x)=>sum+x.amount,0),legacy:e.legacy,comments};
  }
  sys.economy={ensure,status,progress,choice,buy,week,term,closeMonth,milestone,onEvent,report};
})(window.NLGG);
