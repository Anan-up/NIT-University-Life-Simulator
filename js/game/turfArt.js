(function(N){
'use strict';
const T=N.turf,{dist,axis,clamp}=N.chaos;
const ink='#211936',white='#fffcef',yellow='#ffdf46',mint='#61ffda',tau=2*Math.PI;
const color=i=>T.teams[i]?.color||white;
function tools(c){
 function paint(f,s=ink,w=1.5,shape){
   if(f){c.fillStyle=f;if(shape)c.fill(shape);else c.fill()}
   if(s){c.strokeStyle=s;c.lineWidth=w;if(shape)c.stroke(shape);else c.stroke()}
 }
 const paths=new Map();
 function path(d,f,s,w){if(!paths.has(d))paths.set(d,new Path2D(d));paint(f,s,w,paths.get(d))}
 function dot(x,y,r,f,s=null,w=1.5,h=r){c.beginPath();c.ellipse(x,y,r,h,0,0,tau);paint(f,s,w)}
 function box(x,y,w,h,r,f,s,l){c.beginPath();c.roundRect(x,y,w,h,r);paint(f,s,l)}
 function line(x,y,X,Y,s,w){c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);paint(null,s,w)}
 function text(x,y,str,size,f=white,s=ink,l=2){
   c.font='1000 '+size+'px "Microsoft YaHei",system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';
   if(s){c.strokeStyle=s;c.lineWidth=l;c.strokeText(str,x,y)}
   c.fillStyle=f;c.fillText(str,x,y);
 }
 function paw(x,y,size,tone){
   c.save();c.translate(x,y);c.scale(size/10,size/10);c.rotate(-.24);
   path('M-7 4 Q-7 1 0 -2 Q7 1 7 4 Q7 8 0 6 Q-7 8 -7 4',tone,null);
   for(let j=0;j<4;j++)dot(j*5-7.5,j===0||j===3?-2:-6,2.15,tone,null,0,2.9);
   c.restore();
 }
 function face(kind,blink=false,coat){
   const cat=kind===0,fur=coat||(cat?'#ff9a3a':'#d18b51'),light='#fff2d8';
   if(cat){
     path('M-16 3 L-17 -17 Q-17 -20 -14 -18 L-4 -12 Q1 -13 5 -12 L16 -19 Q18 -19 17 -14 L15 4 Q12 14 0 14 Q-16 14 -16 3',fur,ink,2);
     path('M-14 -15L-8 -10L-14 -7Z M14 -15L9 -10L14 -7Z','#ff7975',null);
     path('M-5 -11L-2 -6L1 -11Z M2 -11L5 -7L7 -11Z','#c85c27',null);
     path('M-14 6 Q-5 3 0 -2 Q4 3 14 5 Q10 13 0 13 Q-10 12 -14 6',light,null);
     for(const d of [-1,1]){line(12*d,4,19*d,2,ink,1.3);line(12*d,6,18*d,8,ink,1.2)}
   }else{
     path('M-16 2 Q-16 -15 0 -15 Q15 -15 16 1 Q18 15 0 15 Q-16 15 -16 2',fur,ink,2);
     for(const d of [-1,1]){
       c.save();c.scale(d,1);
       path('M9 -11 Q17 -19 22 -5 Q24 8 16 6 Q12 4 9 -11','#7d493c',ink,1.85);
       c.restore();
     }
     path('M-10 7 Q-10 0 0 -1 Q10 -1 11 7 Q11 13 0 14 Q-11 14 -10 7',light,null);
     path('M-2 7 Q-2 16 3 15 Q7 14 5 7','#ff7382',ink,1.3);
     path('M-4 -14 Q-2 -6 0 -5 Q3 -6 4 -14',light,null);
   }
   for(const d of [-1,1]){
     if(blink){line(d*9,1,d*5,-1,ink,1.6);line(d*5,1,d*9,-1,ink,1.6)}
     else{dot(d*7,0,2.1,ink,null,0,2.8);dot(d*7+.62,-1,.7,white)}
     line(d*10,-5.8,d*5,-4,ink,1.6);dot(d*10,4,1.9,'#ff7967',null,0,1);
   }
   dot(0,3,cat?1.8:3,ink,null,0,cat?1.1:2.1);
   path('M0 4 Q-2 9 -5 6 M0 4 Q2 9 5 6',null,ink,1.25);
   if(cat)path('M-2 7 Q0 12 3 7','#ff708d',ink,1);
 }
 function mascot(kind,coat){
   const cat=kind===0;
   c.save();c.translate(180,130);c.scale(cat?5.6:-5.6,5.6);c.rotate(-.1);
   path('M-13 11 Q-26 8 -30 19 L-22 18 L-26 23 Q-15 24 -9 16','#ff4967',ink,2);
   path('M-15 23 Q-16 8 0 9 Q17 11 17 23',cat?'#ff9d42':'#d18b51',ink,2);
   path('M-14 10 Q0 14 14 9 L11 15 L2 21 L-11 16','#fc4769',ink,2);
   face(kind,false,coat);
   for(const s of [-1,1]){
     c.save();c.translate(s*17,s===1?12:17);c.rotate(s*.45);
     dot(0,0,7,white,ink,1.8);paw(0,1,5,'#f78d82');c.restore();
   }
   for(const [x,y] of [[-24,-10],[24,-14],[-20,-17]]){
     c.save();c.translate(x,y);c.scale(x===-20 ? .58:1,x===-20 ? .58:1);
     path('M0 -5L1 -1L4 0L1 1L0 5L-1 1L-4 0L-1 -1Z',white,ink,.9);c.restore();
   }
   c.restore();
 }
 function rider(a,clock,player,coat){
   const tone=color(a.team),run=Math.sin(a.step)*Math.min(1,Math.hypot(a.vx,a.vy)/35);
   c.save();c.scale(Math.cos(a.angle)<0?-1:1,1);
   if(a.stun>0)c.rotate(-.85);
   c.translate(0,-Math.abs(run)*1.4);
   if(a.kind<2){
     path('M-6 -1 Q-16 -1 -13 -9',null,ink,4);
     path('M-6 -1 Q-16 -1 -13 -9',null,a.kind?'#ba773d':'#ff9d44',2);
     for(const s of [-1,1])line(s*4,0,s*(4+run*3),5,ink,3.8);
     dot(-2,0,8,a.kind?'#ce7e3e':'#ff9d44',ink,1.6,5);
     path('M-7 -5L-15 -7L-12 -3L-16 0L-5 0Z',player?'#ff3266':tone,ink,1);
     box(-4,-3,12,6,2,tone,ink,1.4);
     c.translate(3,-8);c.scale(.53,.53);face(a.kind,a.stun>0,player?coat:null);
   }else if(a.kind===3){
     box(-12,-12,24,16,4,tone,ink,1.7);
     for(let x=-9;x<=5;x+=7)box(x,-9,5,6,1,'#cdf9fe',ink,1);
     for(const x of [-7,7]){dot(x,4,3.7,ink);dot(x,4,1.7,white)}
     line(9,0,11,0,white,2);
   }else{
     if(a.kind===4){
       for(const x of [-8,9]){dot(x,3,4,ink);dot(x,3,2.3,white)}
       line(9,3,7,-5,ink,2);box(-12,-9,9,10,1,tone);
     }else{
       for(const d of [-1,1])line(d*3,0,(3+run*3)*d,5,ink,3.5);
       line(4,-3,11,-10,ink,2.6);dot(12,-11,3,'#e1faff',ink,1.3);
     }
     box(-5,-7,11,10,3,tone);dot(1,-10,7,'#ffd1ad',ink);
     dot(-.8,-10,1,ink);dot(5,-10,1,ink);
     box(-7,-19,16,7,4,a.kind===2?white:tone);line(-3,-13,10,-13,ink,1.6);
     if(a.kind===2){dot(-3,-19,3,white,ink,1);dot(2,-20,4,white,ink,1)}
   }
   c.restore();
 }
 return {path,line,dot,box,text,mascot,paw,rider};
}
T.portrait=(cv,k,coat)=>{const c=cv.getContext('2d');c.lineCap=c.lineJoin='round';tools(c).mascot(k,coat)};
T.view=(cv,base,radar)=>{
 const c=cv.getContext('2d'),m=radar.getContext('2d'),{path,line,dot,box,text,paw,rider}=tools(c);
 const small=matchMedia('(pointer:coarse)').matches,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const bits=[],cam={x:0,y:0};let w,h,dpr,z,shake=0;
 function resize(){
   dpr=Math.min(devicePixelRatio||1,small?1.5:2);w=cv.clientWidth;h=cv.clientHeight;
   cv.width=w*dpr;cv.height=h*dpr;
 }
 resize();addEventListener('resize',resize);
 function clear(){bits.length=0;shake=0}
 function effect(e){
   if(e.type==='shake'){shake=Math.max(shake,e.size);return}
   if(e.type==='burst'){
     for(let j=0;j<(reduce?3:11);j++){
       const a=Math.random()*tau,s=45+Math.random()*80;
       bits.push({...e,age:0,life:.26,vx:s*Math.cos(a),vy:s*Math.sin(a)});
     }
   }else bits.push({...e,age:0,life:e.type==='word' ? .92:e.type==='slash' ? .19:.44});
   const max=small?92:156;if(bits.length>max)bits.splice(0,bits.length-max);
 }
 function map(g){
   m.setTransform(1,0,0,1,0,0);m.clearRect(0,0,300,176);
   m.setTransform(.39,0,0,.32,-501,-148);
   m.lineWidth=5;m.lineJoin='round';m.strokeStyle='#6f6a88';m.fillStyle='#3d3755';
   m.beginPath();for(const xy of g.arena)m.lineTo(...xy);m.closePath();m.stroke();m.fill();
   for(const n of g.nodes){
     m.beginPath();m.arc(n.x,n.y,15,0,tau);m.fillStyle=color(n.owner);m.fill();
     if(g.ping===n.i&&g.clock<g.pingEnd){
       m.beginPath();m.arc(n.x,n.y,21+6*Math.sin(g.clock*8),0,tau);m.strokeStyle=yellow;m.stroke();
     }
     if(n.clash||n.amount>.05){m.strokeStyle=g.clock%1>.5?white:'#ff3266';m.stroke()}
   }
   m.beginPath();m.arc(g.p.x,g.p.y,23,0,tau);m.strokeStyle=white;m.lineWidth=5;m.stroke();
   m.beginPath();m.arc(g.p.x,g.p.y,7,0,tau);m.fillStyle=ink;m.fill();
 }
 function zone(n,g){
   const t=color(n.owner),paint=color(n.paint);
   c.save();c.translate(n.x,n.y);
   if(n.owner>=0){
     dot(0,0,42,t+'48');
     for(let i=0;i<16;i++){const a=i*2.4;dot(35*Math.cos(a),35*Math.sin(a),5+i%5,t+'90')}
   }
   dot(0,0,32,n.owner<0?'#fffceb73':t+'b8',ink,3.8);
   c.setLineDash(n.owner<0?[5,3]:[]);c.lineDashOffset=-g.clock*6;
   dot(0,0,32,null,t,2);c.setLineDash([]);
   if(n.amount){
     c.beginPath();c.moveTo(0,0);c.arc(0,0,31,-tau/4,tau*(n.amount-.25));c.closePath();c.fillStyle=paint+'b0';c.fill();
     c.beginPath();c.arc(0,0,32,-tau/4,tau*(n.amount-.25));c.strokeStyle=ink;c.lineWidth=7;c.stroke();c.strokeStyle=paint;c.lineWidth=4;c.stroke();
   }
   if(n.owner===0||n.owner===1){
     paw(0,0,17,ink);text(0,17,T.teams[n.owner].short,8,t);
   }else if(n.owner>=0)text(0,1,T.teams[n.owner].short,19,ink,white,1.4);
   else{line(-6,-10,-6,11,ink,2.6);path('M-6 -9L10 -9L6 -4L10 1L-6 1Z',white)}
   if(n.type==='field'&&n.owner>=0){
     c.save();c.rotate(g.clock*.75);for(let i=0;i<2;i++){path('M0 -28L24 14L-24 14Z',null,ink,1);c.rotate(Math.PI)}c.restore();
   }
   const title=n.label+' · '+(n.meow>g.clock?'喵！':n.clash?'争夺中':n.owner<0?'无主':T.perks[n.type]);
   const ww=title.length*8.5+11;
   box(-ww/2,-54,ww,14,5,ink,n.clash?'#ff3764':t,1.3);text(0,-47,title,8,n.clash?'#ff9ea7':t,null);
   if(g.clock<n.lock){line(-23,37,23,37,ink,3);line(-23,37,-23+46*(n.lock-g.clock)/5,37,t,1.5)}
   c.restore();
 }
 function draw(g,dt,preview=false,snap=false){
   const p=g.p;
   z=preview?Math.max(w/2010,h/1180):Math.max(w/1000,h/740,Math.min(w/276,h/355,3.1));
   const f=snap?1:1-Math.exp(-dt*11);
   cam.x+=((preview?1040:clamp(p.x+p.vx*.09,1320,2020))-cam.x)*f;
   cam.y+=((preview?665:p.y+p.vy*.085)-cam.y)*f;
   const nudge=()=>reduce?0:(Math.random()-.5)*shake*10;shake*=Math.exp(-dt*15);
   c.setTransform(z*dpr,0,0,z*dpr,(w/2-cam.x*z+nudge())*dpr,(h/2-cam.y*z+nudge())*dpr);
   c.lineCap=c.lineJoin='round';c.fillStyle='#c5e3ee';c.fillRect(-300,0,3000,1500);
   c.drawImage(base,0,0,2048,1346);
   if(preview)return;
   // 边线外加深，角色留在镜头中间。
   c.beginPath();c.rect(0,0,2800,1500);c.moveTo(...g.arena[0]);for(const q of g.arena)c.lineTo(...q);
   c.lineTo(...g.arena[0]);c.fillStyle='#27203d6b';c.fill('evenodd');
   c.beginPath();for(const q of g.arena)c.lineTo(...q);c.closePath();c.setLineDash([6,5]);
   c.strokeStyle='#fff9d7';c.lineWidth=2;c.stroke();c.setLineDash([]);
   for(const n of g.nodes)zone(n,g);
   for(const o of g.food){
     c.save();c.translate(o.x,o.y+Math.sin(g.clock*4+o.x)*1.7);
     dot(0,6,10,'#32244455',null,0,3);
     if(o.leg){line(-6,6,1,0,white,5);dot(2,-2,6,'#eb7738',ink);dot(4,-4,1.8,yellow)}
     else{path('M-3 -4Q0 -15 3 -4',null,ink,2.3);path('M-6 -5L6 -5L8 6L-8 6Z',yellow,ink);line(-3,1,3,1,white,2.3)}
     c.restore();
   }
   for(const b of g.bikes){
     for(const d of [-5,5])dot(b.x+d,b.y,4,white,ink);
     line(b.x-5,b.y,b.x,b.y-6,ink,2.5);line(b.x,b.y-6,b.x+5,b.y,mint,2.6);
   }
   for(const a of [...g.actors.slice(1),p]){
     const hero=a===p,tone=color(hero&&g.mask>=0&&g.reveal<=g.clock?g.mask:a.team);
     c.save();c.translate(a.x,a.y);
     dot(0,4,hero?13:10,ink,null,0,5);
     dot(0,4,hero?12:9,tone,hero?white:ink,1.2,4);
     if(hero)c.scale(1.18,1.18);
     if(a.dash>0)for(let j=-1;j<2;j++)line(-Math.cos(a.angle)*6,j*4,-Math.cos(a.angle)*30,j*4-Math.sin(a.angle)*30,tone,1.65);
     if(a.immune>0&&a.stun<=0)c.globalAlpha=.77;
     rider(a,g.clock,hero,g.coat);
     if(hero){
       c.translate(0,Math.sin(g.clock*5)*1.4);
       path('M-5 -28L5 -28L0 -21Z',white,ink,1.8);text(0,-33,'我',8,white,ink,2.3);
     }else if(dist(a,p)>27){
       const id=a.job==='escort'?'护送':a.job==='proxy'?'喵？':a.job==='ally'?'援':T.teams[a.team].short;
       text(0,-23,id,8.6,tone,ink,2.6);
     }
     c.restore();
   }
   for(let i=bits.length-1;i>=0;i--){
     const o=bits[i],t=(o.age+=dt)/o.life;
     if(t>=1){bits.splice(i,1);continue}
     c.save();c.translate(o.x,o.y);c.globalAlpha=Math.min(1,3*(1-t));
     if(o.type==='slash'&&o.size===2){
       c.rotate(o.what);c.translate(19+t*16,0);
       for(const d of [-1,1]){
         c.save();c.scale(1,d);c.translate(0,(1-t)*9);
         path('M-14 3 Q0 11 14 3 L7 -3L5 3L0 -2L-5 3L-7 -3Z',white,ink,1);c.restore();
       }
     }else if(o.type==='slash'){
       c.rotate(o.what);c.strokeStyle=white;c.lineWidth=2.5;
       for(let j=0;j<3;j++){
         c.beginPath();const rad=15+j*6+13*t;c.arc(0,0,rad,-1+t,.55+t*.5);c.stroke();
       }
     }else if(o.type==='word')text(0,-31-22*t,o.what,9,color(o.team),ink,3);
     else if(o.type==='stamp'){dot(0,0,8,ink);paw(0,0,7,color(o.team))}
     else if(o.type==='burst')line(o.vx*o.age,o.vy*o.age,o.vx*(o.age+.05),o.vy*(o.age+.05),color(o.team),2.8);
     else{dot(0,0,29+27*t,null,color(o.team),4*(1-t));if(o.type==='claim')paw(0,0,26*t,white)}
     c.restore();
   }
   const goal=g.nodes.filter(n=>n.owner!==p.team&&n.lock<=g.clock).sort((a,b)=>dist(a,p)-dist(b,p))[0];
   if(goal&&dist(goal,p)>80){
     c.save();c.translate(p.x,p.y);c.rotate(axis(p,g.waypoint(p,goal)));c.translate(48,0);path('M8 0L-5 7L-2 0L-5 -7Z',yellow,ink,2);c.restore();
   }
   map(g);
 }
 return {clear,effect,draw};
};
})(window.NLGG);

