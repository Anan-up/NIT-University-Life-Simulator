(function(N){
  'use strict';
  const cfg=N.data.campusLife, sys=N.systems;
  const joined=c=>['member','core','leader','founder'].includes(c.role);
  const clamp=n=>Math.min(100,Math.max(0,n));
  const week=s=>s.termIndex+'-'+s.weekIndex;
  function ensure(s) {
    if (s.life) return s.life;
    const flags=s.flags||[], has=f=>flags.includes(f);
    const election=s.firedEvents?.ev_g2_club_election?.lastChoice;
    const role=has('club_left')?'left':has('club_leader')?'leader':election===1?'core':
      has('club_founded')?'founder':has('club_joined')?'member':'none';
    const kind=role==='none'?null:has('club_founded')?'own':
      s.firedEvents?.ev_g1_club_fair?.lastChoice===0?'union':'photo';
    s.life={version:1,dorm:{plant:false},club:{kind,role,activity:0,planned:false,
      sponsored:false,planWeek:null,attendWeek:null,hosted:0,sponsors:0}};
    return s.life;
  }
  function summary(s) {
    const life=ensure(s), club=life.club;
    const avg=cfg.mates.reduce((sum,id)=>sum+(s.npcFavor[id]||0),0)/cfg.mates.length;
    const score=clamp(Math.round(avg)+['duty_done','quiet_hours','safety_done'].filter(f=>s.flags.includes(f)).length*4);
    return {score,atmosphere:score>=70?'默契十足':score>=40?'相处融洽':score>=15?'磨合中':'有点冷清',
      club,member:joined(club),name:cfg.clubs[club.kind]||'社团',role:cfg.roles[club.role],
      plant:life.dorm.plant,week:week(s),fair:!!s.firedEvents.ev_g1_club_fair};
  }

  function reason(id,x) {
    if(!x) return '';
    const c=x.club;
    switch(id){
      case 'act_life_plant':return x.plant?'桌上已有绿植':'';
      case 'act_life_join':case 'act_life_found':
        return !x.fair?'大一上第 3 周招新后开放':x.member?'已有社团':c.role==='left'?'已在换届时退出':'';
      case 'act_life_plan':
        return !x.member?'请先加入社团':c.planned?'已有待办活动':c.planWeek===x.week?'本周已策划':'';
      case 'act_life_sponsor':
        return !x.member?'请先加入社团':!c.planned?'请先策划活动':c.sponsored?'本场已有赞助':'';
    }
    return '';
  }

  // 活动卡预览与实际收益共用一份规则，避免修改全局活动表。
  function adjust(act,x) {
    if(!act || !x) return act;
    const c=x.club;
    if(act.id==='act_club') {
      if(!x.member) return {...act,name:'社团公开体验',desc:'旁听公开活动。加入后才能积累活跃度、策划和办展。'};
      const bonus=(c.activity>=cfg.active?1:0)+(c.planned?1:0)+(c.sponsored?1:0);
      return {...act,name:c.planned?'举办校园影展':'参加社团活动',
        desc:c.planned?'按策划布展，活动结束后统计参与情况。':'每周首次参加可增加 6 点活跃度。',
        effects:{...act.effects,social:act.effects.social+bonus,mood:act.effects.mood+bonus}};
    }
    if(act.id==='act_dorm_study'||act.id==='act_room_game') {
      const mood=(x.score>=40?1:x.score<15?-1:0)+(x.plant&&act.id==='act_dorm_study'?1:0);
      if(mood) return {...act,effects:{...act.effects,mood:act.effects.mood+mood}};
    }
    return act;
  }
  function choice(ev,ch,s) {
    if(!ch || ev.phone?.group!=='dorm' || !cfg.mates.includes(ev.npc) ||
      !(ch.favor?.[ev.npc]>0) || !(s.npcFavor?.[ev.npc]>=cfg.close)) return ch;
    return {...ch,effects:{...ch.effects,mood:(ch.effects.mood||0)+2},
      result:ch.result+' '+sys.npc.get(ev.npc).name+'悄悄发来一句「下次有事喊我」。'};
  }
  function enroll(s,kind) {
    const c=s.life.club;
    c.kind=kind;
    c.role=kind==='own'?'founder':'member';
    c.activity=kind==='own'?15:10;
    for(const f of kind==='own'?['club_joined','club_founded']:['club_joined'])
      if(!s.flags.includes(f))s.flags.push(f);
  }
  function onEvent(s,r) {
    if(!s.life) return;
    const c=s.life.club;
    if(r.id==='ev_g1_club_fair'){
      const kind=['union','photo',null,'own'][r.choiceIndex];
      if(kind)enroll(s,kind);
    }
    if(r.id==='ev_g2_club_election'){
      c.role=['leader','core','left'][r.choiceIndex];
      if(c.role==='left') { c.planned=false;c.sponsored=false; }
      else c.activity=clamp(c.activity+(c.role==='leader'?10:5));
    }
  }
  function onActivity(s,id) {
    const c=s.life.club;
    let text='';
    if(id==='act_life_plant') {s.life.dorm.plant=true;return;}
    if(id==='act_life_join'||id==='act_life_found'){
      enroll(s,id==='act_life_join'?'photo':'own');
      text=cfg.clubs[c.kind]+' · '+cfg.roles[c.role]+'报到！可以开始策划第一场影展了。';
    } else if(joined(c)){
      if(id==='act_life_plan'){
        c.planned=true;c.planWeek=week(s);c.activity=clamp(c.activity+8);
        text='影展策划已通过。可以直接布展，或先联系打印店争取展板。';
      } else if(id==='act_life_sponsor'){
        c.sponsored=true;c.sponsors++;c.activity=clamp(c.activity+6);
        text='打印店同意提供展板。下次举办影展时社交和心情各多 1 点基础收益。';
      } else if(id==='act_club'){
        if(c.planned) {
          c.hosted++;c.activity=clamp(c.activity+15);
          text='第 '+c.hosted+' 场影展结束。'+(c.sponsored?'赞助的展板也派上了用场。':'')+'活跃度 '+c.activity+' / 100。';
          c.planned=false;c.sponsored=false;
        } else if(c.attendWeek!==week(s)) c.activity=clamp(c.activity+6);
        c.attendWeek=week(s);
      }
    }
    if(text && s.phone) sys.phone?.postGroup?.(s,'club','苏晴',text);
  }
  function badges(s) {
    const x=summary(s), c=x.club, result=[];
    if(x.score>=70)result.push('神仙室友');
    if(c.kind==='own')result.push('社团创办人');
    if(c.activity>=cfg.active)result.push('社团活跃分子');
    if(c.activity>=cfg.star && c.hosted>=2)result.push('校园策展人');
    return result;
  }
  sys.life={ensure,summary,reason,adjust,choice,onEvent,onActivity,badges};
})(window.NLGG);

