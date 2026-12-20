// 只读投影。两种存档的首次记录形状不同，统计时统一到首次解锁时间。
(function(N){
  'use strict';
  const cfg=N.data.collection;
  const rareIds=new Set(['early','show','map','clear','offer','challenge_attendance',
    'challenge_frugal','challenge_cross','challenge_postgrad','challenge_runner']);
  const challenge=x=>x.category==='挑战';
  const groups=[
    ['achievements','普通成就',cfg.achievements.filter(x=>!challenge(x))],
    ['events','事件',cfg.events],['endings','结局',cfg.endings],
    ['challenges','挑战',cfg.achievements.filter(challenge)]
  ];
  function overview(archive){
    const unlocked=[],rare=[];
    let count=0,total=0;
    const rows=groups.map(([id,label,list])=>{
      const records=archive[id==='challenges'?'achievements':id];
      let done=0;
      for(const item of list){
        const record=records?.[item.id];
        if(!record)continue;
        done++;
        const first=record.first||record;
        const entry={id:item.id,name:item.name,kind:label,at:first.at,position:first.position||0,icon:item.icon};
        if(Number.isFinite(Date.parse(first.at)))unlocked.push(entry);
        if(item.icon&&rareIds.has(item.id))rare.push({...entry,description:item.description});
      }
      count+=done;total+=list.length;
      return {id,label,done,total:list.length};
    });
    unlocked.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||b.position-a.position);
    return {rows,count,total,percent:total?Math.round(count*1000/total)/10:0,
      recent:unlocked.slice(0,4),rare,rareTotal:cfg.achievements.filter(x=>rareIds.has(x.id)).length};
  }

  const privateSeed=seed=>!/^(?:(?:NIT|NLG)-2026-[A-Z2-9]{4}|[0-9]{1,6})$/.test(String(seed));
  const safeName=s=>String(s).replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'_').slice(0,64);
  function graduation(report,collection,reveal=false){
    const r=report,q=r.challenge,a=r.attrs;
    const seed=!r.seed?'未记录':privateSeed(r.seed)&&!reveal?'自定义种子已隐藏':String(r.seed);
    const earned=cfg.achievements.filter(x=>collection?.achievements?.[x.id]&&!challenge(x));
    const badges=[];
    function add(name,icon){
      if(name&&badges.length<3&&!badges.some(x=>x.name===name))badges.push({name,icon:icon||name[0]});
    }
    if(q?.status==='passed')add(q.badge,cfg.achievements.find(x=>x.id==='challenge_'+q.id)?.icon);
    earned.filter(x=>rareIds.has(x.id)).forEach(x=>add(x.name,x.icon));
    (r.badges||[]).forEach(name=>add(name,earned.find(x=>x.name===name)?.icon));
    earned.forEach(x=>add(x.name,x.icon));
    const years=['大一','大二','大三','大四'].map((label,i)=>{
      const titles=[...new Set((r.timeline||[]).filter(t=>Math.ceil(t.termIndex/2)===i+1).map(t=>t.title).filter(Boolean))];
      const highlights=titles.length>2?[titles[0],titles[titles.length-1]]:titles;
      return {label,text:highlights.join('   /   ')||'暂无记录'};
    });
    const dorms=(r.dorms||[]).map(d=>d.campus+' '+d.name);
    return {
      college:r.college,major:r.major,gender:r.gender,seed,plan:r.planName,ending:r.ending.name,
      mode:q?q.name+' · '+(q.status==='passed'?'挑战成功':'挑战失败'):'标准模式',
      home:dorms.join('   →   ')||'宿舍未记录',badges,years,
      metrics:[['绩点',a.gpa],['精力',a.energy],['心情',a.mood],['社交',a.social],['体能',a.fitness]],
      filename:'NIT 四年-毕业卡-'+safeName(r.major)+'-'+safeName(seed)+'.png'
    };
  }
  N.systems.share={overview,graduation,privateSeed};
})(window.NLGG);
