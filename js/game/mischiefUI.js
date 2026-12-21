(function(N){
  'use strict';
  const G=N.game,S=N.systems,M=S.mischief,C=N.data.mischief;
  
  const state=()=>G.engine.state();
  const esc=v=>N.util.displayText(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const person='<svg viewBox="0 0 44 44" aria-hidden="true"><path d="M23 2 17 15 4 11l7 13-7 12 16-4 10 9 2-15 10-6-14-4z" fill="#ffbf40" stroke="#512636" stroke-width="2.5"/><path d="M15 21l5 2m7-2-3 2m-5 4q3 4 6 0" stroke="#512636" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  const icon=r=>r==='human'?person:G.lensUI.icon(r);
  const buttons=(r,attr)=>Object.entries(C.forms).map(([k,v])=>'<button type="button" '+attr+'="'+k+'" aria-pressed="'+(r===k)+'">'+icon(k)+v+'</button>').join('');
  const title=n=>esc(S.map.getNode(n)?.name);
  function render(s){G.sandbox.sync(s);}
  function focus(){G.sandbox.focus();}
  function enter(role){
    if(!M.available(state())||document.querySelector('#map.is-moving'))return;
    if(G.phoneUI.isOpen())G.phoneUI.close();
    if(M.setForm(state(),role)){
      G.ui.refresh();
      G.ui.autosave();
    }else render(state());
    focus();
  }
  function bulletin(){
    G.phoneUI.open();
    document.getElementById('btn-system').click();
    document.querySelector('#cult-hub [data-war="open"][data-target="news"]')?.click();
  }
  function hub(s){
    if(!M.available(s))return '';
    return '<section class="riot-hub"><strong>变身上地图</strong><div class="riot-forms">'+buttons(M.form(s),'data-enter')+'</div>'+
      '<button data-war="open" data-target="news">通缉 '+M.heat(s)+'　·　帮派战报 / 广播站 ›</button></section>';
  }
  function news(s){
    const m=M.data(s),areas=Object.keys(m?.sites||{}).filter(id=>M.held(s,id));
    return '<h3>通缉 '+M.heat(s)+' / 100　·　亲占 '+areas.length+' 处</h3><section>通缉 55 起辅导员追捕，85 起保安出动。躲开追捕或用空格击退。每格降 8，画符可降 20。'+
      (areas.length?'<p>'+areas.map(id=>C.marks[m.sites[id].mark]+' · '+title(id)).join('<br>')+'</p>':'')+'</section>'+
      '<h3>广播站与现场战报</h3>'+((m?.news||[]).map(r=>'<section class="riot-report"><small>'+esc(r.stamp)+' · '+title(r.id)+'</small><b>'+esc(r.title)+'</b><p>'+
        esc(r.text)+'</p>'+(r.chase?'<p class="riot-chase">'+esc(r.chase)+'</p>':'')+(r.radio?'<p>'+esc(r.radio)+'</p>':'')+'<small>'+esc(r.changes)+'</small></section>').join('')||
        '<p>从手机变身回到地图，点击建筑亲自搞事。</p>');
  }
  function wall(s){
    if(!S.factions.enabled(s))return '';
    return (M.data(s)?.news||[]).filter(r=>r.wall).slice(0,3).map(r=>'<div class="ph-post stage-post riot-post"><div class="ph-post-head"><b>现场热帖 · '+title(r.id)+'</b><small>'+esc(r.stamp)+'</small></div><p>'+esc(r.wall)+'</p><p>围观群众　'+esc(r.chat)+'</p><p>墙墙　'+esc(r.title)+'，广播站都播了！</p></div>').join('');
  }
  // Canvas 标章不写入建筑热区。像素尺寸与其他地图标记一致。
  function stamp(ctx,role,r){
    ctx.save();ctx.scale(r/12,r/12);
    ctx.beginPath();ctx.arc(0,0,12,0,Math.PI*2);
    ctx.fillStyle=role==='cat'?'#a23d75':role==='dog'?'#9a5608':'#58299b';
    ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.stroke();
    ctx.fillStyle='#fff';
    if(role==='cat'){
      for(const [x,y,size] of [[0,3,4.7],[-6,-1,1.8],[-2,-5,2],[3,-5,2],[7,0,1.8]]){
        ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fill();
      }
    }else{
      const path=role==='dog'?'M0 -9 Q12 4 3 7 Q-9 10 -5 -2Z':'M-8 -5L-4 0 0 -7 4 0 8 -5 6 5H-6Z';
      ctx.fill(new Path2D(path));
    }
    ctx.restore();
  }
  const bodies={};
  function drawBody(ctx,role){
    if(!bodies[role]){
      const img=bodies[role]=new Image();
      img.onload=()=>S.map.render();
      const svg=icon(role).replace('<svg','<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52"');
      img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    }
    const img=bodies[role];
    ctx.beginPath();ctx.arc(0,0,22,0,Math.PI*2);
    ctx.fillStyle='#fff6de';ctx.fill();ctx.strokeStyle='#b82545';ctx.lineWidth=4;ctx.stroke();
    if(img.naturalWidth)ctx.drawImage(img,-21,-21,42,42);
    else stamp(ctx,role,18);
  }
  G.mischiefUI={drawBody,bulletin,render,focus,enter,hub,news,wall,stamp};
})(window.NLGG);

