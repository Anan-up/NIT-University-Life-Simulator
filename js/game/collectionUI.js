(function(N){
  'use strict';
  const cfg=N.data.collection, system=N.systems.collection, engine=N.game.engine;
  const esc=v=>N.util.displayText(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const titles={achievements:'成就',events:'事件',endings:'结局'};
  const date=m=>m.at?new Date(m.at).toLocaleString('zh-CN',{hour12:false}):'旧档收录';
  const when=m=>esc(system.label(m))+(m.at?' · '+esc(date(m)):'');
  const dialog=document.createElement('dialog');
  dialog.id='collection';dialog.setAttribute('aria-labelledby','book-heading');
  const toast=document.createElement('div');
  toast.id='collection-toast';toast.hidden=true;toast.setAttribute('role','status');
  document.body.append(dialog,toast);
  let tab,local,filter,group,showing=false;
  const queue=[];
  function announce(a,s){
    queue.push({a,s});
    if(!showing)next();
  }
  function next(){
    showing=false;toast.hidden=true;
    while(queue.length&&queue[0].s!==engine.state())queue.shift();
    if(!queue.length)return;
    const {a}=queue.shift();
    toast.innerHTML='<i>'+esc(a.icon)+'</i><span>'+esc(a.notice||(a.category==='挑战'?'挑战成功':'成就解锁'))+'<b>'+esc(a.name)+'</b></span>';
    showing=true;toast.hidden=false;
    N.game.campusUI?.pulse(toast.querySelector('i'));
    setTimeout(next,2400);
  }
  function badges(a,item){
    const hidden=!item&&a.hidden;
    let result='';
    if(!item && a.category==='挑战'){
      const id=a.id.slice('challenge_'.length), current=engine.state().challenge;
      const prior=!local && Object.values(system.archive().endings)
        .find(e=>e.challenges?.[id+'_failed'])?.challenges[id+'_failed'];
      const attempt=current?.id===id?current:prior;
      if(attempt)result=attempt.status==='failed'?'挑战失败 · '+attempt.reason:'本局进行中';
    }
    return '<article class="bk-item '+(item?'earned':'locked')+'"><i class="bk-medal">'+(hidden?'?':esc(a.icon))+
      '</i><div><small>'+esc(a.category)+' · '+(item?'已解锁':hidden?'隐藏':'未解锁')+'</small><h3>'+
      (hidden?'隐藏成就':esc(a.name))+'</h3><p>'+(hidden?'继续探索校园生活。':esc(a.description))+'</p>'+
      (item?'<time>'+when(item)+'</time>':result?'<time>'+esc(result)+'</time>':'')+'</div></article>';
  }
  function story(e,item){
    const no=String(cfg.events.indexOf(e)+1).padStart(2,'0');
    if(!item)return '<article class="bk-item locked"><i>'+no+'</i><div><small>未触发</small><h3>未收录的故事</h3><p>'+esc(e.hint)+'</p></div></article>';
    const first=local?item.first:item;
    return '<details class="bk-item earned"><summary><i>'+no+'</i><div><small>已触发'+
      (local?' '+item.count+' 次':'')+' · 展开回看</small><h3>'+esc(e.name)+'</h3><time>首次 '+when(first)+
      '</time></div></summary><p>'+esc(e.description)+'</p></details>';
  }
  function outcome(e,item){
    if(!item)return '<article class="bk-item locked"><i>终</i><div><small>未达成</small><h3>'+esc(e.name)+'</h3></div></article>';
    const first=local?item:item.first, best=local?item:item.best, attrs=local?item.attrs:item.highs;
    const challenges=local?(item.challenge?[{...item.challenge,seed:item.seed}]:[]):Object.values(item.challenges||{});
    const records=challenges.map(q=>'<p><b>'+esc(q.name)+' · '+(q.status==='passed'?'挑战成功':'挑战失败')+'</b><br>'+
      esc(q.reason||q.badge)+' · 种子 '+esc(q.seed)+'</p>').join('');
    return '<details class="bk-item earned"><summary><i>终</i><div><small>已达成 · 展开档案</small><h3>'+esc(e.name)+
      '</h3><time>首次完成 '+esc(date(first))+'</time></div></summary><p>'+esc(e.description)+'</p>'+
      '<p><b>'+(local?'本局':'最高绩点局')+' · '+esc(best.attrs.gpa)+'</b><br>'+esc(date(best))+' · 种子 '+esc(best.seed)+
      '<br>'+esc(best.college+' · '+best.major+' · '+best.plan)+'<br>'+esc(best.dorms.join(' → '))+'</p>'+
      records+'<p><b>'+(local?'毕业属性':'各属性历史最高值')+'</b></p><dl>'+N.ATTR_KEYS.map(k=>'<div><dt>'+esc(N.ATTR_LABELS[k])+
      '</dt><dd>'+esc(attrs[k])+'</dd></div>').join('')+'</dl></details>';
  }
  const category=(t,x)=>t==='events'?(['专业故事','大一','大二','大三','大四'][x.grade]):x.category;
  function hall(a){
    const h=N.systems.share.overview(a);
    const rows=h.rows.map(row=>'<button data-jump="'+row.id+'"><span>'+row.label+
      ' <b>'+row.done+' / '+row.total+'</b></span><i><em style="width:'+100*row.done/row.total+
      '%"></em></i></button>').join('');
    const recent=h.recent.map(x=>'<li><small>'+esc(x.kind.replace('普通',''))+'</small>'+
      '<b>'+esc(x.name)+'</b><time>'+esc(new Date(x.at).toLocaleDateString('zh-CN'))+'</time></li>').join('');
    const rare=h.rare.map(x=>'<li><i>'+esc(x.icon)+'</i><div><b>'+esc(x.name)+'</b><p>'+esc(x.description)+'</p></div></li>').join('');
    return '<div class="hall"><div class="hall-main"><div class="hall-total"><div class="hall-ring" style="--progress:'+h.percent+
      '%"><strong>'+h.percent+'%</strong><small>总收集率</small></div><b>'+h.count+' / '+h.total+
      ' 项</b></div><div class="hall-rows">'+rows+'</div></div>'+
      '<div class="hall-tools"><small>挑战徽章单独计数，去向经历仅供回顾。</small>'+
      '<button id="overview-card">生成图鉴总览卡</button></div>'+
      '<div class="bk-grid"><section><h3>最近解锁</h3>'+
      (recent?'<ul>'+recent+'</ul>':'<p>'+(h.count?'旧档未记录解锁日期。':'探索校园后，这里会留下首次解锁的记录。')+'</p>')+
      '</section><section><h3>稀有成就 <small>'+h.rare.length+' / '+h.rareTotal+'</small></h3>'+
      (rare?'<ul>'+rare+'</ul>':'<p>还没有收集到稀有徽章。</p>')+
      '<p>按达成难度预设，未统计玩家解锁率。</p></section></div></div>';
  }
  function render(){
    const a=local?engine.state().collection:system.archive(), items=cfg[tab]||[];
    const count=t=>cfg[t].filter(x=>a[t][x.id]).length;
    const list=items.filter(x=>(group==='普通成就'?x.category!=='挑战':!group||category(tab,x)===group)&&
      (!filter||!!a[tab][x.id]===(filter==='yes')));
    list.sort((x,y)=>Number(!!a[tab][y.id])-Number(!!a[tab][x.id]));
    const groups=tab==='endings'?[]:[...new Set(items.map(x=>category(tab,x)))];
    if(tab==='achievements')groups.unshift('普通成就');
    const select=(id,label,opts,val)=>'<select id="'+id+'" aria-label="'+label+'">'+opts.map(([v,l])=>
      '<option value="'+esc(v)+'" '+(v===val?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select>';
    const plans=tab==='endings'?'<div class="bk-plans"><b>去向经历</b>'+cfg.plans.map(p=>
      '<span class="'+(a.plans[p.id]?'done':'')+'">'+(a.plans[p.id]?'✓ ':'○ ')+esc(p.name)+'</span>').join('')+'</div>':'';
    dialog.innerHTML='<div class="bk-head"><div><small>NIT 四年　/　校园收藏册</small><h2 id="book-heading">成就与图鉴</h2></div>'+
      '<div class="bk-scope"><button data-scope="all" aria-pressed="'+!local+'">全部存档</button>'+
      '<button data-scope="run" aria-pressed="'+local+'">本局</button></div>'+
      '<button id="book-close" aria-label="关闭图鉴" autofocus>×</button></div>'+
      '<div class="bk-tabs"><button data-book="hall" aria-pressed="'+(tab==='hall')+'">大厅</button>'+
      Object.entries(titles).map(([t,title])=>'<button data-book="'+t+'" aria-pressed="'+(tab===t)+'">'+
      title+' <span>'+count(t)+' / '+cfg[t].length+'</span></button>').join('')+'</div>'+
      (tab==='hall'?'':'<div class="bk-filters">'+(groups.length?select('book-group','分类',[['','全部分类'],...groups.map(x=>[x,x])],group):'')+
      select('book-filter','收集状态',[['','全部状态'],['yes','已收集'],['no','未收集']],filter)+
      '<small>'+list.length+' 项</small></div>')+
      (!system.persisted()?'<div class="bk-warn">当前仅在本页面保留跨档记录。</div>':'')+
      '<section class="bk-scroll" tabindex="0">'+(tab==='hall'?hall(a):plans+'<div class="bk-grid">'+
      (list.map(x=>({achievements:badges,events:story,endings:outcome}[tab])(x,a[tab][x.id])).join('')||
        '<p class="bk-empty">这个分类下暂无记录。</p>')+'</div>')+'</section>';
  }
  function open(start){
    if(!engine.state()?.collection||dialog.open||document.querySelector('#map.is-moving'))return;
    if(N.game.phoneUI.isOpen())N.game.phoneUI.close();
    tab=start==='hall'?'hall':'achievements';local=false;filter=group='';
    render();dialog.showModal();engine.pause('collection');
  }
  dialog.onclick=e=>{
    const b=e.target.closest('button');
    if(e.target===dialog){
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
    }
    if(!b)return;
    if(b.id==='book-close')return dialog.close();
    if(b.id==='overview-card')return N.game.shareUI.overview(
      N.systems.share.overview(local?engine.state().collection:system.archive()),local?'本局':'全部存档');
    if(b.dataset.jump){
      const id=b.dataset.jump;
      tab=id==='challenges'?'achievements':id;
      group=id==='challenges'?'挑战':id==='achievements'?'普通成就':'';
      filter='';
    }
    if(b.dataset.scope)local=b.dataset.scope==='run';
    if(b.dataset.book){tab=b.dataset.book;filter=group='';}
    render();
    dialog.querySelector(b.dataset.scope?'[data-scope="'+b.dataset.scope+'"]':'[data-book="'+tab+'"]').focus();
  };
  dialog.onchange=e=>{
    if(e.target.id==='book-group')group=e.target.value;
    else filter=e.target.value;
    render();dialog.querySelector('#'+e.target.id).focus();
  };
  dialog.onclose=()=>{engine.resume('collection');dialog.innerHTML='';};
  document.getElementById('open-collection').onclick=open;
  N.game.collectionUI={announce,open};
})(window.NLGG);
