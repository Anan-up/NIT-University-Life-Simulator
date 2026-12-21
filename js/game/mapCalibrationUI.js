/* 独立的校准草稿。仅通过坐标文件交换数据，不读写游戏存档。 */
(function(N){
  'use strict';
  N.createMapEditor=function({canvas,campus,toolbar,readout,view,zoomTo,redraw,exit}){
    const G=N.mapGeometry,base=campus.data(),wrap=canvas.parentElement;
    const dialog=document.createElement('dialog'),marker=document.createComment('地图原位置');
    dialog.className='cal-dialog';dialog.setAttribute('aria-label','地图坐标校准');
    dialog.innerHTML=`
      <header class="cal-head">
        <strong>地图坐标校准</strong><span>2048 × 1346 px　·　草稿只在当前页面保留</span>
        <div class="cal-spacer"></div>
        <button data-cal="undo" title="Ctrl + Z">↶ 撤销</button><button data-cal="redo" title="Ctrl + Shift + Z">↷ 重做</button>
        <button data-cal="exit" aria-label="关闭校准面板">返回游戏</button>
      </header>
      <div class="cal-body">
        <section class="cal-stage"></section>
        <aside class="cal-panel">
          <div class="cal-pointer">
            <div>指针坐标 <span>原图像素</span></div>
            <output data-cal="live">X —　 Y —</output>
            <div class="cal-line"><input data-cal="pinned" aria-label="点击记录的坐标" readonly placeholder="点击地图记录一点"><button data-cal="copy-point" disabled>复制坐标</button></div>
          </div>
          <div class="cal-controls">
            <div class="cal-tabs"><button data-cal="spots">建筑热区</button><button data-cal="roads">道路连接点</button></div>
            <div class="cal-line"><select data-cal="target" aria-label="校准对象"></select><button data-cal="locate">定位</button></div>
            <div data-cal="meta" class="cal-meta"></div>
            <div class="cal-fields">
              <label>控制点<select data-cal="handle"></select></label>
              <label>X<input type="number" step="any" min="0" max="2048" data-cal="x"></label>
              <label>Y<input type="number" step="any" min="0" max="1346" data-cal="y"></label>
            </div>
            <div class="cal-line cal-nudge">
              <button data-cal="left" aria-label="向左一像素">←</button><button data-cal="up" aria-label="向上一像素">↑</button>
              <button data-cal="down" aria-label="向下一像素">↓</button><button data-cal="right" aria-label="向右一像素">→</button>
              <button data-cal="apply">应用坐标</button>
            </div>
            <div data-cal="road-tools" hidden>
              <div class="cal-line cal-road-tools">
                <button data-cal="add" title="在相邻两点的中间插入">＋ 新增路点</button>
                <button data-cal="place" aria-pressed="false">点图插入</button>
                <button data-cal="remove" title="删除选中路点 (Delete)">删除路点</button>
              </div>
              <div data-cal="road-info" class="cal-meta"></div>
            </div>
            <div data-cal="hint" class="cal-hint"></div>
            <div class="cal-line cal-layers">
              <label><input type="checkbox" data-cal="zones" checked> 热区</label>
              <label><input type="checkbox" data-cal="lines" checked> 道路</label>
              <label><input type="checkbox" data-cal="grid"> 网格</label>
              <button data-cal="reset">重置全部</button>
            </div>
          </div>
          <div class="cal-files">
            <div class="cal-line"><strong>坐标草稿</strong><span data-cal="count"></span></div>
            <div data-cal="status" role="status">仅在本页保留，请在刷新前导出。</div>
            <div class="cal-pair">
              <button data-cal="export" class="cal-primary">导出 JSON</button>
              <button data-cal="copy-json">复制 JSON</button>
              <button data-cal="import">导入 JSON</button>
              <button data-cal="override" title="下载后替换 js/config/mapOverrides.js">下载覆盖文件</button>
            </div>
            <input type="file" accept=".json,application/json" data-cal="file" hidden>
            <textarea data-cal="fallback" aria-label="待手动复制的内容" readonly hidden></textarea>
            <small>刷新前请导出。下载覆盖文件，替换项目中的 <code>js/config/mapOverrides.js</code> 后刷新生效。</small>
          </div>
        </aside>
      </div>`;
    document.body.append(dialog);
    const $=key=>dialog.querySelector('[data-cal="'+key+'"]');
    const stage=dialog.querySelector('.cal-stage');
    const on=(key,fn)=>$(key).addEventListener('click',fn);
    const seed=G.load(G.exportData(base));
    const initialPoints=new Map(seed.waypoints.map(w=>[w.id,w]));
    let placing=false;
    let doc=seed,mode='spots',spotId='d19',roadId='access',handle=0;
    let drag=null,pin=null,lastPoint=null,ignoreClick=false,resetArmed=false;
    const undo=[],redo=[];
    const labels={nw:'西北校区',se:'东南校区',e:'东校区'};
    const groups=[
      ['学生公寓',h=>h.type==='dorm'],['教学楼',h=>h.type==='teach'],
      ['图书馆、体育馆与餐厅',h=>h.id==='se_lib'||h.id==='se_gym'||h.type==='canteen'],
      ['校门',h=>h.type==='gate'],['操场',h=>h.type==='field'],
      ['跨校区通道',h=>h.type==='link'],['其他地标',()=>true]
    ];
    const road=()=>doc.roadPaths.find(r=>r.id===roadId);
    const spot=()=>doc.buildingSpots.find(h=>h.id===spotId);
    const waypoint=id=>doc.waypoints.find(w=>w.id===id);
    const xy=w=>[w.x,w.y];
    const currentId=()=>mode==='spots'?spotId:road().waypointIds[handle];
    const handles=()=>mode==='spots'?G.handles(spot()):road().waypointIds.map(id=>xy(waypoint(id)));
    const unit=()=>2048/(canvas.getBoundingClientRect().width*view.z);
    const round=n=>Math.round(n*1000)/1000;
    const snapshot=()=>({doc,mode,spotId,roadId,handle});
    const saved=()=>G.exportData(doc);
    function status(text,error=false){
      $('status').textContent=text;$('status').classList.toggle('cal-error',error);
    }
    function targetList(){
      const select=$('target');select.replaceChildren();
      if(mode==='spots'){
        const taken=new Set();
        for(const [title,accept] of groups){
          const group=document.createElement('optgroup');group.label=title;
          for(const h of doc.buildingSpots){
            if(!taken.has(h.id)&&accept(h)){
              group.append(new Option(h.name,h.id));taken.add(h.id);
            }
          }
          select.append(group);
        }
      }else{
        for(const r of doc.roadPaths)select.add(new Option(r.name,r.id));
      }
    }
    function fields(){
      const [x,y]=handles()[handle];
      $('x').value=round(x);$('y').value=round(y);
    }
    function display(){
      const building=mode==='spots',h=spot();
      $('spots').setAttribute('aria-pressed',String(building));
      $('roads').setAttribute('aria-pressed',String(!building));
      $('target').value=building?spotId:roadId;
      const coords=handles();
      $('handle').replaceChildren(...coords.map((_,i)=>new Option(
        building?(i?(h.poly?'顶点 ':'角点 ')+i:'中心点'):'路点 '+(i+1),String(i))));
      $('handle').value=String(handle);
      const shared=doc.roadPaths.filter(r=>r.waypointIds.includes(currentId())).length;
      $('meta').textContent=building?[labels[h.campus]||'跨校区',h.id,h.legend?'图例 '+h.legend:'',h.aliases.find(a=>/^(dorm|teach)_/.test(a))].filter(Boolean).join(' · '):
        currentId()+' · '+(shared>1?shared+' 条道路共用':'本路专用')+' · 共 '+coords.length+' 点';
      $('road-tools').hidden=building;
      if(!building){
        const reason=G.protectedReason(doc,currentId()),i=Math.min(handle,coords.length-2);
        $('remove').disabled=!!reason;
        $('remove').title=reason||'删除选中的路点 (Delete)';
        $('road-info').textContent=(reason||'删除后自动连接相邻路点')+'。';
        $('place').setAttribute('aria-pressed',String(placing));
        $('place').textContent=placing?'取消插入':'点图插入';
        $('hint').textContent=placing?'点击地图确定新路点位置，自动插入蓝色道路最近的一段。拖动空白处可平移。':
          '新增路点会插在第 '+(i+1)+'、'+(i+2)+' 点中间，可拖动调整。共线路段同步修改。';
      }else $('hint').textContent='拖圆点平移整栋，拖方点调整轮廓。拖空白处平移地图，方向键微调 1 px。';
      let added=0,moved=0;
      for(const w of doc.waypoints){
        const old=initialPoints.get(w.id);
        if(!old)added++;
        else if(old.x!==w.x||old.y!==w.y)moved++;
      }
      const deleted=initialPoints.size+added-doc.waypoints.length;
      const spots=doc.buildingSpots.filter((h,i)=>h!==seed.buildingSpots[i]&&JSON.stringify(h)!==JSON.stringify(seed.buildingSpots[i])).length;
      $('count').textContent=spots+' 个热区 · 路点 '+doc.waypoints.length+'（+'+added+' / −'+deleted+' / 移 '+moved+'）';
      $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
      fields();redraw();
    }
    function focus(){
      const [x,y]=handles()[handle];zoomTo(Math.max(view.z,4),{x,y},true);
    }
    function choose(next){
      placing=false;mode=next;handle=0;targetList();display();
      const [x,y]=handles()[0];
      if(x<view.x||y<view.y||x>view.x+2048/view.z||y>view.y+1346/view.z)focus();
    }
    function conflict(){
      const all=doc.buildingSpots;
      for(const h of all){
        for(const other of all){
          if(h!==other&&campus.contains(other,h.x,h.y))return h.name+' 的中心也落在 '+other.name+'，请复核。';
        }
      }
      return '';
    }
    function commit(prev,message){
      if(prev.doc===doc)return;
      placing=false;undo.push(prev);if(undo.length>100)undo.shift();
      redo.length=0;display();
      const warning=conflict();
      status((message||'已调整草稿，刷新前请导出。')+warning,!!warning);
    }
    function restore(from,to){
      if(!from.length||drag)return;
      placing=false;to.push(snapshot());
      ({doc,mode,spotId,roadId,handle}=from.pop());
      targetList();display();status('已恢复上一步坐标。');
    }
    function change(source,x,y){
      return G.edit(source,currentId(),mode==='spots'?handle:0,round(x),round(y));
    }
    function apply(x,y){
      if(drag)return;
      const prev=snapshot();
      try{
        if(![x,y].every(Number.isFinite))throw Error('请输入有效的 X 和 Y');
        doc=change(doc,x,y);commit(prev);
      }catch(err){status(err.message,true);fields();}
    }
    function insert(index,x,y){
      if(drag||mode!=='roads')return;
      const prev=snapshot();
      try{
        doc=G.insert(doc,roadId,index,round(x),round(y));handle=index+1;
        commit(prev,'已新增路点 '+(handle+1)+'，可继续拖动或输入坐标。');
        const [a,b]=handles()[handle];
        if(a<view.x||b<view.y||a>view.x+2048/view.z||b>view.y+1346/view.z)focus();
      }catch(err){status(err.message,true);}
    }
    function nearestSegment(p){
      const points=handles();let best=0,distance=Infinity;
      for(let i=0;i<points.length-1;i++){
        const [x,y]=points[i],dx=points[i+1][0]-x,dy=points[i+1][1]-y;
        const t=Math.max(0,Math.min(1,((p.x-x)*dx+(p.y-y)*dy)/(dx*dx+dy*dy)));
        const d=Math.hypot(p.x-x-t*dx,p.y-y-t*dy);
        if(d<distance){best=i;distance=d;}
      }
      return best;
    }
    on('add',()=>{
      const pts=handles(),i=Math.min(handle,pts.length-2);
      insert(i,(pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2);
    });
    on('place',()=>{
      if(drag)return;
      placing=!placing;display();status(placing?'点击地图插入一个路点，按 Esc 取消。':'已取消插入。');
    });
    on('remove',()=>{
      if(drag||mode!=='roads')return;
      const prev=snapshot();
      try{
        doc=G.remove(doc,currentId());handle=Math.min(handle,road().waypointIds.length-1);
        commit(prev,'已删除路点，可撤销。');
      }catch(err){status(err.message,true);}
    });
    const nudge=(dx,dy)=>{const [x,y]=handles()[handle];apply(x+dx,y+dy);};
    const directions={left:[-1,0],up:[0,-1],right:[1,0],down:[0,1]};
    for(const [key,delta] of Object.entries(directions))on(key,()=>nudge(...delta));
    on('spots',()=>choose('spots'));on('roads',()=>choose('roads'));
    on('undo',()=>restore(undo,redo));on('redo',()=>restore(redo,undo));
    on('exit',exit);on('locate',focus);
    on('apply',()=>apply($('x').valueAsNumber,$('y').valueAsNumber));
    for(const key of ['lines','zones','grid'])on(key,redraw);
    $('target').onchange=e=>{
      placing=false;if(mode==='spots')spotId=e.target.value;else roadId=e.target.value;
      handle=0;display();focus();
    };
    $('handle').onchange=e=>{handle=Number(e.target.value);display();};
    dialog.addEventListener('keydown',e=>{
      if(e.target.matches('input,textarea,select')){
        if(e.key==='Enter'&&e.target.type==='number')$('apply').click();
        return;
      }
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
        e.preventDefault();$(e.shiftKey?'redo':'undo').click();return;
      }
      if(e.key==='Delete'&&mode==='roads'&&!placing&&!e.repeat){e.preventDefault();$('remove').click();return;}
      const d=directions[e.key.replace('Arrow','').toLowerCase()];
      if(d){e.preventDefault();nudge(...d.map(v=>v*(e.shiftKey?10:1)));}
    });
    on('reset',()=>{
      if(!resetArmed){
        resetArmed=true;$('reset').textContent='确认重置';
        setTimeout(()=>{resetArmed=false;$('reset').textContent='重置全部';},3500);
        return;
      }
      resetArmed=false;$('reset').textContent='重置全部';
      const prev=snapshot();doc=seed;handle=0;commit(prev,'已恢复打开时的底图坐标，可撤销。');
    });
    function download(name,content,type){
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;
      dialog.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      status('已请求下载 '+name);
    }
    let copyRequest=0;
    async function copy(text,msg){
      const seq=++copyRequest;$('fallback').hidden=true;
      try{
        await navigator.clipboard.writeText(text);
        if(seq===copyRequest)status(msg);
      }catch{
        if(seq!==copyRequest)return;
        const el=$('fallback');el.value=text;el.hidden=false;el.select();
        let ok=false;
        try{ok=document.execCommand('copy');}catch{}
        if(ok){el.hidden=true;status(msg);}
        else status('浏览器未授权复制，可选中文本手动复制。');
      }
    }
    const json=()=>JSON.stringify(saved(),null,2);
    on('export',()=>download('mapData.json',json()+'\n','application/json;charset=utf-8'));
    on('override',()=>download('mapOverrides.js','window.NLGG.data.mapOverrides = '+json()+';\n','text/javascript;charset=utf-8'));
    on('copy-json',()=>copy(json(),'已复制完整 JSON。'));
    on('copy-point',()=>copy($('pinned').value,'已复制坐标。'));
    on('import',()=>$('file').click());
    $('file').onchange=async e=>{
      const file=e.target.files[0];e.target.value='';if(!file)return;
      try{
        if(file.size>2000000)throw Error('文件超过 2 MB');
        const next=G.load(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
        const prev=snapshot();doc=next;handle=0;commit(prev,'已载入 JSON 草稿，可撤销。');
      }catch(err){status('导入失败，草稿未改变。'+err.message,true);}
    };
    function hit(p){
      let best=null,area=Infinity;
      for(const h of doc.buildingSpots){
        const a=h.rect[2]*h.rect[3];
        if(a<area&&campus.contains(h,p.x,p.y)){best=h;area=a;}
      }
      return best;
    }
    // 只改变指针形状。中心和路点仍可平移，轮廓顶点仍可自由调整。
    function handleCursor(i,active=false){
      if(i<0)return 'crosshair';
      if(mode!=='spots'||i===0)return active?'grabbing':'grab';
      const [center,...points]=handles(),[x,y]=points[i-1];
      const dx=x-center[0],dy=y-center[1];
      if(Math.abs(dx)<Math.abs(dy)*0.41)return 'ns-resize';
      if(Math.abs(dy)<Math.abs(dx)*0.41)return 'ew-resize';
      return dx*dy<0?'nesw-resize':'nwse-resize';
    }
    function report(p){
      const changed=placing&&(!lastPoint||nearestSegment(lastPoint)!==nearestSegment(p));
      lastPoint=p;
      if(changed)redraw();
      if(!drag)canvas.style.cursor=placing?'crosshair':handleCursor(closest(p));
      const h=hit(p),x=Math.round(p.x),y=Math.round(p.y);
      $('live').textContent='X '+x+'   Y '+y;
      const detail=placing?'点图插入 · '+road().name+' · 第 '+(nearestSegment(p)+1)+' 段':h?[h.name,h.college,h.id].filter(Boolean).join(' · '):'点击记录坐标';
      readout.textContent='X '+x+'  Y '+y+' px  ·  '+detail;
    }
    function closest(p){
      const reach=9*unit();
      let d=Infinity,index=-1;
      const points=mode==='spots'?handles():doc.waypoints.map(xy);
      points.forEach(([x,y],i)=>{
        const dist=Math.hypot(p.x-x,p.y-y);
        if(dist<=reach&&dist<d){d=dist;index=i;}
      });
      return index;
    }
    function start(p){
      ignoreClick=false;
      if(placing)return;
      const i=closest(p);
      if(i<0)return;
      if(mode==='spots')handle=i;
      else{
        const id=doc.waypoints[i].id;
        if(!road().waypointIds.includes(id))roadId=doc.roadPaths.find(r=>r.waypointIds.includes(id)).id;
        handle=road().waypointIds.indexOf(id);
      }
      drag={prev:snapshot(),p,point:handles()[handle]};ignoreClick=true;
      canvas.style.cursor=handleCursor(i,true);display();
    }
    function move(p){
      const [x,y]=drag.point;
      try{
        doc=change(drag.prev.doc,x+Math.round(p.x-drag.p.x),y+Math.round(p.y-drag.p.y));
        fields();redraw();status('松开指针完成调整。');drag.error=null;
      }catch(err){
        drag.error=err.message;status(err.message,true);
      }
    }
    function finish(cancel){
      if(!drag)return;
      const {prev,error}=drag;drag=null;
      if(cancel||error){
        doc=prev.doc;display();status(error||'已取消本次拖动。',!!error);
      }else commit(prev);
    }
    function click(p){
      pin=[Math.round(p.x),Math.round(p.y)];
      $('pinned').value='['+pin.join(', ')+']';$('copy-point').disabled=false;
      if(placing){insert(nearestSegment(p),...pin);report(p);redraw();return;}
      if(!ignoreClick&&mode==='spots'){
        const h=hit(p);
        if(h){spotId=h.id;handle=0;display();}
      }
      ignoreClick=false;report(p);redraw();
      status('已记录 '+$('pinned').value+'，可点击复制坐标。');
    }
    function draw(ctx){
      const u=unit(),active=spot(),isSpot=mode==='spots';
      ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
      function stroke(points,color,size){
        ctx.strokeStyle=color;ctx.lineWidth=size*u;ctx.beginPath();
        points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
      }
      function zone(h,selected){
        ctx.beginPath();
        if(h.poly){
          h.poly.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
        }else{
          const [l,t,w,b]=h.rect;
          if(h.shape==='ellipse')ctx.ellipse(l+w/2,t+b/2,w/2,b/2,0,0,2*Math.PI);
          else ctx.rect(l,t,w,b);
        }
        const color=selected?'#004ac7':h.type==='dorm'?'#bd580f':h.type==='teach'?'#005c96':'#00655b';
        ctx.fillStyle=color+(selected?'3a':'19');ctx.fill();
        if(selected){ctx.strokeStyle='white';ctx.lineWidth=4*u;ctx.stroke();}
        ctx.strokeStyle=color;ctx.lineWidth=(selected?2:1)*u;ctx.stroke();
      }
      function dot(x,y,color,size,square=false){
        ctx.beginPath();
        if(square)ctx.rect(x-size*u,y-size*u,2*size*u,2*size*u);
        else ctx.arc(x,y,size*u,0,Math.PI*2);
        ctx.strokeStyle='#fff';ctx.lineWidth=1.6*u;ctx.fillStyle=color;ctx.fill();ctx.stroke();
      }
      if($('grid').checked){
        for(let x=0;x<2048;x+=100)stroke([[x,0],[x,1346]],'#193c5055',1);
        for(let y=0;y<1346;y+=100)stroke([[0,y],[2048,y]],'#193c5055',1);
      }
      if($('zones').checked)for(const h of doc.buildingSpots)zone(h,false);
      if($('lines').checked||!isSpot){
        const wp=Object.fromEntries(doc.waypoints.map(w=>[w.id,xy(w)]));
        for(const r of doc.roadPaths)stroke(r.waypointIds.map(k=>wp[k]),isSpot?'#a530648c':'#a53064',1.45);
        if(!isSpot){
          stroke(handles(),'white',5);stroke(handles(),'#004ac7',2.5);
          if(placing&&lastPoint){
            const pts=handles(),i=nearestSegment(lastPoint);
            stroke(pts.slice(i,i+2),'#ff9a25',4);
          }else if(!placing){
            const pts=handles(),i=Math.min(handle,pts.length-2);
            stroke(pts.slice(i,i+2),'#008673',3.5);
          }
          for(const w of doc.waypoints)dot(w.x,w.y,'#9e2559',2.4);
        }else{
          ctx.setLineDash([4*u,4*u]);stroke([active.anchor,wp[active.waypoint]],'#004ac7',1.4);ctx.setLineDash([]);
        }
      }
      if(isSpot)zone(active,true);
      const pts=handles();
      pts.forEach(([x,y],i)=>{
        if(i!==handle)dot(x,y,i===0&&isSpot?'#006b65':'#1854af',isSpot&&i===0?5:3.7,isSpot&&i!==0);
      });
      const [x,y]=pts[handle];dot(x,y,'#e44517',6,isSpot&&handle!==0);
      if(pin){
        const [px,py]=pin;
        ctx.beginPath();ctx.arc(px,py,9*u,0,Math.PI*2);ctx.lineWidth=1.4*u;ctx.strokeStyle='#192d47';ctx.stroke();
        for(const offset of [-1,1]){
          stroke([[px+offset*7*u,py],[px+offset*13*u,py]],'#192d47',1.5);
          stroke([[px,py+offset*7*u],[px,py+offset*13*u]],'#192d47',1.5);
        }
      }
      ctx.restore();
    }
    dialog.addEventListener('cancel',e=>{e.preventDefault();if(placing)$('place').click();else exit();});
    dialog.addEventListener('keydown',e=>e.stopPropagation());
    let oldOverflow='';
    function toggle(open){
      if(open===dialog.open)return;
      if(open){
        oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
        wrap.before(marker);stage.append(wrap);dialog.showModal();
        toolbar.querySelector('[data-map-action="debug"]').textContent='退出调试';
        readout.textContent='移动指针读取原图像素，点击记录坐标。';
        targetList();display();
        if(lastPoint)report(lastPoint);
        if(base.overrideError)status('覆盖未生效。'+base.overrideError,true);
      }else{
        placing=false;finish(true);dialog.close();marker.replaceWith(wrap);document.body.style.overflow=oldOverflow;
        toolbar.querySelector('[data-map-action="debug"]').textContent='调试';
        canvas.style.cursor='';
      }
    }
    return {toggle,draw,report,start,move,finish,click,dragging:()=>!!drag,exportData:saved};
  };
})(window.NLGG);
