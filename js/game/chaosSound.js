// 每个提示音只占一个声部。按需合成、缓存，并在输出端限制瞬态峰值。
(function(N){
'use strict';
const presets={
 start:[[300,610,.20,.32],[900,880,.12,.14,.07]],
 take:[[820,1210,.13,.27],[1430,1350,.23,.13,.06]],
 throw:[[670,120,.18,.24,0,'air']],
 dash:[[410,80,.17,.33,0,'air'],[210,68,.095,.36]],
 hit:[[145,48,.13,.68],[1250,170,.10,.44,0,'air']],
 thud:[[96,61,.22,.57],[680,240,.19,.43,0,'air'],[360,290,.095,.24,.04]],
 spill:Array.from({length:5},(_,i)=>[380+130*i,78,.14,.28,i*.036]),
 skid:[[470,930,.11,.15],[930,225,.18,.18,.095],[1100,480,.22,.12,0,'air']],
 hiss:[[3400,1140,.52,.33,0,'air'],[2250,600,.46,.17,.14,'air']],
 fuse:[[380,1430,.73,.19,0,'pulse']],
 boom:[[156,35,.53,.9],[2300,81,.68,.85,0,'air'],[90,38,.69,.65,.055],[470,85,.36,.44,.16,'air']],
 alarm:[[520,975,.22,.26,0,'horn'],[980,496,.27,.27,.2,'horn']],
 radio:[[2450,800,.31,.27,0,'air'],[865,880,.074,.19,.024],[620,625,.09,.132,.135]],
 aunt:[[485,844,.18,.23,0,'horn'],[680,295,.3,.29,.13,'horn']],
 bike:[[1220,1180,.39,.22],[2350,2200,.27,.15],[1600,1520,.42,.21,.12]],
 snap:[[2700,470,.063,.21,0,'air'],[1940,250,.104,.22,.09,'air']],
 meow:[[440,768,.17,.225,0,'voice'],[767,310,.35,.24,.145,'voice']],
 bark:[[326,95,.16,.41,0,'voice'],[690,180,.19,.27,0,'air'],[395,125,.14,.28,.185,'voice']],
 escape:[[540,536,.24,.24],[683,673,.21,.24,.073],[810,811,.36,.24,.145]],
 beat:[[79,46,.17,.52],[101,56,.135,.31,.17],[166,91,.09,.095,.008,'air']],
 skill_wall:[[194,73,.2,.63],[147,56,.27,.61,.08],[1280,180,.4,.53,0,'air']],
 skill_rush:[[600,1600,.27,.33,0,'air'],[150,410,.32,.27]],
 skill_pot:[[422,350,.29,.29],[885,820,.23,.17,.035]],
 skill_cats:[[584,943,.2,.19,0,'voice'],[760,366,.27,.21,.11,'voice'],[555,830,.15,.17,.19,'voice']],
 skill_bait:[[610,120,.18,.32],[830,448,.17,.23,.102],[1310,1180,.27,.17,.18]],
 skill_sigil:[[580,1830,.13,.19],[790,1920,.22,.16,.06],[1280,320,.2,.19,.16]],
 win:[440,554,659,880,1318].map((n,i)=>[n,n,.47,.27,i*.108,'horn']),
 lose:[390,293,195].map((n,i)=>[n,n*.91,.48,.23,i*.17,'horn'])
};
function synth(ac,id){
 const layers=presets[id],hz=24000,buf=ac.createBuffer(1,Math.ceil(hz*Math.max(...layers.map(v=>v[2]+(Number(v[4])||0)))),hz);
 const out=buf.getChannelData(0);
 let noise=17;
 for(const [lo,hi,len,amp,delay=0,type] of layers){
   let a=0,v=0;
   const start=Math.floor(delay*hz),count=Math.floor(len*hz);
   for(let i=0;i<count;i++){
     const t=i/hz,q=i/count,f=lo*(hi/lo)**q;
     a+=2*Math.PI*f/hz;
     let sample=Math.sin(a);
     if(type==='air'){
       noise=(Math.imul(noise,1664525)+1013904223)>>>0;
       v+=(noise/2147483648-1-v)*Math.min(.94,f*.00027);sample=v*2.15;
     }else if(type==='voice'){
       const w=a+.46*Math.sin(39*t);
       sample=.8*Math.sin(w)+.54*Math.sin(2*w)+.45*Math.sin(3*w)+.18*Math.sin(5*w);
     }else if(type==='horn')sample+=.21*Math.sin(a*2)+.1*Math.sin(a*3);
     else if(type==='pulse')sample*=.65+.35*Math.sin(48*t+53*t*t);
     const env=type==='voice'?Math.sin(q*Math.PI)**.72:Math.min(1,t*330)*(1-q)**(type==='pulse' ? .32:1.72);
     out[start+i]+=amp*sample*env;
   }
 }
 return buf;
}
N.chaos.sound=function(cfg,settings){
 const mobile=matchMedia('(pointer:coarse)').matches,limit=mobile?8:12;
 const songs=[cfg.tracks.dorm,cfg.tracks.menu].map(spec=>{
   const a=new Audio(spec.src);a.loop=true;a.preload='none';a.volume=0;return a;
 });
 const gaps={beat:.39,alarm:1.85,radio:1.25,aunt:2,meow:.8,bark:.79,boom:.18,hit:.092,snap:1.7,skid:.41,spill:.26,hiss:.55};
 const next=new Map(),cache=new Map(),playing=new Map();
 let muted=settings.muted,ctx,master,duck=0,blend=0,nextBeat=0,inPlay=false;
 function stop(){
   for(const src of playing.keys()){src.onended=null;src.stop();src.disconnect()}
   playing.clear();next.clear();
 }
 function sync(stage,reset=false){
   inPlay=stage==='play';
   document.body.classList.toggle('muted',muted);
   document.getElementById('audio').setAttribute('aria-label',muted?'开启声音':'静音');
   if(reset||muted||document.hidden||!inPlay)stop();
   if(reset)blend=duck=nextBeat=0;
   for(const a of songs){
     if(reset){a.volume=0;try{a.currentTime=0}catch{}}
     if(muted||document.hidden||!inPlay)a.pause();
     else if(a.paused)a.play().catch(()=>{});
   }
   if(document.hidden||muted)return;
   try{
     if(!ctx&&window.AudioContext){
       ctx=new AudioContext();master=ctx.createGain();master.gain.value=settings.master*settings.sfx*.77;
       const peak=ctx.createDynamicsCompressor();peak.threshold.value=-13;peak.ratio.value=7;peak.attack.value=.003;peak.release.value=.16;
       master.connect(peak);peak.connect(ctx.destination);
     }
     ctx?.resume().catch(()=>{});
   }catch{ctx=null}
 }
 function cue(id){
   if(muted||document.hidden||!ctx||!settings.master||!settings.sfx||!presets[id])return;
   const now=ctx.currentTime;
   if(now<(next.get(id)||0))return;
   const priority=['win','lose','alarm','boom','escape'].includes(id)?3:id.startsWith('skill_')||id==='beat'?2:1;
   if(playing.size>=limit){
     const old=[...playing].find(([,level])=>level<priority);
     if(!old)return;
     old[0].stop();old[0].disconnect();playing.delete(old[0]);
   }
   next.set(id,now+(gaps[id]||.105));
   if(priority===3)duck=.43;
   if(!cache.has(id))cache.set(id,synth(ctx,id));
   const src=ctx.createBufferSource();src.buffer=cache.get(id);src.connect(master);
   playing.set(src,priority);src.onended=()=>{src.disconnect();playing.delete(src)};src.start();
 }
 function mix(g,dt){
   blend+=((g.hunt?1:0)-blend)*(1-Math.exp(-dt*(g.hunt?4.6:2.65)));
   if(g.hunt&&g.pressure>.18&&g.clock>=nextBeat){
     cue('beat');nextBeat=g.clock+.93-.45*g.pressure;
   }
   duck=Math.max(0,duck-dt*1.3);
   const gain=settings.master*settings.bgm*(1-duck);
   songs[0].volume=N.chaos.clamp(Math.cos(blend*1.570796)*gain*.67,0,1);
   songs[1].volume=N.chaos.clamp(Math.sin(blend*1.570796)*gain*.56,0,1);
 }
 return {sync,mix,cue,toggle(stage){muted=!muted;sync(stage)},get muted(){return muted},get count(){return playing.size},limit};
};
})(window.NLGG);
