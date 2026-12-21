(function(N){
 'use strict';
 const C=N.chaos,$=id=>document.getElementById(id),cv=$('field');
 const image=new Image(),view=C.view(cv,image),cfg=N.data.audio;
 const keys=new Set(), held={x:0,y:0};
 let g,stage='intro',mouse=null,stickId=null,touchOrigin=null,last=0,dtBank=0,role='student',ready=false;
 const settings={...cfg.defaults};
 try{Object.assign(settings,JSON.parse(localStorage.getItem(cfg.key)||'{}'))}catch{}
 let ac=null,music=false,muted=settings.muted,alarmAt=0;
 const songs=[cfg.tracks.dorm,cfg.tracks.menu].map(spec=>{
   const a=new Audio(spec.src);a.loop=true;a.volume=0;a.preload='none';return a;
 });
 function switchAudio(){
   document.body.classList.toggle('muted',muted);
   $('audio').setAttribute('aria-label',muted?'开启声音':'静音');
   for(const song of songs){
     if(muted||stage!=='play'||document.hidden)song.pause();
     else if(song.paused)song.play().catch(()=>{});
   }
   if(!muted&&!document.hidden){
     try{if(!ac&&window.AudioContext)ac=new AudioContext();ac?.resume().catch(()=>{})}catch{}
   }
 }
 function note(pitch,end,len,volume,type='sine',delay=0){
   if(muted||!ac||document.hidden||!settings.sfx||!settings.master)return;
   const start=ac.currentTime+delay,gain=ac.createGain(),osc=ac.createOscillator();
   osc.type=type;osc.frequency.setValueAtTime(pitch,start);osc.frequency.exponentialRampToValueAtTime(end,start+len);
   gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(volume*settings.sfx*settings.master,start+.006);
   gain.gain.exponentialRampToValueAtTime(.0001,start+len);
   osc.connect(gain);gain.connect(ac.destination);osc.start(start);osc.stop(start+len+.015);
 }
 function cue(id){
   if(id==='alarm'){
     if(performance.now()<alarmAt)return;
     alarmAt=performance.now()+1600;note(540,1020,.28,.32,'triangle');note(1020,500,.32,.28,'triangle',.21);
   }else if(id==='bike'||id==='take'||id==='escape'){
     note(660,900,.19,.23);note(1080,1140,.27,.15,'sine',.09);
   }else if(id==='fuse')note(385,1460,.76,.16,'triangle');
   else if(id==='boom'){note(173,38,.5,.7,'triangle');note(82,29,.45,.4)}
   else if(id==='spill'){for(let i=0;i<5;i++)note(330+i*42,60,.14,.23,'sine',i*.045)}
   else note(id==='throw'?600:220,64,.22,.32,'triangle');
 }
 function mix(dt){
   music=!!g.hunt;
   songs.forEach((song,i)=>{
     const target=+music===i?settings.master*settings.bgm*.67:0;
     song.volume=C.clamp(song.volume+(target-song.volume)*Math.min(1,dt*5),0,1);
   });
 }
 function resetInput(){
   mouse=null;keys.clear();held.x=held.y=0;stickId=null;touchOrigin=null;
   $('stick').firstElementChild.style.transform='';
 }
 function start(id){
   if(!ready)return;
   role=id;resetInput();view.clear();
   g=C.create(role,Math.floor(Math.random()*999999));dtBank=0;last=performance.now();
   document.body.dataset.stage=stage='play';window.scrollTo(0,0);
   for(const a of songs){a.volume=0;try{a.currentTime=0}catch{}}
   switchAudio();note(300,620,.23,.21);
   view.draw(g,0,true);hud();
 }
 function menu(){
   stage=document.body.dataset.stage='intro';resetInput();switchAudio();view.clear();
   view.draw(g,0,true,true);
 }
 function finish(){
   const win=g.ending==='win',caught=g.ending==='caught';
   stage=document.body.dataset.stage='end';switchAudio();resetInput();
   $('result').textContent=win?'全校沸腾！':caught?'当场逮住！':'下课了！';
   $('roast').textContent=win?(role==='cat'?'这猫没交学费，倒是修满了学分。':'教务系统连夜新增了你的名字作为违纪类型。'):
     caught?'保安给你记了个满分，满分是处分。':g.escapes?'跑得比校车快，胡闹还差点火候。':'动静太小，后排同学还在睡。';
   $('points').textContent=g.score+' 分　·　混乱 '+g.chaos+'　·　甩脱 '+g.escapes+' 次';
   (win?[440,554,660,880]:[390,294,196]).forEach((n,i)=>note(n,n,.46,.24,'triangle',i*.11));
 }
 function hud(){
   const p=g.p,near=!p.bike&&!p.held&&g.nearby(false);
   const write=(e,t)=>{if(e.textContent!==String(t))e.textContent=t};
   write($('value'),g.chaos);write($('timer'),Math.ceil(g.left));write($('score'),g.score+' 分');
   $('timer').classList.toggle('urgent',g.left<=6);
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
   while(dtBank>=1/120){g.tick(1/120,input);dtBank-=1/120}
   let hit=false;
   for(const e of g.events){
     if(e.type==='sound')cue(e.id);
     else{if(e.type==='hit')hit=true;view.effect(e)}
   }
   if(hit)note(205,53,.16,.48,'triangle');
   g.events.length=0;
   mix(dt);view.draw(g,dt);hud();
   if(g.ending)finish();
 }
 const motion=['KeyW','ArrowUp','KeyS','ArrowDown','KeyA','ArrowLeft','KeyD','ArrowRight'];
 const actionCodes={Space:'dash',KeyE:'use',KeyF:'ride'};
 addEventListener('keydown',e=>{
   if(e.ctrlKey||e.metaKey||e.altKey)return;
   if(stage==='intro'){
     if(!e.repeat&&['Digit1','Digit2'].includes(e.code))start(e.code==='Digit1'?'student':'cat');
     return;
   }
   if(e.code==='Escape'){menu();return}
   if(e.code==='KeyR'&&!e.repeat){start(role);return}
   if(stage!=='play')return;
   if(motion.includes(e.code)){mouse=null;keys.add(e.code);e.preventDefault()}
   if(actionCodes[e.code]){e.preventDefault();if(!e.repeat)act(actionCodes[e.code])}
 });
 addEventListener('keyup',e=>keys.delete(e.code));
 addEventListener('blur',resetInput);
 document.addEventListener('visibilitychange',()=>{last=performance.now();resetInput();switchAudio()});
 addEventListener('resize',()=>{if(ready)view.draw(g,0,true,stage==='intro')});
 for(const id of ['student','cat']){
   C.portrait($(id).querySelector('canvas'),id==='cat');$(id).onclick=()=>start(id);
 }
 $('retry').onclick=$('again').onclick=()=>start(role);
 $('choose').onclick=menu;
 $('audio').onclick=()=>{muted=!muted;switchAudio()};
 document.body.classList.toggle('muted',muted);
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
