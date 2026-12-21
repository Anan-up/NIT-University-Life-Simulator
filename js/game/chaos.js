(function(N){
 'use strict';
 const C=N.chaos,$=id=>document.getElementById(id),cv=$('field');
 const image=new Image(),view=C.view(cv,image),cfg=N.data.audio;
 const keys=new Set(), held={x:0,y:0};
 let g,stage='intro',mouse=null,stickId=null,touchOrigin=null,last=0,dtBank=0,role='student',ready=false;
 const settings={...cfg.defaults};
 try{Object.assign(settings,JSON.parse(localStorage.getItem(cfg.key)||'{}'))}catch{}
 let plan,ace=0;
 const meta=N.arcade.mount('chaos');
 const randomSeed=()=>meta.seed();
 function deal(id){
   if(!ready)return;
   role=id;plan=C.draft(randomSeed());
   stage=document.body.dataset.stage='draft';window.scrollTo(0,0);
   $('who').textContent=id==='cat'?'校园猫':'邪修学生';
   $('deal').replaceChildren();
   plan.deck.forEach((key,i)=>{
     const [name,tip,cd,tone]=C.skills[key],button=document.createElement('button');
     button.className='card';button.style.setProperty('--tone',tone);
     button.innerHTML='<i>'+(i+1)+'</i><canvas width="240" height="240"></canvas><span>'+name+'</span><small>'+tip+'</small><b>'+cd+' 秒 → '+Number((cd*.65).toFixed(2))+' 秒</b>';
     C.icon(button.querySelector('canvas'),key);button.onclick=()=>start(i);
     $('deal').append(button);
   });
 }
 function slots(){
   $('slots').replaceChildren();
   plan.deck.forEach((key,i)=>{
     const button=document.createElement('button');
     button.className='slot'+(i===ace?' ace':'');
     const [name,tip]=C.skills[key];
     button.innerHTML='<kbd>'+(i+1)+'</kbd><canvas width="128" height="128"></canvas><span>'+name+'</span><b></b>';
     button.title=name+' · '+tip;button.setAttribute('aria-label',name);
     C.icon(button.querySelector('canvas'),key);
     button.onpointerdown=e=>{e.preventDefault();mouse=null;act('skill'+i)};
     button.onclick=e=>{if(!e.detail)act('skill'+i)};
     $('slots').append(button);
   });
 }
 function restart(){
   plan=C.draft(randomSeed());start(ace);
 }
 const audio=C.sound(cfg,settings),cue=audio.cue;
 function chat(){
   const list=$('live-feed');
   while(g.feed.length&&g.clock-g.feed[0].at>3.9)g.feed.shift();
   while(list.firstChild&&!g.feed.includes(list.firstChild.entry))list.firstChild.remove();
   for(const entry of g.feed){
     if(entry.shown)continue;
     const el=document.createElement('div'),tag=document.createElement('b');
     tag.textContent=entry.group;el.append(tag,entry.text);el.entry=entry;
     list.append(el);entry.shown=true;
   }
 }
 function resetInput(){
   mouse=null;keys.clear();held.x=held.y=0;stickId=null;touchOrigin=null;
   $('stick').firstElementChild.style.transform='';
 }
 function start(index){
   if(!ready)return;
   N.arcade.flush(g);ace=index;resetInput();view.clear();slots();
   g=C.create(role,plan.seed,ace);N.arcade.begin(g,'chaos',plan.seed);dtBank=0;last=performance.now();
   document.body.dataset.stage=stage='play';window.scrollTo(0,0);
   $('live-feed').replaceChildren();
   audio.sync(stage,true);cue('start');
   view.draw(g,0,true);hud();
 }
 function menu(){N.arcade.flush(g);
   meta.refresh();
   stage=document.body.dataset.stage='intro';resetInput();audio.sync(stage);view.clear();
   view.draw(g,0,true,true);
 }
 function finish(){
   const win=g.ending==='win',caught=g.ending==='caught';
   stage=document.body.dataset.stage='end';audio.sync(stage);resetInput();
   const r=g.run;
   $('grade').textContent=r.grade;
   $('result').textContent=win?'全身而退！':caught?'当场逮住！':g.ending==='miss'?'目标没赶上！':'错过撤离！';
   $('roast').textContent=win?(r.grade==='S'?'广播站找你做专访，保安找你做笔录。':role==='cat'?'这猫没交学费，倒是修满了学分。':'跑出校队水平，只为躲过一张检讨。'):
     caught?'保安给你记了个满分，满分是处分。':g.ending==='miss'?['外卖都凉了，你的手速还在预热。','丹炉保住了，面子没保住。','圈都画好了，结果你在外面看。'][['steal','blast','claim'].indexOf(r.task)]:'全校都在追你，你却忘了回家的路。';
   $('points').textContent=g.score+' 分　·　用时 '+time(Math.floor(g.clock))+'　·　最高 '+r.best+' 连击';
   $('summary').textContent='混乱 '+g.chaos+'　外卖 '+r.stolen+'　占点 '+r.claims+'　炸炉 '+r.blasts;
   cue(win?'win':'lose');meta.finish(g);
 }
 function time(n){return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
 function hud(){
   chat();
   const intensity=g.hunt ? .16+g.pressure*.7:0;
   $('danger').style.opacity=intensity.toFixed(2);
   const p=g.p,near=!p.bike&&!p.held&&g.nearby(false);
   const write=(e,t)=>{if(e.textContent!==String(t))e.textContent=t};
   write($('value'),g.chaos);const r=g.run,t=Math.max(0,Math.ceil((r.wave+1)*60-g.clock));
   write($('timer'),time(t));write($('score'),'×'+g.multiplier());
   write($('round'),r.wave===3?'撤离':(r.wave+1)+'/3');
   const bonus=r.count>=r.need;
   write($('goal'),r.wave===3?'回到'+r.spawn[2]:bonus?'已达标 · 加赛双份 '+r.count:C.tasks[r.task][0]+' '+r.count+'/'+r.need+' · '+C.tasks[r.task][1]);
   write($('lives'),'♥'.repeat(r.breaks)+'♡'.repeat(2-r.breaks));
   write($('notice'),g.clock<r.until?r.banner:'');
   for(const [i,b] of [...$('slots').children].entries()){
     const secs=Math.ceil(r.cd[i]-g.clock);
     write(b.lastElementChild,secs>0?secs:'');b.classList.toggle('cool',secs>0);
   }
   $('timer').classList.toggle('urgent',t<=10);
   $('fill').style.width=g.chaos+'%';write($('stars'),'★'.repeat(g.stars));
   $('ride').hidden=!(p.bike||p.held?.id==='bike'||!p.held&&g.nearby(true));
   write($('ride').lastElementChild,p.bike?'下车':'骑车');
   write($('use').lastElementChild,p.bike?'甩车':p.held?'扔'+C.names[p.held.id]:near?'捡'+C.names[near.id]:'拾取');
   $('use').classList.toggle('ready',!!(p.bike||p.held||near));
   $('dash').style.setProperty('--cd',C.clamp(p.cool*100,0,100)+'%');
 }
 function direction(){
   const code=k=>+keys.has(k);
   return {x:held.x+code('KeyD')+code('ArrowRight')-code('KeyA')-code('ArrowLeft'),
           y:held.y+code('KeyS')+code('ArrowDown')-code('KeyW')-code('ArrowUp')};
 }
 function aim(){
   if(mouse)return C.axis(g.p,view.cursor(mouse.x,mouse.y));
   const {x,y}=direction();
   return x||y?Math.atan2(y,x):g.p.angle;
 }
 function act(k){
   if(stage!=='play')return;
   const {x,y}=direction();
   g.action(k,k==='dash'&&(x||y)?Math.atan2(y,x):aim());
 }
 function frame(now){
   requestAnimationFrame(frame);
   const dt=C.clamp((now-last)/1000,0,.085);last=now;
   if(stage!=='play'||document.hidden)return;
   dtBank+=dt;
   const input={...direction(),aim:aim()};
   while(dtBank>=1/120){g.tick(1/120,input);N.arcade.observe(g);dtBank-=1/120}
   let hit=false;
   for(const e of g.events){
     if(e.type==='sound')cue(e.id);
     else{if(e.type==='hit')hit=true;view.effect(e)}
   }
   if(hit)cue('hit');
   g.events.length=0;
   N.arcade.flush(g);audio.mix(g,dt);view.draw(g,dt);hud();
   if(g.ending)finish();
 }
 const motion=['KeyW','ArrowUp','KeyS','ArrowDown','KeyA','ArrowLeft','KeyD','ArrowRight'];
 const actionCodes={Space:'dash',KeyE:'use',KeyF:'ride',Digit1:'skill0',Digit2:'skill1',Digit3:'skill2'};
 addEventListener('keydown',e=>{
   if(meta.open||e.ctrlKey||e.metaKey||e.altKey)return;
   if(stage==='intro'){
     if(!e.repeat&&['Digit1','Digit2'].includes(e.code))deal(e.code==='Digit1'?'student':'cat');
     return;
   }
   if(e.code==='Escape'){menu();return}
   if(stage==='draft'){
     if(!e.repeat&&/^Digit[123]$/.test(e.code))start(Number(e.code.slice(-1))-1);
     return;
   }
   if(e.code==='KeyR'&&!e.repeat){restart();return}
   if(stage!=='play')return;
   if(motion.includes(e.code)){mouse=null;keys.add(e.code);e.preventDefault()}
   if(actionCodes[e.code]){e.preventDefault();if(!e.repeat)act(actionCodes[e.code])}
 });
 addEventListener('keyup',e=>keys.delete(e.code));
 addEventListener('pagehide',()=>N.arcade.flush(g));
addEventListener('blur',resetInput);
 document.addEventListener('visibilitychange',()=>{last=performance.now();resetInput();audio.sync(stage)});
 addEventListener('resize',()=>{if(ready)view.draw(g,0,true,stage==='intro'||stage==='draft')});
 for(const id of ['student','cat']){
   $(id).onclick=()=>deal(id);
 }
 $('retry').onclick=$('again').onclick=restart;
 $('choose').onclick=$('back').onclick=menu;
 $('audio').onclick=()=>{audio.toggle(stage)};
 document.body.classList.toggle('muted',audio.muted);
 for(const k of ['use','dash','ride']){
   $(k).onpointerdown=e=>{e.preventDefault();mouse=null;act(k)};
   $(k).onclick=e=>{if(!e.detail)act(k)};
 }
 function point(e){return {x:e.clientX,y:e.clientY}}
 function steer(e){
   if(stickId!==e.pointerId)return;
   const dx=e.clientX-touchOrigin.x,dy=e.clientY-touchOrigin.y,d=Math.max(34,Math.hypot(dx,dy));
   held.x=dx/d;held.y=dy/d;
   $('stick').firstElementChild.style.transform='translate('+held.x*30+'px,'+held.y*30+'px)';
 }
 for(const el of [cv,$('stick')]){
   el.oncontextmenu=e=>e.preventDefault();
   el.onpointerdown=e=>{
     if(stage!=='play')return;
     e.preventDefault();
     if(el===cv&&e.pointerType==='mouse'){mouse=point(e);act(e.button===2?'dash':'use');return}
     if(el===cv&&e.clientX>innerWidth*.53){mouse=point(e);act('use');mouse=null;return}
     if(stickId!=null)return;
     mouse=null;stickId=e.pointerId;el.setPointerCapture(stickId);
     const r=el.getBoundingClientRect();
     touchOrigin=el===cv?point(e):{x:r.x+r.width/2,y:r.y+r.height/2};steer(e);
   };
   el.onpointermove=e=>{if(el===cv&&e.pointerType==='mouse')mouse=point(e);else steer(e)};
   el.onlostpointercapture=el.onpointerup=el.onpointercancel=e=>{if(e.pointerId===stickId){stickId=null;held.x=held.y=0;$('stick').firstElementChild.style.transform=''}};
 }
 image.onload=()=>{
   g=C.create();ready=true;view.draw(g,0,true,true);$('loading').hidden=true;
   $('student').disabled=$('cat').disabled=false;requestAnimationFrame(frame);
 };
 image.onerror=()=>{$('loading').textContent='找不到底图，请把完整游戏目录解压后打开。'};
 image.src=N.data.campusMap.base.src;
})(window.NLGG);
