// NIT 校园物理胡闹。物理单位为底图像素，游戏与模拟器存档完全隔离。
(function(N){
'use strict';
const TAU=Math.PI*2;
const names={meal:'外卖',bike:'共享单车',pot:'丹炉',soup:'汤桶',foam:'灭火器',desk:'课桌',food:'猫粮'};
const kinds=Object.keys(names);
const spec={meal:[6,.64],bike:[10,1.24],pot:[8,1.12],soup:[8,1],foam:[7,.78],desk:[10,1.55],food:[6,.55]};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const axis=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const speed=o=>Math.hypot(o.vx,o.vy);
const between=(p,r)=>p.x>=r.l&&p.x<=r.r&&p.y>=r.t&&p.y<=r.b;
const inside=(x,y,poly)=>{
  let inPoly=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inPoly=!inPoly;
  }
  return inPoly;
};
// 线段与楼体的相交区间同时用于视线裁剪和绕障。
function ray(p,dx,dy,range,walls,pad=0){
  for(const w of walls){
    const l=w.l-pad,r=w.r+pad,t=w.t-pad,b=w.b+pad;
    if(p.x<l&&dx<=0||p.x>r&&dx>=0||p.y<t&&dy<=0||p.y>b&&dy>=0)continue;
    const a=(l-p.x)/(dx||1e-8),z=(r-p.x)/(dx||1e-8),u=(t-p.y)/(dy||1e-8),v=(b-p.y)/(dy||1e-8);
    const enter=Math.max(0,Math.min(a,z),Math.min(u,v));
    if(enter<range&&enter<=Math.min(Math.max(a,z),Math.max(u,v)))range=enter;
  }
  return range;
}
function create(role='student',seed=71,ace=0){
 let rules;
 const map=N.data.campusMap,random=N.util.mulberry32('nit-play-'+seed);
 const rand=(l,h)=>l+(h-l)*random();
 const walls=[],gates=[],bushes=[],bodies=[],guards=[],kids=[],items=[],wild=[],fields=[];
 const g={role,clock:0,left:240,chaos:0,heat:0,stars:0,score:0,combo:0,last:-9,escapes:0,
   walls,gates,bushes,bodies,guards,kids,items,wild,fields,events:[],chains:new Set(),feed:[],pressure:0,ending:null,freeze:0};
 // 底图是斜投影，实体碰撞取一层建筑基座，避开屋顶覆盖的街道。
 for(const h of map.hotspots){
   const [x,y]=h.anchor;
   if(h.type==='gate'||h.type==='canteen')gates.push({type:h.type,x,y:y+(h.type==='canteen'?h.rect[3]*.46:0)});
   if(['gate','link'].includes(h.type)||h.type==='field'&&h.id!=='se_gym')continue;
   const [l,t,w,d]=h.rect;
   walls.push({id:h.id,l:l+w*.13,r:l+w*.87,t:t+d*.34,b:t+d*.9});
 }
 const areas=map.campusBounds.map(o=>o.poly);
 // 湖岸只约束地面，不会挡住追兵视线。保留水面两侧的通路。
 const lake=[[1102,887],[1151,880],[1191,929],[1232,907],[1271,875],[1305,957],[1262,958],[1204,1014],[1171,1022],[1136,988]];
 const land=(x,y)=>(areas.some(poly=>inside(x,y,poly))||y>604&&y<697&&x>760&&x<1338)&&
   !(x>1100&&x<1306&&y>873&&y<1023&&inside(x,y,lake));
 const clear=(x,y,r=8)=>land(x,y)&&!walls.some(w=>x>w.l-r&&x<w.r+r&&y>w.t-r&&y<w.b+r);
 function open(x,y,r=8,space=false){
   for(let i=0;i<125;i++){
     const d=8*Math.sqrt(i),a=2.4*i,px=x+Math.cos(a)*d,py=y+Math.sin(a)*d;
     if(clear(px,py,r)&&(!space||bodies.every(b=>Math.hypot(b.x-px,b.y-py)>r+b.radius+3)))return {x:px,y:py};
   }
   return null;
 }
 function body(kind,x,y,r,mass,extras={}){
   const spot=open(x,y,r+1,true);
   if(!spot)return null;
   const o={kind,...spot,home:spot,vx:0,vy:0,mass,radius:r,angle:0,down:0,hot:0,slip:0,spin:0,step:0,stun:0,credit:0,...extras};
   bodies.push(o);return o;
 }
 const p=g.p=body('player',1394,834,role==='cat'?6.2:7.5,1.2,{dash:0,cool:0,grip:0,aim:0,held:null,bike:null,hidden:false});
 const emit=(type,o,props={})=>{
   if(g.events.length<128)g.events.push({type,x:o.x,y:o.y,...props});
 };
 const cooldown=new Map(),cover=new Set();
 function post(key,group,text,interval=6){
   if(g.clock<(cooldown.get(key)||0))return;
   cooldown.set(key,g.clock+interval);
   if(g.feed.length>=3)g.feed.shift();
   g.feed.push({group,text,at:g.clock});
 }
 function chain(key,o,line,group,chat){
   g.chains.add(key);g.report?.('trick',key);
   if(dist(p,o)>335||g.clock<(cooldown.get(key)||0))return;
   post(key,group,chat,5);msg(o,line,'#89ffe4');
   emit('ring',o,{color:'#79f5dc',power:.8});
 }
 function free(o){
   cover.delete(o);o.mass=spec[o.id][1];o.block=0;
 }
 function anchor(o,seconds){
   o.block=seconds;o.mass=Infinity;o.hot=0;
   o.vx=o.vy=o.spin=o.angle=0;cover.add(o);
   sound('thud');puff(o,'#ffcc8d',.55);
 }
 // 单车、落地课桌和烟幕对追兵与视野锥使用同一条遮挡射线。
 function sight(o,a,range){
   const dx=Math.cos(a),dy=Math.sin(a);
   let limit=ray(o,dx,dy,range,walls);
   function clip(q,r){
     const x=q.x-o.x,y=q.y-o.y,d=x*dx+y*dy,h=r*r-(x*dy-y*dx)**2;
     if(h<=0)return;
     const span=Math.sqrt(h);
     if(d+span>=0)limit=Math.min(limit,Math.max(0,d-span));
   }
   for(const v of cover)clip(v,v.radius+1);
   for(const v of fields)if(v.type==='smoke')clip(v,v.r);
   return limit;
 }
 const msg=(o,text,color)=>emit('word',o,{text,color});
 const puff=(o,color,power=1)=>emit('burst',o,{color,power});
 const sound=id=>emit('sound',p,{id});
 function gain(o,n,text,heat=n*.82){
   if(g.ending)return;
   g.combo=g.clock-g.last<4?g.combo+1:1;g.last=g.clock;
   g.run.best=Math.max(g.run.best,g.combo);
   const delta=Math.round(n*multiplier());
   g.chaos=Math.min(100,g.chaos+delta);g.heat=Math.min(100,g.heat+heat*.63);
   g.score+=delta*10;msg(o,text+' +'+delta,'#ffe148');
 }
 function multiplier(){return Math.min(3,1+Math.floor(g.combo/3)*.25)}
 function finish(result){
   if(g.ending)return;
   if(result==='win')g.score+=Math.floor(g.left)*10;
   g.ending=result;rules.grade(result);emit('end',p,{result});
 }
 function prop(id,x,y){
   const [r,m]=spec[id],o=body('item',x,y,r,m,{id,fuse:0,spent:false,block:0});
   if(o)items.push(o);return o;
 }
 function student(x,y){
   const o=body('student',x,y,6,1,{state:'walk',angle:rand(-3,3),color:Math.floor(rand(0,5)),timer:rand(.6,2)});
   if(o)kids.push(o);
 }
 function guard(name,x,y,angle,backup=false){
   const o=body('guard',x,y,7.5,1.24,{name,state:'patrol',angle,base:angle,look:angle,seen:0,notice:0,alarm:0,called:false,backup,timer:0});
   if(o)guards.push(o);return o;
 }
 function pet(x,y,cat){
   const o=body('animal',x,y,5,.7,{cat,state:'roam',angle:rand(-3,3),nextBark:0});
   if(o)wild.push(o);
 }
 function bush(x,y){
   const spot=open(x,y,12,true);
   if(spot)bushes.push({...spot,r:21});
 }
 const layout=[['soup',1414,834],['pot',1470,834],['bike',1367,857],['meal',1351,811],['desk',1416,876],['food',1455,875],['foam',1387,782]];
 for(const row of layout)prop(...row);
 for(const [x,y] of [[1438,834],[1461,856],[1437,804],[1370,876],[1343,852],[1423,893],[1320,818]])student(x,y);
 guard('保安',1317,923,-.8);guard('保安',576,558,-.6);guard('保安',1865,865,.3);
 pet(1363,773,true);pet(1467,899,false);
 for(const pair of [[1333,887],[1472,787],[1382,736],[1547,910],[1274,722],[1290,882],[1159,862],[1658,813],[1738,847],[1819,884],[1070,922],[884,687],[692,626],[489,436],[625,763],[175,576]])bush(...pair);
 // 把剩余道具放在原地图各校区的可行走区域，避免追逐跑出操场后无物可用。
 const hubs=[[1598,872],[1724,866],[1839,814],[1950,816],[1330,683],[1223,870],[1076,870],[1090,1028],[960,700],[775,702],[580,653],[583,472],[439,423],[427,764],[272,533],[1580,583],[1363,1028]];
 let seq=0;
 for(const [x,y] of hubs){
   for(let i=0;i<5;i++)prop(kinds[seq++%7],x+rand(-75,75),y+rand(-58,58));
   student(x,y);student(x+50,y+14);
   if(seq%10)pet(x-19,y+32,seq%3===0);
 }
 function visible(o,q,pad=0){
   const dx=q.x-o.x,dy=q.y-o.y,len=Math.hypot(dx,dy)||.01;
   return ray(o,dx/len,dy/len,len,walls,pad)>=len;
 }
 const field=(type,o,r,life)=>{
   if(fields.length>=40)fields.shift();
   const f={type,x:o.x,y:o.y,r,life,age:0};fields.push(f);
   return f;
 };
 function nearby(b){
   let best=null,d=b?39:35;
   for(const o of items){
     if(o.dead||o.carried||b&&o.id!=='bike')continue;
     const l=dist(p,o);if(l<d&&visible(p,o)){best=o;d=l}
   }
   return best;
 }
 function launch(o,a,v,seconds=.85){
   o.vx=Math.cos(a)*v;o.vy=Math.sin(a)*v;o.hot=seconds;o.spin=rand(-10,10);
 }
 function drop(throwing){
   const o=p.held||p.bike;if(!o)return;
   const bike=!!p.bike;p.held=p.bike=null;o.carried=false;
   o.x=p.x;o.y=p.y;
   const angle=throwing?p.aim:p.angle+Math.PI;
   for(let i=1;i<=p.radius+o.radius+2;i++){
     const x=p.x+Math.cos(angle)*i,y=p.y+Math.sin(angle)*i;
     if(!clear(x,y,o.radius))break;
     o.x=x;o.y=y;
   }
   launch(o,angle,throwing?(o.id==='desk'?321:409):bike?60:30,throwing?1:0);
   o.ignore=.15;
   if(throwing){
     if(o.id==='pot')arm(o);
     p.vx-=Math.cos(angle)*37;p.vy-=Math.sin(angle)*37;
     sound('throw');puff(p,'#fff6b4',.45);
   }
 }
 function action(key,angle){
   if(g.ending||p.down>0)return;
   if(Number.isFinite(angle))p.aim=angle;
   if(key.startsWith('skill'))return rules.cast(Number(key.slice(-1)));
   if(key==='dash'){
     if(p.cool>0)return;
     const a=Number.isFinite(angle)?angle:p.angle;
     p.dash=.165;p.cool=role==='cat'? .86:1.04;p.angle=a;p.grip=0;
     launch(p,a,p.bike?395:role==='cat'?368:345,.23);p.spin=0;
     puff(p,'#ffea70',.7);sound('dash');
   }else if(key==='ride'){
     if(p.bike){drop(false);sound('bike');return}
     const bike=p.held||nearby(true);if(bike?.id!=='bike')return;
     free(bike);p.held=null;p.bike=bike;bike.carried=true;bike.hot=0;bike.spin=0;
     sound('bike');msg(p,'车铃一响，谁也别想！');
   }else if(key==='use'){
     if(p.bike||p.held){drop(true);return}
     const o=nearby(false);
     if(!o){msg(p,'再靠近一点');return}
     free(o);o.carried=true;o.hot=0;o.spin=0;p.held=o;o.vx=o.vy=0;
     if(o.id==='meal'&&!o.stolen){o.stolen=true;rules.takeMeal(o)}
     sound('take');msg(p,names[o.id]+'到手','#95ffeb');
   }
 }
 function shock(o,n=1){
   if(g.clock>=(g.nextHit||0)||n>1.4){
     g.freeze=Math.max(g.freeze,n*.032);g.nextHit=g.clock+.085;
     emit('hit',o,{power:n});emit('ring',o,{power:n,color:n>1.4?'#ff8c40':'#fffad8'});
   }
   puff(o,'#ffed8d',n);
 }
 function rage(n){
   if(n.rageUntil>g.clock)return;
   n.rageUntil=g.clock+6;n.goal={x:p.x,y:p.y};n.state='detect';n.timer=3;
   msg(n,'谁掀了我的锅！','#ff9a94');sound('aunt');
   post('rage','后厨群','阿姨拎着勺子跑出了校队速度！');
 }
 function noise(o,r){
   for(const n of kids)if(dist(n,o)<r&&visible(n,o)){
     if(n.state!=='flee'&&n.state!=='startle'){n.state='startle';n.timer=.21}
     n.from={x:o.x,y:o.y};n.angle=axis(o,n);
   }
   for(const n of guards)if(dist(n,o)<r*1.6){
     if(n.name==='阿姨'&&(o.id==='soup'||o.id==='meal'||r>=135))rage(n);
     else if(['patrol','return'].includes(n.state)){
       n.state='detect';n.goal={x:o.x,y:o.y};n.timer=1.45;
     }
   }
 }
 function arm(o){if(!o.fuse&&!o.dead){o.fuse=1.14;msg(o,'要开锅了！');sound('fuse')}}
 function spend(o){
   o.dead=true;o.returnAt=g.clock+6;
   if(p.held===o)p.held=null;
 }
 function trigger(o){
   if(o.spent||o.dead)return;
   if(o.id==='pot'){arm(o);return}
   if(o.id==='desk'){
     if(o.block<=0){anchor(o,5);msg(o,'课桌掩体');post('desk','班级群','前排的桌子怎么跑校外去了？')}
     return;
   }
   if(o.id==='bike')return;
   o.spent=true;spend(o);shock(o,.72);noise(o,o.id==='soup'?112:70);
   if(o.id==='soup'){field('soup',o,48,4.8);gain(o,6,'汤洒了！');sound('spill')}
   else if(o.id==='foam'){field('smoke',o,48,4.1);
     const a=Math.atan2(o.vy,o.vx),q={x:o.x+Math.cos(a)*43,y:o.y+Math.sin(a)*43};
     if(visible(o,q))field('smoke',q,32,2.65);
     gain(o,4,'烟雾开道');sound('hiss')}
   else{field('bait',o,22,4.6);gain(o,3,o.id==='meal'?'开饭啦！':'猫粮自助');sound('take')}
 }
 function topple(o,a,v){
   if(o.down>0)return;
   launch(o,a,v,.45);o.down=o===p? .43:.92;
   if(o===p){drop(false);return}
   if(o.credit<=0&&o.kind!=='animal'){
     gain(o,o.kind==='guard'?3:2,o.kind==='guard'?'追兵翻车':'起飞！');
     o.credit=2.5;
   }
 }
 function boom(o){
   g.report?.('trick','boom');
   rules.ignite(o,85);spend(o);field('flash',o,79,.42);shock(o,2);noise(o,140);gain(o,9,'丹炉开花');sound('boom');
   for(const b of bodies){
     if(b.dead||b.carried||dist(o,b)>86||!visible(o,b))continue;
     const a=axis(o,b),v=303-dist(o,b)*1.65;
     if(b.kind==='item'){
       if(b.block>0)free(b);
       launch(b,a,v);
       if(b.id==='pot')b.fuse=b.fuse>0?Math.min(.32,b.fuse):.32;
       else if(b.id!=='desk')trigger(b);
       chain('blast',b,'开锅连锁！','校园群','刚才飞过去的是谁的午饭？');
     }else if(b!==p||p.dash<=0)topple(b,a,v);
   }
 }
 // 追兵只追最后看见的位置。建筑、草丛与灭火器的烟幕都可切断视线。
 function blocked(x,y,r){
   for(const v of cover)if((x-v.x)**2+(y-v.y)**2<(v.radius+r)**2)return true;
   return false;
 }
 function steer(o,angle,v,dt,rate=7){
   if(o.down>0||o.slip>0||o.stun>0)return;
   let a=angle;
   for(const delta of [0,.65,-.65,1.25,-1.25,1.7,-1.7]){
     const x=o.x+Math.cos(angle+delta)*18,y=o.y+Math.sin(angle+delta)*18;
     if(clear(x,y,o.radius)&&!blocked(x,y,o.radius)){a=angle+delta;break}
   }
   o.angle+=turn(o.angle,a)*Math.min(1,dt*13);
   const t=1-Math.exp(-rate*dt);
   o.vx+=(Math.cos(a)*v-o.vx)*t;o.vy+=(Math.sin(a)*v-o.vy)*t;
 }
 function ai(o,dt){
   if(o.down>0||o.slip>0||o.stun>0)return;
   if(o.kind==='guard'){
     const d=dist(o,p),a=axis(o,p);
     const r=g.run;
     if(r.bait?.until>g.clock&&dist(o,r.bait)<195){
       o.state='detect';o.goal=r.bait;o.timer=.7;o.notice=0;steer(o,axis(o,r.bait),dist(o,r.bait)>15?104:0,dt);return;
     }
     o.range=(125+g.stars*8)*(r.incident==='rain' ? .62 : 1);
     const angry=o.rageUntil>g.clock;
     if(angry)o.range*=1.24;
     const inCone=d<o.range&&(Math.abs(turn(o.angle,a))<.72||d<29);
     const sees=g.clock>=r.safe&&r.incident!=='radio'&&!p.hidden&&g.stars>0&&inCone&&sight(o,a,d)>=d;
     if(sees)g.nearest=Math.min(g.nearest,d);
     o.timer-=dt;
     if(sees){
       o.goal={x:p.x,y:p.y};o.seen=g.clock;
       if(o.state!=='chase'&&o.state!=='call'){
         if(o.state!=='detect'){o.state='detect';o.timer=1.2}
         o.notice+=dt;
         if(o.notice>.16){
           o.state='chase';o.alarm=0;o.called=false;
           msg(o,'站住！','#ff9ac0');sound('alarm');
         }
       }
     }else o.notice=0;
     if(o.state==='chase'||o.state==='call'){
       if(!sees&&g.clock-o.seen>.86){
         o.state='search';o.timer=1.6;msg(o,'人呢？');
         if(inCone&&visible(o,p)&&sight(o,a,d)<d){
           if(fields.some(f=>f.type==='smoke'&&dist(f,p)<d+f.r))chain('smoke',p,'烟幕脱身','保卫群','白茫茫一片，追错人了！');
           else chain('cover',p,'卡住视野','班级群','课桌居然能挡住查寝？');
         }
       }
       else{
         o.alarm+=dt;
         if(o.alarm>1.5&&!o.called){
           o.called=true;o.state='call';o.timer=.52;msg(o,'请求支援！');sound('radio');post('radio','保卫群','发现目标，前门留人！');
         }
         if(o.state==='call'&&o.timer<=0){rules.wave(true);o.state='chase'}
         if(sees&&d<o.radius+p.radius+4&&p.dash<=0&&p.down<=0)g.touched=true;
         steer(o,axis(o,o.goal),o.state==='call'?39:angry?153:o.name.startsWith('巡逻')?128:78+g.stars*9,dt,6);return;
       }
     }
     if(o.state==='detect'||o.state==='search'){
       if(o.timer>0){
         const close=dist(o,o.goal)<11;
         steer(o,close?o.angle+dt*3:axis(o,o.goal),close?0:64,dt);return;
       }
       o.state='return';o.called=false;
     }
     if(o.state==='return'){
       if(dist(o,o.home)<12)o.state='patrol';
       else {steer(o,axis(o,o.home),48,dt);return}
     }
     const dir=dist(o,o.home)>34?axis(o,o.home):o.base+Math.sin(g.clock*.96+o.base)*1.2;
     steer(o,dir,16,dt);
   }else if(o.kind==='animal'){
     // 第一只到达的动物守住食物，敌对帮派会尝试抢走它。
     let meal=null,best=340;
     for(const f of fields)if(f.type==='bait'){
       const d=dist(o,f);if(d<best){best=d;meal=f}
     }
     if(!meal){
       o.state='roam';steer(o,dist(o,o.home)>27?axis(o,o.home):o.angle+.35,15,dt);return;
     }
     o.state='rush';
     if(best>23||!visible(o,meal)){steer(o,axis(o,meal),132,dt);return}
     if(!meal.owner||dist(meal.owner,meal)>48||meal.owner.down>0){
       meal.owner=o;
       if(!meal.fed){
         meal.fed=true;gain(meal,4,'猫狗开席');puff(meal,'#ffe172');
         chain('feast',o,o.cat?'猫猫教包场':'狗派开饭','吃货群','我的饭被四条腿的同学签收了！');
         sound(o.cat?'meow':'bark');
       }
     }
     const owner=meal.owner;
     o.state=o.cat===owner.cat?'defend':'contest';
     if(o.state==='contest'&&dist(owner,o)<26&&g.clock>=(meal.truce||0)){
       meal.truce=g.clock+1.1;launch(o,axis(owner,o),132,.26);o.down=.34;
       sound(o.cat?'meow':'bark');shock(o,.55);
       chain('turf',owner,'饭碗保卫战','萌宠群','猫狗两派为一份饭打起来了！');return;
     }
     if(o===owner&&g.clock>=o.nextBark){
       const intruder=guards.find(n=>n.down<=0&&dist(n,o)<32&&visible(o,n));
       if(intruder){
         o.nextBark=g.clock+2;topple(intruder,axis(o,intruder),162);sound(o.cat?'meow':'bark');
         chain('defend',o,'护食挡追兵','萌宠群','这饭值了，附赠保镖！');
       }
     }
     steer(o,axis(o,meal),best>15?42:7,dt);
   }else{
     o.timer-=dt;
     if(o.timer<=0){
       if(o.state==='startle'){o.state='flee';o.timer=rand(.85,1.4)}
       else if(o.state==='flee'){o.state='watch';o.timer=.4}
       else if(o.state==='watch'){
         o.state='film';o.timer=2.1;
         if(dist(p,o)<215&&visible(o,p)){
           emit('flash',o);sound('snap');post('video','围观群','拍到了！谁有另一个机位？',10);
         }
       }else{o.state='walk';o.timer=rand(.8,2);o.angle=rand(-3,3)}
     }
     if(o.state==='film'||o.state==='watch'||o.state==='startle'){
       o.angle=axis(o,o.state==='startle'?o.from:p);steer(o,o.angle,0,dt);
     }else if(o.state==='flee')steer(o,axis(o.from,o),75,dt);
     else steer(o,dist(o,o.home)>45?axis(o,o.home):o.angle,12,dt);
   }
 }
 function player(dt,input){
   const dx=input.x||0,dy=input.y||0,n=Math.hypot(dx,dy);
   p.dash-=dt;p.cool-=dt;
   if(p.dash<=0&&p.down<=0&&p.slip<=0){
     const base=p.bike?202:role==='cat'?144:125;
     const a=n?Math.atan2(dy,dx):p.angle;
     const rate=g.run.incident==='rain'?4.8:p.bike?5.4:role==='cat'?16:10;
     p.angle+=turn(p.angle,a)*Math.min(1,dt*rate*1.5);
     const f=1-Math.exp(-dt*rate),target=base*Math.min(1,n);
     p.vx+=(Math.cos(a)*target-p.vx)*f;p.vy+=(Math.sin(a)*target-p.vy)*f;
     if(p.bike&&speed(p)>127)p.hot=.1;
   }
   p.aim=input.aim??p.angle;
   p.hidden=bushes.some(b=>dist(b,p)<b.r)&&!p.bike&&p.dash<=0;
   if(p.held||p.bike){const o=p.held||p.bike;o.x=p.x;o.y=p.y}
 }
 function move(o,dt){
   const ox=o.x,oy=o.y,r=o.radius;
   o.x+=o.vx*dt;o.y+=o.vy*dt;
   if(!land(o.x,o.y)){
     if(land(ox,o.y)){o.x=ox;o.vx*=-.28}
     else if(land(o.x,oy)){o.y=oy;o.vy*=-.28}
     else{o.x=ox;o.y=oy;o.vx*=-.32;o.vy*=-.32}
   }
   for(const w of walls){
     if(o.x<=w.l-r||o.x>=w.r+r||o.y<=w.t-r||o.y>=w.b+r)continue;
     const dx=o.x-clamp(o.x,w.l,w.r),dy=o.y-clamp(o.y,w.t,w.b),d=Math.hypot(dx,dy);
     if(d>=r)continue;
     if(!d){o.x=ox;o.y=oy;continue}
     const nx=dx/d,ny=dy/d;
     o.x+=nx*(r-d);o.y+=ny*(r-d);
     const impact=-(o.vx*nx+o.vy*ny);
     if(impact<=0)continue;
     const bounce=impact*(o.kind==='item'?1.48:1.15);
     o.vx+=nx*bounce;o.vy+=ny*bounce;
     if(o.hot>0&&impact>91&&o.credit<=0){
       shock(o,.76);noise(o,107);
       if(o.kind==='item')trigger(o);
       if(o===p){p.dash=0;p.hot=0}
       if(!o.dead)gain(o,2,'咚！');o.credit=.55;
     }
   }
   if(!land(o.x,o.y)){o.x=ox;o.y=oy}
   const drag=o.slip>0? .46:o.down>0?3:o.kind==='item'?2.35:0;
   if(drag){const f=Math.exp(-drag*dt);o.vx*=f;o.vy*=f}
   o.step+=speed(o)*dt*.14;
   if(o.kind==='item'){o.angle+=o.spin*dt;o.spin*=Math.exp(-4*dt)}
 }
 function collide(a,b){
   if(a.dead||b.dead||a.carried||b.carried||a===p&&b.ignore>0)return;
   const sum=a.radius+b.radius,dx=b.x-a.x,dy=b.y-a.y;
   if(Math.abs(dx)>=sum||Math.abs(dy)>=sum)return;
   const len=Math.hypot(dx,dy);
   if(len>=sum)return;
   const nx=len?dx/len:1,ny=len?dy/len:0;
   const ma=1/(a===p&&p.dash>0?(role==='cat'?2:3.5):a.mass),mb=1/b.mass;
   if(!ma&&!mb)return;
   const depth=(sum-len)/(ma+mb);
   // 分离冲量不能把贴墙实体推入建筑或湖面。
   const ax=a.x-nx*depth*ma,ay=a.y-ny*depth*ma,bx=b.x+nx*depth*mb,by=b.y+ny*depth*mb;
   if(clear(ax,ay,a.radius-.1)){a.x=ax;a.y=ay}
   if(clear(bx,by,b.radius-.1)){b.x=bx;b.y=by}
   const impact=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
   if(impact<=0)return;
   if(a.block>0||b.block>0){
     const barricade=a.block>0?a:b;
     const other=a===barricade?b:a;
     if(other.kind==='guard'&&impact>40){
       other.stun=.28;chain('roadblock',other,'此路不通','保卫群','谁把路堵了？改走侧门！');
     }
   }
   const impulse=impact*1.53/(ma+mb);
   a.vx-=impulse*nx*ma;a.vy-=impulse*ny*ma;b.vx+=impulse*nx*mb;b.vy+=impulse*ny*mb;
   if(impact<66||!(a.hot>0||b.hot>0))return;
   const hit=a.hot>0?b:a,source=hit===b?a:b;
   const angle=axis(source,hit);
   if(hit.kind==='item'){
     if(hit.block>0){
       if(impact<128){if(source.kind==='item')trigger(source);return}
       free(hit);launch(hit,angle,impact*.78);sound('thud');
     }
     hit.hot=.72;hit.spin=rand(-7,7);
     if(hit.credit<=0){gain(hit,2,'撞飞！');hit.credit=.95}
     if(hit.id==='pot'||hit.id==='soup'||hit.id==='foam'||source.kind==='item'&&hit.id!=='desk')trigger(hit);
   }else if(hit!==p||p.dash<=0)topple(hit,angle,Math.min(290,impact*.88+44));
   if(source.kind==='item'&&!(source.id==='desk'&&speed(source)>90))trigger(source);
   if(hit.kind!=='item'&&(source.id==='bike'||source===p&&(p.bike||g.run.rush>g.clock))){
     chain('bike',hit,'铃响人飞！','骑行群','单车刚刚完成了一次超车。');sound('bike');
   }
   shock(hit);noise(hit,100);
 }
 function updateItem(o,dt){
   o.ignore=(o.ignore||0)-dt;
   if(o.fuse>0&&(o.fuse-=dt)<=0){boom(o);return}
   if(o.carried)return;
   if(o.id==='bike'&&gates.some(door=>dist(door,o)<31)&&o.hot>0&&o.block<=0){
     anchor(o,4);gain(o,9,'单车堵门');g.report?.('trick','gate');noise(o,100);post('bikeGate','骑行群','门口那辆车是谁的？');
   }
   if(o.block>0&&(o.block-=dt)<=0)free(o);
   if(o.hot>0&&o.hot<=dt)trigger(o);
 }
 function tick(dt,input={}){
   if(g.ending)return;
   g.left=Math.max(0,g.left-dt);g.clock+=dt;
   if(!g.left)return finish('timeout');
   if(g.freeze>0){g.freeze-=dt;return}
   g.touched=false;g.nearest=Infinity;player(dt,input);
   rules.tick(dt);if(g.ending)return;
   for(let i=items.length-1;i>=0;i--)if(items[i].skill&&items[i].dead){
     bodies.splice(bodies.indexOf(items[i]),1);items.splice(i,1);
   }
   for(const f of fields){f.age+=dt;f.life-=dt}
   for(let i=fields.length-1;i>=0;i--)if(fields[i].life<=0)fields.splice(i,1);
   const active=[];
   for(const o of bodies){
     if(o.dead){
       if(o.returnAt<g.clock&&dist(o.home,p)>68&&bodies.every(b=>b.dead||dist(b,o.home)>b.radius+o.radius)){
         Object.assign(o,o.home,{dead:false,stolen:false,spent:false,vx:0,vy:0,angle:0,spin:0,hot:0,fuse:0});
       }
       continue;
     }
     o.down-=dt;o.credit-=dt;o.slip-=dt;o.stun-=dt;
     if(o.kind==='item')updateItem(o,dt);
     if(o.dead||o.carried)continue;
     o.hot-=dt;
     if(o.kind!=='guard'&&dist(o,p)>450&&o.hot<=0&&o.down<=0&&
       (o.kind==='student'&&o.state==='walk'||o.kind==='animal'&&o.state==='roam'||o.kind==='item'&&speed(o)<1))continue;
     if(o!==p&&o.kind!=='item')ai(o,dt);
     for(const f of fields){
       if(f.type!=='soup'||o.kind==='item'||o.slip>0||o.lastSoup===f||dist(o,f)>f.r||o===p&&p.dash>0)continue;
       if(!visible(o,f))continue;
       o.lastSoup=f;o.slip=.75;f.slides=(f.slides||0)+1;sound('skid');
       if(f.slides>=2)chain('slip',o,'集体打滑！','食堂群','汤不要钱，溜冰也免费。');
       topple(o,o.angle,119);puff(o,'#ffb32a',.6);
     }
     move(o,dt);active.push(o);
   }
   // 保留求解顺序；沿 X 轴筛掉绝大多数相距很远的物体。
   for(let i=0;i<active.length;i++){
     const a=active[i];
     for(let j=i+1;j<active.length;j++){
       const b=active[j];
       if(Math.abs(a.x-b.x)<a.radius+b.radius)collide(a,b);
     }
   }
   const urgency=Number.isFinite(g.nearest)?clamp(1-g.nearest/175,.16,1):0;
   g.pressure+=(urgency-g.pressure)*Math.min(1,dt*(urgency>g.pressure?8:2.5));
   const chase=guards.some(o=>o.state==='chase'||o.state==='call');
   if(chase)g.hunt=true;
   if(g.hunt&&!chase&&!guards.some(o=>o.state==='search')){
     g.hunt=false;g.escapes++;g.heat=Math.max(0,g.heat-23);gain(p,9,'成功甩掉！',0);sound('escape');post('evade','保卫群',p.bike?'两条腿果然追不上两个轮子。':p.hidden?'搜仔细点，草刚才动了一下。':'人呢？刚刚还在眼前！');
   }
   if(!chase)g.heat=Math.max(0,g.heat-dt*1.28);
   const stars=Math.min(3,Math.max(Math.ceil(g.heat/35),g.clock<6?0:g.run.wave+1));
   if(stars>g.stars)g.run.nextSquad=g.clock;
   g.stars=stars;rules.wave();
   p.grip=clamp(p.grip+dt*(g.touched?1:-1.55),0,1.21);
   if(p.grip>=1.2)rules.caught();
 }
 for(const door of gates)if(door.type==='canteen')guard('阿姨',door.x,door.y+26,-1.6);
 g.land=land;
 rules=N.chaos.initRun(g,{gain,msg,puff,sound,rand,launch,topple,noise,shock,guard,rage,boom,field,visible,clear,prop,arm,open,finish},N.chaos.draft(seed),ace);
 Object.assign(g,{action,tick,nearby,multiplier,visible,ray:sight,clear,land});
 return g;
}
N.chaos={create,names,dist,axis,speed,clamp};
})(window.NLGG);

