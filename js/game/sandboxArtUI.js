// 实时层独立于底图，所有位置都使用同一套原图像素。
(function(N){
  'use strict';
  const base=document.getElementById('map'),map=N.systems.map;
  const layer=document.createElement('canvas'),c=layer.getContext('2d');
  layer.id='arena';layer.hidden=true;layer.setAttribute('aria-hidden','true');base.after(layer);
  const tau=Math.PI*2,ink='#30223c',gold='#ffda56',mint='#7bf7da';
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let w,h,k,v,small;
  function layout(){
    const r=base.getBoundingClientRect(),p=base.parentNode.getBoundingClientRect();
    w=r.width;h=r.height;small=w<470;
    const d=Math.min(devicePixelRatio||1,2);
    layer.width=Math.round(w*d);layer.height=Math.round(h*d);
    Object.assign(layer.style,{left:r.left-p.left-base.parentNode.clientLeft+'px',top:r.top-p.top-base.parentNode.clientTop+'px',width:w+'px',height:h+'px'});
    c.setTransform(d,0,0,d,0,0);
  }
  new ResizeObserver(layout).observe(base);
  const X=x=>(x-v.x)*k,Y=y=>(y-v.y)*k;
  function round(x,y,r,color,edge,l=1.6,ry=r){
    c.beginPath();c.ellipse(x,y,r,ry,0,0,tau);c.fillStyle=color;c.fill();
    if(edge){c.strokeStyle=edge;c.lineWidth=l;c.stroke();}
  }
  function line(a,b,x,y,color,l){
    c.beginPath();c.moveTo(a,b);c.lineTo(x,y);c.lineWidth=l;c.strokeStyle=color;c.stroke();
  }
  function shape(d,color,edge=ink){
    const p=new Path2D(d);c.fillStyle=color;c.fill(p);
    if(edge){c.strokeStyle=edge;c.lineWidth=1.7;c.stroke(p)}
  }
  function label(x,y,str,color=ink,fg='white',size=12){
    c.save();c.font='bold '+size+'px system-ui';c.textAlign='center';c.textBaseline='middle';
    const width=Math.min(w-10,c.measureText(str).width+14);
    x=Math.min(w-width/2-4,Math.max(width/2+4,x));y=Math.min(h-12,Math.max(12,y));
    c.fillStyle=color;c.beginPath();c.roundRect(x-width/2,y-size/2-4,width,size+9,7);c.fill();
    c.fillStyle=fg;c.fillText(str,x,y+.5,width-8);c.restore();
  }
  function actor(p,role,z,phase,player=false){
    const dog=role==='dog',cat=role==='cat',pet=cat||dog;
    const color=dog?'#ec9844':cat?'#ffb13f':p.color||'#9558ec';
    const swing=p.moving?Math.sin(phase)*4:0;
    c.save();c.translate(X(p.x),Y(p.y));c.scale(z*(p.dir||1),z);
    round(0,8,14,'#231a4744',null,0,4);
    c.translate(0,-Math.abs(swing)*.45);
    if(player){c.shadowBlur=3;c.shadowColor='#fff';c.shadowOffsetY=1}
    if(pet){
      c.save();c.translate(-7,-2);c.rotate(Math.sin(phase*.57)*.35);
      for(const [col,n] of [[ink,6],[color,3.1]]){
        c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-10,2,-9,-10);c.strokeStyle=col;c.lineWidth=n;c.stroke();
      }
      c.restore();
      for(const d of [-1,1])line(4*d,1,(4+swing)*d,6,ink,4);
      round(0,0,9,color,ink,1.6,6);
      c.translate(5,-8);
      if(cat)shape('M-9 -1L-10 -12L-2 -7L4 -7L10 -12L10 1Z',color);
      round(0,0,10,color,ink,1.6,8);
      if(dog){
        round(-8,-2,4,'#885035',ink,1.5,7);round(9,-2,3,'#885035',ink,1.5,6);
      }else{
        line(-7,2,-12,1,ink,1.4);line(-7,4,-12,6,ink,1.4);
        line(-3,-7,-2,-5,'#a65734',1.8);line(1,-7,1,-5,'#a65734',1.8);
      }
      round(3,3,5,'#fff2d7',null,0,3);round(3,2,1.2,ink);
      if(dog)round(3,5,1.5,'#ff7581',null,0,2);
      line(-3,-2,-3,0,ink,2);line(6,-2,6,0,ink,2);
    }else{
      for(const d of [-1,1])line(0,0,d*(3+swing),7,ink,4);
      if(player)shape('M0 -7Q-6 -9 -18 -1L-12 -1L-15 4L0 0Z','#fe4572');
      shape('M-5 -9L5 -9L8 3L-8 3Z',color);
      line(-4,-7,3,0,'#fff1bd',2);
      line(3,-4,8,-4+swing,ink,3);
      round(1,-13,8.5,'#ffe0bf',ink,1.7,8);
      shape('M-7 -10Q-12 -23 1 -23Q10 -23 11 -15L5 -17L0 -13L0 -17Z',ink);
      if(player){
        round(-5,-23,4,ink);line(-9,-21,-2,-21,gold,2);
        shape('M-1 -23L7 -24L6 -14L1 -15Z',gold);line(3,-21,4,-18,'#cc391d',1.1);
      }else if(p.name==='保安'||p.name==='宿管'){
        shape('M-9 -19L-6 -25H8L11 -18Z',color);
      }
      round(0,-12,1.1,ink);round(6,-12,1.1,ink);
    }
    c.restore();
  }
  function ring(p,r,color,fraction=1,stroke=3){
    c.beginPath();c.arc(X(p.x),Y(p.y),r,-tau/4,tau*(fraction-.25));
    c.strokeStyle=color;c.lineWidth=stroke;c.stroke();
  }
  function draw(a){
    if(!w||!h)return;
    v=map.viewport();k=w*v.z/2048;
    c.clearRect(0,0,w,h);c.lineCap='round';c.lineJoin='round';
    const p=a.p,phase=a.clock*17,z=small ? .82 : 1.15;
    if(a.dest){
      c.save();c.setLineDash([3,7]);line(X(p.x),Y(p.y),X(a.dest.x),Y(a.dest.y),ink,2);c.restore();
      ring(a.dest,8+Math.sin(a.clock*10)*2,'#fff');ring(a.dest,6,'#a82f54',1,2);
    }
    if(a.near){ring(a.anchor,22*z,'#fff9',1,4);ring(a.anchor,22*z,'#643498',1,2)}
    for(const e of a.fx){
      const t=e.age/e.life;
      if(t<0||e.type==='text')continue;
      const x=X(e.x),y=Y(e.y);
      c.save();c.globalAlpha=Math.min(1,(1-t)*2);
      if(e.type==='shake'&&!reduce.matches){
        const r=Math.min(39,80*k),s=base.width/w;
        c.drawImage(base,(x-r)*s,(y-r)*s,2*r*s,2*r*s,x-r+Math.sin(t*32)*(1-t)*8,y-r-6*Math.sin(t*16),2*r,2*r);
      }else if(e.type==='seal'){
        c.translate(x,y);c.rotate(t*2.3);
        round(0,0,34,'#ffd76955',gold,2);
        for(let i=0;i<6;i++){c.rotate(tau/6);line(0,-30,26,15,gold,2)}
      }else if(e.type==='tag'){
        c.translate(x-64*(1-t),y-Math.sin(t*3.14)*36);c.rotate(t*7);
        shape('M-6 -10H6V10H-6Z',gold);line(0,-7,0,6,'#c23934',2);line(-4,-3,4,-3,'#c23934',2);
      }else if(e.type==='smoke')round(x+e.vx*t,y+e.vy*t,5+t*16,'#fff6e0ac');
      else if(e.type==='ring')ring(e,12+t*62,e.color,1,6*(1-t));
      else if(e.type==='star'){
        c.translate(x+t*e.vx,y+t*e.vy+55*t*t);c.rotate(t*9);
        c.fillStyle=e.color;c.fillRect(-3,-5,6,10);
      }else if(e.type==='trail')round(x,y,4*(1-t),e.color);
      c.restore();
    }
    if(a.stroke.length){
      c.beginPath();for(const q of a.stroke)c.lineTo(X(q.x),Y(q.y));
      c.strokeStyle=ink;c.lineWidth=7;c.stroke();c.strokeStyle=gold;c.lineWidth=4;c.stroke();
    }
    for(const m of a.mobs){
      actor(m,m.role,z*(m.flee ? .51 : .76),phase+m.phase);
      if(!m.flee&&m.life>.1)label(X(m.x),Y(m.y)-27*z,m.stun>0?'晕！':m.name,m.ally?'#186456':'#a12646','#fff',small?9:11);
    }
    if(p.moving&&Number.isFinite(p.facing)){
      c.save();c.translate(X(p.x),Y(p.y));c.rotate(p.facing);c.scale(z,z);
      shape('M20 -6L30 0L20 6L23 0Z',gold);c.restore();
    }
    actor(p,a.role,z,phase,true);
    if(a.hold){
      ring(p,25*z,ink,1,7);ring(p,25*z,a.hold.key==='fight'?mint:gold,Math.min(1,a.hold.progress),4);
      if(a.hold.key==='fight'){
        c.save();c.translate(X(p.x)+19*z,Y(p.y)+15*z);
        N.game.mischiefUI.stamp(c,a.role,9);c.restore();
      }
    }
    for(const e of a.fx)if(e.type==='text'&&e.age>=0){
      c.globalAlpha=Math.min(1,4*(1-e.age/e.life));
      label(X(e.x),Y(e.y)-38*z-e.age*22,e.text,e.color,'white',small?11:14);
    }
    c.globalAlpha=1;
    if(a.alert&&a.alert.until>a.clock)label(w/2,Y(p.y)<h*.33?h-16:17,a.alert.text,ink,gold,small?11:13);
  }
  function show(on){
    if(on===!layer.hidden)return;
    layer.hidden=!on;
    if(on)layout();
  }
  function shake(){
    if(!reduce.matches)base.parentElement.animate?.([{transform:'translateX(0)'},{transform:'translate(-5px,3px)'},{transform:'translate(4px,-3px)'},{transform:'translate(-2px,1px)'},{transform:'none'}],{duration:310});
  }
  N.game.sandboxArt={draw,show,shake,layout};
})(window.NLGG);

