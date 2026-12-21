(function(N){
'use strict';
const C=N.chaos,D='#221b37',Y='#ffdf48',R='#fa4660',W='#fff9ee',M='#6bf8dc',TAU=Math.PI*2;
function painter(c){
 const paths=new Map();
 function paint(fill,stroke,width=2.4,p){
   if(fill){c.fillStyle=fill;p?c.fill(p):c.fill()}
   if(stroke){c.strokeStyle=stroke;c.lineWidth=width;p?c.stroke(p):c.stroke()}
 }
 function path(d,f,s=D,l){
   if(!paths.has(d))paths.set(d,new Path2D(d));
   paint(f,s,l,paths.get(d));
 }
 function oval(x,y,r,f,s=null,l=2,ry=r){c.beginPath();c.ellipse(x,y,r,ry,0,0,TAU);paint(f,s,l)}
 function line(x,y,a,b,col,l){c.beginPath();c.moveTo(x,y);c.lineTo(a,b);paint(null,col,l)}
 function box(x,y,w,h,f,r=4,s=D,l=2.4){c.beginPath();c.roundRect(x,y,w,h,r);paint(f,s,l)}
 function text(x,y,str,size,fill=W,stroke=D,l=2){
   c.font='1000 '+size+'px "Microsoft YaHei",system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';
   if(stroke){c.lineWidth=l;c.strokeStyle=stroke;c.strokeText(str,x,y)}
   c.fillStyle=fill;c.fillText(str,x,y);
 }
 function star(x,y,r,color){
   c.save();c.translate(x,y);c.scale(r/10,r/10);path('M0 -12L3 -3L10 0L3 3L0 12L-3 3L-10 0L-3 -3Z',color,D,1.7);c.restore();
 }
 function head(cat,coat){
   if(cat){
     path('M-27 -5Q-35 -34 -28 -36Q-22 -37 -10 -26Q0 -29 12 -25Q24 -38 29 -35L28 -6Q37 11 23 19C9 28 -18 26 -26 17Q-36 10 -27 -5Z',coat||'#ffa938',D,3);
     path('M-25 -13L-27 -29L-16 -21M17 -20L26 -29L25 -15','#ff7972','#a64534',1.3);
     path('M-18 -22L-14 -15L-9 -23M-6 -26L0 -14L5 -26M10 -24L13 -16L18 -22M-29 -5L-19 0L-30 3M30 -6L22 -2L31 0','#cf5a28',null);
     path('M-29 9Q-19 12 -11 5Q0 -4 13 5Q22 11 29 7C27 26 -21 30 -29 9Z',W,null);
     for(const k of [-1,1]){
       c.save();c.scale(k,1);oval(13,-2,4.1,D,null,0,5.6);oval(14,-4,1.35,'white');
       line(7,-8,17,-12,D,3);oval(20,5,4.6,'#f57553',null,0,2.2);
       line(24,5,36,3,D,1.8);line(24,9,35,13,D,1.8);c.restore();
     }
     path('M-6 8Q0 11 6 8Q6 18 0 18Q-5 17 -6 8Z','#ff6377',D,2);
     path('M-9 6Q-5 12 0 6Q5 12 9 6',null,D,2);
     path('M-3 3Q0 1 3 3L0 6Z','#a74137',D,1.8);
   }else{
     path('M-28 -5Q-35 -25 -16 -32L-21 -37Q-12 -37 -6 -33L0 -39L4 -34Q20 -37 26 -21L32 -18L26 -9L30 7L18 12L-27 12L-33 5L-27 2L-34 -2Z','#382954',D,3);
     oval(-25,4,6,'#f79b6e',D,2.5);oval(25,4,6,'#f79b6e',D,2.5);
     path('M-24 -10L-21 11C-16 26 15 26 22 12L24 -10Z','#ffd5a2',D,2.7);
     path('M-22 -2L-20 11Q-15 20 1 21Q-17 15 -15 -4Z','#ffa778',null);
     path('M-28 -18Q-25 -33 -13 -29Q-5 -33 2 -28Q21 -34 27 -13L32 -8L25 -9L21 0L16 -15L5 -7L7 -17L-9 -5L-8 -14L-21 0L-21 -10L-29 -6Z','#392959',D,2.4);
     path('M-24 -18Q-18 -28 -9 -26L-15 -23L-8 -22L-21 -16L-18 -21Z','#766196',null);
     path('M-27 -16Q-9 -23 25 -19L25 -24Q-7 -30 -27 -21Z','#ff475d',D,1.7);
     for(const k of [-1,1]){
       c.save();c.scale(k,1);oval(11,3,3.3,D,null,0,5.3);oval(12,1,1.2,W);
       line(6,-2,15,-6,D,2.4);oval(16,10,3.5,'#ff876e',null,0,1.7);c.restore();
     }
     path('M-6 11L7 9Q3 18 -6 11Z',W,D,1.75);
     c.save();c.translate(13,-21);c.rotate(-.18);
     box(-6,-7,12,22,Y,1,D,1.8);line(-3,-4,3,-4,'#d44424',1.4);
     path('M0 -2L-3 4L3 3L-1 10',null,'#c73e31',1.9);c.restore();
   }
 }
 function portrait(cat,coat){
   c.save();c.translate(280,207);c.scale(cat?-4.69:4.69,4.69);c.rotate(-.13);
   c.lineJoin=c.lineCap='round';
   star(-38,-16,6,W);star(39,-24,4.5,Y);star(42,13,5,W);
   path('M-5 23Q-30 4 -45 19L-37 20L-41 28Q-22 18 -9 30Z',R);
   path('M-26 38Q-23 18 -10 15L13 14Q25 20 28 38Z',cat?(coat||'#ffac37'):'#8f6ce6',D,3);
   path('M-7 20L15 19L-4 38L-14 38L-1 25Z',W);
   path('M-20 17Q2 27 21 14L18 24L3 30L-21 23Z',R);
   head(cat,coat);
   if(cat){
     oval(-23,29,9,W,D,3);oval(23,28,10,W,D,3);
     for(const x of [-26,-21,20,25])line(x,33,x,37,D,1.5);
     oval(0,30,5,Y,D);line(-2,30,2,30,D,1.2);
   }else{
     oval(20,29,9,'#ffd1a0',D,3);line(18,28,22,28,'#ea8862',1.5);
     c.save();c.translate(-29,24);c.rotate(-.4);
     box(-11,-6,22,16,'#5e49a2',5);
     box(-10,-11,20,9,Y,2);
     path('M-8 -12Q-15 -23 -4 -24L-7 -18Q1 -19 0 -32Q16 -20 7 -12Z','#ff613d',D,2);
     path('M-2 -12L2 -22L4 -12Z',Y,null);c.restore();
   }
   c.restore();
 }
 function thing(id,t=0){
   switch(id){
    case 'bike':
      for(const k of [-15,15]){oval(k,6,9,'#ffffff66',D,3);oval(k,6,6,null,M,1)}
      path('M-15 6L-7 -7L0 6Z M0 6L10 -9L-7 -7 M15 6L9 -14H16 M-8 -7V-12H-12',null,D,4);
      path('M-15 6L-7 -7L0 6Z M0 6L10 -9L-7 -7 M15 6L9 -14',null,'#30e7d3',1.9);oval(0,6,3,Y,D);break;
    case 'pot':
      path('M-12 11L-14 17H-8L-4 11M12 11L14 17H8L4 11','#e58c44');
      box(-18,-5,36,10,Y,3);oval(0,1,14,'#9e69dc',D,2.7,13);box(-13,-11,26,6,Y,2);
      path('M-6 -12L-1 -21L5 -12',R);star(0,3,6,Y);break;
    case 'soup':
      box(-18,-6,36,8,'#9dc3c7',2);path('M-14 -8L-11 11Q0 17 11 11L14 -8Z','#dae9ee');
      oval(0,-8,14,'#f98225',D,2.4,5);line(-3,-7,8,-18,D,3);
      oval(-6,-8,2.5,Y);oval(6,-7,2,'#87d843');line(-6,1,-5,8,'white',3);break;
    case 'foam':
      path('M-6 2Q-14 -11 -16 6M0 -11V-16H9M0 -15L-8 -18',null,D,3.8);box(-8,-12,16,29,'#fb3d4c',6);
      box(-7,-3,14,10,W,1,D,1);path('M-3 5L0 -2L4 5Z',R,null);break;
    case 'desk':
      for(const k of [-13,13]){line(k,0,k,15,D,5);line(k,0,k,15,'#afcfde',1.6)}
      box(-16,-5,32,13,'#c97835',1);
      path('M-19 0L-14 -13H14L19 0Z','#ffbf5a');line(-8,-6,2,-6,'#ffe2a4',2);break;
    case 'meal':
      path('M-8 -6Q-9 -24 0 -14Q9 -24 8 -6',null,D,3);
      path('M-14 14L-11 -9H11L14 14Z',Y);box(-8,-3,16,11,W,4,D,1.6);
      line(-4,1,4,1,D,1.5);line(-3,4,2,4,D,1.5);break;
    case 'food':
      box(-12,-14,24,29,'#fd7f9c',4);line(-11,-9,11,-9,D,2);
      oval(0,5,5,W,D,1.3,4);for(const i of [-1,0,1])oval(i*5,-1-Math.abs(1-i*i)*2,2.3,W,D,1.2);break;
   }
 }
 function person(o,g){
   const player=o===g.p,cat=player?g.role==='cat':o.cat,dog=o.name==='巡逻狗'||o.kind==='animal'&&!cat;
   const tint=player?'#9567f2':o.kind==='guard'?({'阿姨':'#ff773c','宿管':'#df4d89','保安':'#4167be','辅导员':'#833fde'})[o.name]:['#56a8fc','#fc8166','#50d2af','#e596ec','#f3b035'][o.color];
   const stride=Math.sin(o.step)*Math.min(1,C.speed(o)/28);
   c.save();c.scale(Math.cos(o.angle)>=0?1:-1,1);
   if(o.down>0)c.rotate(-1.35);
   c.translate(0,-Math.abs(stride)*1.6);
   if(player)path('M0 -6Q-11 -10 -21 -4L-16 -3L-20 1Q-10 -4 0 -2Z',R,D,1.3);
   if(cat||dog){
     c.save();c.translate(-6,-1);c.rotate(.25*Math.sin(g.clock*6));
     path('M0 2Q-10 3 -10 -6',null,D,5);path('M0 2Q-10 3 -10 -6',null,'#ffb136',2.8);c.restore();
     oval(-1,0,9,'#ffb64c',D,1.5,5);
     for(const d of [-1,1])line(4*d,2,(5+stride*3)*d,5,D,3);
     c.translate(4,-5);c.scale(.29,.29);
     if(cat)head(true,player?g.coat:null);
     else{oval(0,0,28,'#ffc781',D,4);for(const k of [-1,1]){oval(k*23,-8,10,'#ac643e',D,4,18);oval(k*10,-2,4,D)}oval(0,7,6,D)}
   }else{
     for(const d of [-1,1])line(d*1.4,0,(2.4+stride*3)*d,5,D,3.4);
     box(-5,-8,10,11,tint,3,D,1.5);
     line(-3,-6,3,0,W,1.4);
     line(4,-4,8,-3+stride*3,D,3.5);oval(8,-3+stride*3,1.7,'#ffd2ac');
     if(o.state==='film'){box(7,-12,5,8,'#4e658c',1,D,1);oval(9,-10,1,W)}
     if(player){c.translate(1,-11);c.scale(.32,.32);head(false)}
     else{
       oval(0,-10,7,'#ffcca0',D,1.4,6.6);
       path('M-7 -8Q-11 -18 0 -18Q8 -18 8 -12L2 -14L-2 -11L-2 -14Z',D,D,1.2);
       oval(-1,-9,.87,D);oval(4,-9,.87,D);
       if(o.kind==='guard'){
         box(-8,-19,16,6,tint,3,D,1.5);line(-4,-13,9,-13,D,2);oval(1,-16,1.6,Y);
         if(o.name==='阿姨'){line(7,-2,11,-10,D,2);oval(12,-11,3,'#ceeff8',D,1.2)}
       }else if(o.state==='flee')oval(2,-6,1.5,D);
     }
   }
   c.restore();
 }
 return {portrait,thing,person,box,oval,line,text,path,star};
}
function createView(cv,image){
 const c=cv.getContext('2d'),{person,thing,box,oval,line,text,star}=painter(c);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const mobile=matchMedia('(pointer:coarse)').matches;
 const cap=mobile?78:148;
 const camera={x:0,y:0,z:1},dust=[];
 let w=0,h=0,dpr=1,shake=0;
 function resize(){
   w=cv.clientWidth;h=cv.clientHeight;dpr=Math.min(devicePixelRatio||1,mobile?1.5:2);cv.width=w*dpr;cv.height=h*dpr;
 }
 resize();addEventListener('resize',resize);
 function effect(e){
   if(e.type==='hit')shake=Math.max(shake,e.power);
   if(e.type==='ring'&&!reduced.matches)dust.push({...e,age:0,life:.23});
   if(e.type==='word'||e.type==='flash'){
     const level=dust.filter(o=>o.type==='word'&&C.dist(o,e)<60&&o.age<.4).length;
     if(level<2||e.type==='flash')dust.push({...e,age:0,life:e.type==='flash'? .24:.85,offset:level*13});
   }
   if(e.type==='burst'){
     for(let i=0;i<e.power*(reduced.matches?3:mobile?7:12);i++){
       const a=Math.random()*TAU,d=20+Math.random()*62;
       dust.push({...e,vx:d*Math.cos(a),vy:d*Math.sin(a)-32,life:.27+Math.random()*.24,age:0,spark:i%3===1});
     }
   }
   if(dust.length>cap)dust.splice(0,dust.length-cap);
 }
 function clear(){dust.length=0;shake=0}
 function cursor(x,y){return {x:camera.x+(x-w/2)/camera.z,y:camera.y+(y-h/2)/camera.z}}
 function draw(g,dt,snap=false,preview=false){
   const p=g.p,z=camera.z=preview?Math.max(w/2020,h/1220):Math.max(w/1950,h/1180,Math.min(w/306,h/331));
   const toX=preview?1050:C.clamp(p.x+p.vx*.125,w/2/z,2048-w/2/z),toY=preview?650:C.clamp(p.y+p.vy*.105,h/2/z,1346-h/2/z);
   const f=snap?1:1-Math.exp(-dt*10);
   camera.x+=(toX-camera.x)*f;camera.y+=(toY-camera.y)*f;
   const jolt=()=>reduced.matches?0:(Math.random()-.5)*shake*8;
   shake*=Math.exp(-dt*13);
   c.setTransform(z*dpr,0,0,z*dpr,(w/2-camera.x*z+jolt())*dpr,(h/2-camera.y*z+jolt())*dpr);
   c.lineCap=c.lineJoin='round';
   c.fillStyle='#c5e3ee';c.fillRect(-10,-10,2068,1366);
   c.drawImage(image,0,0,2048,1346);
   if(preview)return;
   const r=g.run,goal=r.target,home=r.task==='home',accent=home?M:Y;
   if(r.incident==='rain'){
     c.fillStyle='#17265379';c.fillRect(-10,-10,2068,1366);
     for(let i=0;i<88;i++){
       const x=camera.x+((i*173+g.clock*62)%800)-400,y=camera.y+((i*233+g.clock*298)%650)-325;
       line(x,y,x+2,y+9,'#d1f2ff99',.75);
     }
   }
   // 地面路标绕开建筑，箭头指向下一个转角。
   const route=r.route;
   for(let i=1;i<route.length;i++){
     const v=route[i];
     if(C.dist(p,v)>21&&C.dist(goal,v)>24)oval(v.x,v.y,1.9+(Math.floor(g.clock*9)%5===i%5?.85:0),accent,D,.72);
   }
   c.save();c.translate(goal.x,goal.y);
   const radius=r.task==='claim'?34:home?32:25;
   oval(0,0,radius,home?'#4bfddb68':'#ffde4561',D,3.6);
   c.setLineDash([7,3]);c.lineDashOffset=-g.clock*13;
   oval(0,0,radius,null,accent,2.6);c.setLineDash([]);
   if(r.progress>0){c.beginPath();c.arc(0,0,radius-4,-TAU/4,TAU*(r.progress/1.35-.25));c.strokeStyle=M;c.lineWidth=4;c.stroke()}
   if(r.task==='steal'||r.task==='blast'){
     c.save();c.translate(0,-2+Math.sin(g.clock*5)*2);c.scale(.78,.78);thing(r.task==='steal'?'meal':'pot');c.restore();
   }else{
     line(-4,10,-4,-14,D,3);box(-4,-14,16,10,accent,2,D,1.8);oval(-4,10,5,D,null,0,2);
   }
   text(0,-radius-9,r.fuse?'要炸了！':home?'跑回这里':C.tasks[r.task][1],9.4,r.fuse?R:accent,D,3);
   c.restore();
   for(const o of g.walls)if(o.temporary){
     const bus=o.temporary==='bus',len=Math.max(o.r-o.l,o.b-o.t);
     c.save();c.translate((o.l+o.r)/2,(o.t+o.b)/2);if(o.b-o.t>o.r-o.l)c.rotate(Math.PI/2);
     if(o.until-g.clock<1)c.globalAlpha=.6;
     box(-len/2,-8,len,16,bus?'#ffb321':'#ac8380',bus?4:1);
     for(let x=-len/2+3;x<len/2-7;x+=11)box(x,-6,9,bus?7:4,bus?'#7fe6ff':'#f1c1a1',1,D,.9);
     if(bus)for(const x of [-23,23])oval(x,8,4,D,W,1);
     else for(let x=-len/2+7;x<len/2-7;x+=11)box(x,1,9,5,'#f1c1a1',1,D,.9);
     c.restore();
   }
   const visible=o=>Math.abs(o.x-camera.x)<w/2/z+50&&Math.abs(o.y-camera.y)<h/2/z+50;
   for(const b of g.gates){
     if(!visible(b))continue;
     c.save();c.setLineDash([4,4]);oval(b.x,b.y,24,'#ffcf2722','#fffdce',1.4,13);c.restore();
   }
   for(const b of g.bushes)if(visible(b)){
     oval(b.x,b.y+3,b.r+3,'#195f4c77',null,0,12);
     for(const [dx,dy,l] of [[-11,0,10],[12,0,10],[-2,-6,13],[1,4,11]]){
       oval(b.x+dx,b.y+dy,l,'#269771','#126747',1.2,l*.87);
       oval(b.x+dx,b.y+dy-3,l*.75,'#6acc64',null,0,l*.52);
       line(b.x+dx-4,b.y+dy-4,b.x+dx-1,b.y+dy-6,'#beed82',1.6);
     }
   }
   for(const b of g.guards)if(visible(b)||C.dist(b,p)<250){
     if(b.down>0)continue;
     const chase=['chase','call'].includes(b.state)||b.rageUntil>g.clock;
     c.beginPath();c.moveTo(b.x,b.y);
     for(let j=-16;j<=16;j+=mobile?2:1){
       const a=b.angle+j*.045,r=g.ray(b,a,b.range||125);
       c.lineTo(b.x+Math.cos(a)*r,b.y+Math.sin(a)*r);
     }
     c.closePath();c.fillStyle=chase?'#ff1a452e':'#ffda302a';c.fill();
     c.strokeStyle=chase?'#d21e4c9e':'#fff9a8bb';c.lineWidth=.9;c.stroke();
   }
   for(const f of g.fields){
     if(f.type==='soup'){
       oval(f.x,f.y,f.r,'#eca32ccc','#ffe384',1.7,f.r*.83);
       for(let i=0;i<9;i++)oval(f.x+Math.sin(i*3)*32,f.y+Math.cos(i*1.5)*26,3,i%3?'#fff1a9':'#79bd39');
     }
     if(f.type==='bait'){oval(f.x,f.y,17,'#ffc34477',W,1.3,9);for(let i=0;i<9;i++)oval(f.x+Math.sin(i*3)*10,f.y+Math.cos(i*4)*7,2,'#bc7337',D,.45)}
     if(f.type==='flash'){oval(f.x,f.y,f.r*Math.min(1,f.age*4),'#ffeb6b66','#fff9cb',2);star(f.x,f.y,22*f.life*3,Y)}
   }
   const nearest=!p.held&&!p.bike&&g.nearby(false);
   const all=g.bodies.filter(o=>!o.dead&&!o.carried&&visible(o)).sort((a,b)=>a===p?1:b===p?-1:a.y-b.y);
   const labels=[];
   for(const o of all){
     const isP=o===p;
     c.save();c.translate(o.x,o.y);
     oval(0,4,o.radius+2,'#24162d44',null,0,3.8);
     if(o.kind==='item'){
       if(nearest===o)oval(0,2,14,'#ffec4a66',W,1.45,9);
       c.save();c.rotate(o.angle);c.scale(.55,.55);
       c.shadowColor='white';c.shadowBlur=3*z;thing(o.id);c.restore();
       if(nearest===o&&(!g.hunt||C.dist(p,o)>24))text(0,-19,C.names[o.id],8.2,Y,D,2.7);
       if(o.fuse>0){oval(0,-15,5,R,W,1);text(0,-15,Math.ceil(o.fuse*10),6,W,null)}
       if(o.block>0){
         line(-10,7,10,7,D,3.4);line(-10,7,10,7,M,1.3);
         text(0,-17,(o.id==='desk'?'掩体 ':'堵门 ')+Math.ceil(o.block),7.6,M);
       }
     }else{
       if(isP){
         if(g.hunt)oval(0,-6,15,'#60ffe32e',M,1.3);
         oval(0,3,13,'#71ffff35',p.grip>0?R:W,1.6,7);
         if(p.dash>0||C.speed(p)>157){
           for(let i=-1;i<=1;i++)line(-5*Math.cos(p.angle),i*5,-29*Math.cos(p.angle)+i*4,-29*Math.sin(p.angle)+i*4,i?W:Y,1.4);
         }
         if(p.bike||r.rush>g.clock){c.save();c.scale(.7,.7);thing('bike');c.restore();c.translate(0,-7)}
         if(p.hidden)c.globalAlpha=.7;
         c.shadowColor='white';c.shadowBlur=3*z;
       }
       person(o,g);c.shadowBlur=0;
       if(o.down>0){star(6,-11,3,Y);star(-4,-13,2,W)}
       if(isP){
         c.globalAlpha=1;
         if(p.held){
           c.save();c.translate(0,-28);c.scale(.52,.52);thing(p.held.id);c.restore();
           for(let i=1;i<7;i++)oval(14*Math.cos(p.aim)*i,14*Math.sin(p.aim)*i,1.9-i*.15,W,D,.6);
         }else if(p.hidden)text(0,-28,'隐蔽',8,M);
         else if(p.grip>0){
           box(-15,-30,30,5,D,2,null);box(-14,-29,28*p.grip/1.2,3,R,1,null);
           text(0,-36,'快冲！',8,Y);
         }else{
           const y=-31+1.5*Math.sin(g.clock*6);
           c.beginPath();c.moveTo(-5,y);c.lineTo(5,y);c.lineTo(0,y+5);c.closePath();c.fillStyle=M;c.fill();c.strokeStyle=D;c.lineWidth=1.4;c.stroke();
         }
       }else if(o.kind==='guard'){
         if(C.dist(o,p)<24||labels.some(v=>Math.abs(v.x-o.x)<35&&Math.abs(v.y-o.y)<12)){
           c.restore();continue;
         }
         labels.push(o);
         const ch=o.state==='chase'||o.state==='call';
         const rage=o.rageUntil>g.clock;
         const label=rage?'暴走阿姨':o.state==='call'?'呼叫支援':o.name+(ch?'!':o.state==='search'?'?':'');
         text(0,-25,label,7.6,ch||rage?'#ffec87':W,ch||rage?'#bb183b':D,2.5);
         if(rage)star(10,-14,4.2,R);
       }else if(o.kind==='student'&&o.state==='startle'){
         text(0,-24,'!',12,Y,D,3);
       }else if(o.kind==='student'&&o.state==='watch'){
         text(0,-24,'?',10,W,D,3);
       }else if(o.kind==='animal'&&['contest','defend'].includes(o.state)){
         text(0,-21,o.state==='contest'?'抢！':'护食',7,o.cat?Y:M,D,2.3);
       }
     }
     c.restore();
   }
   for(const f of r.fx){
     c.save();c.translate(f.x,f.y);
     if(f.type==='cats'){oval(0,0,13,'#7affde65',M,1);person(f,g);star(0,-19,4,M)}
     else{c.rotate(g.clock*9);oval(0,0,10,'#be91ff95',W,1.2);box(-5,-9,10,18,Y,1);text(0,0,'弹',8,R,null)}
     c.restore();
   }
   for(const f of g.fields)if(f.type==='smoke'){
     if(!visible(f))continue;
     c.globalAlpha=Math.min(1,f.life*2);
     for(let i=0;i<(mobile?8:13);i++)oval(f.x+Math.sin(i*8+f.age*.72)*f.r*.65,f.y+Math.cos(i*1.4-f.age)*f.r*.61,f.r*.39+i%4,i%2?'#fbffff80':'#cadaef9e');
     c.globalAlpha=1;
   }
   for(let i=dust.length-1;i>=0;i--){
     const o=dust[i],t=(o.age+=dt)/o.life;
     if(t>=1){dust.splice(i,1);continue}
     c.globalAlpha=Math.min(1,(1-t)*4);
     if(o.type==='word')text(o.x,o.y-34-o.offset-t*25,o.text,9.5,o.color||W,D,2.7);
     else if(o.type==='flash')star(o.x+7,o.y-14,5,W);
     else if(o.type==='ring'){
       const rad=6+o.power*31*(1-(1-t)**3);
       oval(o.x,o.y,rad,null,o.color,2.7*(1-t),rad*.81);
     }else{
       const x=o.x+o.vx*o.age,y=o.y+o.vy*o.age+100*o.age*o.age;
       if(o.spark)line(x,y,x+o.vx*.09,y+o.vy*.09,o.color,2.2*(1-t));
       else oval(x,y,2.4*(1-t),o.color,D,.4);
     }
     c.globalAlpha=1;
   }
   if(C.dist(goal,p)>61){
     const ahead=route.filter(v=>C.dist(p,v)<82&&g.walkable(p,v,7)).at(-1)||route[0]||goal;
     const to=C.dist(goal,p)<95&&g.walkable(p,goal)?goal:ahead;
     c.save();c.translate(p.x,p.y);c.rotate(C.axis(p,to));
     c.translate(46+Math.sin(g.clock*6)*2,0);
     c.beginPath();c.moveTo(9,0);c.lineTo(-5,8);c.lineTo(-2,0);c.lineTo(-5,-8);c.closePath();
     c.fillStyle=accent;c.fill();c.lineWidth=2;c.strokeStyle=D;c.stroke();c.restore();
   }
   if(g.combo>=3&&g.clock-g.last<1.2)text(p.x,p.y+23,g.combo+' 连锁！',10,Y,D,2.8);
   // 猎手在视口外时只标最近的追击方向，避免遮住路线。
   if(g.hunt){
     let nearest=null,range=Infinity;
     for(const b of g.guards){
       if(!['chase','call'].includes(b.state)||b.down>0)continue;
       const d=C.dist(b,p);
       if(d<range){nearest=b;range=d}
     }
     if(nearest){
       const angle=C.axis(p,nearest),dx=Math.cos(angle),dy=Math.sin(angle);
       const step=Math.min(range-24,Math.max(48,Math.min((w*.43/z)/Math.abs(dx),(h*.32/z)/Math.abs(dy))));
       if(step>26){
         c.save();c.translate(p.x+step*dx,p.y+step*dy);c.rotate(angle);
         c.beginPath();c.moveTo(-6,0);c.lineTo(5,-6);c.lineTo(5,6);c.closePath();
         c.fillStyle=R;c.fill();c.lineWidth=1.5;c.strokeStyle=W;c.stroke();c.restore();
       }
     }
   }
   if(r.safe>g.clock)oval(p.x,p.y-5,18,'#70ffef27',M,1.35);
 }
 return {draw,cursor,clear,effect,cap,get count(){return dust.length}};
}
C.icon=(cv,id)=>{
 const ctx=cv.getContext('2d'),{thing,box,text,line,oval,star,person}=painter(ctx);
 ctx.lineJoin=ctx.lineCap='round';ctx.translate(cv.width/2,cv.height/2);ctx.scale(cv.width/60,cv.width/60);
 if(id==='pot')thing('pot');
 if(id==='rush'){thing('bike');line(-26,-9,-16,-9,W,2);line(-22,-15,-9,-15,D,2)}
 if(id==='bait'){thing('meal');star(16,-9,6,W);star(-18,6,5,M)}
 if(id==='wall'){
   for(let i=0;i<3;i++)for(let j=-1;j<=1;j++)box(j*15-10+i%2*6,i*12-17,15,12,i===1?'#df674b':'#ff9760',2);
 }
 if(id==='cats'){
   for(const k of [-1,1,0]){
     ctx.save();ctx.translate(k*13-5,9-Math.abs(k)*10);ctx.scale(k?1:1.5,k?1:1.5);
     person({cat:true,kind:'animal',angle:0,step:0,vx:0,vy:0},{clock:0});ctx.restore();
   }
 }
 if(id==='sigil'){
   ctx.rotate(.35);box(-12,-22,24,44,Y,3);line(-7,-16,7,-16,R,3);text(0,2,'弹',18,R,D,.5);star(-18,0,5,W);star(18,-10,6,M);
 }
};
C.view=createView;
C.portrait=(canvas,cat,coat)=>painter(canvas.getContext('2d')).portrait(cat,coat);
})(window.NLGG);

