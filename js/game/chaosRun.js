// 单局规则。只依赖地图与当局物理实体。
(function(N){
'use strict';
const C=N.chaos,{dist,axis,clamp}=C;
const skills={
 pot:['延时丹炉','扔出丹炉，延时炸开',10,'#ffd85c'],
 sigil:['画符弹射','符印撞墙反弹三次',7,'#ae99ff'],
 rush:['单车冲撞','骑车突进，挣脱围捕',9,'#65edce'],
 bait:['外卖诱饵','丢饭引开追兵和猫狗',12,'#ffa06f'],
 wall:['打灰筑墙','背后筑墙，挡住追兵',10,'#97d9ff'],
 cats:['猫群召唤','三只猫扑倒附近追兵',14,'#ffa6cc']
};
const tasks={blast:['炸丹炉','冲撞金圈'],steal:['偷外卖','跑过金圈'],claim:['占地盘','留在圈内'],home:['撤离','回到出生点']};
const incidents={aunt:'阿姨暴走！快跑',radio:'广#播% · 追兵断线',rain:'雨夜 · 路滑视野短',bus:'校车堵门 · 绕行'};
const spawns=[[1394,834,'东南操场'],[592,484,'西北操场'],[1970,813,'东区操场'],[918,695,'滨河路'],[1300,683,'湖畔广场'],[1724,846,'东区大门']];
function shuffle(arr,rng){
 const a=arr.slice();
 for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a;
}
function draft(seed){
 const rng=N.util.mulberry32('nit-deal-'+seed);
 return {seed,deck:shuffle(Object.keys(skills),rng).slice(0,3),spawn:shuffle(spawns,rng)[0],
   order:shuffle(['blast','steal','claim'],rng),events:shuffle(Object.keys(incidents),rng)};
}
// 按建筑基座与湖岸生成可达路网。限时障碍不写入静态路网。
let graph;
function roads(clear){
 if(graph)return graph;
 const nodes=[],by=new Map();
 for(let y=192;y<1190;y+=12)for(let x=72;x<2040;x+=12){
   if(!clear(x,y,11))continue;
   const v={x,y,links:[]};nodes.push(v);by.set(y*2048+x,v);
   for(const [dx,dy] of [[-12,0],[0,-12],[-12,-12],[12,-12]]){
     const w=by.get((y+dy)*2048+x+dx);
     if(!w||!clear(x+dx*.5,y+dy*.5,11))continue;
     v.links.push(w);w.links.push(v);
   }
 }
 const parts=[],seen=new Set();
 for(const v of nodes)if(!seen.has(v)){
   const part=[v];seen.add(v);
   for(const m of part)for(const n of m.links)if(!seen.has(n)){seen.add(n);part.push(n)}
   parts.push(part);
 }
 const main=parts.sort((a,b)=>b.length-a.length)[0];
 const closest=o=>main.reduce((a,b)=>(a.x-o.x)**2+(a.y-o.y)**2<(b.x-o.x)**2+(b.y-o.y)**2?a:b);
 return graph={closest,main};
}
function init(g,api,plan,ace){
 const {gain,msg,puff,sound,rand,launch,topple,noise,shock,guard,boom,field,visible,clear,prop,arm,open}=api;
 const {p,walls,guards}=g,net=roads(clear);
 const base=net.closest({x:plan.spawn[0],y:plan.spawn[1]});
 const free=v=>g.bodies.every(o=>o===p||dist(o,v)>p.radius+o.radius+1);
 const spawn=[base,...base.links,...base.links.flatMap(n=>n.links)].find(free)||base;
 const r=g.run={...plan,home:{x:spawn.x,y:spawn.y},wave:0,count:0,need:5,stolen:0,claims:0,blasts:0,
   best:0,breaks:2,bonus:0,progress:0,cd:[0,0,0],ace,fx:[],banner:'',until:0,incident:null,nextEvent:16,
   eventIndex:0,nextSquad:6,safe:0,route:[],nextPath:0};
 Object.assign(p,r.home);p.home={...r.home};
 function say(s,seconds=2.4){r.banner=s;r.until=g.clock+seconds}
 const guide=new Map();
 function walkable(a,b,pad=8){
   if(!visible(a,b,pad))return false;
   const n=Math.ceil(dist(a,b)/5);
   for(let i=1;i<=n;i++)if(!g.land(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n))return false;
   return true;
 }
 g.walkable=walkable;
 function mark(o){
   r.target={x:o.x,y:o.y};r.progress=0;r.fuse=0;r.nextPath=0;
   guide.clear();guide.set(o,null);
   for(const v of guide.keys())for(const n of v.links)if(!guide.has(n))guide.set(n,v);
 }
 function next(){
   const here=net.closest(p);
   const choices=net.main.filter(v=>{
     const d=dist(v,here);
     return d>225&&d<440&&dist(v,r.home)<810&&(r.wave!==2||dist(v,r.home)>330)&&clear(v.x,v.y,16)&&(!r.target||dist(v,r.target)>155);
   });
   if(!choices.length){
     for(const v of net.main)if(dist(v,here)>160&&dist(v,here)<465)choices.push(v);
   }
   mark(choices[Math.floor(rand(0,choices.length))]||spawn);
 }
 function route(){
   if(g.clock<r.nextPath)return;
   r.nextPath=g.clock+.14;
   let v=net.closest(p);r.route=[];
   while(v&&r.route.length<38){r.route.push(v);v=guide.get(v)}
   const blocked=r.route.findIndex(v=>!clear(v.x,v.y,8));
   if(blocked>=0){
     const first=r.route[0],prev=new Map([[first,null]]);
     for(const q of prev.keys()){
       if(r.route.indexOf(q)>blocked){
         const path=[];for(let a=q;a;a=prev.get(a))path.unshift(a);
         r.route=path.concat(r.route.slice(r.route.indexOf(q)+1));break;
       }
       if(prev.size>240)break;
       for(const n of q.links)if(!prev.has(n)&&clear(n.x,n.y,8))prev.set(n,q);
     }
   }
 }
 function round(i){
   r.wave=i;r.count=0;r.need=5+i;r.task=r.order[i]||'home';
   if(i===3){mark(spawn);say('撤离！沿绿线跑回'+r.spawn[2],4);sound('escape')}
   else{next();say((i?'第 '+(i+1)+' 波':r.spawn[2])+' · '+tasks[r.task][1]+' × '+r.need,3)}
   r.nextSquad=g.clock+(i?1:6);
 }
 round(0);route();
 function scoreTarget(b=r.target){
   if(r.task==='blast')r.blasts++;
   if(r.task==='steal'){r.stolen++;g.report?.('trick','steal');sound('take')}
   if(r.task==='claim'){r.claims++;g.report?.('trick','tag')}
   r.count++;const extra=r.count>r.need;
   if(extra)r.bonus++;
   gain(b,extra?12:7,extra?'加赛双份！':tasks[r.task][0]+' '+r.count+'/'+r.need,9);
   puff(b,'#65ffd9',1.4);noise(b,90);
   if(r.count===r.need)say('达标！撑到换场 · 继续追标拿双份',3);
   next();
 }
 function ignite(o,reach=28){
   if(r.task==='blast'&&!r.fuse&&dist(o,r.target)<reach&&visible(o,r.target)){
     r.fuse=g.clock+.72;sound('fuse');msg(r.target,'快闪！');
   }
 }
 function goal(dt){
   const t=r.target,d=dist(t,p);
   if(r.task==='home'){
     if(d<32&&visible(p,t))api.finish('win');return;
   }
   if(r.task==='blast'){
     if(p.hot>0)ignite(p,32);
     if(!r.fuse)for(const o of g.items)if(!o.carried&&!o.dead&&o.hot>0)ignite(o,32);
     if(r.fuse&&g.clock>=r.fuse){boom({...t});scoreTarget()}
   }else if(r.task==='claim'){
     r.progress=clamp(r.progress+dt*(d<34&&p.down<=0&&visible(p,t)?1:-1.7),0,1.35);
     if(r.progress>=1.35)scoreTarget();
   }else if(d<26&&visible(p,t))scoreTarget();
 }
 function barrier(x,y,wide,type,life){
   for(const flat of [wide,!wide]){
     const a=flat?type==='bus'?36:26:6,b=flat?6:type==='bus'?36:26;
     if(Math.abs(x-p.x)<a+10&&Math.abs(y-p.y)<b+10)continue;
     if(!clear(x,y,6)||!clear(x-a,y-b,4)||!clear(x+a,y+b,4))continue;
     if(g.bodies.some(o=>!o.dead&&!o.carried&&Math.abs(x-o.x)<a+o.radius&&Math.abs(y-o.y)<b+o.radius))continue;
     if(Math.abs(x-r.target.x)<a+12&&Math.abs(y-r.target.y)<b+12)continue;
     walls.push({l:x-a,r:x+a,t:y-b,b:y+b,temporary:type,until:g.clock+life});
     puff({x,y},'#e4eaff');return true;
   }
   return false;
 }
 function cast(i){
   if(r.cd[i]>g.clock||i<0||i>2)return;
   const id=r.deck[i],a=p.aim,dx=Math.cos(a),dy=Math.sin(a);
   if(id==='pot'){
     const o=prop('pot',p.x+dx*21,p.y+dy*21);
     if(!o)return;
     o.skill=true;o.ignore=.2;launch(o,a,298,1);arm(o);
   }else if(id==='rush'){
     p.angle=a;p.dash=.47;p.grip=0;r.rush=g.clock+.47;
     launch(p,a,440,.55);p.spin=0;sound('bike');
   }else if(id==='bait'){
     const b=open(p.x+dx*65,p.y+dy*65)||p;
     field('bait',b,22,6);r.bait={...b,until:g.clock+6};puff(b,'#ffe164');
   }else if(id==='wall'){
     const w=Math.abs(Math.cos(p.angle))>.7;
     if(![24,36,48,60].some(d=>barrier(p.x-Math.cos(p.angle)*d,p.y-Math.sin(p.angle)*d,!w,'wall',5))){
       msg(p,'背后太挤，换个方向');return;
     }
   }else if(id==='sigil'){
     r.fx.push({type:id,x:p.x,y:p.y,vx:365*dx,vy:365*dy,life:2,bounces:3});
   }else{
     for(let j=-1;j<=1;j++)r.fx.push({type:id,x:p.x,y:p.y,angle:a+j*1.1,step:0,cat:true,kind:'animal',vx:0,vy:0,life:5});
   }
   puff(p,'#94fbe9');sound('skill_'+id);g.report?.('skill',id);msg(p,skills[id][0],'#8effef');
   r.cd[i]=g.clock+skills[id][2]*(i===r.ace ? .65 : 1);
 }
 function effects(dt){
   for(const f of r.fx){
     f.life-=dt;
     const cat=f.type==='cats';
     if(cat){
       const target=guards.filter(o=>o.down<=0&&dist(f,o)<240&&visible(f,o)).sort((a,b)=>dist(f,a)-dist(f,b))[0];
       if(target)f.angle=axis(f,target);
       else if(dist(p,f)>65)f.angle=axis(f,p);
       f.step+=dt*20;f.vx=Math.cos(f.angle)*208;f.vy=Math.sin(f.angle)*208;
     }
     if(!clear(f.x+f.vx*dt,f.y,3)){f.vx*=-1;f.bounces--}
     if(!clear(f.x,f.y+f.vy*dt,3)){f.vy*=-1;f.bounces--}
     if(f.bounces<0){f.life=0;continue}
     f.x+=f.vx*dt;f.y+=f.vy*dt;
     if(cat)f.angle=Math.atan2(f.vy,f.vx);else ignite(f);
     for(const o of cat?guards:[...guards,...g.kids]){
       if(o.down>0||dist(o,f)>16||!visible(f,o))continue;
       topple(o,Math.atan2(f.vy,f.vx),172);shock(o,.7);
       if(cat){f.life=0;break}
     }
   }
   r.fx=r.fx.filter(f=>f.life>0);
 }
 function summon(name){
   for(let j=0;j<12;j++){
     const a=p.angle+rand(1.1,5.18);
     const o=guard(name,p.x+Math.cos(a)*164,p.y+Math.sin(a)*164,a+Math.PI,true);
     if(!o)continue;
     Object.assign(o,{state:'detect',timer:2.7,goal:{x:p.x,y:p.y},cat:name==='巡逻猫',expires:g.clock+(name==='阿姨'?12:27)});
     return o;
   }
 }
 function wave(force=false){
   if(g.clock<r.nextSquad||!g.stars)return;
   const tier=g.stars;
   const roster=['保安','宿管','辅导员','巡逻猫','巡逻狗'];
   const count=tier===3?5:tier+1;
   const local=guards.filter(o=>dist(o,p)<280);
   const first=tier===3?2:tier-1;
   const list=tier===3?[2,3,4,0,1]:[first,0];
   let sent=0;
   for(const idx of list){
     if(local.length+sent>=count||guards.length>=11)break;
     if(local.some(o=>o.name===roster[idx])&&idx!==0)continue;
     if(summon(roster[idx]))sent++;
     if(tier<3||sent>=3)break;
   }
   r.nextSquad=g.clock+(sent?(force?6:8):2);
   if(sent){sound('alarm');if(g.clock>r.until)say(tier===3?'辅导员带猫狗出动！':roster[first]+'赶来增援！',1.6)}
 }
 function incident(){
   const id=r.events[r.eventIndex++];
   r.incident=id;r.endEvent=g.clock+(id==='rain'?19:id==='radio'?7:12);
   r.nextEvent=g.clock+rand(40,48);
   if(id==='bus'){
     const site=r.route.slice(4,16).find(v=>barrier(v.x,v.y,Math.abs(p.y-v.y)>Math.abs(p.x-v.x),'bus',9));
     if(!site){r.eventIndex--;r.nextEvent=g.clock+1;r.incident=null;return}
     r.endEvent=g.clock+9;
   }
   if(id==='aunt'){const aunt=summon('阿姨');if(aunt)api.rage(aunt)}
   if(id==='radio')for(const o of guards)o.notice=0;
   say(incidents[id],3);sound('bike');
 }
 function tick(dt){
   for(let i=walls.length-1;i>=0;i--)if(walls[i].until<=g.clock)walls.splice(i,1);
   for(let i=guards.length-1;i>=0;i--){
     const o=guards[i];
     if(o.expires<=g.clock&&(!['chase','call'].includes(o.state)||o.name==='阿姨')){
       guards.splice(i,1);g.bodies.splice(g.bodies.indexOf(o),1);
     }
   }
   if(g.clock-g.last>=4){
     g.combo=0;
     if(g.clock>=(r.coolDownAt||0)){g.chaos=Math.max(0,g.chaos-1);r.coolDownAt=g.clock+.25}
   }
   if(g.clock>=r.endEvent)r.incident=null;
   if(r.wave<3&&g.clock>=(r.wave+1)*60){
     if(r.count<r.need){api.finish('miss');return}
     round(r.wave+1);
   }
   effects(dt);goal(dt);route();
   if(g.clock>=r.nextEvent&&r.eventIndex<4)incident();
 }
 function caught(){
   g.combo=0;g.chaos=Math.max(0,g.chaos-30);
   if(!r.breaks){api.finish('caught');return}
   r.breaks--;p.grip=0;r.safe=g.clock+3;shock(p);field('smoke',p,48,2);
   for(const o of guards)if(dist(o,p)<65){o.credit=1;topple(o,axis(p,o),203)}
   g.combo=0;say('脱身！混乱 −30 · 还剩 '+r.breaks+' 次',2.5);
 }
 function grade(result){
   const rank=g.score+g.escapes*100+r.breaks*350;
   r.grade=result==='win'?(rank>=43000?'S':rank>=23500?'A':'B'):r.wave>=2?'B':'C';
 }
 function takeMeal(o){
   if(r.task==='steal')scoreTarget(o);
   else{r.stolen++;g.report?.('trick','steal');gain(o,3,'顺走外卖');noise(o,75)}
 }
 return {cast,tick,ignite,wave,caught,grade,takeMeal};
}
Object.assign(C,{draft,skills,tasks,initRun:init});
})(window.NLGG);
