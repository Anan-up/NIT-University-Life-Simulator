(function(N){
  'use strict';
  const S=N.systems,F=S.factions,{teams,posts,events}=N.data.factions;
  const esc=v=>N.util.displayText(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const name=id=>S.map.getNode(id)?.name||'';
  const badge=id=>'<i class="ft-badge" style="--team:'+teams[id].color+'">'+teams[id].mark+'</i>';
  const flag='<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M7 28V5q5-3 10 0t10 0v14q-5 3-10 0t-10 0M3 28h9"/><path d="m13 12 3 3 5-6"/></svg>';
  const button=(op,text,target='',disabled=false,on=null)=>'<button type="button" data-war="'+op+'" data-target="'+target+'"'+
    (disabled?' disabled':'')+(on==null?'':' aria-pressed="'+on+'"')+'>'+text+'</button>';
  function hub(s){
    if(!F.enabled(s))return '';
    const w=s.cultivation.war;
    return '<button type="button" id="war-open" data-war="open">'+flag+'<span><b>三校区势力战</b><small>'+
      teams[w.allegiance].name+(w.spy?' · 卧底':'')+' · 影响力 '+w.power+'/6</small></span>›</button>';
  }
  function wall(s){
    if(!F.enabled(s))return '';
    return s.cultivation.war.reports.slice(0,2).map(r=>'<div class="ph-post stage-post ft-report"><div class="ph-post-head"><b>我的地盘战报</b><small>'+esc(r.title)+'</small></div><p>'+esc(r.text)+'</p></div>').join('');
  }
  function page(s,tab){
    const w=s.cultivation.war,own=F.side(w),h=F.claim(s,s.nodeId);
    const locked=!F.live(s)||!!s.pendingEvent;
    const count=t=>Object.values(w.owners).filter(x=>x===t).length;
    const cd=k=>F.left(s,k);
    const tabs=[['map','据点'],['side','阵营'],['news','战报']].map(([id,t])=>button('tab',t,id,false,tab===id)).join('');
    const cmd=(op,text,target='',disabled=false,on=null)=>button(op,text,target,locked||disabled,on);
    const head='<div class="ph-head"><button type="button" class="ph-back" data-war="back">← 系统</button><b class="ph-head-title">三校区势力战</b><span class="ph-head-pad"></span></div>'+
      '<div class="ph-scroll ft-body"><div class="ft-banner">'+flag+'<small>初始阵营 · '+teams[w.home].name+'</small><strong>'+teams[w.allegiance].name+
      (w.spy?' · 卧底':'')+'</strong><div>影响力 <b>'+w.power+'/6</b>　'+teams[own].name+'据点 <b>'+count(own)+'</b></div></div>'+
      '<nav>'+tabs+'</nav>'+(locked?'<p>'+(s.ended?'本局已毕业，仅可回顾。':'请先处理待选事件。')+'</p>':'');
    if(tab==='side'){
      const pending=cd('diplomacy');
      return head+'<p>投靠后为对方插旗。卧底享受对方便利，插旗仍归原校区。反水可带回最后替对方占领的据点。</p>'+
        (pending?'<p class="ft-tip">阵营行动冷却中 · 还需 '+pending+' 格</p>':'')+
        (w.allegiance!==w.home?'<section>'+cmd('defect','反水 · 回到'+teams[w.home].name,'',!!pending)+'</section>':'')+
        Object.entries(teams).map(([id,t])=>'<section><div class="ft-team">'+badge(id)+'<b>'+t.name+'</b><small>'+count(id)+' 处</small></div>'+
          (t.perk?'<p>'+t.perk+'</p>'+(w.allegiance===w.home?'<div class="ft-pair">'+cmd('join','投靠',id,!!pending)+cmd('spy','卧底',id,!!pending)+'</div>':''):'')+'</section>').join('')+'</div>';
    }
    if(tab==='news'){
      return head+N.game.mischiefUI.news(s)+'<h3>每周战报</h3>'+(w.reports.map(r=>'<section><b>'+esc(r.title)+'</b><p>'+esc(r.text)+'</p></section>').join('')||
        '<p>亲自到场抢点、守点。每周结算地盘和你发起的挑拨。战报同步到宿舍群和表白墙。</p>')+'<h3>行动记录</h3>'+
        (w.feed.map(e=>'<section><small>第 '+(Number(e.at)+1)+' 格 · '+esc(events[e.key]?.title||'阵营行动')+'</small><p>'+esc(e.text)+'</p></section>').join('')||'<p>去地图走一趟，或先投靠一个阵营。</p>')+'</div>';
    }
    const block=S.mischief.held(s,s.nodeId)||!posts[s.nodeId]||!h||h.team===own||!w.power||w.dispute===s.nodeId;
    const hint={school:'敌方可把一节下午课挪到空闲早八。提前夺回教学楼可解除调课。',food:'友方加鸡腿，敌方阿姨会手抖。',bike:'控制东门单车点，骑行免堵车。',gate:'友方免通行费。敌方收 ¥2，或绕行 4 分钟。',bus:'控制换乘站可抢座，少付 ¥1。'};
    const lesson=w.shift==null?null:s.academics.grid[w.shift][1];
    const proxy=w.proxy===s.timeIndex;
    return head+'<section><div class="ft-team">'+(h?badge(h.team):'')+'<b>'+esc(name(s.nodeId))+'</b><small>'+(h?h.name:'当前位置')+'</small></div>'+
      (h?'<p>'+(S.mischief.held(s,s.nodeId)?S.mischief.perk(S.map.getNode(s.nodeId)):hint[posts[s.nodeId]?.kind]||'')+'</p><div class="ft-pair">'+cmd('capture',cd('capture')?'冷却 '+cd('capture')+' 格':h.team===own?'已控制':'占领 −1','',block||!!cd('capture'))+
        cmd('provoke',cd('diplomacy')?'冷却 '+cd('diplomacy')+' 格':'挑拨 −1','',block||h.friendly||!!cd('diplomacy')||!!w.dispute)+'</div>':
        '<p>收起手机，走到地图旗帜对应的建筑，再来这里占领。放大地图可见全部教学楼旗帜。</p>')+
      (w.dispute?'<p>已挑拨 '+name(w.dispute)+'，结算时选择远征可接管。</p>':'')+'</section>'+
      '<section><b>跨校区行动</b><div class="ft-pair">'+cmd('route','跑商','trade',false,w.route==='trade')+cmd('route','远征','march',false,w.route==='march')+
      '</div><p>每 4 格一次。跑商得 ¥'+(w.allegiance==='rider'?16:10)+'，远征得 2 影响力。'+(cd('trip')?'还需 '+cd('trip')+' 格。':'')+'</p>'+
      cmd('detour',w.detour?'大门绕行 · 改为缴费':'大门缴费 · 改为免费绕行')+'</section>'+
      '<section><b>教学楼与替课</b><p>'+(lesson?lesson.dayLabel+'「'+esc(lesson.name)+'」改到早八 · '+name(lesson.nodeId):'本周暂无调课')+'</p>'+
      cmd('proxy',proxy?'取消预约':cd('proxy')?'替课冷却 '+cd('proxy')+' 格':'预约猫学长替课','',!F.canProxy(s))+
      '<p>有课且投靠、潜入猫猫教或教室归猫时可用。预约后收起手机点「猫学长替课」。35% 点名露馅，成功记到课，不加绩点。</p></section>'+
      '<details><summary>全部 '+Object.keys(posts).length+' 个据点</summary>'+Object.keys(posts).map(id=>'<div class="ft-team">'+badge(w.owners[id])+'<b>'+name(id)+'</b><small>'+teams[w.owners[id]].name+'</small></div>').join('')+'</details></div>';
  }
  N.game.factionUI={hub,page,wall};
})(window.NLGG);
