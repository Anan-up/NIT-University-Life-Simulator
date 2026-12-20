(function(N){
  'use strict';
  const cfg=N.data.cultivation,sys=N.systems.cultivation;
  const esc=v=>N.util.displayText(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const chosen=s=>sys.node(s,s.cultivation?.equipped);
  const crest='<svg viewBox="0 0 52 52" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">'+
    '<circle cx="26" cy="26" r="20" stroke-dasharray="50 13"/><path d="M26 8l5 13 13 5-13 5-5 13-5-13-13-5 13-5z"/>'+
    '<path d="M26 19l4 7-4 7-4-7zM39 6v9m-4-5h8M12 37v8m-4-4h8"/></svg>';
  function hub(s){
    const on=sys.enabled(s), active=chosen(s), tree=sys.tree(s);
    if(!tree)return '';
    const mode=(v,t)=>'<button type="button" data-cult-mode="'+v+'" aria-pressed="'+(on===v)+'" '+(s.ended?'disabled':'')+'>'+t+'</button>';
    return '<div class="cult-switch"><strong>游戏模式</strong><div>'+mode(false,'正常模式')+mode(true,'邪修割据模式')+'</div>'+
      '<p>'+(s.ended?'本局已毕业，可回看流派记录。':on?'切回正常后停用技能，保留进度和已结算的结果。':'仅此存档生效。开启后可化身猫狗，在地图搞事抢点。')+'</p>'+
      N.game.mischiefUI.hub(s)+
      (s.cultivation?'<button type="button" data-cult-open>'+crest+'<span><b>'+tree.name+' · 技能树</b><small>'+
        (on?(active?'已装备「'+active.title+'」':'可选加成 · 搞事无需解锁')+' · '+sys.points(s)+' 点可用':'已暂停 · 查看技能与记录')+'</small></span>›</button>':'')+'</div>';
  }
  function card(s,n){
    const c=s.cultivation,owns=c.unlocked.includes(n.id),active=c.equipped===n.id;
    const blocked=n.requires&&!c.unlocked.includes(n.requires),wait=sys.remaining(s,n);
    const label=active?'已装备':owns?'装备':blocked?'先学上一级':!sys.points(s)?'待获得技能点':'解锁并装备 · 1 点';
    const disabled=active||blocked||!sys.enabled(s)||s.ended||s.pendingFinal||s.pendingEvent||(!owns&&!sys.points(s));
    return '<article class="cult-node'+(active?' active':'')+'"><i>'+(n.tier===1?'壹':'贰')+'</i>'+
      '<div><b>'+n.title+'</b><small>反噬 '+n.risk+'%</small></div><p>'+n.story+'</p>'+
      '<dl><dt>被动</dt><dd>'+sys.describe(n.passive)+'</dd><dt>奇遇</dt><dd>'+sys.describe(n.win)+'</dd>'+
      '<dt>反噬</dt><dd>'+sys.describe(n.loss)+(n.aftershock?'，后续 '+n.aftershock.actions+' 次各'+sys.describe(n.aftershock.delta):'')+'</dd></dl>'+
      '<footer><span>'+(wait?'还需 '+wait+' 格':'就绪 · 间隔 '+n.cooldown+' 格')+'</span><button type="button" data-cult-equip="'+n.id+'" '+
        (disabled?'disabled':'')+'>'+label+'</button></footer></article>';
  }
  function entries(s,wall){
    return (s.cultivation?.history||[]).filter(h=>!wall||h.wall).slice(0,wall?3:10).map(h=>{
      const n=sys.node(s,h.id);
      if(!n)return '';
      const result=h.bad?n.backlash:n.success;
      if(wall)return '<div class="ph-post stage-post"><div class="ph-post-head"><b>匿名投稿 · '+n.title+'</b><small>'+esc(h.term)+' 第'+Number(h.week)+'周</small></div><p>'+result+'</p></div>';
      return '<div class="cult-entry" data-cult-at="'+Number(h.at)+'"><small>'+esc(h.term)+' · 第'+Number(h.week)+'周 · 第 '+(Number(h.at)+1)+' 格</small><b>'+
        (h.visit?'辅导员查水表':h.bad?'反噬':'奇遇')+' · '+n.title+'</b><p>'+n.story+result+'</p><small>'+esc(h.changes)+'</small></div>';
    }).join('');
  }
  function page(s,path){
    const c=s.cultivation,t=sys.tree(s),n=chosen(s);
    const selected=cfg.paths.find(p=>p.id===path)||cfg.paths[0];
    const next=cfg.actionsPerPoint-c.actions%cfg.actionsPerPoint;
    const status=s.ended?'已毕业 · 仅供回顾':!sys.enabled(s)?'已停用 · 到系统页开启':s.pendingEvent?'请先处理待选事件':
      n?'已装备 · '+n.title:'选择路线，解锁首个技能';
    const tabs=cfg.paths.map(p=>'<button type="button" data-cult-path="'+p.id+'" aria-pressed="'+(selected===p)+'">'+p.name+
      '<small>'+t.nodes.filter(x=>x.path===p.id&&c.unlocked.includes(x.id)).length+'/2</small></button>').join('');
    const badges=cfg.medals.map(m=>'<li class="'+(Object.hasOwn(c.medals,m.id)?'earned':'')+'"><i>'+m.icon+'</i><span><b>'+m.name+
      (Object.hasOwn(c.medals,m.id)?' · 已解锁':'')+'</b><small>'+m.description+'</small></span></li>').join('');
    const history=entries(s,false);
    const buff=sys.node(s,c.aftershock?.id)?.aftershock;
    const warning=buff&&sys.enabled(s)?'<p class="cult-warn">'+buff.name+' · 剩余 '+Number(c.aftershock.left)+' 次活动，每次'+sys.describe(buff.delta)+'</p>':'';
    return '<div class="ph-head"><button type="button" class="ph-back" data-cult-return>← 系统</button><b class="ph-head-title">专业技能树</b><span class="ph-head-pad"></span></div>'+
      '<div class="ph-scroll cult-tree"><div class="cult-banner">'+crest+'<small>'+esc(s.majorName)+'</small><b>'+t.name+'</b><span>'+status+'</span></div>'+
      '<div class="cult-points"><strong>技能点 '+sys.points(s)+'</strong><span>'+(c.actions>=5*cfg.actionsPerPoint?'点数已集齐':'再完成 '+next+' 次活动得 1 点')+'</span></div>'+
      warning+'<div class="cult-paths" role="group" aria-label="选择路线">'+tabs+'</div>'+
      '<p class="cult-rule">一次装备一个，解锁消耗 1 点，换装免费。被动每 '+cfg.passiveGap+' 格一次，奇遇共享 '+cfg.eventGap+' 格冷却，换装不重置。</p>'+
      '<div class="cult-line">'+t.nodes.filter(x=>x.path===selected.id).map(x=>card(s,x)).join('')+'</div>'+
      '<h3 data-cult-medals>本局流派成就</h3><ul>'+badges+'</ul><h3>最近奇遇</h3>'+(history||'<p>装备后完成一次活动，看看会发生什么。</p>')+'</div>';
  }
  N.game.cultivationUI={hub,page,chosen,wall:s=>sys.enabled(s)?entries(s,true):''};
})(window.NLGG);
