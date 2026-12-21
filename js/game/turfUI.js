(function(N){
'use strict';
const T=N.turf,$=id=>document.getElementById(id);
const image=new Image(),canvas=$('field'),view=T.view(canvas,image,$('radar'));
const cfg=N.data.audio,settings={...cfg.defaults};
try{Object.assign(settings,JSON.parse(localStorage.getItem(cfg.key)||'{}'))}catch{}
const audio=N.chaos.sound(cfg,settings),keys=new Set(),held=new Map();
let stage='intro',g,role=0,time=0,acc=0,ready=false,stick=null,joy={x:0,y:0};
const meta=N.arcade.mount('turf');
const text=(e,s)=>{if(e.textContent!==String(s))e.textContent=s};
function reset(){
 keys.clear();held.clear();stick=null;joy={x:0,y:0};
 $('stick').firstElementChild.style.transform='';
}
function show(name){
 stage=document.body.dataset.stage=name;reset();$('diplomacy').hidden=true;
 view.clear();window.scrollTo(0,0);audio.sync(stage,name==='play');
}
function begin(k){
 if(!ready)return;
 N.arcade.flush(g);role=k;const seed=meta.seed();g=T.create(role,seed);N.arcade.begin(g,'turf',seed);
 show('play');time=performance.now();acc=0;
 audio.cue('start');hud();view.draw(g,0,false,true);
}
function menu(){N.arcade.flush(g);meta.refresh();show('intro');view.draw(g,0,true,true)}
function finish(){
 show('end');meta.finish(g);audio.cue(g.win?'win':'lose');
 const best=g.ranks[0],ours=g.score[g.p.team];
 text($('winner'),g.ranks.filter(t=>t.points===best.points&&t.chaos===best.chaos).map(t=>T.teams[t.team].name).join('、')+' · '+best.points+' 点 · '+best.chaos+' 混乱');
 text($('result'),g.win?'地盘到手！':'痛失地盘！');
 text($('roast'),g.win?role?'今天这趟外卖，顺手送了半个校园。':'学分没修够，地盘倒是修满了。':ours.points===best.points?'地盘一样多，还是他们更会闹。':'下次先抢食堂，吃饱才有力气追。');
 text($('points'),T.teams[g.p.team].name+' · '+ours.points+' 点 / 混乱 '+ours.chaos+'　亲占 '+g.marks+'　抢饭 '+g.stolen);
}
function move(){
 const a=k=>+keys.has(k);
 return {x:joy.x+a('KeyD')+a('ArrowRight')-a('KeyA')-a('ArrowLeft'),y:joy.y+a('KeyS')+a('ArrowDown')-a('KeyW')-a('ArrowUp')};
}
const down=k=>[...held.values()].includes(k);
function act(k){
 if(stage!=='play')return;
 const {x,y}=move();g.action(k,x||y?Math.atan2(y,x):g.p.angle);
}
function choose(mode,k){
 if(stage!=='play')return;
 if(g.align(mode,k))$('diplomacy').hidden=true;
}
for(const [i,t] of T.teams.entries()){
 const count=document.createElement('span');
 count.innerHTML='<b style="background:'+t.color+'">'+t.short+'</b><strong>0</strong>';
 $('tally').append(count);
 const row=document.createElement('div');
 row.innerHTML='<span style="color:'+t.color+'">'+t.name+'</span><button>投靠</button><button>卧底</button>';
 row.children[1].onclick=()=>choose('join',i);row.children[2].onclick=()=>choose('spy',i);$('teams').append(row);
}
function relationships(){
 if(stage!=='play')return;
 $('diplomacy').hidden=!$('diplomacy').hidden;
 if(!$('diplomacy').hidden)reset();
}
$('flag').onclick=$('close').onclick=relationships;
$('flip').onclick=()=>choose('flip',role);
function hud(){
 const p=g.p,team=T.teams[p.team],sec=Math.ceil(g.left),locked=g.switchAt>g.clock;
 document.body.style.setProperty('--tone',team.color);
 text($('clock'),Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'));
 $('clock').classList.toggle('urgent',sec<=15);
 for(let i=0;i<5;i++){
   const score=$('tally').children[i];
   score.classList.toggle('mine',i===p.team);text(score.lastElementChild,g.score[i].points);
   if(!$('diplomacy').hidden){
     const row=$('teams').children[i];
     row.children[1].disabled=locked||i===p.team;
     row.children[2].disabled=locked||i===p.team||i===g.mask;
   }
 }
 if(!$('diplomacy').hidden){
   $('flip').disabled=locked||g.mask<0&&p.team===role;
   text($('flip'),locked?'换帮冷却 '+Math.ceil(g.switchAt-g.clock)+' 秒':'反水回本帮 · 立即补给');
 }
 const spy=g.mask<0?'':g.reveal>g.clock?' · 暴露 '+Math.ceil(g.reveal-g.clock)+'s':' · 潜入'+T.teams[g.mask].short;
 text($('info'),team.name+' · 混乱 '+g.score[p.team].chaos+' · 外卖 '+p.food+spy);
 text($('news'),g.clock<g.until?g.news:'');
 const n=g.near,holding=keys.has('KeyE')||down('mark');
 let hint='';
 if(n){
   if(n.owner===p.team)hint=g.clock<g.until?'':n.clash?'正在被抢！攻击守点':n.label+'已占 · '+T.perks[n.type];
   else if(n.lock>g.clock)hint='保护中 '+Math.ceil(n.lock-g.clock)+' 秒';
   else if(holding)hint=n.clash?'有干扰！冲开他们':'涂标中 · 留在圈内';
   else hint='按住涂标 · '+n.label;
 }else if(g.clock<8||holding)hint='跟着黄箭头跑进旗圈';
 text($('hint'),hint);
 for(const [id,cool,title] of [['attack',0,role?'咬抢':'挠抢'],['dash',p.boost,'冲撞'],['call',p.call,'摇人'],['mark',0,'按住涂标']]){
   const el=$(id);el.classList.toggle('wait',cool>0);
   el.classList.toggle('down',down(id)||id==='mark'&&holding);
   text(el.lastElementChild,cool>0?title+' '+Math.ceil(cool):title);
 }
}
function frame(now){
 requestAnimationFrame(frame);
 if(stage!=='play'||document.hidden)return;
 const dt=Math.min(.1,(now-time)/1000);time=now;acc+=dt;
 const input={...move(),mark:keys.has('KeyE')||down('mark'),attack:keys.has('KeyJ')||down('attack')};
 while(acc>=1/60){g.step(1/60,input);N.arcade.observe(g);acc-=1/60}
 for(const e of g.fx)if(e.type==='sound')audio.cue(e.what);else view.effect(e);
 g.fx.length=0;
 N.arcade.flush(g);audio.mix(g,dt);view.draw(g,dt);hud();
 if(g.ended)finish();
}
function steer(e){
 if(stick?.id!==e.pointerId)return;
 const x=e.clientX-stick.x,y=e.clientY-stick.y,k=Math.max(Math.hypot(x,y),34);
 joy={x:x/k,y:y/k};$('stick').firstElementChild.style.transform='translate('+joy.x*27+'px,'+joy.y*27+'px)';
}
function release(e){
 held.delete(e.pointerId);
 if(e.pointerId===stick?.id){stick=null;joy={x:0,y:0};$('stick').firstElementChild.style.transform=''}
}
for(const id of ['mark','call','dash','attack','stick','field']){
 const el=$(id);
 el.oncontextmenu=e=>e.preventDefault();
 el.onpointerdown=e=>{
   if(stage!=='play')return;
   e.preventDefault();el.setPointerCapture(e.pointerId);
   if(id==='stick'||id==='field'&&e.pointerType!=='mouse'&&e.clientX<innerWidth*.55){
     if(stick)return;
     const box=el.getBoundingClientRect();
     stick={id:e.pointerId,x:id==='field'?e.clientX:box.x+box.width/2,y:id==='field'?e.clientY:box.y+box.height/2};
     steer(e);return;
   }
   const cmd=id==='field'?(e.button===2?'mark':'attack'):id;
   held.set(e.pointerId,cmd);if(cmd!=='mark')act(cmd);
 };
 el.onpointermove=steer;
 el.onpointerup=el.onpointercancel=el.onlostpointercapture=release;
}
addEventListener('keydown',e=>{
 if(meta.open||e.altKey||e.metaKey||e.ctrlKey)return;
 const k=e.code;
 if(stage==='intro'){
   if(!e.repeat&&['Digit1','Digit2'].includes(k))begin(k==='Digit1'?0:1);
   return;
 }
 if(k==='Escape'){if(!$('diplomacy').hidden)relationships();else menu();return}
 if(k==='KeyR'&&!e.repeat){begin(role);return}
 if(stage!=='play')return;
 if(['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k))e.preventDefault();
 keys.add(k);if(e.repeat)return;
 if(k==='KeyF')relationships();
 if(k==='Space')act('dash');
 if(k==='KeyQ')act('call');
 if(k==='KeyJ')act('attack');
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('pagehide',()=>N.arcade.flush(g));
addEventListener('blur',reset);
addEventListener('resize',()=>{if(ready)view.draw(g,0,stage==='intro',true)});
document.addEventListener('visibilitychange',()=>{reset();time=performance.now();audio.sync(stage)});
$('audio').onclick=()=>audio.toggle(stage);
document.body.classList.toggle('muted',audio.muted);
$('again').onclick=$('retry').onclick=()=>begin(role);$('choose').onclick=menu;
for(const [i,id] of ['kitty','puppy'].entries()){
 $(id).onclick=()=>begin(i);
}
image.onload=()=>{
 g=T.create();ready=true;
 $('loading').hidden=true;$('kitty').disabled=$('puppy').disabled=false;
 view.draw(g,0,true,true);requestAnimationFrame(frame);
};
image.onerror=()=>text($('loading'),'请将完整游戏目录解压后打开');
image.src=N.data.campusMap.base.src;
})(window.NLGG);

