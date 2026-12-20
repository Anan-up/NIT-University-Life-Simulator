(function(N){
  'use strict';
  const L=N.systems.lenses,{roles,stats}=N.data.lenses;
  const esc=v=>N.util.displayText(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const state=()=>N.game.engine.state();
  let dialog,failed=false;
  const portraits={
    cat:'<path fill="#f7a84c" d="M8 26 7 8l14 8q7-2 12 0L46 8l-1 19c8 24-42 25-37-1Z"/><path d="M23 16v6m6-6v4M4 31l9 2m-9 5 9-2m35-5-9 2m9 5-9-2"/><path fill="#ffecd0" stroke="none" d="M14 35q0-6 12-5 12-1 12 5-1 8-12 8t-12-8"/>',
    dog:'<path fill="#ffe1a3" d="M9 27C9 5 43 5 43 27l-1 9c-1 12-30 12-32 0Z"/><path fill="#b97640" d="M19 12C13 6-1 27 7 32c5 3 8-9 12-20Zm14 0c6-6 20 15 12 20-5 3-8-9-12-20Z"/><path fill="#fa8485" d="M22 36v5a4 4 0 0 0 8 0v-5"/>',
    bike:'<g stroke-width="2.7"><circle fill="#fff" cx="12" cy="34" r="9"/><circle fill="#fff" cx="40" cy="34" r="9"/><path stroke="#1968ae" stroke-width="3.5" d="m12 34 8-13 13-2-9 15H12m12 0-6-19m22 19-9-23h7"/><path d="M13 14h9"/><path fill="#ffc55b" d="M35 15h13l-3 8h-8Z"/></g>',
    ai:'<path d="M26 15V9"/><circle cx="26" cy="7" r="3" fill="#ffc753"/><rect x="4" y="14" width="44" height="30" rx="11" fill="#b59bea"/><rect x="10" y="20" width="32" height="18" rx="7" fill="#272646"/><path stroke="#a8ffea" stroke-width="3" d="M18 26v4m16-4v4m-11 2q3 3 6 0"/>'
  };
  function icon(id){
    return '<svg aria-hidden="true" viewBox="0 0 52 52" fill="none" stroke="#302c39" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'+portraits[id]+
      (['dog','cat'].includes(id)?'<path d="M18 27v2m16-2v2" stroke-width="3.4"/><path fill="#302c39" d="M24 32h4l-2 2Z"/><path d="M26 34q-3 5-6 1m6-1q3 5 6 1"/>':'')+'</svg>';
  }
  function wall(s){
    if(!N.systems.factions.enabled(s))return '';
    return (L.data(s)?.posts||[]).map(({id})=>'<div class="ph-post stage-post lens-post"><div class="ph-post-head"><b>校园奇闻 · '+roles[id].title+'</b><small>匿名投稿</small></div><p>'+roles[id].post+'</p></div>').join('');
  }
  function hub(s){
    if(!L.available(s))return '';
    const l=L.data(s),memory=l?.memory,last=roles[l?.last];
    return '<section class="lens-hub"><b>非人视角 · 独立故事</b><small>'+(last?'上次 · '+last.name+' / 已收集 '+l.posts.length+' 个称号':'独立行动 · 人类时间暂停')+'</small><div>'+
      Object.entries(roles).map(([id,r])=>'<button data-lens-open="'+id+'" style="--wash:'+r.wash+'">'+icon(id)+r.name+'</button>').join('')+
      '</div>'+(memory?'<p class="lens-memory"><b>'+roles[memory.id].name+'带回的情报</b> · '+esc(memory.stamp)+'<br>'+esc(memory.text)+'</p>':'')+'</section>';
  }
  function mapHTML(v){
    const {r,p}=v;
    const base=N.data.campusMap.base;
    const pins=r.scenes.map(({node,title},i)=>{
      const [x,y]=N.systems.map.campus().hotspotOf(node).anchor;
      const chosen=p.scene===i;
      return '<button class="lens-pin" data-scene="'+i+'" style="left:'+x*100/base.width+'%;top:'+y*100/base.height+'%" aria-pressed="'+chosen+'" aria-label="'+title+'" title="'+title+'" '+
        (i===3&&p.done.length<3?'disabled':'')+'>'+(chosen?icon(v.id):p.done.includes(i)?'✓':i+1)+'</button>';
    }).join('');
    return '<div class="lens-map"><img src="'+esc(base.src)+'" alt="NIT 校园支线地图">'+pins+'</div>';
  }
  function render(){
    const s=state(),v=L.inspect(s);
    if(!v)return;
    const {id,r,p,scene,owner,support,echo,odds}=v;
    dialog.style.setProperty('--ink',r.color);
    dialog.style.setProperty('--wash',r.wash);
    const tabs=Object.entries(roles).map(([k,t])=>'<button data-role="'+k+'" aria-pressed="'+(k===id)+'">'+icon(k)+t.name+'</button>').join('');
    const bars=Object.entries(stats).map(([k,label])=>'<div>'+label+'<strong>'+p.stats[k]+'</strong><i><span style="width:'+p.stats[k]+'%"></span></i></div>').join('');
    const finished=p.done.length===4;
    const list=r.scenes.map((e,i)=>{
      const locked=i===3&&p.done.length<3;
      return '<button class="lens-stop" data-scene="'+i+'" aria-pressed="'+(p.scene===i)+'" '+(locked?'disabled':'')+'><b>'+
        (p.done.includes(i)?'✓':'0'+(i+1))+'</b>'+e.title+(locked?' · '+p.done.length+'/3':'')+'</button>';
    }).join('');
    const extra=echo?'<div class="lens-echo">'+(echo.bad?'反噬':'奇遇')+'回声 · '+esc(echo.name)+'　下次冒险 +10%，'+(echo.bad?'隐蔽':'好感')+' +5</div>':'';
    const log=p.history.map(h=>'<p><b>第 '+h.turn+' 次 · '+r.scenes[h.i].title+'</b> '+h.text+'</p>').join('');
    const recent=p.history[0];
    const next=r.scenes.findIndex((_,i)=>!p.done.includes(i));
    const outcome=recent&&recent.i===p.scene?'<section class="lens-outcome" role="status"><b>'+
      (recent.crowned?'获得称号 · '+r.title+'　已登上表白墙':recent.ok?'行动成功':'翻车了 · 可以重试')+'</b><p>'+recent.text+'</p>'+
      (recent.echo?'<p>'+esc(recent.echo)+'</p>':'')+'<small>'+recent.changes.join('　')+'</small>'+
      (recent.ok&&next!==-1?'<button data-scene="'+next+'">下一站 · '+r.scenes[next].title+' →</button>':'')+'</section>':'';
    const place=N.systems.map.getNode(scene.node).name;
    dialog.innerHTML='<header><strong>NIT <span>/</span> 非人视角</strong><small>'+(failed?'自动存档失败，请检查存储空间':'人类时间暂停')+'</small><button data-role="human">切回人类 ↗</button></header>'+
      '<nav aria-label="切换视角">'+tabs+'</nav><div class="lens-grid"><section class="lens-left">'+
      '<div class="lens-mission">'+icon(id)+'<div><small>'+r.name+' · 行动 '+p.turn+' 次</small><h2>'+r.mission+'</h2></div><b>'+(finished?r.title:p.done.length+' / 4')+'</b></div>'+
      (['cat','dog'].includes(id)?'<button class="riot-return" data-body="'+id+'">化身'+r.name+'，回校园地图抢地盘 →</button>':'')+mapHTML(v)+'<div class="lens-tip"><b>专属情报</b> '+esc(L.tip(s))+'</div><div class="lens-bars">'+bars+'</div></section>'+
      '<section class="lens-right"><div class="lens-stops">'+list+'</div>'+
      '<div class="lens-plot"><small>'+esc(place)+' · '+N.data.factions.teams[owner].name+'控制'+(support?' · 友方支援 +12%':'')+'</small>'+
      '<h2>'+scene.title+'</h2><p>'+scene.story+'</p><p class="lens-secret">'+scene.secret+'</p>'+extra+
      '<button data-choice="safe">'+scene.safe.label+'<small>稳妥 · 必成</small></button>'+
      '<button data-choice="bold">'+scene.bold.label+'<small>冒险 · '+odds+'%</small></button></div>'+
      outcome+'<details><summary>行动记录与规则</summary><p>前三处各成功一次即可解锁第四站。完成后，投稿会留在手机表白墙。</p><p>灵活、隐蔽、好感与搞事值提高冒险胜率，系统混乱度会降低胜率。稳妥行动额外降低 6 点混乱度。该视角的行动不会改变人类的课表、余额和据点。</p>'+log+'</details></section></div>';
  }
  function save(){
    const result=N.game.ui.autosave();
    failed=!!result&&(!result.ok||!result.persisted);
  }
  function leave(){
    if(!dialog?.open)return;
    const s=state();
    L.switchTo(s,'human');
    save();
    dialog.close();
    N.game.phoneUI.refresh();
  }
  function build(){
    dialog=document.createElement('dialog');
    dialog.id='lens-dialog';
    dialog.setAttribute('aria-label','NIT 非人视角');
    document.body.append(dialog);
    dialog.addEventListener('cancel',e=>{e.preventDefault();leave();});
    // 重绘选项会移除焦点所在按钮，Esc 可能从 body 冒泡到手机。优先退出当前视角。
    document.addEventListener('keydown',e=>{
      if(dialog.open&&e.key==='Escape'){
        e.preventDefault();e.stopImmediatePropagation();leave();
      }
    },true);
    dialog.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b||b.disabled)return;
      const s=state(),d=b.dataset;
      if(d.body){
        leave();
        N.game.mischiefUI.enter(d.body);
        return;
      }
      if(d.role==='human')return leave();
      if(d.role){if(!L.switchTo(s,d.role))return;}
      else if(d.scene!=null){if(!L.select(s,Number(d.scene)))return;}
      else if(d.choice){if(!L.act(s,d.choice))return;}
      else return;
      save();
      render();
      const focus=d.role?'[data-role="'+d.role+'"]':d.choice?'[data-choice="'+d.choice+'"]':'.lens-stop[data-scene="'+d.scene+'"]';
      dialog.querySelector(focus)?.focus({preventScroll:true});
      if(d.role)dialog.scrollTop=0;
      else{
        const el=dialog.querySelector(d.choice?'.lens-outcome':'.lens-plot');
        el?.scrollIntoView({block:'nearest'});
      }
    });
  }
  function open(id,resume=false){
    const s=state();
    if(!L.available(s)||document.querySelector('#map.is-moving')||dialog?.open)return;
    if(resume){if(L.active(s)==='human')return;}
    else if(!L.switchTo(s,id))return;
    if(!dialog)build();
    if(!N.game.phoneUI.isOpen())N.game.phoneUI.open();
    if(!resume)save();else failed=false;
    render();
    dialog.showModal();
    dialog.scrollTop=0;
  }
  N.game.lensUI={icon,hub,wall,open,leave,resume:()=>open(null,true)};
})(window.NLGG);

