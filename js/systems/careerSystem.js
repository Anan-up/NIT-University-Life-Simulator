(function(N) {
  'use strict';
  const cfg=N.data.career, sys=N.systems;
  const plan=s=>N.data.timeline.plans.find(p=>p.id===s.plan);
  const track=s=>cfg.tracks[s.plan];
  const termLabel=t=>N.data.timeline.terms[t-1]?.label || '入学';
  const campus=k=>N.data.dorms.campuses[k]?.name || k;
  function ensure(s) {
    // 旧版已分流存档不追溯要求完成当时不存在的任务。
    if (!s.career) s.career={version:1,legacy:!!s.plan,done:[],training:0};
    return s.career;
  }
  function complete(s) {
    const c=ensure(s), t=track(s);
    return !!t && (c.legacy || t.tasks.every(task=>c.done.some(d=>d.id===task.id)));
  }
  const actions=new Map();
  for (const [key,t] of Object.entries(cfg.tracks)) {
    t.practice={id:'practice',name:t.training,place:'@dorm',term:5,week:1,also:[],flags:[]};
    for (const task of [...t.tasks,t.practice]) {
      const id='career_'+key+'_'+task.id;
      task.actionId=id;
      actions.set(id,{id,career:true,name:task.name,category:'study',mark:'study',icon:'途',
        locationIds:[task.place],terms:[task.term,8],grades:[3,4],
        slots:['morning','afternoon','evening','weekend'],
        cost:{energy:cfg.energy,money:0,time:1},
        effects:{[key]:task===t.practice?cfg.practice:cfg.base,...task.extra}});
    }
  }
  function status(s) {
    const t=track(s);
    if (!t || s.ended) return null;
    const c=ensure(s), p=plan(s);
    const task=t.tasks.find(q=>!c.done.some(d=>d.id===q.id)) || t.practice;
    const open=s.termIndex>task.term || (s.termIndex===task.term && s.weekIndex>=task.week);
    const nodeId=task.place==='@dorm'?s.dorm:task.place;
    const target=Math.min(...N.data.timeline.endings.flatMap(e=>e.when.some(w=>w.plan===s.plan)
      ? e.when.filter(w=>w.attr===s.plan).map(w=>w.value):[]));
    const value=s.attrs[p.progress];
    const finished=task===t.practice;
    const ready=open && !(finished && value>=100);
    const label=finished ? task.name : task.id==='recruit' ? (s.termIndex===8?'春招投递':'秋招投递') : task.name;
    return {p,t,c,task,nodeId,open,ready,label,target,value,finished,
      availableAt:termLabel(task.term)+'第'+task.week+'周',
      actionId:ready ? task.actionId : null};
  }

  function notify(s,title,text) {
    if (s.phone) sys.phone?.push(s,{app:'edu',kind:'notice',title,text,goto:'career'});
  }
  function record(s,slot,action,flags=[]) {
    const x=status(s);
    if (!x?.open) return;
    const {task,c,t,p}=x;
    if (task===t.practice) {
      if (action===task.actionId) c.training++;
      return;
    }
    if (task.actionId!==action && !task.also.includes(action) && !task.flags.some(f=>flags.includes(f))) return;
    c.done.push({id:task.id,name:x.label,termIndex:slot.termIndex,weekIndex:slot.weekIndex,
      position:slot.position,source:action});
    const next=status(s);
    notify(s,p.label+' · '+x.label+' 已完成',c.done.length+'/'+t.tasks.length+
      ' 项完成。'+(next.finished?'任务已全部完成，目标进度 '+next.target+'。':'下一项「'+next.label+'」'+
      (next.open?'已开放。':'于'+next.availableAt+'开放。')));
  }
  function onEvent(s,r) {
    if (!s.career || !r) return;
    if (r.id!=='ev_g3_branch') record(s,r,r.id,r.flags);
  }
  function makeReport(s) {
    const a={...s.attrs}, c=ensure(s), t=track(s);
    const certs=cfg.certificates.filter(q=>a.cert>=q.score).map(q=>q.name);
    if (s.plan==='teacher' && c.done.some(d=>d.id==='mandarin')) certs.push('普通话测试合格');
    if (s.ending?.id==='end_teacher') certs.push('教师资格证');
    const badges=sys.life?.badges(s)||[];
    if (a.gpa>=3.2) badges.push('绩点 3.2+');
    if (a.thesis>=N.data.timeline.settlement?.final?.thesisPass || s.flags.includes('毕设通过')) badges.push('毕设达标');
    if (a.internship>=30) badges.push('实习达人');
    if (a.social>=80) badges.push('校园人脉王');
    if (s.dormHistory?.length>1) badges.push('搬寝纪念');
    if (s.academics?.progress.practice>=8) badges.push('实践能手');
    if (s.academics?.progress.attended>=30 && !s.lateCount) badges.push('早八零迟到');
    if (t && c.done.length===t.tasks.length) badges.push(plan(s).label+'任务全通');
    if (s.termsFinished===8) badges.push('八学期完结');
    const timeline=(s.eventHistory||[]).filter(e=>e.type==='key' || e.id.startsWith('ev_p1_') || e.id==='ev_g4_photo')
      .map(e=>({position:e.position,termIndex:e.termIndex,weekIndex:e.weekIndex,title:e.title,detail:e.choiceText}));
    c.done.forEach(d=>timeline.push({position:d.position,termIndex:d.termIndex,weekIndex:d.weekIndex,title:d.name,detail:'生涯任务完成'}));
    timeline.sort((a,b)=>a.position-b.position);
    const dorms=(s.dormHistory||[]).map(h=>({term:h.termLabel||termLabel(h.termIndex),
      name:h.dormNo+'#学生公寓',campus:h.campusName||campus(h.campus),reason:h.reasonLabel}));
    return {version:1,college:s.collegeName,major:s.majorName,gender:s.gender,seed:String(s.seed),
      thesis:a.thesis>=N.data.timeline.settlement.final.thesisPass?'答辩通过':'补做后通过',
      dorms,attrs:a,plan:s.plan,planName:plan(s)?.label||'未分流',ending:{...s.ending},
      progress:t ? {completed:c.done.length,total:t.tasks.length,value:a[s.plan],training:c.training,legacy:c.legacy}:null,
      actions:s.actionsDone||0,late:s.lateCount||0,weeks:s.weeksFinished||0,terms:s.termsFinished||0,
      certs,badges,timeline:timeline.map(e=>({...e,term:termLabel(e.termIndex)}))};
  }
  function graduate(s,restoring=false) {
    if (!s.graduationReport) {
      const challenge=sys.challenge?.finish(s);
      s.graduationReport=makeReport(s);
      if(s.economy)s.graduationReport.campus=sys.economy.report(s);
      if(challenge){
        s.graduationReport.challenge=challenge;
        if(challenge.status==='passed')s.graduationReport.badges.push(challenge.badge);
      }
      if (!restoring) notify(s,'毕业报告已生成',s.ending.name+' · 查看四年经历并保存长图。');
    }
    return s.graduationReport;
  }
  sys.career={ensure,status,complete,action:id=>actions.get(id),record,onEvent,graduate};
})(window.NLGG);

