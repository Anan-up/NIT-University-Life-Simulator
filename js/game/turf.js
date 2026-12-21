// NIT · 猫狗抢点。纯内存对局，60 Hz；坐标沿用校园图像素。
(function(N){
'use strict';
const {axis,dist,clamp}=N.chaos;
const teams=[
 ['猫猫教','猫','#ff9d48'],['狗派','狗','#48e6c3'],['食堂阿姨','姨','#ff638b'],
 ['校车帮','车','#ffda35'],['骑手团','骑','#77a8ff']
].map(([name,short,color])=>({name,short,color}));
const spots=[
 ['se_stadium',0,0,'南操场'],['se_canteen2',0,65,'南苑'],['se_gate',12,-3,'东门'],
 ['teach_17',-1,40,'17 教'],['teach_20',0,43,'20 教'],['e_canteen3',-39,17,'学生餐厅'],['e_field',-9,-1,'东操场']
];
const perks={field:'法阵弹飞',canteen:'加鸡腿',gate:'收过路费',teach:'占座改早八'};
const TAU=2*Math.PI,R=32;
const toward=(o,a,d)=>({x:o.x+d*Math.cos(a),y:o.y+d*Math.sin(a)});
const arena=[[1320,677],[1425,616],[1640,565],[1800,512],[1900,522],[2002,730],[2014,875],[1710,968],[1370,960]];
function land(x,y){
 let ok=false;
 for(let i=0,j=arena.length-1;i<arena.length;j=i++){
   const a=arena[i],b=arena[j];
   if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])ok=!ok;
 }
 return ok;
}
function build(){
 const map=N.data.campusMap;
 const sites=spots.map(([id,dx,dy,label])=>{
   const h=map.hotspots.find(o=>o.id===id);
   return {id,x:h.anchor[0]+dx,y:h.anchor[1]+dy,type:h.type,name:h.name,label};
 });
 const walls=[];
 for(const h of map.hotspots){
   if(!['dorm','teach','canteen','service','club'].includes(h.type)||h.anchor[0]<1310)continue;
   const [x,y,w,hgt]=h.rect;
   walls.push({l:x+w*.2,r:x+w*.80,t:y+hgt*.49,b:y+hgt*.84});
 }
 const clear=(x,y,r=7)=>land(x,y)&&!walls.some(o=>x>o.l-r&&x<o.r+r&&y>o.t-r&&y<o.b+r);
 function line(a,b,r=3){
   const n=Math.ceil(dist(a,b)/6);
   for(let i=1;i<n;i++)if(!clear(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n,r))return false;
   return true;
 }
 // 每个据点有独立的最短路方向场。队员正常追击时只查下一步。
 const list=[],lookup=new Map();
 for(let y=520;y<970;y+=10)for(let x=1320;x<2016;x+=10)if(clear(x,y,10)){
   const v={x,y,edges:[],next:[]};lookup.set(y*2048+x,v);list.push(v);
   for(const [u,w] of [[-10,0],[0,-10],[10,-10],[-10,-10]]){
     const n=lookup.get((y+w)*2048+x+u);
     if(n&&line(v,n,10)){v.edges.push(n);n.edges.push(v)}
   }
 }
 function closest(p){
   const x=Math.round(p.x/10)*10,y=Math.round(p.y/10)*10;
   let best=Infinity,found;
   for(let ring=0;ring<=6&&!found;ring++)for(let i=-ring;i<=ring;i++)for(let j=-ring;j<=ring;j++){
     const v=lookup.get((y+j*10)*2048+x+i*10);
     if(v&&dist(p,v)<best){found=v;best=dist(p,v)}
   }
   return found||list[0];
 }
 sites.forEach((s,i)=>{
   const start=closest(s),q=[start];start.next[i]=s;
   if(!clear(s.x,s.y,11))throw Error('据点不可达 '+s.id);
   for(const v of q)for(const n of v.edges)if(!n.next[i]){n.next[i]=v;q.push(n)}
   if(sites.some(o=>!closest(o).next[i]))throw Error('路网不连通 '+s.id);
 });
 return {clear,line,sites,walls,closest};
}
let geometry;
function create(role=0,seed=1){
 const {clear,line,sites,walls,closest}=geometry||(geometry=build());
 const rng=N.util.mulberry32('turf-'+seed),actors=[],food=[],fx=[];
 function waypoint(a,n){
   if(line(a,n,8))return n;
   let v=closest(a),to=v;
   for(let k=0;k<9;k++){
     const next=v.next[n.i];if(!next||!line(a,next,7))break;
     to=v=next;if(v===n||!v.next)break;
   }
   return to;
 }
 const nodes=sites.map((n,i)=>({...n,i,owner:-1,paint:-1,amount:0,lock:0,pulse:0,bonus:0,clash:false}));
 const score=teams.map(()=>({chaos:0,points:0}));
 const g={clock:0,left:180,role,actors,food,nodes,walls,arena,score,fx,ended:false,fights:0,marks:0,stolen:0,
   pressure:0,hunt:false,mask:-1,reveal:0,switchAt:0,news:'',until:0,bikes:[],eventIndex:0,nextEvent:15,combat:0};
 let serial=0,shakeAt=0;
 function effect(type,o,what='',team=-1,size=1){
   if(fx.length<96)fx.push({type,x:o.x,y:o.y,what,team,size});
 }
 const sound=id=>effect('sound',p,id);
 function announce(text,t=2.4){g.news=text;g.until=g.clock+t}
 function free(o,d=0){
   for(let i=0;i<60;i++){
     const q=toward(o,i*2.4,d+Math.sqrt(i)*5);
     if(clear(q.x,q.y,9)&&actors.every(a=>dist(a,q)>15))return q;
   }
   const v=closest(o);return {x:v.x,y:v.y};
 }
 function actor(team,o,kind=team,job='rival'){
   const a={...free(o),id:serial++,team,kind,job,vx:0,vy:0,angle:0,step:0,stun:0,immune:0,
     attack:0,dash:0,boost:0,food:0,goal:null,think:0,tag:0,pass:0,guard:0,hit:new Set()};
   actors.push(a);return a;
 }
 const p=g.p=actor(role,{x:1406,y:846},role,'player');
 p.food=1;p.call=0;
 function parcel(o,leg=false){
   if(food.length>=20)return;
   const pos=free(o);food.push({...pos,leg,born:g.clock});
 }
 for(const n of nodes)parcel(free(n,36));
 for(const [i,t] of [2,1,4,3,0].entries()){
   const team=t===role?1-role:t===1-role?role:t;
   const at=nodes[[1,0,6,2,3][i]];
   for(let k=0;k<(team===role?1:2);k++){
     const a=actor(team,free(at,team===role?60:49));a.food=1;
     a.goal=at;a.think=4;a.routeAt=0;
   }
 }
 // 初期突入的对手来自另一侧，玩家可立即涂标。
 for(const a of actors)if(a!==p&&a.goal===nodes[0])Object.assign(a,free({x:1350,y:758}));
 function counts(){
   for(const s of score)s.points=0;
   for(const n of nodes)if(n.owner>=0)score[n.owner].points++;
 }
 function points(a,n){score[a.team].chaos+=n}
 function rivals(a,b){
   if(a.team===b.team)return false;
   if(b===p&&g.mask===a.team&&g.reveal<=g.clock)return false;
   return true;
 }
 function pop(o,txt,t){effect('word',o,txt,t)}
 function impulse(a,b,v,angle=axis(a,b)){
   b.vx=v*Math.cos(angle);b.vy=v*Math.sin(angle);b.stun=b===p ? .24:.4;
   b.immune=b===p ? .82:.7;b.dash=0;
   effect('burst',b,'',a.team,1);
 }
 function expose(){
   if(g.mask>=0&&g.reveal<=g.clock){g.reveal=g.clock+6;pop(p,'露馅了！',p.team)}
 }
 function strike(a,b,force){
   if(b.immune>0||!line(a,b))return;
   impulse(a,b,force);if(a===p)g.report?.('trick','hit');
   points(a,b===p?3:2);
   if(b.food>0){
     b.food--;a.food=Math.min(5,a.food+1);
     if(a===p){g.stolen++;g.report?.('trick','steal');pop(a,'顺走一单！',a.team);sound('take')}
     if(b===p)pop(b,'饭被抢了！',a.team);
   }
   if(dist(p,b)<175){
     g.combat=g.clock+2;g.fights++;
     if(g.clock>=shakeAt){effect('shake',b,'',a.team,a===p?1:.5);sound('hit');shakeAt=g.clock+.11}
   }
 }
 function attack(a,dir){
   if(a.stun>0||a.attack>0)return;
   const cat=a.kind===0,dog=a.kind===1;
   a.attack=a===p?(cat ? .42:.6):1.45+rng()*.8;
   a.angle=dir;
   if(a===p){expose();sound(cat?'meow':'bark')}
   effect('slash',a,dir,a.team,cat?1:dog?2:3);
   const reach=a===p?cat?48:54:32;
   if(dog){a.vx+=Math.cos(dir)*113;a.vy+=Math.sin(dir)*113}
   for(const b of actors)if(rivals(a,b)&&dist(a,b)<reach&&Math.cos(axis(a,b)-dir)>(cat?-.18:.2)){
     strike(a,b,a===p?cat?221:318:146);
   }
 }
 function action(key,dir){
   if(g.ended||p.stun>0)return;
   if(!Number.isFinite(dir))dir=p.angle;
   if(key==='attack'){
     const target=actors.filter(a=>rivals(p,a)&&dist(p,a)<51&&line(p,a)).sort((a,b)=>dist(a,p)-dist(b,p))[0];
     attack(p,target?axis(p,target):dir);
   }
   if(key==='dash'&&p.boost<=0){
     p.boost=1.25;p.angle=dir;p.dash=.18;p.hit.clear();
     p.vx=382*Math.cos(dir);p.vy=382*Math.sin(dir);sound('dash');
   }
   if(key==='call'&&p.call<=0){
     if(!p.food){pop(p,'先捡外卖！',p.team);return}
     p.call=10;g.report?.('trick','call');p.food--;sound('skill_cats');expose();
     for(let i=0;i<2;i++){
       const a=actor(p.team,free(p,19),role,'ally');a.leave=g.clock+9;
       effect('burst',a,'',a.team);
     }
     pop(p,role?'狗派出动！':'猫猫集合！',p.team);
   }
 }
 function align(mode,team){
   if(g.ended||g.clock<g.switchAt||!teams[team])return false;
   if(mode==='flip'){
     if(p.team===role&&g.mask<0)return false;
     p.team=role;g.mask=-1;p.call=0;p.food=Math.min(5,p.food+1);
     announce('反水！回归'+teams[role].name+' · 摇人就绪');
   }else if(mode==='join'&&team!==p.team){
     p.team=team;g.mask=-1;announce('投靠'+teams[team].name+' · 据点记入新阵营');
   }else if(mode==='spy'&&team!==p.team){
     g.mask=team;g.reveal=0;announce('潜入'+teams[team].name+' · 出手或涂标暴露 6 秒');
   }else return false;
   for(const a of actors)if(a.job==='ally')a.team=p.team;
   g.switchAt=g.clock+7;g.report?.('trick',mode);effect('burst',p,'',p.team);sound('bike');return true;
 }
 function run(a,dx,dy,dt,speed){
   if(a.dash>0)return;
   if(a.stun>0){a.vx*=.945;a.vy*=.945;return}
   const len=Math.hypot(dx,dy);
   if(len>.05)a.angle=Math.atan2(dy,dx);
   const k=speed/Math.max(1,len),f=1-Math.exp(-dt*14);
   a.vx+=(dx*k-a.vx)*f;a.vy+=(dy*k-a.vy)*f;
 }
 function push(a,dx,dy){
   if(clear(a.x+dx,a.y))a.x+=dx;else a.vx*=-.21;
   if(clear(a.x,a.y+dy))a.y+=dy;else a.vy*=-.21;
 }
 function move(a,dt){
   push(a,a.vx*dt,a.vy*dt);a.step+=Math.hypot(a.vx,a.vy)*dt*.15;
   for(const b of g.bikes)if(dist(a,b)<15){
     const d=axis(b,a);push(a,Math.cos(d)*2,Math.sin(d)*2);
     if(a.dash>0){b.life=0;effect('burst',b,'',3);sound('thud')}
   }
 }
 function collision(a,b){
   const d=dist(a,b);if(d>=16)return;
   if(a.dash>0&&rivals(a,b)&&!a.hit.has(b)){strike(a,b,298);a.hit.add(b);if(a===p)expose()}
   const angle=axis(a,b),x=(16-d)*Math.cos(angle),y=(16-d)*Math.sin(angle),m=a===p ? .34:.5;
   push(a,-x*m,-y*m);push(b,x*(1-m),y*(1-m));
 }
 function ai(a,dt){
   if(a.stun>0){run(a,0,0,dt,0);return}
   const ally=a.job==='ally',escort=a.job==='escort';
   if(g.clock>=a.think&&!ally&&!escort){
     let best=-Infinity;
     for(const n of nodes){
       const occupied=n.owner===a.team;
       const value=(occupied?(n.amount>0?70:-120):30)+rng()*64-dist(a,n)*.16
         +(n.owner===p.team&&a.team!==p.team?16:0)+(n.type==='gate'&&a.team===3?16:0)
         -actors.filter(b=>b!==a&&b.team===a.team&&b.goal===n).length*27;
       if(value>best){best=value;a.goal=n}
     }
     a.think=g.clock+3+rng()*3.4;
   }
   const target=ally?p:a.goal;
   let enemy=null,best=ally?75:35;
   for(const b of actors)if(rivals(a,b)&&b.immune<=0&&dist(a,b)<best&&line(a,b)){
     best=dist(a,b);enemy=b;
   }
   if(enemy&&best<31)attack(a,axis(a,enemy));
   let q=enemy&&ally?enemy:target;
   if(!line(a,q,7)){
     const site=ally?nodes.reduce((x,y)=>dist(x,p)<dist(y,p)?x:y):target;
     q=waypoint(a,site);
   }
   const d=dist(a,q),near=q===target&&d<(ally?26:13);
   if(escort&&dist(a,target)<23){
     parcel(target,true);a.leave=g.clock;pop(a,'送达！',1);score[1].chaos+=8;
   }
   run(a,near?0:(q.x-a.x),near?0:(q.y-a.y),dt,ally?145:escort?73:a.team===4?71:58);
 }
 function capture(n,team,byPlayer){
   n.owner=team;n.amount=0;n.paint=-1;n.lock=g.clock+5;n.pulse=g.clock+.55;
   score[team].chaos+=byPlayer?18:9;counts();
   if(byPlayer){g.marks++;g.report?.('mark',team);sound('escape');announce(n.name+' · '+perks[n.type],1.85)}
   else if(dist(n,p)<225)pop(n,teams[team].name+'占领',team);
   effect('claim',n,'',team);
   if(n.type==='canteen')parcel(n,true);
   if(n.type==='teach')n.seat=g.clock+14;
 }
 function zone(n,dt,mark){
   const inside=actors.filter(a=>dist(a,n)<R&&line(a,n));
   const friendly=inside.includes(p);
   const owner=n.owner;
   if(owner>=0){
     if(n.type==='field'&&g.clock>=n.pulse){
       n.pulse=g.clock+5.5;effect('wave',n,'',owner);
       for(const a of actors)if(a.team!==owner&&dist(a,n)<51&&line(a,n)&&a.immune<=0){
         impulse({x:n.x,y:n.y,team:owner},a,198);score[owner].chaos+=2;
       }
     }
     if(n.type==='canteen'&&g.clock>=n.bonus&&inside.some(a=>a.team===owner)){
       const a=inside.find(b=>b.team===owner);
       a.food=Math.min(5,a.food+1);a.attack=0;n.bonus=g.clock+6;
       pop(a,'鸡腿 +1',owner);score[owner].chaos+=3;
     }
     for(const a of inside)if(a.team!==owner){
       if(n.type==='gate'&&a.pass<g.clock){
         a.pass=g.clock+7;score[owner].chaos+=4;
         if(a.food>0){a.food--;if(owner===p.team)p.food=Math.min(5,p.food+1)}
         pop(a,'过路费！',owner);
       }
       if(n.type==='teach'&&a.guard<g.clock){
         a.guard=g.clock+6;a.stun=Math.max(a.stun,.28);pop(a,'早八点名！',owner);
       }
     }
   }
   const active=inside.filter(a=>a.stun<=0);
   n.clash=new Set(active.map(a=>a.team)).size>1;
   if(n.lock>g.clock)return;
   const painting=friendly&&mark&&p.stun<=0&&owner!==p.team;
   const lead=painting?p:active.find(a=>a!==p&&a.job==='rival'&&a.team!==owner);
   if(!lead){n.amount=Math.max(0,n.amount-dt*.36);return}
   if(painting){
     expose();
     if(g.clock>=(n.nextStamp||0)){
       n.nextStamp=g.clock+.17;effect('stamp',toward(n,g.clock*6,24),'',p.team);
     }
   }
   const team=lead.team,ours=active.filter(a=>a.team===team).length,enemies=active.length-ours;
   // 争夺会变慢。单个对手无法在玩家脚下直接夺走据点。
   if(lead!==p&&enemies>=ours)return;
   let speed=lead===p ? .84:.30;
   if(enemies)speed*=ours>enemies ? .68:.26;
   if(n.type==='teach'&&n.seat>g.clock)speed*=.75;
   const delta=dt*speed*(1+.20*Math.min(2,ours-1));
   if(!n.amount)n.paint=team;
   if(n.paint!==team)n.amount=Math.max(0,n.amount-delta*1.65);
   else n.amount+=delta;
   if(n.amount>=1)capture(n,team,lead===p);
 }
 function event(){
   const i=g.eventIndex++%3;
   g.pingEnd=g.clock+6;g.ping=2;
   if(i===0){
     const n=nodes[g.eventIndex%2?3:4];n.meow=g.clock+6;g.ping=n.i;
     const cat=actor(0,free(n,14),0,'proxy');cat.leave=g.clock+6;cat.goal=n;cat.think=Infinity;
     for(const a of actors)if(a.team!==0&&dist(a,n)<80)a.stun=.65;
     effect('claim',n,'',0);sound('meow');announce(n.label+' · 猫学长替课，点名喊了声喵！');
   }else if(i===1){
     const dog=actor(1,free(nodes[1],18),1,'escort');dog.goal=nodes[2];dog.leave=g.clock+16;dog.food=2;
     announce('狗派护送双份外卖 · 南苑 → 东门');sound('bark');
   }else{
     const n=nodes[2];
     for(let j=-2;j<=2;j++)g.bikes.push({x:n.x+17*j,y:n.y-25,life:10});
     sound('bike');announce('单车帮堵东门 · 冲撞拆路障！');
   }
   g.nextEvent=g.clock+19+rng()*6;
 }
 function rank(){
   counts();
   return score.map((s,team)=>({...s,team})).sort((a,b)=>b.points-a.points||b.chaos-a.chaos);
 }
 function step(dt,input={}){
   if(g.ended)return;
   g.clock+=dt;g.left=Math.max(0,180-g.clock);
   if(g.left<1e-7){
     g.ended=true;g.left=0;g.ranks=rank();const top=g.ranks[0],us=score[p.team];
     g.win=us.points===top.points&&us.chaos===top.chaos;return;
   }
   if(g.clock>=g.nextEvent)event();
   for(let i=actors.length-1;i>0;i--)if(actors[i].leave<=g.clock)actors.splice(i,1);
   g.bikes=g.bikes.filter(b=>(b.life-=dt)>0);
   for(let i=food.length-1;i>=0;i--){
     const f=food[i],a=actors.find(o=>dist(f,o)<19&&o.food<5&&o.stun<=0&&line(o,f)&&(o===p||g.clock-f.born>4));
     if(a){
       food.splice(i,1);a.food=Math.min(5,a.food+(f.leg?2:1));points(a,3);
       if(a===p){g.stolen++;g.report?.('trick','steal');sound('take');pop(a,f.leg?'鸡腿双份！':'外卖 +1',a.team)}
     }
   }
   if(food.length<9&&g.clock>=(g.nextFood||0)){
     g.nextFood=g.clock+4;parcel(free(nodes[Math.floor(rng()*nodes.length)],43));
   }
   const x=input.x||0,y=input.y||0,dir=x||y?Math.atan2(y,x):p.angle;
   p.call-=dt;
   if(input.attack)action('attack',dir);
   for(const a of actors){
     a.stun-=dt;a.immune-=dt;a.boost-=dt;a.attack-=dt;a.dash-=dt;
     if(a===p)run(a,x,y,dt,role?121:138);else ai(a,dt);
     move(a,dt);
   }
   for(let i=0;i<actors.length;i++)for(let j=i+1;j<actors.length;j++)collision(actors[i],actors[j]);
   for(const n of nodes)zone(n,dt,input.mark);
   g.hunt=g.combat>g.clock;
   g.near=nodes.find(n=>dist(n,p)<R&&line(n,p));
   if(fx.length>80)fx.splice(0,fx.length-80);
 }
 return Object.assign(g,{step,action,align,rank,clear,line,waypoint});
}
N.turf={create,teams,perks,R};
})(window.NLGG);

