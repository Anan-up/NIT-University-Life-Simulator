/** 校园地图 · 同一份像素路网用于显示和通勤。 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const MapSystem = (function () {
    let canvas = null;
    let ctx = null;
    let data = null;
    let nodes = [];
    let nodeIndex = {};
    let adj = {};
    let route = null;          // { from, to, path: {nodes, minutes, distance} }
    let highlights = {};       // { nodeId: true }
    let hoverId = null;
    let playerNodeId = null;
    let playerPos = null;      // 移动动画中的临时坐标 { x, y }；静止时为 null
    let anim = null;           // { raf, cancelled }
    let headless = false;      // 无画布模式（Node 自动测试用）：只构图不渲染
    let campus = null;         // CampusMapSystem（阶段7；没有 campusMap 数据时为 null）
    let calibrate = false;     // 校准网格开关（?calibrate=1）
    const handlers = { click: [], hover: [] };

    let W = 2048, H = 1346;

    /** 圆角矩形路径（不依赖 roundRect，兼容老浏览器） */
    function rr(x, y, w, h, r) {
      const rad = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.arcTo(x + w, y, x + w, y + rad, rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
      ctx.lineTo(x + rad, y + h);
      ctx.arcTo(x, y + h, x, y + h - rad, rad);
      ctx.lineTo(x, y + rad);
      ctx.arcTo(x, y, x + rad, y, rad);
      ctx.closePath();
    }

    /**
     * 构图：索引 + 邻接表
     * 边权优先用数据里的 cost（阶段2 起每条边都显式写了通勤分钟）；
     * 没写 cost 的旧数据回落到「坐标距离 / speed」，保证向后兼容。
     */
    function resolve(id){return data?.aliases?.[id]||id;}
    function buildGraph() {
      nodeIndex = {};
      adj = {};
      nodes = data.nodes;
      // 新地图地点接入原有白名单。不复制活动、奖励或事件，体育馆只开放打球。
      for(const act of NLGG.data.activities?.list||[]){
        const ids=act.locationIds||[];
        for(const h of nodes)if(h.activityAt&&ids.includes(h.activityAt)&&!ids.includes(h.id)&&
           (h.id!=='se_gym'||act.id==='act_ball'))ids.push(h.id);
      }
      nodes.forEach(function (n) { nodeIndex[n.id] = n; adj[n.id] = []; });
      data.edges.forEach(function (e) {
        const a = nodeIndex[e.a], b = nodeIndex[e.b];
        if (!a || !b) return;
        const type = e.type || 'walk';
        const dist = e.distance || Math.hypot(a.x - b.x, a.y - b.y);
        const cost = (typeof e.cost === 'number' && e.cost > 0)
          ? e.cost
          : Math.max(1, Math.round(dist / data.canvas.speed));
        const crossCampus = type === 'road';
        adj[e.a].push({ to: e.b, minutes: cost, cost: cost, distance: dist, type: type, crossCampus: crossCampus });
        adj[e.b].push({ to: e.a, minutes: cost, cost: cost, distance: dist, type: type, crossCampus: crossCampus });
      });
    }

    // 路网数据层已经通过 Dijkstra 求出实际经过的通道。
    function shortestPath(fromId,toId){
      fromId=resolve(fromId);toId=resolve(toId);
      if(!nodeIndex[fromId]||!nodeIndex[toId])return null;
      if(fromId===toId)return {from:fromId,to:toId,nodes:[fromId],minutes:0,cost:0,distance:0,segments:[],crossCampus:false,crossCount:0};
      const p=data.pixelPath(fromId,toId),a=nodeIndex[fromId],b=nodeIndex[toId];
      const seq=[fromId,...(a.campus&&a.campus===b.campus?[]:p.viaLinks),toId];
      let minutes=0,distance=0,crossCount=0;
      const segments = [];
      for (let i = 1; i < seq.length; i++) {
        const step = adj[seq[i-1]].find(x=>x.to===seq[i]);
        if(!step)return null;
        const cost=step.cost;
        minutes+=cost;distance+=step.distance;
        const type = step ? step.type : 'walk';
        const cross = !!(step && step.crossCampus);
        if (cross) crossCount++;
        segments.push({ from: seq[i - 1], to: seq[i], cost: cost, type: type, crossCampus: cross });
      }
      return {
        from: fromId, to: toId, nodes: seq,
        minutes, cost: minutes,
        distance: Math.round(distance),
        segments: segments, crossCampus: crossCount > 0, crossCount: crossCount
      };
    }

    // —————————————————— 绘制：阶段7 真实底图表现层 ——————————————————

    const FONT_FAMILY = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';

    /** 热区路径（poly / ellipse / 圆角矩形） */
    function hsPath(c2d, h) {
      if (h.poly && h.poly.length >= 3) {
        c2d.beginPath();
        h.poly.forEach(function (p, i) {
          if (i === 0) c2d.moveTo(p[0], p[1]); else c2d.lineTo(p[0], p[1]);
        });
        c2d.closePath();
        return;
      }
      const r = h.rect || [0, 0, 0, 0];
      if (h.shape === 'ellipse') {
        c2d.beginPath();
        c2d.ellipse(r[0] + r[2] / 2, r[1] + r[3] / 2, r[2] / 2, r[3] / 2, 0, 0, Math.PI * 2);
        return;
      }
      rr(r[0], r[1], r[2], r[3], h.type === 'dorm' ? 5 : 7);
    }

    /** 路线：沿道路路径点拼接的像素折线（跨校区必经通道路径点） */
    function drawRealRoute() {
      if (!route || !route.path || route.path.nodes.length < 2) return;
      const pts = campus.routeForNodes(route.path.nodes);
      if (!pts || pts.length < 2) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // 白底描边
      ctx.beginPath();
      pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = 7;
      ctx.stroke();
      // 蓝色虚线
      ctx.beginPath();
      pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
      ctx.strokeStyle = 'rgba(37,99,235,0.92)';
      ctx.lineWidth = 4;
      ctx.setLineDash([2, 10]);
      ctx.stroke();
      ctx.setLineDash([]);
      // 中间经过的路口 / 通道小圆点
      for (let i = 1; i < pts.length - 1; i++) {
        ctx.beginPath();
        ctx.arc(pts[i][0], pts[i][1], 2.6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(37,99,235,0.8)';
        ctx.fill();
      }
      ctx.restore();
    }

    const painted=[];
    function pick(x,y){
      const hit=campus.hitTest(x,y);
      if(calibrate||hit)return hit;
      for(const box of painted){
        if(Math.abs(x-box.x)<=box.w/2&&Math.abs(y-box.y)<=box.h/2)return box.spot;
      }
      return data.nodes.find(h=>{
        if(!h.callout)return false;
        const [l,t,w,height]=h.callout;
        return x>=l&&y>=t&&x<=l+w&&y<=t+height;
      });
    }
    function drawRealHotspots(){
      painted.length=0;
      const list=campus.getHotspots(),detailed=view.z>=1.8||!campus.isImageReady();
      const palette={dorm:'#91400b',teach:'#114f80',lib:'#34429a',canteen:'#8c344c',field:'#006353',gate:'#154838',club:'#714380'};
      const key=['se_lib','nw_canteen1','se_canteen2','se_gym','se_teach14','d19','d22','nw_gate','e_gate'];
      for(const h of list){
        const focus=hoverId===h.id||highlights[h.id]||playerNodeId===h.id;
        if(!focus&&!calibrate&&campus.isImageReady())continue;
        ctx.save();hsPath(ctx,h);
        ctx.strokeStyle=focus?'#064bc2':palette[h.type]||'#263853';ctx.lineWidth=focus?4:1.5;
        ctx.fillStyle=focus?'rgba(255,244,109,.55)':'rgba(255,255,255,.23)';
        ctx.fill();ctx.stroke();ctx.restore();
      }
      if(calibrate)return;
      for(const h of list){
        if(h.id===playerNodeId||h.type==='link'||(!detailed&&!key.includes(h.id)))continue;
        if(h.note.indexOf('游戏功能点')===0&&view.z<3)continue;
        const text=h.type==='dorm'?'宿'+h.short.slice(0,-1):h.short;
        const size=detailed?Math.min(view.z>3?11:15,(h.rect[2]+7)/(text.length*.92)):Math.min(30,Math.max(19,10*W/(canvas.clientWidth*view.z)));
        ctx.save();ctx.translate(h.x,h.y);
        ctx.font='bold '+size+'px '+FONT_FAMILY;
        const w=ctx.measureText(text).width+size*.78;
        painted.push({x:h.x,y:h.y,w,h:size*1.52,spot:h});
        rr(-w/2,-size*.76,w,size*1.52,size*.45);
        ctx.fillStyle=palette[h.type]||'#354b5b';ctx.fill();
        ctx.strokeStyle='#fff';ctx.lineWidth=1.6;ctx.stroke();
        ctx.fillStyle='#fff';ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText(text,0,.5);
        ctx.restore();
      }
    }
    function drawRealPlayer() {
      if (!playerNodeId && !playerPos) return;
      let px, py;
      if (playerPos) { px = playerPos.x; py = playerPos.y; }
      else { const a = campus.anchorOf(playerNodeId); px = a[0]; py = a[1]; }
      ctx.save();
      ctx.beginPath();
      ctx.translate(px,py);
      const markerScale=Math.min(1.65,Math.max(.46, W*.64/(canvas.clientWidth*view.z)));
      ctx.scale(markerScale,markerScale);
      const game=NLGG.game,s=game?.engine?.state();
      if(game?.mischiefUI&&s&&NLGG.systems.factions.enabled(s)){
        game.mischiefUI.drawBody(ctx,NLGG.systems.mischief.form(s));
        ctx.restore();return;
      }
      ctx.arc(0,0,15,0,Math.PI*2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.font='bold 17px '+FONT_FAMILY;
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';
      ctx.fillText('你',0,1);
      ctx.restore();
    }

    // 仅混合自动推进前后的天气层，底图、路线和热区始终使用当前视口。
    let weatherFade = null;
    function drawWeather(w,slot,opacity=1) {
      ctx.save();
      ctx.globalAlpha *= opacity;
      if (w.night) {
        const h = campus.hotspotOf(playerNodeId);
        const [x,y] = h ? h.anchor : [W/2,H/2];
        const shade = ctx.createRadialGradient(x,y,40,x,y,W*0.55);
        shade.addColorStop(0,'rgba(18,30,74,.16)');
        shade.addColorStop(1,'rgba(9,19,57,.62)');
        ctx.fillStyle = shade;
        ctx.fillRect(0,0,W,H);
      }
      if(w.night){
        // 只在底图上点灯，楼名、标记与路径稍后绘制。
        for(const id of ['se_lib','nw_club','se_center','se_gate','se_teach14','d22','d17','d6']){
          const anchor=campus.hotspotOf(id)?.anchor;
          if(!anchor)continue;
          const [x,y]=anchor,glow=ctx.createRadialGradient(x,y,1,x,y,74);
          glow.addColorStop(0,'rgba(255,226,132,.65)');glow.addColorStop(1,'rgba(255,203,98,0)');
          ctx.fillStyle=glow;ctx.fillRect(x-74,y-74,148,148);
        }
      }else if(!w.rain&&slot==='morning'){
        const wash=ctx.createLinearGradient(0,0,W,H);
        wash.addColorStop(0,'rgba(255,223,142,.24)');wash.addColorStop(1,'rgba(255,249,221,0)');
        ctx.fillStyle=wash;ctx.fillRect(0,0,W,H);
      }
      if (w.rain) {
        ctx.fillStyle = 'rgba(45,86,136,.26)';
        ctx.fillRect(0,0,W,H);
        ctx.strokeStyle = 'rgba(224,244,255,.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for(let i=0; i<380; i++) {
          const x = (i*389 + (i%7)*23) % W, y = (i*137 + (i%13)*31) % H;
          ctx.moveTo(x,y);
          ctx.lineTo(x-5,y+10+(i%7));
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    function drawFlags(s) {
      ctx.save();
      const points=NLGG.data.mobility.run.points;
      const active=s.challenge?.id==='runner'?[NLGG.systems.challenge.point(s,points)]:points;
      active.forEach(id => {
        const h = campus.hotspotOf(id);
        if (!h) return;
        const x = h.anchor[0]-9, y = h.anchor[1]-17;
        ctx.beginPath();
        ctx.moveTo(x,y); ctx.lineTo(x,y-28); ctx.lineTo(x+26,y-20);
        ctx.lineTo(x,y-12); ctx.closePath();
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'white'; ctx.lineWidth = 6; ctx.stroke();
        ctx.strokeStyle = '#bf4807'; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = '#ff811c'; ctx.fill();
      });
      ctx.restore();
    }
    function drawRealMap() {
      if(calibrate&&editor){
        campus.drawBackdrop(ctx,view.bounds,true);
        editor.draw(ctx);
        return;
      }
      campus.drawBackdrop(ctx,view.bounds||calibrate);
      const s = NLGG.systems.mobility && NLGG.game.engine.state();
      if (s) {
        const fade=weatherFade?.owner===s ? weatherFade : null;
        if(fade)drawWeather(fade,fade.slot,1-fade.mix);
        drawWeather(NLGG.systems.mobility.weather(s),s.slotKey,fade ? fade.mix : 1);
      }
      drawRealRoute();
      drawRealHotspots();
      if(s&&!calibrate){
        const overlay=NLGG.game?.campusUI;
        if(overlay)overlay.draw(ctx,campus,view,canvas.clientWidth*view.z/W,route,painted,playerNodeId,hsPath);
        else drawFlags(s);
      }
      if (calibrate) campus.drawCalibration(ctx);

      if(!anim&&!playerPos&&NLGG.game?.sandbox?.visible())return;
      drawRealPlayer();
    }

    // 画布适配设备像素比，底图和热区使用同一变换。

    function beginFrame() {
      const rect = canvas.getBoundingClientRect();
      const dpr = (global.devicePixelRatio || 1);
      const cssW = Math.max(320, rect.width || 1000);
      const cssH = cssW * H / W;
      const bw = Math.round(cssW * dpr), bh = Math.round(cssH * dpr);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, bw, bh);
      ctx.setTransform(bw / W, 0, 0, bh / H, 0, 0);
      ctx.scale(view.z,view.z);ctx.translate(-view.x,-view.y);
    }

    // 视口单位为图 2 原图像素。x/y 表示可见区域左上角。
    const view={x:0,y:0,z:1,bounds:false};
    let readout,toolbar,editor;
    function constrain(){
      view.x=Math.max(0,Math.min(view.x,W-W/view.z));
      view.y=Math.max(0,Math.min(view.y,H-H/view.z));
    }
    function report(p){
      if(!readout)return;
      if(calibrate&&editor){if(p)editor.report(p);return;}
      const h=p?pick(p.x,p.y):campus.hotspotOf(playerNodeId);
      const xy=calibrate&&p?'X '+Math.round(p.x)+'  Y '+Math.round(p.y)+' px  ·  ':'';
      let detail=h?[h.name,h.college,h.note,calibrate?h.id:'',calibrate&&h.legend?'图例 '+h.legend:''].filter(Boolean).join(' · '):'';
      if(h&&!calibrate){
        const info=NLGG.game?.campusUI?.description(h.id);
        if(info)detail+=' · '+info;
      }
      readout.textContent=xy+(detail|| (calibrate?'移动指针查看原图坐标，点击固定读数':'滚轮缩放，拖动平移，点击建筑前往'));
    }
    function refreshView(){
      if(!toolbar)return;
      toolbar.querySelector('output').textContent=Math.round(view.z*100)+'%';
      toolbar.querySelector('[data-map-action="debug"]').setAttribute('aria-pressed',String(calibrate));
      toolbar.querySelector('[data-map-action="bounds"]').setAttribute('aria-pressed',String(view.bounds));
      canvas.classList.toggle('map-debug',calibrate);
      canvas.classList.toggle('zoomed',view.z>1);
      toolbar.querySelector('[data-map-action="minus"]').disabled=view.z<=1;
      toolbar.querySelector('[data-map-action="plus"]').disabled=view.z>=8;
    }
    function zoomTo(z,focus,center){
      const p=focus||{x:view.x+W/(2*view.z),y:view.y+H/(2*view.z)};
      const prev=view.z;
      view.z=Math.max(1,Math.min(z,8));
      view.x=p.x-(center?W/2:(p.x-view.x)*prev)/view.z;
      view.y=p.y-(center?H/2:(p.y-view.y)*prev)/view.z;
      constrain();refreshView();report();api.render();
    }
    function bindViewport(){
      if(!campus||!canvas.parentNode)return;
      toolbar=document.createElement('div');toolbar.className='map-tools';
      toolbar.innerHTML='<button type="button" data-map-action="minus" aria-label="缩小地图">−</button><output></output>'+
        '<button type="button" data-map-action="plus" aria-label="放大地图">+</button>'+
        '<button type="button" data-map-action="reset">全图</button><button type="button" data-map-action="me">我的位置</button>'+
        '<button type="button" data-map-action="bounds">校区边界</button><button type="button" data-map-action="debug">调试</button>'+
        '<a href="'+campus.data().base.reference+'" target="_blank" rel="noopener">核对图 ↗</a>';
      readout=document.createElement('div');readout.className='map-readout';
      const key = document.getElementById('campus-key');
      if (key) {
        const controls = document.createElement('div');
        controls.className = 'map-controls';
        controls.append(key,toolbar);
        canvas.before(controls);
      } else canvas.before(toolbar);
      canvas.after(readout);
      toolbar.addEventListener('click',ev=>{
        switch(ev.target.dataset.mapAction){
          case 'plus':zoomTo(view.z*1.5);break;
          case 'minus':zoomTo(view.z/1.5);break;
          case 'reset':zoomTo(1);break;
          case 'me':{const h=NLGG.game?.sandbox?.position()||campus.hotspotOf(playerNodeId);if(h)zoomTo(Math.max(view.z,3),h,true);break;}
          case 'debug':api.setCalibrate(!calibrate);break;
          case 'bounds':view.bounds=!view.bounds;refreshView();api.render();break;
        }
      });
      if(NLGG.createMapEditor){
        editor=NLGG.createMapEditor({canvas,campus,toolbar,readout,view,zoomTo,redraw:()=>api.render(),exit:()=>api.setCalibrate(false)});
        editor.toggle(calibrate);
      }
      refreshView();report();
      let dragged=false,drag=null,pinch=null,releasePoint=null;
      const pointers=new Map();
      const arcade=()=>calibrate?null:NLGG.game?.sandbox;
      function clearHover(){
        if(hoverId){hoverId=null;handlers.hover.forEach(fn=>fn(null,null));api.render();}
        canvas.style.cursor='';
      }
      canvas.addEventListener('wheel',e=>{
        e.preventDefault();if(editor?.dragging())return;clearHover();
        const p=api.toWorld(e.clientX,e.clientY);
        zoomTo(view.z*(e.deltaY<0?1.25:.8),p);report(p);
      },{passive:false});
      function pair(){
        const [a,b]=[...pointers.values()];
        return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
      }
      canvas.addEventListener('pointerdown',e=>{
        if(e.button!==0)return;
        releasePoint=null;
        canvas.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
        if(pointers.size===1){
          dragged=false;drag={x:e.clientX,y:e.clientY,ox:view.x,oy:view.y};
          if(arcade()?.pointer('start',e))drag.arcade=true;
          if(calibrate&&editor)editor.start(api.toWorld(e.clientX,e.clientY));
        }
        else{arcade()?.pointer('cancel',e);if(calibrate)editor?.finish(true);dragged=true;pinch=pair();drag=null;clearHover();}
      });
      canvas.addEventListener('pointermove',e=>{
        const p=api.toWorld(e.clientX,e.clientY);report(p);
        if(!pointers.has(e.pointerId))return;
        pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
        if(pinch&&pointers.size>=2){
          const next=pair();zoomTo(view.z*next.d/pinch.d,api.toWorld(next.x,next.y));pinch=next;return;
        }
        if(!drag)return;
        if(drag.arcade){arcade()?.pointer('move',e);return;}
        if(calibrate&&editor?.dragging()){
          if(dragged||Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>=1){
            dragged=true;editor.move(p);
          }
          return;
        }
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(!dragged&&Math.hypot(dx,dy)<5)return;
        dragged=true;clearHover();canvas.style.cursor='grabbing';
        const r=canvas.getBoundingClientRect();
        view.x=drag.ox-dx*W/(r.width*view.z);view.y=drag.oy-dy*H/(r.height*view.z);
        constrain();report(api.toWorld(e.clientX,e.clientY));api.render();
      });
      function end(e){
        // click 在部分浏览器把 clientX/Y 截成整数，沿用 pointerup 的亚像素坐标。
        if(calibrate&&!dragged&&e.type==='pointerup')releasePoint=api.toWorld(e.clientX,e.clientY);
        if(calibrate&&editor?.dragging())editor.finish(e.type!=='pointerup');
        if(drag?.arcade){
          dragged=true;
          arcade()?.pointer(e.type==='pointerup'?'end':'cancel',e);
        }
        pointers.delete(e.pointerId);
        if(pointers.size<2)pinch=null;
        if(!pointers.size){drag=null;canvas.style.cursor='';}
      }
      canvas.addEventListener('pointerup',end);
      canvas.addEventListener('pointercancel',end);
      canvas.addEventListener('lostpointercapture',e=>{if(pointers.has(e.pointerId))end(e);});
      canvas.addEventListener('click',e=>{
        if(dragged)return;
        const p=(calibrate&&releasePoint)||api.toWorld(e.clientX,e.clientY);
        releasePoint=null;report(p);
        if(calibrate&&editor){editor.click(p);return;}
        if(calibrate){readout.dataset.pinned=readout.textContent;readout.title=readout.textContent;return;}
        const id=api.hitTest(e.clientX,e.clientY);
        handlers.click.forEach(fn=>fn(id,id?nodeIndex[id]:null));
      });
      canvas.addEventListener('mousemove',e=>{
        if(pointers.size||calibrate)return;
        const id=api.hitTest(e.clientX,e.clientY);
        if(id!==hoverId){
          hoverId=id;
          canvas.style.cursor=id?'pointer':'';
          handlers.hover.forEach(fn=>fn(id,id?nodeIndex[id]:null));api.render();
        }
      });
      canvas.addEventListener('mouseleave',()=>{
        clearHover();
        if(calibrate&&readout.dataset.pinned)readout.textContent=readout.dataset.pinned;
        else if(!calibrate)report();
      });
    }

    function initCampus() {
      campus = (NLGG.systems && NLGG.systems.campusMap) || null;
      if (!campus) return;
      if (!campus.isReady()) {
        const cm = NLGG.data && NLGG.data.campusMap;
        if (!cm || !campus.init(cm)) { campus = null; return; }
      }
      if (!campus.isReady()) { campus = null; return; }
      const ws = campus.worldSize();
      W = ws.width; H = ws.height;
      if (canvas && canvas.style) canvas.style.aspectRatio = W + ' / ' + H;
      calibrate = false;
      if (global.location) {
        const q = String(global.location.search || '');
        const h = String(global.location.hash || '');
        if (/[?&]calibrate=1/.test(q) || /#calibrate/.test(h)) calibrate = true;
      }
      if (!headless) {
        canvas.setAttribute('aria-busy','true');
        campus.loadImage(function () { canvas.removeAttribute('aria-busy'); api.render(); });
      }
    }

    const api = {
      init: function (cv, mapData) {
        if (!cv || !mapData) return false;
        canvas = cv;
        ctx = canvas.getContext('2d');
        data = mapData;
        headless = false;
        initCampus();
        buildGraph();

        bindViewport();
        return true;
      },

      /** 无画布初始化：Node 测试里只需要图结构（最短路/通勤计算），不渲染 */
      initData: function (mapData) {
        if (!mapData) return false;
        data = mapData;
        headless = true;
        initCampus();
        buildGraph();
        return true;
      },

      isReady: function () { return !!data && (headless || !!ctx); },

      resize: function () { if (this.isReady()) this.render(); },

      render: function () {
        if (!this.isReady() || headless || !ctx) return;
        beginFrame();
        if (campus && campus.isReady()) { drawRealMap(); return; }
        ctx.fillText('请加载校园地图配置',30,40);
      },

      getNodes: function () { return nodes.slice(); },
      getNode: function (id) { return nodeIndex[resolve(id)] || null; },

      /**
       * 宽松检索：支持 id / 全名 / 短标签 / 带不带 # 的楼号
       * 例：findNode('19#') → 19号公寓；findNode('14号教学楼') → se_teach14
       * 注意：'14#' 会命中宿舍 14#（d14），而不是 14 号教学楼。
       */
      findNode: function (key) {
        if (key == null) return null;
        const k = String(key).trim();
        if (!k) return null;
        if (nodeIndex[resolve(k)]) return nodeIndex[resolve(k)];
        const bare = k.replace(/#$/, '');
        return nodes.find(function (n) {
          if (n.name === k || n.short === k) return true;
          if (n.short === bare || n.short === bare + '#') return true;
          return false;
        }) || null;
      },

      getNodesByTypes: function (types) {
        const set = {};
        (types || []).forEach(function (t) { set[t] = true; });
        return nodes.filter(function (n) { return set[n.type]; });
      },
      neighbors: function (id) { return (adj[resolve(id)] || []).slice(); },

      path: function (fromId, toId) { return shortestPath(fromId, toId); },
      pathMinutes: function (fromId, toId) {
        const p = shortestPath(fromId, toId);
        return p ? p.minutes : null;
      },

      /** 相邻节点的单条边 cost（不是最短路）；不相邻返回 null */
      streetCost: function (aId, bId) {
        aId=resolve(aId); bId=resolve(bId);
        const hit = (adj[aId] || []).find(function (e) { return e.to === bId; });
        return hit ? hit.cost : null;
      },

      setRoute: function (fromId, toId) {
        const p = shortestPath(fromId, toId);
        route = p ? { from: fromId, to: toId, path: p } : null;
        this.render();
        return p;
      },
      clearRoute: function () { route = null; this.render(); },

      setHighlight: function (ids) {
        highlights = {};
        (ids || []).forEach(function (id) { highlights[resolve(id)] = true; });
        this.render();
      },

      setHover: function (id) { hoverId = resolve(id); this.render(); },
      fadeWeather: function (owner,slot,rain,ms) {
        const fade=weatherFade={owner,slot,rain,night:slot==='evening',mix:0};
        const start=performance.now();
        function frame(now){
          if(weatherFade!==fade)return;
          const t=Math.max(0,Math.min(1,(now-start)/ms));
          fade.mix=t*t*(3-2*t);
          if(t===1||owner!==NLGG.game.engine.state())weatherFade=null;
          else requestAnimationFrame(frame);
          if(!anim)api.render();
        }
        requestAnimationFrame(frame);
      },
      setPlayerNode: function (id) {
        playerNodeId = resolve(id);
        report();
        const spot=campus?.hotspotOf(playerNodeId)||nodeIndex[playerNodeId];
        if(spot&&view.z>1&&(spot.x<view.x||spot.y<view.y||spot.x>view.x+W/view.z||spot.y>view.y+H/view.z))zoomTo(view.z,spot,true);
        playerPos = null;
        if (anim) { cancelAnimationFrame(anim.raf); anim = null; }
        this.render();
      },
      getPlayerNode: function () { return playerNodeId; },
      getRoute: function () { return route; },

      /** 阶段7：校准网格开关（?calibrate=1 自动打开） */
      setCalibrate: function (on) {
        if(!!on===calibrate)return;
        if(hoverId)handlers.hover.forEach(fn=>fn(null,null));
        calibrate=!!on;hoverId=null;
        editor?.toggle(calibrate);
        if(readout){delete readout.dataset.pinned;readout.title='';}
        NLGG.game?.sandbox?.calibration(calibrate);
        refreshView();report();this.render();
      },
      exportCalibration: function(){return editor?.exportData()||NLGG.mapGeometry?.exportData(campus.data());},
      followPoint(p){
        if(view.z<=1)return;
        const x=view.x,y=view.y,w=W/view.z,h=H/view.z;
        view.x=Math.max(p.x-.84*w,Math.min(view.x,p.x-.16*w));
        view.y=Math.max(p.y-.84*h,Math.min(view.y,p.y-.16*h));
        constrain();
        if(view.x!==x||view.y!==y)this.render();
      },
      viewport: function(){return {...view};},
      isCalibrating: function () { return calibrate; },

      /** 阶段7：显示名（热区名 + 学院），没有热区时退回节点名 */
      displayName: function (id) {
        const h = campus && campus.isReady() ? campus.hotspotOf(id) : null;
        if (h) return h.name + (h.college ? ' · ' + h.college : '');
        const n = nodeIndex[id];
        return n ? n.name : '';
      },

      /** 阶段7：取 CampusMapSystem（测试 / UI 用） */
      campus: function () { return campus; },

      /**
       * 玩家沿路径移动动画
       * @param {string[]} nodeIds     最短路的节点序列（path.nodes）
       * @param {number} durationMs    动画总时长（毫秒），0 表示直接到达
       * @param {function} onDone      到达后的回调（动画结束或被新动画打断时只调用一次）
       */
      movePlayerAlong: function (nodeIds, durationMs, onDone) {
        if (!this.isReady()) return false;
        const ids = (nodeIds || []).map(resolve);
        if (ids.length < 2) {
          playerNodeId = ids[0] || playerNodeId;
          playerPos = null;
          this.render();
          if (typeof onDone === 'function') onDone();
          return true;
        }
        // 阶段7：真实底图下红点沿「像素路网路径点」走（跨校区必经通道路径点）；无底图时退回节点直线
        let pts;
        if (campus && campus.isReady()) {
          pts = campus.routeForNodes(ids).map(function (p) { return { x: p[0], y: p[1] }; });
        } else {
          pts = ids.map(function (id) { return nodeIndex[id]; });
        }
        // 空白或尚未接通的自绘路段不画虚假直线，也不能阻塞到达回调。
        if(pts && !pts.length && campus?.data()?.freeRoads){
          this.stopAnimation();
          playerNodeId=ids[ids.length-1];playerPos=null;this.render();
          if(typeof onDone==='function')onDone();
          return true;
        }
        if (!pts || !pts.length || pts.some(function (p) { return !p; })) return false;

        // 预计算每段长度，按「走过的总长度」匀速插值（避免长边走得快）
        const lens = [];
        let total = 0;
        for (let i = 1; i < pts.length; i++) {
          const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
          lens.push(d);
          total += d;
        }
        if (anim) { cancelAnimationFrame(anim.raf); anim = null; }
        const dur = Math.max(0, durationMs || 0);
        const nowFn = function () { return (global.performance && global.performance.now) ? global.performance.now() : Date.now(); };
        const start = nowFn();
        let finished = false;

        function finish() {
          if (finished) return;
          finished = true;
          anim = null;
          playerPos = null;
          playerNodeId = ids[ids.length - 1];
          api.render();
          if (typeof onDone === 'function') onDone();
        }

        function frame() {
          const t = dur <= 0 ? 1 : Math.min(1, (nowFn() - start) / dur);
          let remain = total * t;
          let seg = 0;
          while (seg < lens.length - 1 && remain > lens[seg]) {
            remain -= lens[seg];
            seg++;
          }
          const p0 = pts[seg], p1 = pts[seg + 1] || pts[seg];
          const k = lens[seg] > 0 ? Math.min(1, remain / lens[seg]) : 1;
          playerPos = { x: p0.x + (p1.x - p0.x) * k, y: p0.y + (p1.y - p0.y) * k };
          api.render();
          if (t < 1) {
            anim = { raf: requestAnimationFrame(frame) };
          } else {
            finish();
          }
        }

        if (dur <= 0) {
          finish();
          return true;
        }
        playerPos = { x: pts[0].x, y: pts[0].y };
        anim = { raf: requestAnimationFrame(frame) };
        return true;
      },

      /** 强制停止移动动画（不触发 onDone 之外的状态；UI 换人/重开时用） */
      stopAnimation: function () {
        if (anim) { cancelAnimationFrame(anim.raf); anim = null; }
        playerPos = null;
        this.render();
      },

      on: function (event, fn) {
        if (!handlers[event]) handlers[event] = [];
        handlers[event].push(fn);
      },

      /** 世界坐标换算（调试 / 命中测试用） */
      toWorld: function (clientX, clientY) {
        const rect = canvas.getBoundingClientRect();
        return {
          x: view.x+(clientX-rect.left)/rect.width*W/view.z,
          y: view.y+(clientY-rect.top)/rect.height*H/view.z
        };
      },

      hitTest: function (clientX, clientY) {
        if (!this.isReady() || headless || !canvas) return null;
        const p = this.toWorld(clientX, clientY);
        if (campus && campus.isReady()) {
          const hs = pick(p.x, p.y);
          return hs ? hs.nodeId || hs.buildingId : null;
        }
        let best = null, bestD = Infinity;
        nodes.forEach(function (n) {
          const d = Math.hypot(n.x - p.x, n.y - p.y);
          if (d < bestD) { bestD = d; best = n; }
        });
        if (!best) return null;
        const limit = (data.nodeTypes[best.type] ? data.nodeTypes[best.type].radius : 14) + 6;
        return bestD <= limit ? best.id : null;
      },

      /** 连通性统计：供校验器检查有没有孤岛 */
      stats: function () {
        if (!this.isReady()) return { nodes: 0, edges: 0, components: 0 };
        const seen = {};
        let components = 0;
        Object.keys(adj).forEach(function (start) {
          if (seen[start]) return;
          components++;
          const stack = [start];
          seen[start] = true;
          while (stack.length) {
            const cur = stack.pop();
            adj[cur].forEach(function (e) {
              if (!seen[e.to]) { seen[e.to] = true; stack.push(e.to); }
            });
          }
        });
        return {
          nodes: nodes.length,
          edges: data.edges.length,
          roadEdges: data.edges.filter(function (e) { return (e.type || 'walk') === 'road'; }).length,
          components: components
        };
      }
    };

    return api;
  })();

  NLGG.systems.map = MapSystem;
})(window);
