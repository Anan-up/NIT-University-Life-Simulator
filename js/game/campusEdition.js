/* Only presentation preferences live here. No writes to a character, RNG or save. */
if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const $ = q => document.querySelector(q);
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const get = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const set = (key,val) => { try { localStorage.setItem(key,val); } catch {} };
  const less = $('#less-motion');
  function applyMotion() {
    root.classList.toggle('minimal-motion',motion.matches || get('nit_motion')==='reduce');
    if (less) {
      less.checked = root.classList.contains('minimal-motion');
      less.disabled = motion.matches;
      less.parentElement.title = motion.matches ? '已跟随系统减少动态效果' : '';
    }
  }
  less?.addEventListener('change',()=>{set('nit_motion',less.checked?'reduce':'auto');applyMotion();});
  motion.addEventListener?.('change',applyMotion);
  applyMotion();
  const animate = (el,frames,duration=340,delay=0) => {
    if (!el?.animate || root.classList.contains('minimal-motion') || document.hidden) return;
    el.animate(frames,{duration,delay,easing:'cubic-bezier(.22,.75,.25,1)',fill:'backwards'});
  };
  const play = !!$('#orientation'), enroll = !!$('#btn-assign');
  const arcade = !!$('.arcade-page'), turf = !!$('#kitty');
  const invite = $('#orientation');
  const guideKey = 'nit_orientation_v1';
  if (play) {
    const mobile = matchMedia('(max-width:960px)');
    const shortScreen = matchMedia('(min-width:1200px) and (max-height:790px)');
    function placeInvite(){
      if(mobile.matches) $('.s3-main').prepend(invite);
      else if(shortScreen.matches) $('.s3-side').append(invite);
      else $('#week-plan').before(invite);
    }
    placeInvite();
    mobile.addEventListener?.('change',placeInvite);
    shortScreen.addEventListener?.('change',placeInvite);
    invite.hidden = !!get(guideKey) || new URLSearchParams(location.search).has('calibrate');
    $('#tour-skip').onclick = () => {invite.hidden=true;set(guideKey,'skip');};
    const bars = $('#s3-attrs-main');
    let prev=[], node='', slot='', log='';
    // The renderer replaces rows. Compare final values once per render batch.
    const update = () => {
      const now=$('#player-node').textContent, time=$('#s3-slot').textContent;
      const latest=$('#s3-log').firstElementChild;
      if(node && now!==node) {
        animate($('.map-readout'),[{background:'#ffe18a'},{background:'transparent'}],620);
        animate($('#s3-npcs'),[{opacity:.45,translate:'0 6px'},{opacity:1,translate:'0 0'}]);
      }
      if(slot && slot!==time) animate($('#s3-clock'),[{scale:1},{scale:1.12,color:'#ffdc76'},{scale:1}],430);
      if(log && latest && latest.textContent!==log) animate(latest,[{opacity:.4,translate:'8px 0'},{opacity:1,translate:'0 0'}]);
      node=now;slot=time;log=latest?.textContent;
      prev=Array.from(bars.querySelectorAll('.s3-attr'),(row,i)=>{
        const fill=row.querySelector('i'), value=row.querySelector('.s3-attr-val');
        const next={width:fill.style.width,text:value.textContent},last=prev[i];
        if(last?.width!==next.width) animate(fill,[{width:last?.width||'0%'},{width:next.width}],460,last?0:35*i);
        if(last && last.text!==next.text) animate(value,[{scale:1.2,color:'#aa5606'},{scale:1}],450);
        return next;
      });
    };
    new MutationObserver(update).observe(bars,{childList:true});
    update();
    const tools=$('.map-controls .map-tools');
    if(tools){
      const more=document.createElement('button');
      more.type='button';more.className='map-extras';more.textContent='更多';
      more.setAttribute('aria-expanded','false');
      more.onclick=()=>{
        const on=tools.classList.toggle('show-extra');
        more.setAttribute('aria-expanded',String(on));more.textContent=on?'收起':'更多';
      };
      tools.querySelector('[data-map-action=bounds]').before(more);
    }
    const nav=$('#phone-nav');
    new MutationObserver(()=>{
      const screen=$('.phone-screen:not([hidden])');
      if(!$('#phone-panel').hidden)animate(screen,[{opacity:.65,translate:'0 5px'},{opacity:1,translate:'0 0'}],200);
    }).observe(nav,{attributes:true,subtree:true,attributeFilter:['aria-current']});
  }
  if (enroll) {
    $('#btn-assign').addEventListener('click',()=>{
      if($('#result-body').hidden)return;
      $('#result-card').scrollIntoView({block:'nearest',behavior:root.classList.contains('minimal-motion')?'instant':'smooth'});
      animate($('#result-body'),[{opacity:.25,translate:'0 10px'},{opacity:1,translate:'0 0'}]);
    });
  }
  if(arcade){
    // Purely cosmetic. Avoid drawing random numbers from the round's seed.
    const end=$('#end');
    const burst=document.createElement('div');
    burst.className='win-ribbons';
    burst.setAttribute('aria-hidden','true');
    document.body.append(burst);
    new MutationObserver(()=>{
      burst.replaceChildren();
      if(document.body.dataset.stage!=='end'||!end.classList.contains('victory')||
         root.classList.contains('minimal-motion')||document.hidden)return;
      const count=innerWidth<600?16:32;
      for(let i=0;i<count;i++){
        const bit=document.createElement('i'),side=i%2?1:-1;
        bit.style.background=['#ffdc58','#67ffd7','#ff8c8f','#fff','#c4a3ff'][i%5];
        bit.style.left=(side<0?98:2)+'%';
        burst.append(bit);
        const x=side*(8+i*13%55), y=37+i*7%36;
        const fx=bit.animate([
          {transform:'translate(0,0) rotate(0deg)',opacity:1},
          {transform:'translate('+x*.64+'vw,-'+y+'vh) rotate(350deg)',opacity:1,offset:.45},
          {transform:'translate('+x+'vw,20vh) rotate(710deg)',opacity:0}
        ],{duration:1100+59*(i%9),delay:(i%8)*37,fill:'both'});
        fx.onfinish=()=>bit.remove();
      }
    }).observe(document.body,{attributes:true,attributeFilter:['data-stage']});
  }
  if(!play&&!enroll&&!arcade)return;
  const steps = play ? [
    ['.s3-time-main','先看今天的安排','上午、下午、晚上各有一个行动时段。天气会影响通勤，赶早八前先看一眼。'],
    ['#course-strip','第一节课怎么去','有课时点「前往上课」，会自动去教学楼并上课。点「课表」可以提前看下一节。'],
    ['#map','在地图上找路','点建筑出发，拖动或缩放地图找宿舍。也能在图下选目的地预览路线。通勤会花时间，但不单独占一格。'],
    ['#s3-acts','到了就能行动','点活动名称看消耗，再点右侧按钮执行。有课时去做别的事会缺课。想换个玩法，展开「更多」。'],
    ['#week-plan','把空档交给周计划','选一个倾向再执行，系统优先上课。遇到事件会停下，你也能随时暂停。下周沿用这次的选择。'],
    ['#s3-attrs-main','别忘了补充精力','精力不足时回宿舍休息。兼职赚生活费，吃饭和通勤前留意余额。'],
    ['#btn-phone','手机里能存档','打开手机就会暂停。点「存档」保存或读档，点「系统」重新报到、重看引导，或进入两种独立对局。']
  ] : enroll ? [
    ['#sel-college','先选学院','学院决定可选专业和宿舍范围。第一次玩，保留默认设置也能入学。'],
    ['#major-info','看看专业课','教学楼和课程随专业变化。校区不同，早八的通勤时间也会不同。'],
    ['#gender-group','选宿舍与种子','选择性别后查看可分配的楼号。相同的报到设置和种子可以复现开局。'],
    ['#btn-assign','领取你的宿舍','点「分配初始宿舍」查看位置。确认后在结果卡上点「进入校园」。']
  ] : turf ? [
    ['.choices','先选一边','猫跑得快，适合绕路抢空点。狗冲撞更猛，适合正面守点。选好就开始计时。'],
    ['.keys','冲进圈，按住涂标','用 WASD 或左摇杆移动。进圈后按住 E 或「按住涂标」，等地盘变成己方颜色。'],
    ['.rule','抢点也要守点','空格冲撞，J 挠咬，Q 摇人。手机点右侧按键。三分钟后占点最多的帮派获胜，平局再比混乱。']
  ] : [
    ['.choices','挑身份，再选主力','学生冲撞更猛，猫跑得快。选好身份再从三招里挑主力，进场后用数字键 1、2、3 或点技能槽。'],
    ['.keys','捡起来，再扔出去','WASD 移动，空格冲撞。靠近道具按 E 拾取，再按一次投出。手机左手拖动，右手点按。'],
    ['.rule','别错过最后一分钟','金圈提示抢外卖就穿过，提示占点就站稳，提示丹炉就冲撞。完成三轮后沿绿线撤回出生点。']
  ];
  const dialog=document.createElement('dialog');
  dialog.id='orientation-tour';
  dialog.setAttribute('aria-labelledby','tour-title');
  dialog.setAttribute('aria-describedby','tour-copy');
  dialog.innerHTML='<div class="tour-ring"></div><article><header><b></b><button type="button" data-guide-exit>跳过</button></header><h2 id="tour-title"></h2><p id="tour-copy"></p><div class="tour-actions"><span></span><button type="button" data-guide-prev>上一步</button><button type="button" data-guide-next>下一步</button></div></article>';
  document.body.append(dialog);
  const ring=dialog.firstElementChild,card=dialog.lastElementChild,back=card.querySelector('[data-guide-prev]'),next=card.querySelector('[data-guide-next]');
  let index=0,focusTarget,origin,returnTo,frame;
  function position(){
    if(!dialog.open)return;
    if(arcade && steps[index][0]==='.keys')focusTarget=$('.keys').getClientRects().length?$('.keys'):$('.touchHelp');
    const r=focusTarget.getBoundingClientRect(),h=dialog.clientHeight,w=dialog.clientWidth;
    const mid=(r.left+r.right)/2, pad=12, gap=18;
    const cw=card.offsetWidth,ch=card.offsetHeight;
    let x=mid-cw/2,y=r.bottom+gap;
    if(y+ch>h-pad){
      if(r.top>=ch+gap+pad)y=r.top-gap-ch;
      else if(r.right+cw+gap<=w-pad||r.left>cw+gap+pad){
        x=r.right+cw+gap<=w-pad?r.right+gap:r.left-cw-gap;
        y=(r.top+r.bottom-ch)/2;
      }else y=r.top+r.bottom<h?h-pad-ch:pad;
    }
    Object.assign(ring.style,{left:r.x-4+'px',top:r.y-4+'px',width:r.width+8+'px',height:r.height+8+'px'});
    card.style.left=Math.max(pad,Math.min(w-cw-pad,x))+'px';
    card.style.top=Math.max(pad,Math.min(h-ch-pad,y))+'px';
  }
  function sync(){
    if(dialog.open){cancelAnimationFrame(frame);frame=requestAnimationFrame(position);}
  }
  function show(i){
    index=i;
    const [selector,title,copy]=steps[i];
    focusTarget=$(selector);
    if(!focusTarget?.getClientRects().length)focusTarget=$(arcade?'.touchHelp':'.map-head');
    card.querySelector('b').textContent=(arcade?'玩法指南':enroll?'报到指南':'NIT 新生指南')+'   '+(i+1)+' / '+steps.length;
    $('#tour-title').textContent=title;
    $('#tour-copy').textContent=copy;
    card.querySelector('span').style.setProperty('--read',((i+1)/steps.length*100)+'%');
    back.disabled=i===0;
    next.textContent=i===steps.length-1?'我知道了':'下一步 →';
    focusTarget.scrollIntoView({block:'center',behavior:'instant'});
    const r=focusTarget.getBoundingClientRect();
    const need=card.offsetHeight+32;
    if(r.top<need && dialog.clientHeight-r.bottom<need &&
       r.width+card.offsetWidth+48>dialog.clientWidth && r.height+need<dialog.clientHeight){
      window.scrollBy({top:r.top-13,behavior:'instant'});
    }
    position();next.focus({preventScroll:true});
    animate(card,[{opacity:.6,translate:'0 6px'},{opacity:1,translate:'0 0'}],210);
  }
  function exit(done){
    if(play){set(guideKey,done?'done':'skip');invite.hidden=true;}
    dialog.close();
    if(returnTo?.getClientRects().length)returnTo.focus({preventScroll:true});
    else $('#btn-phone')?.focus({preventScroll:true});
    window.scrollTo({top:origin,behavior:'instant'});
  }
  for(const start of document.querySelectorAll('[data-tour-start]')){
    start.addEventListener('click',()=>{
      if(play){
        if(!$('#phone-panel').hidden)window.NLGG.game.phoneUI.close();
        if(!$('#s3-modal').hidden)return;
        if($('#week-plan').classList.contains('running'))$('#plan-start').click();
      }
      origin=scrollY;returnTo=start;
      dialog.showModal();show(0);
    });
  }
  next.onclick=()=>index===steps.length-1?exit(true):show(index+1);
  back.onclick=()=>show(index-1);
  card.querySelector('[data-guide-exit]').onclick=()=>exit(false);
  dialog.oncancel=e=>{e.preventDefault();exit(false);};
  window.addEventListener('keydown',e=>{
    if(!dialog.open)return;
    e.stopImmediatePropagation();
    if(e.key==='Escape'){e.preventDefault();exit(false);return;}
    if(e.key==='ArrowRight')next.click();
    if(e.key==='ArrowLeft')back.click();
  },true);
  window.addEventListener('resize',sync);
  window.addEventListener('scroll',sync,true);
});



