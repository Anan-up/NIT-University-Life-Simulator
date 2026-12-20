(function(N){
  'use strict';
  const P=N.systems.pulse,goals=N.data.pulse.goals;
  const esc=v=>N.util.displayText(String(v??'')).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const empty=text=>'<p class="ph-empty">'+text+'</p>';
  function shortcut(s){
    const i=P.active(s),t=P.current(s);
    const label=i?P.details(i).npc.name+' 等你回复':s.ended?'回看四年周报':t?t.ids.map(k=>goals[k][0]).join(' · '):'日报与学期 Flag';
    return '<button class="pulse-link" data-open-app="pulse"><b>NIT 校园圈</b><span>'+esc(label)+'</span><i>›</i></button>';
  }
  function invitation(s,i){
    const {npc,script:[title,question,a,,b]}=P.details(i),live=i===P.active(s);
    const intro=live?'<small>剩余 '+(i.until-s.timeIndex+1)+' 个时段 · '+(i.part%2?'后续来信':'可选回复')+'</small>':'';
    return '<article class="pulse-mail'+(live?' live':'')+'"><header>'+N.portraits.npc(npc)+
      '<div><b>'+esc(npc.name)+' · '+esc(title)+'</b><small>'+esc(i.label)+' · '+(i.here?'偶遇于 ':'来自 ')+esc(N.systems.map.getNode(i.loc)?.name)+'</small></div></header>'+
      '<p>'+esc(question)+'</p>'+intro+(live?(s.pendingEvent?'<small>先回主界面完成待选剧情，再来回复。</small>':[a,b].map((text,k)=>
        '<button type="button" data-act="pulse-reply" data-id="'+i.at+'" data-index="'+k+'">'+esc(text)+(k===0 && i.part%2===0?' <em>可续篇</em>':'')+'</button>').join('')):
        i.answer!=null?'<small>我 · '+esc(i.answer?b:a)+'</small><p>'+esc(i.result)+'</p><strong>'+esc(i.gain)+'</strong>':'<small>已错过 · 无惩罚</small>')+'</article>';
  }
  function flags(s,t){
    const list=P.progress(s,t);
    return '<section class="pulse-flags"><header><b>'+esc(t.label)+' · 学期 Flag</b><small>'+
      (t.results?'达成 '+list.filter(x=>x.passed).length+'/3':'学期末评定')+'</small></header>'+
      list.map(r=>{
        const [title,rule,badge,joke]=goals[r.id];
        const status=t.results?(r.passed?'★ '+badge:'未达成'):r.missed?'已失约':r.percent===100?'待核定':'进行中';
        return '<div class="pulse-goal"><header><b>'+title+'</b><em class="'+(r.missed||t.results&&!r.passed?'dim':'')+'">'+status+'</em></header>'+
          '<small>'+rule+'</small><progress max="100" value="'+r.percent+'" aria-label="'+title+'"></progress>'+
          '<small>'+esc(r.text)+'</small>'+(t.results&&!r.passed?'<p>'+joke+'</p>':'')+'</div>';
      }).join('')+'</section>';
  }
  function paper(item){
    return '<article class="pulse-paper"><header><b>NIT 校园'+(item.weekly?'周报':'日报')+'</b><small>'+esc(item.label)+(item.weekly?'':' · '+item.sky)+'</small></header>'+
      '<p>'+esc(item.joke)+'</p><small>'+esc(item.stats)+'</small>'+
      item.events.map(e=>'<div class="pulse-story"><b>'+esc(e.title)+'</b> · '+esc(e.choice||'等待选择')+'</div>').join('')+'</article>';
  }
  function wall(s){
    const p=s.pulse;
    const posts=p.invites.filter(i=>i.answer!=null).map(i=>({at:i.answered,label:i.label,text:i.result}));
    for(const item of p.daily)posts.push({at:item.at,label:item.label,text:item.joke});
    return posts.sort((a,b)=>b.at-a.at).slice(0,3).map(x=>
      '<div class="ph-post pulse-post"><div class="ph-post-head"><b>校园随手记</b><small>'+esc(x.label)+'</small></div><p>'+esc(x.text)+'</p></div>').join('');
  }
  function render(s,tab){
    const p=s.pulse;
    let html;
    if(tab==='letters')html=p.invites.map(i=>invitation(s,i)).join('')||empty('暂时没有来信。回到宿舍，或者去活动中心走走。');
    else if(tab==='flags')html=p.terms.map(t=>flags(s,t)).join('')||empty('此存档已毕业，没有往期目标。');
    else if(tab==='weekly')html=p.weekly.map(paper).join('')||empty('周末结算后，这里会收到第一份周报。');
    else html=p.daily.map(paper).join('')||empty('工作日结束时出刊，保留最近 15 期。');
    return '<div class="ph-scroll pulse-scroll">'+html+'</div>';
  }
  N.game.pulseUI={shortcut,render,wall};
})(window.NLGG);

