(function(N){
  'use strict';
  const sys=N.systems, find=id=>N.data.challenges.find(q=>q.id===id);
  function create(id){
    if(!find(id))return null;
    return {version:1,id,status:'active',reason:'',position:null,spent:0,
      attended:0,due:0,missed:'',cross:0,crossSlot:null};
  }
  function init(s){
    if(!find(s.challenge?.id))s.challenge=null;
  }
  function description(s){
    const c=s.challenge,q=find(c?.id);
    if(!q)return null;
    return {id:q.id,name:q.name,rule:q.rule,badge:q.badge,status:c.status,
      position:c.position,reason:c.reason,progress:q.progress(s,c)};
  }
  function check(s,slot,final=false){
    const c=s.challenge;
    if(c?.status!=='active')return;
    const q=find(c.id);
    const fail=q.fail(s,c);
    if(!fail&&!final)return;
    const won=!fail&&q.pass(s,c);
    c.status=won?'passed':'failed';
    c.reason=won?'':fail||(c.id==='postgrad'||c.id==='slacker'?'未取得目标结局':'毕业时未达到目标');
    c.position=slot?.position??s.timeIndex;
    // 首次成功提示由图鉴发出，失败不改变玩法状态。
    if(!won){
      sys.phone.push(s,{app:'collection',kind:'challenge',at:c.position,title:'挑战失败 · '+q.name,
        text:c.reason+'。本局仍可正常完成学业。'});
      N.game.collectionUI?.announce({name:q.name,icon:q.icon,notice:'挑战失败'},s);
    }
  }
  function spend(s,delta,slot){
    if(s.challenge?.id!=='frugal'||!(delta<0))return;
    s.challenge.spent=Math.round((s.challenge.spent-delta)*100)/100;
    check(s,slot);
  }
  function travel(s,move){
    if(s.challenge?.id==='cross'&&move.crossCampus)s.challenge.crossSlot=s.timeIndex;
  }
  // 在每个已消耗的时段检查，覆盖跳过和一次占两个时段的实习。
  function slot(s,cur){
    const c=s.challenge;
    if(!c)return;
    if(c.id==='attendance'||c.id==='cross'){
      const lesson=sys.academics.current(s,cur);
      if(lesson){
        c.due++;
        const last=s.academics.lastClass;
        if(last?.position===cur.position&&last.courseId===lesson.id){
          c.attended++;
          if(cur.slot==='morning'&&c.crossSlot===cur.position&&!last.proxy&&!last.late)c.cross++;
        }else if(!c.missed)c.missed=lesson.name;
      }
    }
    check(s,cur);
  }
  // 只由已结算的毕业结果调用，不参与原有结局优先级或数值计算。
  function finish(s){
    if(!s.challenge)return;
    check(s,null,true);
    return description(s);
  }
  function point(s,points){
    const day=sys.mobility.day(s);
    return N.util.pick(points,N.util.mulberry32(s.seed+'|run-point|'+day));
  }
  sys.challenge={create,init,description,check,spend,travel,slot,finish,point};
})(window.NLGG);
