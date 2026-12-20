// 地图叠层只持有显示快照。移动动画每帧只投影，不执行事件判定。
(function(N){
  'use strict';
  const sys=N.systems, key=document.getElementById('campus-key');
  if(!key)return;
  const styles={
    course:['上课','#1954cc','M2 5Q7 3 12 6Q17 3 22 5V19Q17 17 12 20Q7 17 2 19Z M12 6V20'],
    run:['跑点','#b94d08','M5 22V3Q9 1 13 3T21 3V14Q17 16 13 14T5 14'],
    event:['事件','#b62258','M12 2L15 9L22 12L15 15L12 22L9 15L2 12L9 9Z'],
    home:['宿舍','#7636ae','M2 11L12 2L22 11M5 9V21H19V9M12 15V21'],
    npc:['人物','#007262','M17 7A5 5 0 1 1 7 7A5 5 0 1 1 17 7 M3 21Q4 14 12 14T21 21'],
    war:['势力','#155657','M5 22V3L19 8L5 14'],
    bus:['校车','#304660','M4 18V6Q4 3 7 3H17Q20 3 20 6V18Z M4 12H20M7 15H8M16 15H17M7 19V22M17 19V22']
  };
  const hidden=new Set(),icons={},buttons={};
  let markers=[],commute=null,previous=null;
  for(const [kind,[label,color,d]] of Object.entries(styles)){
    icons[kind]=new Path2D(d);
    const b=buttons[kind]=document.createElement('button');
    b.type='button';
    b.dataset.layer=kind;
    b.style.setProperty('--pin',color);
    b.setAttribute('aria-pressed','true');
    b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+d+'"/></svg>'+label;
    b.onclick=()=>{
      if(hidden.has(kind))hidden.delete(kind);else hidden.add(kind);
      b.setAttribute('aria-pressed',String(!hidden.has(kind)));
      sys.map.render();
    };
    if(kind==='war')b.hidden=true;
    key.append(b);
  }

  // 只检查当前窗口的候选位置。全校通用事件只标当前位置，不在每栋楼重复。
  function preview(s,c,add){
    if(s.pendingEvent)return;
    const ids=new Set();
    for(const e of sys.event.list()){
      if(e.grade!=null&&e.grade!==c.grade||e.term!=null&&e.term!==c.termIndex)continue;
      if(e.slots?.length&&!e.slots.includes(c.slot))continue;
      for(const loc of e.locationIds||[])ids.add(loc==='@dorm'?s.dorm:loc==='@campus'?s.nodeId:loc);
    }
    for(const nodeId of ids){
      const ctx={...c,nodeId,dayIndex:s.dayIndex,lateCount:s.dayStats?.lates||0,
        futureSlotsInWeek:15-s.timeIndex%16,isWeekEnd:c.slot==='weekend'};
      const hit=sys.event.trigger({...s,nodeId},ctx);
      if(!hit||hit.forced)continue;
      const places=hit.event.locationIds||[];
      if(nodeId===s.nodeId||places.includes(nodeId)||places.includes('@dorm')&&nodeId===s.dorm)
        add('event',nodeId,'本时段可能遇到事件');
    }
  }
  let bubble=null,floatTimer;
  function floatNote(text){
    const wrap=document.querySelector('.canvas-wrap');
    if(!wrap)return;
    clearTimeout(floatTimer);
    wrap.querySelector('.pulse-float')?.remove();
    const el=document.createElement('div');
    el.className='pulse-float';el.setAttribute('role','status');
    el.textContent=text;wrap.append(el);
    play(el,[{opacity:0,translate:'0 10px'},{opacity:1,offset:.18},{opacity:1,offset:.8},{opacity:0,translate:'0 -9px'}],2300);
    floatTimer=setTimeout(()=>el.remove(),2350);
  }
  function drawBubble(ctx,boxes,x,y,left,top,w,h){
    const title=bubble.title;
    ctx.save();
    ctx.font='bold 12px "Microsoft YaHei",sans-serif';
    const r=ctx.measureText(title).width/2+11;
    for(const dy of [-34,34,-62,62,-90,90]){
      const px=Math.max(left+r+3,Math.min(x,left+w-r-3)),py=y+dy;
      if(py<top+15||py>top+h-15||boxes.some(([bx,by,bw,bh])=>Math.abs(px-bx)<bw+r+1&&Math.abs(py-by)<bh+13))continue;
      ctx.strokeStyle='#155e57';ctx.lineWidth=1.3;
      ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(x,y+Math.sign(dy)*10);ctx.stroke();
      ctx.fillStyle='#fffdf1';ctx.beginPath();ctx.roundRect(px-r,py-12,2*r,24,10);ctx.fill();ctx.stroke();
      ctx.fillStyle='#124842';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(title,px,py);
      break;
    }
    ctx.restore();
  }
  function sync(s,run){
    const c=N.game.engine.context(),pins=new Map();
    function add(kind,id,label){
      const nodeId=sys.map.getNode(id)?.id;
      if(!nodeId)return;
      const k=kind+':'+nodeId;
      if(!pins.has(k))pins.set(k,{kind,nodeId,labels:[]});
      const labels=pins.get(k).labels;
      if(!labels.includes(label))labels.push(label);
    }
    commute=null;
    const invite=sys.pulse?.active(s),who=invite&&sys.pulse.details(invite);
    bubble=null;
    if(invite){
      const id=sys.map.getNode(invite.loc)?.id;
      if(id){
        // 来信属于发信地点的历史快照，不能追加到实时在场名单。
        bubble={nodeId:id,name:who.npc.name,title:who.npc.name+' · '+who.script[0]};
      }
    }
    if(previous?.state===s){
      if(invite&&previous.invite!==invite.at)floatNote(who.npc.name+' 找你 · 手机查看来信');
      else if(s.termsFinished>previous.terms)floatNote('学期 Flag 已结算 · 去校园圈回看');
    }else document.querySelector('.pulse-float')?.remove();
    if(!s.ended){
      const lesson=c.scheduledClass;
      if(lesson){
        add('course',lesson.nodeId,lesson.name);
        const path=sys.map.path(s.nodeId,lesson.nodeId);
        if(path?.crossCampus)commute=path.nodes;
      }
      for(const id of run.rules.points)add('run',id,'校园跑打卡点');
      preview(s,c,add);
      for(const npc of sys.npc.list()){
        for(const item of npc.schedule||[]){
          const nodeId=sys.npc.scheduleNode(item.nodeId,s);
          if(sys.npc.isPresent(npc,s,{...c,nodeId}))add('npc',nodeId,npc.name);
        }
      }
      const bias=sys.dorm.get(s.nodeId)?.commuteBias||0;
      const next=sys.mobility.busTime(s,bias);
      for(const link of sys.map.getNodesByTypes(['link']))
        add('bus',link.id,'校车换乘示意 · '+(next?'下一班 '+next.time:'已停运'));
    }
    add('home',s.dorm,s.dorm===s.spawnNode?'我的宿舍 · 入学地点':'我的宿舍');
    if(s.spawnNode&&s.dorm!==s.spawnNode)add('home',s.spawnNode,'入学地点');
    buttons.war.hidden=!sys.factions?.enabled(s);
    if(!buttons.war.hidden){
      const w=s.cultivation.war;
      for(const [nodeId,id] of Object.entries(w.owners)){
        const team=N.data.factions.teams[id];
        if(!team||!N.data.factions.posts[nodeId])continue;
        const post=N.data.factions.posts[nodeId];
        pins.set('war:'+nodeId,{kind:'war',nodeId,labels:[team.name],team,
          priority:post.kind!=='school'||id!==post.owner||nodeId===s.nodeId||nodeId===s.academics?.homeNodeId||
            ['nw_teach1','se_teach14','teach_20'].includes(nodeId)});
      }
    }
    if(!buttons.war.hidden)for(const id of Object.keys(sys.mischief?.data(s)?.sites||{})){
      const site=sys.mischief.site(s,id);
      if(!site.mark&&!site.status)continue;
      const key='war:'+id;
      const pin=pins.get(key)||{kind:'war',nodeId:id,labels:[]};
      pin.priority=true;pin.stamp=site.mark;pin.anomaly=site.status;
      if(site.mark)pin.labels.push(N.data.mischief.marks[site.mark]);
      if(site.status)pin.labels.push(site.status+' · 混乱 '+site.chaos+' · 耐久 '+site.hp);
      pins.set(key,pin);
    }
    markers=[...pins.values()];
    for(const [kind,b] of Object.entries(buttons)){
      const list=markers.filter(m=>m.kind===kind).map(m=>sys.map.getNode(m.nodeId).name+' · '+m.labels.join('、'));
      b.title=list.join('\n')||'本时段暂无'+styles[kind][0]+'标记';
      b.setAttribute('aria-label',styles[kind][0]+'图层，'+list.length+' 个位置');
      b.classList.toggle('is-empty',!list.length);
    }
    const rep=s.recentReports?.find(r=>['week','term','final'].includes(r.type));
    if(previous?.state===s){
      if(previous.slot!==s.timeIndex)reveal(document.getElementById('s3-slot'));
      if(previous.slot!==s.timeIndex||previous.minute!==s.slotMinutes)pulse(document.getElementById('s3-clock'));
      if(rep&&previous.report!==rep)reveal(document.getElementById('s3-settle'));
    }
    previous={state:s,invite:invite?.at,terms:s.termsFinished,slot:s.timeIndex,minute:s.slotMinutes,report:rep};
  }
  function description(id){
    return markers.filter(m=>m.nodeId===id&&!hidden.has(m.kind)).flatMap(m=>m.labels).join(' · ');
  }

  function draw(ctx,campus,view,k,route,painted,player,outline){
    if(!(k>0))return;
    ctx.save();
    ctx.lineJoin=ctx.lineCap='round';
    if(!hidden.has('course')){
      if(commute&&!route){
        const pts=campus.routeForNodes(commute);
        ctx.beginPath();
        pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
        ctx.strokeStyle='rgba(255,255,255,.85)';ctx.lineWidth=4/k;ctx.stroke();
        ctx.setLineDash([4/k,4/k]);ctx.strokeStyle=styles.course[1];ctx.lineWidth=2/k;ctx.stroke();ctx.setLineDash([]);
      }
      const course=markers.find(m=>m.kind==='course');
      const h=course&&campus.hotspotOf(course.nodeId);
      if(h){
        outline(ctx,h);ctx.fillStyle='rgba(64,152,255,.38)';ctx.fill();
        ctx.strokeStyle=styles.course[1];ctx.lineWidth=2/k;ctx.stroke();
      }
    }
    // 使用 CSS 像素排布，避让楼名和玩家。图标不写入 painted 或建筑热区。
    ctx.scale(1/k,1/k);
    const width=ctx.canvas.clientWidth,height=ctx.canvas.clientHeight;
    const r=width<470?7:10,left=view.x*k,top=view.y*k;
    const boxes=painted.map(b=>[b.x*k,b.y*k,b.w*k/2,b.h*k/2]);
    const me=campus.anchorOf(player);
    if(me)boxes.push([me[0]*k,me[1]*k,11,11]);
    let anchor;
    for(const {kind,nodeId,labels,team,priority,stamp,anomaly} of markers){
      if(team&&!priority&&view.z<1.5)continue;
      if(hidden.has(kind))continue;
      const h=campus.hotspotOf(nodeId);
      if(!h)continue;
      const ax=h.anchor[0]*k,ay=h.anchor[1]*k;
      if(ax<left||ax>left+width||ay<top||ay>top+height)continue;
      let x=ax,y=ay;
      search:for(const distance of [r+6,2*r+4,3*r+5,4*r+6]){
        for(const angle of [-2,-1,-3,0,4,1,3,2]){
          const px=ax+Math.cos(angle*Math.PI/4)*distance,py=ay+Math.sin(angle*Math.PI/4)*distance;
          if(px<left+r+2||px>left+width-r-2||py<top+r+2||py>top+height-r-2)continue;
          if(boxes.some(([bx,by,w,h])=>Math.abs(px-bx)<w+r+2&&Math.abs(py-by)<h+r+2))continue;
          x=px;y=py;break search;
        }
      }
      if(kind==='npc'&&bubble?.nodeId===nodeId&&labels.includes(bubble.name))anchor=[x,y];
      boxes.push([x,y,r,r]);
      ctx.save();
      const color=team?.color||styles[kind][1];
      ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(x,y);
      ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke();ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.stroke();
      ctx.translate(x,y);
      if(anomaly){
        ctx.beginPath();
        for(let i=0;i<18;i++){
          const angle=i*Math.PI/9,dr=r*(i%2?1:1.5);
          ctx.lineTo(dr*Math.cos(angle),dr*Math.sin(angle));
        }
        ctx.closePath();ctx.fillStyle='#e34220';ctx.strokeStyle='#fff';ctx.lineWidth=1.6;ctx.fill();ctx.stroke();
        ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.font='bold '+Math.floor(r*1.6)+'px sans-serif';ctx.fillText('!',0,1);
      }
      if(stamp)N.game.mischiefUI.stamp(ctx,stamp,r);
      if(stamp||anomaly){ctx.restore();continue;}
      ctx.fillStyle=color;ctx.strokeStyle='#fff';ctx.lineWidth=1.6;
      if(team){
        ctx.beginPath();ctx.moveTo(-r,-r);ctx.lineTo(r,-r);ctx.lineTo(r,r*.7);
        ctx.lineTo(0,r+2);ctx.lineTo(-r,r*.7);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.font='bold '+Math.floor(r*1.33)+'px sans-serif';ctx.fillText(team.mark,0,0);
        ctx.restore();continue;
      }
      ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.scale(r/16,r/16);ctx.translate(-12,-12);ctx.lineWidth=2.6;ctx.stroke(icons[kind]);
      ctx.restore();
    }
    if(anchor && !route)drawBubble(ctx,boxes,...anchor,left,top,width,height);
    ctx.restore();
  }

  const motion=matchMedia('(prefers-reduced-motion: reduce)'),running=new WeakMap();
  function play(el,frames,duration){
    if(!el?.animate||motion.matches)return;
    running.get(el)?.cancel();
    running.set(el,el.animate(frames,{duration,easing:'ease-out'}));
  }
  function pulse(el){play(el,[{scale:'1'},{scale:'1.14'},{scale:'1'}],300);}
  function reveal(el){play(el,[{opacity:.56,translate:'0 6px'},{opacity:1,translate:'0 0'}],225);}
  N.game.campusUI={sync,draw,description,pulse,reveal,get markers(){return markers;},get commute(){return commute;}};
})(window.NLGG);
