// 所有写操作仅落在当前存档的 cultivation.lens。人物时间、地点、随机序列和阵营归属只读。
(function(N){
  'use strict';
  const {roles,stats}=N.data.lenses,S=N.systems;
  const available=s=>S.factions.live(s)&&!s.pendingEvent;
  const data=s=>s?.cultivation?.lens;
  const active=s=>available(s)&&Object.hasOwn(roles,data(s)?.active)?data(s).active:'human';
  const progress=s=>data(s)?.roles[active(s)];
  const clamp=x=>Math.max(0,Math.min(100,x));
  function switchTo(s,id){
    if(id==='human'){
      if(!data(s))return false;
      data(s).active='human';
      return true;
    }
    if(!available(s)||!Object.hasOwn(roles,id))return false;
    const l=s.cultivation.lens??={version:1,roles:{},posts:[]};
    l.active=l.last=id;
    l.roles[id]??={stats:Object.fromEntries(Object.keys(stats).map((key,i)=>[key,roles[id].base[i]])),
      turn:0,scene:0,done:[],history:[],echoAt:null};
    return true;
  }
  function select(s,i){
    const p=progress(s);
    if(!p||!Number.isInteger(i)||!roles[active(s)].scenes[i]||i===3&&p.done.length<3)return false;
    p.scene=i;
    return true;
  }
  // 把上一阶段的地图归属和最近一次流派奇遇转换为支线条件，不调用人类行动结算。
  function inspect(s){
    const id=active(s),p=progress(s);
    if(!p)return null;
    const r=roles[id],scene=r.scenes[p.scene],w=s.cultivation.war;
    const animal=S.factions.perspective(s,id);
    const owner=(animal?.owners||w.owners)[scene.node];
    const ally=animal?.ally??(w.allegiance===r.team);
    const support=owner===r.team||ally;
    const h=s.cultivation.history?.[0];
    const skill=h&&h.at!==p.echoAt&&S.cultivation.node(s,h.id);
    const echo=skill?{at:h.at,name:skill.title,bad:h.bad}:null;
    const a=p.stats;
    const odds=Math.max(25,Math.min(95,Math.round(37+.19*a.agility+.16*a.stealth+.14*a.favor+
      .12*a.mischief-.24*a.chaos+(support?12:0)+(echo?10:0))));
    return {id,r,p,scene,owner,support,echo,odds};
  }
  function tip(s){
    const w=s.cultivation.war,F=S.factions;
    switch(active(s)){
      case 'cat':
        return F.canProxy(s)?(F.proxyRisk(s)?'这节课老师要点名，替课会露馅。':'讲台下没动静，这节课替课能过关。'):
          '猫学长的耳报 · '+F.perspective(s,'cat').controlled.length+' 处据点归猫。'+(F.left(s,'proxy')?'替课还要等 '+F.left(s,'proxy')+' 格。':'猫爪签到册已备好。');
      case 'dog':
        return F.left(s,'escort')?'护送队还要 '+F.left(s,'escort')+' 格才归队。':
          (F.perspective(s,'dog').controlled.length||w.allegiance==='dog'?'狗派已就位，下一单送达时可以护送。':'狗派失去所有据点，投靠或卧底仍可护送。');
      case 'bike':
        return '车铃暗号 · '+(F.claim(s,'se_gate').friendly?'东门放行。':'东门堵车，骑行多 5 分钟。')+
          (F.claim(s,'e_gate').friendly?'东校区大门免通行费。':'东校区大门可绕行免缴费。');
      case 'ai':{
        const c=w.shift==null?null:s.academics.grid[w.shift]?.[1];
        return c?'隐藏调课单 · '+c.dayLabel+'「'+c.name+'」移至早八。':'隐藏调课单是空的，本周没有势力加排的早八。';
      }
    }
  }
  function act(s,option){
    const v=inspect(s);
    if(!v||!['safe','bold'].includes(option))return null;
    const {p,id,r,scene,odds,echo}=v;
    const bold=option==='bold',i=p.scene;
    const ok=!bold||N.util.mulberry32([s.seed,'lens',id,i,p.turn].join('|'))()*100<odds;
    const chosen=scene[option];
    const delta=ok?{...chosen.delta}:{favor:-4,chaos:8,agility:3};
    if(!bold)delta.chaos=(delta.chaos||0)-6;
    if(echo){
      p.echoAt=echo.at;
      const extra=echo.bad?'stealth':'favor';
      delta[extra]=(delta[extra]||0)+5;
    }
    const changes=[];
    for(const [key,n] of Object.entries(delta)){
      const before=p.stats[key],after=clamp(before+n);
      p.stats[key]=after;
      if(after!==before)changes.push(stats[key]+(after>before?'+':'')+(after-before));
    }
    // 每次成功只带回最新的一条情报。把观察时刻一起存入快照，避免跨周后误当成实时预报。
    if(ok)data(s).memory={id,at:s.timeIndex,stamp:s.termLabel+' 第'+s.weekIndex+'周 '+(s.dayLabel||'周末')+' '+({morning:'上午',afternoon:'下午',evening:'晚上'}[s.slotKey]||''),text:tip(s)};
    const first=ok&&!p.done.includes(i);
    if(first)p.done.push(i);
    const crowned=first&&i===3;
    if(crowned)data(s).posts.unshift({id,at:s.timeIndex,turn:p.turn+1});
    const result={turn:++p.turn,i,ok,option,crowned,changes,text:ok?chosen.text:scene.miss,
      echo:echo?echo.name+' · '+r.echo:''};
    p.history.unshift(result);
    p.history.length=Math.min(8,p.history.length);
    return result;
  }
  S.lenses={available,data,active,progress,switchTo,select,inspect,tip,act};
})(window.NLGG);

