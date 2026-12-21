(function(N){
  'use strict';
  const G=N.game,E=G.engine,S=N.systems,M=S.mischief,map=S.map,art=G.sandboxArt,C=N.data.mischief;
  const $=id=>document.getElementById(id),cv=$('map'),bar=$('riot'),keys=new Set();
  const dist=(p,q)=>Math.hypot(q.x-p.x,q.y-p.y);
  const clamp=(x,max)=>Math.max(0,Math.min(x,max));
  const center=id=>{const [x,y]=map.campus().anchorOf(id);return {x,y}};
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const roles=Object.keys(C.forms);
  let a=null,raf=0,last=0,touch=null;
  const visible=()=>!!a&&!map.isCalibrating()&&!cv.classList.contains('is-moving')&&!$('week-plan').classList.contains('running');
  const paused=()=>!visible()||document.hidden||E.isPaused()||G.phoneUI?.isOpen()||!$('s3-modal').hidden||
    !!document.querySelector('dialog[open]')||a.s!==E.state()||!M.available(a.s);
  function inZone(id){
    if(!a)return false;
    return dist(a.p,center(id))<=33||map.campus().contains(map.campus().hotspotOf(id),a.p.x,a.p.y);
  }
  const atSite=()=>visible()&&a.near===a.s.nodeId&&inZone(a.near);
  const opt=key=>a.menu.options.find(o=>o.key===key);
  const regular=()=>a.menu.options.filter(o=>!['fight','call'].includes(o.key));
  const selected=()=>regular()[a.index]||regular()[0];
  const fieldKeys=['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
  function hint(text,dur=2.1){a.alert={text,until:a.clock+dur}}
  function fx(type,p,life,props={}){
    if(a.fx.length>=128)a.fx.shift();
    a.fx.push({type,x:p.x,y:p.y,life,age:0,...props});
  }
  function say(text,color='#692c81',p=a.p,delay=0){fx('text',p,1.6,{text,color,age:-delay})}
  function burst(p,major=false){
    fx('ring',p,.55,{color:'#ffdf54'});
    for(let i=0;i<(reduced.matches?4:major?30:11);i++){
      const d=40+Math.random()*(major?100:40),r=i*2.4;
      fx('star',p,.55+Math.random()*.4,{vx:d*Math.cos(r),vy:d*Math.sin(r)-42,color:['#fff','#f74162','#ffda49','#963fcd','#4de7bd'][i%5]});
      if(major&&i%3===0)fx('smoke',p,1.1,{vx:d*.62*Math.cos(r),vy:-30-60*Math.random()});
    }
  }
  // 在地图下只放一条操作带，按当前位置和形态切换动作。
  bar.className='arena-pad';
  bar.innerHTML='<button data-form title="切换化身 · R"></button><div class="arena-info"><b></b><small></small></div>'+
    '<div class="arena-controls"><button data-cast></button><button data-next title="切换动作 E" aria-label="切换动作">换招 <kbd>E</kbd></button>'+
    '<button data-call>摇人 <kbd>Q</kbd></button><button data-claim></button></div><button data-bulletin aria-label="通缉与战报"></button>';
  const btn=k=>bar.querySelector('[data-'+k+']');
  const caption=bar.querySelector('.arena-info b'),detail=bar.querySelector('.arena-info small');
  function refresh(){
    a.menu=M.menu(a.s,true);
    if(!a.menu)return;
    const {role,node,x,pack,heat,guard,aid,dispute}=a.menu;
    const o=selected(),fight=opt('fight'),near=atSite(),defending=a.hold?.key==='fight';
    const rally=opt('call'),attack=a.mobs.some(m=>!m.flee&&!m.ally)&&(!near||defending||!!o.left);
    const cool=o=>o.left?' '+o.left+(o.seconds?'s':'格'):'';
    const prefix={brew:'长按炼丹',charm:'画圈结阵',cyber:'三连击',blast:o.label,build:'蓄力打灰',door:'挠门',bump:'撞骑手'};
    const text=attack?({human:'扔符击退',cat:'挥爪',dog:'冲撞'})[role]:(prefix[o.key]||o.label)+cool(o);
    const hintText=a.draw?'拖线画圈 · Esc 取消':defending?'按住不放 · 空格击退对手':!near?'点按寻路 · 拖动或 WASD 跑动':
      '混乱 '+x.chaos+' · 耐久 '+x.hp+' · 小弟 '+pack;
    const sig=[role,near,attack,text,hintText,heat,guard,aid,dispute,node.id,cool(fight),cool(rally),a.index].join('|');
    if(a.sig===sig)return;
    a.sig=sig;
    bar.dataset.node=near?node.id:'';
    bar.dataset.avatar=role;bar.dataset.hot=heat>=55;
    bar.querySelector('.arena-controls').hidden=!near&&!attack;
    btn('form').innerHTML=role==='human'?'<span>✦</span>':G.lensUI.icon(role);
    btn('form').setAttribute('aria-label',C.forms[role]+'，切换化身');
    caption.textContent=near?node.name+(x.mark?' · '+C.marks[x.mark]:''):C.forms[role]+' · 跑到建筑旁';
    detail.textContent=hintText;
    btn('cast').dataset.skill=attack?'strike':o.key;
    btn('cast').innerHTML=text+' <kbd>空格</kbd>';
    btn('cast').disabled=!attack&&!!o.left;
    btn('next').hidden=!near||defending;
    btn('claim').hidden=btn('call').hidden=!near;
    btn('claim').disabled=dispute||!!fight.left;
    btn('claim').innerHTML=(dispute?'挑拨中':guard?'长按守点':'长按占点')+cool(fight)+' <kbd>F</kbd>';
    btn('call').innerHTML=(aid?'已支援':'摇人'+cool(rally))+' <kbd>Q</kbd>';
    btn('call').disabled=!!aid||!!rally.left;
    btn('bulletin').textContent='通缉 '+heat+' ›';
  }
  function resetInput(){
    keys.clear();touch=null;
    if(!a)return;
    if(a.hold?.key==='fight')a.mobs=a.mobs.filter(m=>!m.rival);
    a.hold=a.dest=null;a.draw=false;a.stroke=[];a.combo=0;a.p.moving=false;
  }
  function sync(s){
    if(!M.available(s)){
      if(a){resetInput();a=null;cancelAnimationFrame(raf);raf=0;map.render()}
      bar.hidden=true;art.show(false);return;
    }
    const role=M.form(s);
    if(!a||s!==a.s){
      resetInput();
      a={s,p:{...center(s.nodeId),dir:1},node:s.nodeId,near:s.nodeId,role,index:0,slot:s.timeIndex,
        mobs:[],fx:[],clock:0,stroke:[],lastHit:-10,nextStrike:0,trail:0,combo:0};
      hint('点地跑动 · 靠近放招 · 长按占点',3.8);
      map.render();
    }
    if(a.slot!==s.timeIndex){a.mobs=[];a.fx=[];a.alert=null}
    if(a.node!==s.nodeId||a.slot!==s.timeIndex){
      resetInput();a.node=s.nodeId;a.near=s.nodeId;a.slot=s.timeIndex;
      a.p={...center(s.nodeId),dir:a.p.dir};a.index=0;
    }
    if(a.role!==role){
      resetInput();a.role=role;a.index=0;burst(a.p);
      hint(C.forms[role]+'上场 · 换招可切换技能');
    }
    a.anchor=center(a.node);a.sig=null;
    if(!bar.closest('.canvas-wrap'))cv.parentElement.append(bar);
    bar.hidden=map.isCalibrating();art.show(visible());
    refresh();
    if(!raf){last=performance.now();raf=requestAnimationFrame(frame)}
  }
  function focus(attack=false){
    if(!a)return;
    cv.parentElement.scrollIntoView({block:'center',behavior:'instant'});
    if(attack)hint('走到建筑旁，按住 F 或长按占点，空格反击');
  }
  function commit(){
    if(paused())return;
    const point=a.p,c=map.campus(),hit=c.hitTest(point.x,point.y);
    let id=map.getNode(hit?.nodeId)?.id,range=id?1:33;
    for(const n of map.getNodes()){
      const d=dist(center(n.id),point);
      if(d<range){range=d;id=n.id}
    }
    a.near=null;
    if(id&&id!==a.s.nodeId){
      const plan=S.move.preview(a.s,id);
      if(!plan?.ok)hint(plan?.error||'到不了这里，试试改成步行');
      else{
        G.ui.arriveOnFoot(id);
        if(!a)return;
        a.p=point;
        if(id===a.s.nodeId)hint(map.getNode(id).name+' · 通勤 '+plan.cost+' 分钟',1.3);
      }
    }
    if(id===a.s.nodeId)a.near=id;
    refresh();
  }
  function run(dt){
    const p=a.p,has=code=>+keys.has(code);
    let dx=has('KeyD')+has('ArrowRight')-has('KeyA')-has('ArrowLeft');
    let dy=has('KeyS')+has('ArrowDown')-has('KeyW')-has('ArrowUp');
    const manual=dx||dy,was=p.moving;
    if(manual)a.dest=null;
    else if(a.dest){dx=a.dest.x-p.x;dy=a.dest.y-p.y}
    const len=Math.hypot(dx,dy),step=dt*480/Math.sqrt(map.viewport().z);
    p.moving=!!len;
    if(len){
      const d=manual?step:Math.min(step,len);
      p.x=clamp(p.x+dx*d/len,2048);p.y=clamp(p.y+dy*d/len,1346);
      if(dx)p.dir=Math.sign(dx);
      p.facing=Math.atan2(dy,dx);
      if(a.clock>=a.trail){fx('trail',p,.28,{color:['#942ae2','#f25181','#ca6d19'][roles.indexOf(a.role)]});a.trail=a.clock+.04}
      if(a.near&&!inZone(a.near)){
        a.near=null;a.hold=null;a.draw=false;a.combo=0;refresh();
      }
      if(!manual&&len<=step){a.dest=null;p.moving=false}
      map.followPoint(p);
    }
    if(!p.moving&&!touch&&(was||len||a.dest)){a.dest=null;commit()}
  }
  const colors={保安:'#415a91',阿姨:'#ea5565',宿管:'#8730ad',骑手团:'#fed345',校车帮:'#2f96b4',辅导员:'#57c2a1',单车帮:'#57c2a1'};
  function spawn(name,offset,radius,flags={}){
    const p=a.p;
    let x=p.x+radius*Math.cos(offset),y=p.y+radius*Math.sin(offset);
    if(x<0||x>2048)x=2*p.x-x;
    if(y<0||y>1346)y=2*p.y-y;
    const role=name.includes('猫')?'cat':name.includes('狗')?'dog':'human';
    a.mobs.push({x,y,role,name,color:colors[name]||'#008c93',life:6,stun:0,moving:true,phase:offset,dir:1,...flags});
    if(a.mobs.length>26)a.mobs.shift();
  }
  function bang(r){
    const p=a.anchor;
    const major=r.key==='blast',battle=r.key==='fight';
    burst(p,major||battle);
    if(major||battle){
      art.shake();fx('shake',p,.48);
      for(let j=0;j<6;j++)spawn('同学',j*1.05,24,{flee:true,life:1.7});
      const type=a.menu.type;
      if(major){
        const chaser={dorm:'宿管',canteen:'阿姨',field:'狗派',admin:'辅导员',teach:'保安'}[type]||'保安';
        spawn(chaser,.55,250);spawn('保安',3.8,355);
        if(type==='admin')for(let j=0;j<3;j++)say(['08:喵','周八 #?!','课表 404'][j],'#1d5467',{x:p.x+100*(j-1),y:p.y+120},j*.3);
      }
      if(battle)spawn(a.role==='dog'?'猫猫教':'狗派',-1.2,230);
    }
    if(r.chase)spawn(M.heat(a.s)>=85?'保安':'辅导员',2.1,260);
    if(['charm','build','brew'].includes(r.key))fx('seal',p,1.4);
    if(r.key==='cyber'){
      spawn('电子小弟',1.2,96,{ally:true,life:8});
      say('召唤成功！','#086861',p,.7);
    }
    if(r.key==='call'||r.key==='howl'){
      spawn(a.menu.aid?C.allies[a.menu.aid][0]:'狗派',1,87,{ally:true,life:8});
      spawn(a.role==='dog'?'狗派':'猫猫教',2,87,{ally:true,life:8});
    }
    if(r.key==='bump'||r.key==='raid'||r.key==='steal'){
      spawn('骑手团',.4,145,{stun:r.key==='bump'?1:0});
    }
    if(r.key==='block'||r.key==='bite')spawn('校车帮',2.4,175);
    if(['door','scratch','bite','bump','block'].includes(r.key))strike();
    say(r.title,r.success?'#56277e':'#ab2642',p);
    hint(r.chase||r.chat||r.text.slice(0,28),2.8);
    if(major||battle&&r.success)S.audio?.playSFX(major?'seal_pop':'flag_paint');
    else if(!['door','scratch','bite','bump','block'].includes(r.key))N.audioUI?.feedback(r.success?'ok':'err');
  }
  function save(){
    G.ui.refresh();
    const r=G.ui.autosave();
    if(r&&!r.persisted)hint('自动保存失败，请检查浏览器存储');
  }
  function perform(key,won){
    if(paused()||!atSite())return;
    const friend={canteen:'aunt',gate:'bus',link:'bus'}[a.menu.type]||(['gate','link'].includes(a.menu.node.type)?'bus':'rider');
    const r=E.mischief(a.near,key,friend,{inRange:true,won});
    if(!r){refresh();return}
    a.hold=null;a.combo=0;a.stroke=[];a.draw=false;
    save();bang(r);
  }
  function strike(){
    if(a.clock<a.nextStrike)return;
    a.nextStrike=a.clock+.42;
    const p=a.p;
    fx('ring',p,.34,{color:'#ffed7a'});
    if(a.role==='human')fx('tag',p,.28);
    for(const m of a.mobs){
      if(m.ally||m.flee||dist(p,m)>145)continue;
      const d=dist(p,m)||1;
      m.x+=(m.x-p.x)/d*92;m.y+=(m.y-p.y)/d*92;m.stun=1;
      say(a.role==='cat'?'挠！':a.role==='dog'?'撞！':'定！','#9e274e',m);
    }
    S.audio?.playSFX('paw_swipe');
  }
  function chase(dt){
    let tagged=false;
    const h=a.hold,contest=h?.key==='fight';
    for(const m of a.mobs){
      m.life-=dt;m.stun-=dt;
      if(m.stun>0){m.moving=false;continue}
      if(m.flee){m.x+=Math.cos(m.phase)*178*dt;m.y+=Math.sin(m.phase)*178*dt;continue}
      const goal=m.ally?{x:a.p.x+Math.cos(m.phase*3)*54,y:a.p.y+Math.sin(m.phase*3)*54}:a.p;
      const d=dist(m,goal)||.01;
      const speed=m.ally?478:m.rival?178:143+M.heat(a.s)*.85;
      m.dir=Math.sign(goal.x-m.x)||m.dir;m.moving=d>3;
      const f=Math.min(1,speed*dt/d);
      m.x+=(goal.x-m.x)*f;m.y+=(goal.y-m.y)*f;
      if(m.ally||d>37)continue;
      if(contest&&(a.menu.aid||a.mobs.some(t=>t.ally&&dist(t,m)<96))){
        say('小弟拦住了！','#12665b',m);m.life=0;continue;
      }
      if(a.clock-a.lastHit<.68)continue;
      a.lastHit=a.clock;m.life=0;
      if(contest){h.hits++;h.progress=Math.max(0,h.progress-.2);say('被抢涂！空格反击','#ae294b')}
      else{
        tagged=true;
        const msg=M.caught(a.s,m.name);
        hint(msg,2.5);say('被逮到了','#b42d4a');
        a.mobs.forEach(other=>{if(!other.ally&&!other.flee)other.life=0});
        N.audioUI?.feedback('err');break;
      }
    }
    a.mobs=a.mobs.filter(m=>m.life>0);
    if(tagged)save();
  }
  function startHold(key,source){
    if(!atSite()||a.hold||opt(key)?.left||a.draw)return;
    if(key==='fight'){
      if(a.menu.dispute){hint('此地挑拨中，周末结算');return}
      a.mobs=a.mobs.filter(m=>!m.rival);
      const party=a.role==='dog'?'猫猫教':'狗派';
      spawn(party,.25,192,{rival:true});spawn(['gate','link'].includes(a.menu.node.type)?'校车帮':'骑手团',3.5,333,{rival:true});
      hint('持续涂印！按空格或点反击，Q 摇人',2.5);
    }else hint('按住，蓄满后自动释放');
    a.hold={key,source,progress:0,hits:0};refresh();
  }
  function release(source){
    if(a?.hold?.source!==source)return;
    if(a.hold.key==='fight')a.mobs=a.mobs.filter(m=>!m.rival);
    a.hold=null;hint('蓄力中断，按住直到圆环填满',1.2);refresh();
  }
  function charge(dt){
    const h=a.hold;
    if(!h)return;
    if(!atSite())return release(h.source);
    const battle=h.key==='fight';
    h.progress+=dt/(battle?1.95:1.08);
    if(h.hits>=2||h.progress>=1){
      a.hold=null;
      if(battle)a.mobs=a.mobs.filter(m=>!m.rival);
      perform(h.key,h.hits<2);
    }
  }
  function cast(source){
    if(paused())return;
    refresh();
    if(btn('cast').dataset.skill==='strike'){strike();return}
    if(!atSite()||a.hold)return;
    const o=selected();
    if(o.left){hint('冷却中，可按 E 换招');return}
    if(o.key==='brew'||o.key==='build')return startHold(o.key,source);
    if(o.key==='charm'){
      a.draw=!a.draw;a.stroke=[];
      hint(a.draw?'在地图拖线画个圈，首尾要接近':'已取消画阵');refresh();return;
    }
    if(o.key==='cyber'){
      if(a.clock>a.comboEnd)a.combo=0;
      a.comboEnd=a.clock+1.45;
      if(++a.combo<3){say('加载 '+a.combo+' / 3');hint('快速连按三次');return}
    }
    if(o.key==='blast')fx('tag',a.p,.32);
    perform(o.key);
  }
  function call(){
    if(!atSite()||a.menu.aid||opt('call').left)return;
    const hold=a.hold;
    perform('call');a.hold=hold;refresh();
  }
  function change(){
    if(!atSite()||a.hold)return;
    a.index=(a.index+1)%regular().length;a.combo=0;a.draw=false;a.stroke=[];
    const key=selected().key;
    hint(({charm:'点击画圈结阵，再在地图拖出一个圈',cyber:'赛博召唤 · 快速连按三次',brew:'按住空格炼丹',build:'按住蓄力打灰'})[key]||selected().label);
    refresh();
  }
  function form(){
    if(!paused())G.mischiefUI.enter(roles[(roles.indexOf(a.role)+1)%roles.length]);
  }
  function finishStroke(){
    const pts=a.stroke;
    let length=0,area=0;
    for(let i=0;i<pts.length;i++){
      const p=pts[i],q=pts[(i+1)%pts.length];
      length+=dist(p,q);area+=p.x*q.y-p.y*q.x;
    }
    const scale=cv.clientWidth*map.viewport().z/2048;
    a.stroke=[];
    if(pts.length<5||length*scale<76||dist(pts[0],pts.at(-1))>length*.24||Math.abs(area)<length*length*.054){
      hint('符没合拢，再画大一点，或按 E 换招');return;
    }
    perform('charm');
  }
  function pointer(type,e){
    if(type==='cancel'){touch=null;if(a){a.stroke=[];a.dest=null;release('map')}return}
    if(paused()||e.shiftKey&&type==='start')return false;
    const p=map.toWorld(e.clientX,e.clientY);
    if(type==='start'){
      if(a.hold?.key==='fight'){strike();return true}
      const onPlayer=dist(p,a.p)*cv.clientWidth*map.viewport().z/2048<15;
      touch={p,onPlayer,start:a.clock,moved:false,drawing:a.draw};
      if(a.draw)a.stroke=[p];
      return true;
    }
    if(!touch)return;
    if(touch.drawing){
      if(type==='move')a.stroke.push(p);
      else{touch=null;finishStroke()}
      return;
    }
    if(dist(touch.p,p)*cv.clientWidth*map.viewport().z/2048>5)touch.moved=true;
    if(touch.moved&&!a.hold&&!touch.charging)a.dest=p;
    if(type!=='end')return;
    const t=touch;touch=null;
    if(t.charging){release('map');return}
    if(t.moved){a.dest=p;return}
    const target=map.hitTest(e.clientX,e.clientY);
    if(a.mobs.some(m=>!m.ally&&!m.flee&&dist(p,m)*cv.clientWidth*map.viewport().z/2048<14&&dist(m,a.p)<145)){
      strike();return;
    }
    if((t.onPlayer&&(!target||target===a.near))||(target&&target===a.near&&atSite())){
      cast('map');release('map');return;
    }
    a.dest=target?center(target):p;
  }
  function frame(now){
    if(!a)return;
    raf=requestAnimationFrame(frame);
    const dt=Math.min(.085,(now-last)/1000);
    // 无移动和特效时只需低频刷新待机尾巴、提示与冷却。
    const idle=!keys.size&&!touch&&!a.dest&&!a.hold&&!a.p.moving&&!a.mobs.length&&!a.fx.length;
    if(dt<(idle ? .05 : .014))return;
    last=now;
    art.show(visible());
    if(paused()){
      if(a.hold||a.dest||touch||keys.size||a.draw||a.combo){resetInput();refresh()}
      return;
    }
    a.clock+=dt;
    if(touch?.onPlayer&&!touch.drawing&&!touch.moved&&!touch.charging&&a.clock-touch.start>.26&&atSite()){
      touch.charging=true;startHold('fight','map');
    }
    run(dt);if(!a)return;
    chase(dt);charge(dt);
    a.fx=a.fx.filter(f=>(f.age+=dt)<f.life);
    if(a.clock>(a.nextUpdate||0)){refresh();a.nextUpdate=a.clock+.18}
    art.draw(a);
  }
  function command(key,source){
    if(paused())return;
    if(key==='cast')cast(source);
    if(key==='claim')startHold('fight',source);
    if(key==='next')change();
    if(key==='call')call();
    if(key==='form')form();
    if(key==='bulletin')G.mischiefUI.bulletin();
  }
  for(const key of ['cast','claim','next','call','form','bulletin']){
    const b=btn(key);
    b.addEventListener('pointerdown',e=>{
      if(e.button!==0||b.disabled||paused())return;
      e.preventDefault();b.setPointerCapture(e.pointerId);
      command(key,e.pointerId);
    });
    for(const t of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(t,e=>release(e.pointerId));
    b.addEventListener('click',e=>{if(!e.detail){command(key,'keyboard');release('keyboard')}});
    b.oncontextmenu=e=>e.preventDefault();
  }
  const shortcuts={Space:'cast',KeyF:'claim',KeyE:'next',KeyQ:'call',KeyR:'form'};
  document.addEventListener('keydown',e=>{
    if(paused()||e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,select,textarea,[contenteditable=true]'))return;
    if(e.code==='Escape'){resetInput();refresh();return}
    if(!fieldKeys.includes(e.code)&&!shortcuts[e.code])return;
    if(e.code==='Space'&&e.target.closest('button:focus-visible')&&!bar.contains(e.target))return;
    e.preventDefault();
    if(e.repeat)return;
    if(fieldKeys.includes(e.code)){keys.add(e.code);a.draw=false;a.stroke=[]}
    else command(shortcuts[e.code],e.code);
  });
  window.addEventListener('keyup',e=>{keys.delete(e.code);release(e.code)});
  window.addEventListener('blur',resetInput);
  document.addEventListener('visibilitychange',resetInput);
  G.sandbox={sync,focus,pointer,visible,atSite,position:()=>a?.p,calibration(on){
    if(!a)return;
    resetInput();bar.hidden=on;art.show(!on);
  }};
})(window.NLGG);

