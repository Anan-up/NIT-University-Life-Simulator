(function(N){
  'use strict';
  const G=N.game,S=N.systems,M=S.mischief,C=N.data.mischief;
  const box=document.getElementById('riot'),mobile=matchMedia('(max-width:1199px)');
  const state=()=>G.engine.state();
  const esc=v=>N.util.displayText(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const person='<svg viewBox="0 0 44 44" aria-hidden="true"><path d="M23 2 17 15 4 11l7 13-7 12 16-4 10 9 2-15 10-6-14-4z" fill="#ffbf40" stroke="#512636" stroke-width="2.5"/><path d="M15 21l5 2m7-2-3 2m-5 4q3 4 6 0" stroke="#512636" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  const icon=r=>r==='human'?person:G.lensUI.icon(r);
  const buttons=(r,attr)=>Object.entries(C.forms).map(([k,v])=>'<button type="button" '+attr+'="'+k+'" aria-pressed="'+(r===k)+'">'+icon(k)+v+'</button>').join('');
  const title=n=>esc(S.map.getNode(n)?.name);
  let calling=false,modal;
  function place(){
    if(mobile.matches)document.querySelector('.canvas-wrap').after(box);
    else document.getElementById('s3-acts').before(box);
  }
  place();mobile.addEventListener('change',place);
  function focus(){
    if(box.hidden)return;
    G.campusUI?.pulse(box.querySelector('.riot-site'));
    if(mobile.matches)box.scrollIntoView({block:'nearest',behavior:'instant'});
  }
  function render(s){
    const a=M.menu(s);
    box.hidden=!a;
    if(!a){box.innerHTML='';calling=false;return;}
    const {node,x,role,heat,pack,options,aid,dispute,odds}=a;
    const condition=x.status||'正常';
    if(box.dataset.node!==node.id)calling=false;
    box.dataset.node=node.id;
    box.dataset.hot=heat>=55;
    const choices=options.map(o=>{
      const fight=o.key==='fight',busy=fight&&dispute||o.key==='call'&&aid;
      const label=fight&&dispute?'挑拨中':o.label;
      return '<button type="button" data-trick="'+o.key+'" '+(busy||o.left?'disabled':'')+'>'+label+
        (o.left?' <small>'+o.left+' 格</small>':fight&&!busy?' '+odds+'%':'')+'</button>';
    }).join('');
    const helpers=Object.entries(C.allies).map(([k,[label]])=>'<button type="button" data-ally="'+k+'">'+label+'</button>').join('');
    const headline=M.data(s)?.news[0];
    const note=headline?.id===node.id?headline:null;
    const hint=x.mark?C.marks[x.mark]+' · '+M.perk(node):role==='human'?'教务在 13 教和行政楼 · 按格冷却':role==='cat'?'去餐厅偷外卖，去教学楼蹭课':'去东校区大门堵门，去操场巡逻';
    box.innerHTML='<div class="riot-line"><b>邪修搞事</b><span>小弟 '+pack+'</span><button type="button" data-bulletin>通缉 '+heat+' / 100 ›</button></div>'+
      '<div class="riot-forms">'+buttons(role,'data-transform')+'</div>'+
      '<div class="riot-site"><b>'+esc(node.name)+'</b><span>混乱 '+x.chaos+'　耐久 '+x.hp+'</span></div>'+
      '<div class="riot-tools">'+(calling?'<b>摇人助阵 · 本站胜率 +46%</b>'+helpers+'<button type="button" data-trick="call">取消</button>':choices)+'</div>'+
      '<div class="riot-foot"><b>'+esc(condition)+'</b> '+(note?'<button type="button" data-recap>回看现场 ↗</button>':'')+
      '<span>'+esc(aid?C.allies[aid][0]+'在场 · 本站下次争夺有支援':hint)+'</span></div>';
  }
  function persist(){
    G.ui.refresh();
    const r=G.ui.autosave();
    if(r&&!r.persisted&&!box.hidden)box.querySelector('.riot-foot').textContent='当前页已生效，自动存档失败';
  }
  function enter(role){
    if(!M.available(state())||document.querySelector('#map.is-moving'))return;
    if(G.phoneUI.isOpen())G.phoneUI.close();
    calling=false;
    if(M.setForm(state(),role))persist();
    else render(state());
    focus();
  }
  function bulletin(){
    G.phoneUI.open();
    document.getElementById('btn-system').click();
    document.querySelector('#cult-hub [data-war="open"][data-target="news"]')?.click();
  }
  function show(r){
    if(!modal){
      modal=document.createElement('dialog');modal.id='riot-scene';
      modal.setAttribute('aria-labelledby','riot-title');
      document.body.append(modal);
      modal.addEventListener('click',e=>{
        if(e.target.closest('[data-stay]')||e.target===modal)modal.close();
        if(e.target.closest('[data-read]')){modal.close();bulletin();}
      });
    }
    modal.dataset.kind=r.key;
    modal.innerHTML='<div class="riot-poster"><small>'+title(r.id)+'　/　'+C.forms[r.role]+'</small><div>'+icon(r.role)+'</div>'+
      '<h2 id="riot-title">'+esc(r.title)+'</h2></div><div class="riot-script"><p>'+esc(r.text)+'</p>'+
      (r.chase?'<p class="riot-chase"><b>追捕现场</b> '+esc(r.chase)+'</p>':'')+
      '<strong>'+esc(r.changes)+'</strong>'+
      (r.chat?'<blockquote><b>宿舍群</b> '+esc(r.chat)+'<br><b>表白墙</b> '+esc(r.wall)+'</blockquote>':'')+
      '<footer><button data-read>手机战报</button><button data-stay autofocus>继续搞事 →</button></footer></div>';
    modal.showModal();
    modal.scrollTop=0;
    G.campusUI?.reveal(modal);
  }
  box.addEventListener('click',e=>{
    const b=e.target.closest('button'),s=state();
    if(!b||b.disabled||!M.available(s)||document.querySelector('#map.is-moving')||box.dataset.node!==s.nodeId)return;
    const d=b.dataset;
    if('bulletin' in d)return bulletin();
    if(d.transform)return enter(d.transform);
    if('recap' in d)return show(M.data(s).news[0]);
    if(d.trick==='call'){calling=!calling;render(s);return;}
    if(G.phoneUI.isOpen())G.phoneUI.close();
    const r=G.engine.mischief(box.dataset.node,d.ally?'call':d.trick,d.ally);
    calling=false;
    if(!r){render(s);return;}
    persist();
    G.campusUI?.pulse(box.querySelector('.riot-site'));
    N.audioUI?.feedback(r.success?'ok':'err');
    if(r.key!=='call')show(r);
  });
  function hub(s){
    if(!M.available(s))return '';
    return '<section class="riot-hub"><strong>变身上地图</strong><div class="riot-forms">'+buttons(M.form(s),'data-enter')+'</div>'+
      '<button data-war="open" data-target="news">通缉 '+M.heat(s)+'　·　帮派战报 / 广播站 ›</button></section>';
  }
  function news(s){
    const m=M.data(s),areas=Object.keys(m?.sites||{}).filter(id=>M.held(s,id));
    return '<h3>通缉 '+M.heat(s)+' / 100　·　亲占 '+areas.length+' 处</h3><section>通缉 55 起辅导员追捕，85 起保安出动。每格降 8，画符可降 20。'+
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
  G.mischiefUI={drawBody,render,focus,enter,hub,news,wall,stamp};
})(window.NLGG);

