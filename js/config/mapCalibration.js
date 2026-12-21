/* 校准草稿独立于通勤数据。保留入口和路口，允许增删中间路点。 */
(function(N){
  'use strict';
  const M=N.data.mapData,{width,height}=M.canvas,schema='nlgg.map.geometry.v1';
  const clone=v=>JSON.parse(JSON.stringify(v));
  const roads=M.roadPaths.map(r=>({id:r.id,name:r.name,campus:r.campus,waypointIds:r.points.map(p=>'p'+p.join('_'))}));
  const originals=new Map(M.waypoints.map(w=>[w.id,w]));
  const locked=new Map();
  for(const w of M.waypoints){
    if(roads.filter(r=>r.waypointIds.includes(w.id)).length>1)locked.set(w.id,'共用路口');
  }
  for(const h of M.nodes)locked.set(h.waypoint,h.type==='link'?'跨校区通道':h.name+'入口');
  const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=width&&p[1]>=0&&p[1]<=height;
  function check(ok,msg){if(!ok)throw Error(msg);}
  function exportData(doc){
    return clone({schema,canvas:{width,height},
      buildingSpots:doc.buildingSpots.map(h=>({
        id:h.id,name:h.name,type:h.type,campus:h.campus,aliases:h.aliases,legend:h.legend,
        shape:h.shape,anchor:h.anchor,...(h.poly?{poly:h.poly}:{rect:h.rect}),waypoint:h.waypoint
      })),
      waypoints:doc.waypoints.map(({id,x,y})=>({id,x,y})),roadPaths:(doc.roadPaths||roads).map((r,i)=>({...roads[i],waypointIds:r.waypointIds||roads[i].waypointIds})),links:M.links
    });
  }
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function intersects(a,b,c,d){
    return [0,1].every(k=>Math.max(a[k],b[k])>=Math.min(c[k],d[k])&&Math.max(c[k],d[k])>=Math.min(a[k],b[k]))&&
      cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0;
  }
  function validate(h){
    const test=(ok,msg)=>check(ok,h.name+' · '+msg);
    test(valid(h.anchor),'中心点越界');
    const [x,y]=h.anchor;
    let inside=false;
    if(h.shape==='poly'){
      const pts=h.poly,n=pts?.length;
      test(Array.isArray(pts)&&n>=3&&n<=128&&pts.every(valid),'顶点格式错误或越界');
      let area=0;
      for(let i=0;i<n;i++){
        const a=pts[i],b=pts[(i+1)%n];
        test(a[0]!==b[0]||a[1]!==b[1],'相邻顶点重合');
        area+=a[0]*b[1]-b[0]*a[1];
        if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;
        for(let j=i+2;j<n;j++)if(i||j!==n-1)test(!intersects(a,b,pts[j],pts[(j+1)%n]),'轮廓交叉');
      }
      test(Math.abs(area)>2,'面积过小');
      const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),l=Math.min(...xs),t=Math.min(...ys);
      h.rect=[l,t,Math.max(...xs)-l,Math.max(...ys)-t];
    }else{
      test(Array.isArray(h.rect)&&h.rect.length===4&&h.rect.every(Number.isFinite),'范围格式错误');
      const [l,t,w,b]=h.rect;
      test(w>=2&&b>=2&&valid([l,t])&&valid([l+w,t+b]),'范围过小或超出底图');
      const u=2*(x-l)/w-1,v=2*(y-t)/b-1;
      inside=h.shape==='ellipse'?u*u+v*v<=1:Math.max(Math.abs(u),Math.abs(v))<=1;
    }
    test(inside,'中心点需留在热区内');
    h.x=x;h.y=y;
  }
  function index(rows,base,label){
    check(Array.isArray(rows)&&rows.length===base.length,label+'应有 '+base.length+' 项');
    const map=new Map(rows.map(r=>[r?.id,r]));
    for(const r of base)check(map.has(r.id),label+'缺失或重复 '+r.id);
    return map;
  }
  // 用固定入口之间的折线覆盖显示路径。共线路段在两条道路中必须完全一致。
  function spans(paths,shared){
    const result=new Map();
    for(const {waypointIds:ids} of paths){
      let first=-1;
      ids.forEach((id,i)=>{
        if(!locked.has(id))return;
        if(first>=0){
          const a=ids[first],part=ids.slice(first+1,i),key=a+':'+id;
          if(result.has(key)){
            check(result.get(key).join()===part.join(),'共线路段不一致');
            if(shared)for(const id of part)shared.add(id);
          }
          result.set(key,part);result.set(id+':'+a,[...part].reverse());
        }
        first=i;
      });
    }
    return result;
  }
  function load(raw){
    check(raw?.schema===schema&&raw.canvas?.width===width&&raw.canvas?.height===height,'需要 2048 × 1346 地图校准 JSON');
    check(Object.keys(M.links).every(k=>raw.links?.[k]===M.links[k]),'跨区连接 ID 不一致');
    const src=index(raw.buildingSpots,M.nodes,'热区'),paths=index(raw.roadPaths,roads,'道路');
    check(Array.isArray(raw.waypoints)&&raw.waypoints.length<=4096,'路点列表无效或超过 4096 个');
    const occupied=new Set(),wp=new Map(),used=new Map();
    const waypoints=raw.waypoints.map(row=>{
      const {id,x,y}=row||{},key=x+','+y;
      check(typeof id==='string'&&(originals.has(id)||/^pt_[1-9][0-9]{0,7}$/.test(id))&&!wp.has(id),'路点编号无效或重复');
      check(valid([x,y])&&!occupied.has(key),'路点越界或重合 '+id);
      const w={...originals.get(id),id,x,y};
      occupied.add(key);wp.set(id,w);return w;
    });
    const roadPaths=roads.map(r=>{
      const ids=paths.get(r.id).waypointIds;
      check(Array.isArray(ids)&&ids.length>=2&&ids.length<=wp.size&&new Set(ids).size===ids.length,'路点过少或重复 '+r.name);
      let prev=-1;
      for(const id of ids){
        check(wp.has(id),'道路引用了不存在的路点 '+r.name);
        if(originals.has(id)){
          const i=r.waypointIds.indexOf(id);
          check(i>prev,'原路点归属或次序错误 '+r.name);prev=i;
        }else{
          wp.get(id).campus=r.campus;
          used.set(id,(used.get(id)||0)+1);
        }
      }
      check(r.waypointIds.every(k=>!locked.has(k)||ids.includes(k)),'缺少必要路口或入口 '+r.name);
      return {...r,waypointIds:ids};
    });
    const refs=new Set(roadPaths.flatMap(r=>r.waypointIds));
    check(refs.size===wp.size,'存在未使用的路点');
    // 只有原本共线的两段才可共用新增的中间点。
    const shared=new Set();spans(roadPaths,shared);
    for(const [id,count] of used)check(count===1||count===2&&shared.has(id),'新增路点不可跨道路复用');
    const buildingSpots=M.nodes.map(h=>{
      const r=src.get(h.id);
      check(r.shape===h.shape&&r.waypoint===h.waypoint,'热区类型或入口不一致 '+h.name);
      const next={...h,anchor:r.anchor,poly:h.poly?r.poly:null,rect:r.rect};
      validate(next);
      const w=wp.get(h.waypoint);
      if(h.type==='link')check(w.x===next.x&&w.y===next.y,h.name+'与对应路点不一致');
      return next;
    });
    return clone({buildingSpots,waypoints,roadPaths});
  }
  function handles(h){
    const [x,y,w,t]=h.rect;
    return [h.anchor,...(h.poly||[[x,y],[x+w,y],[x+w,y+t],[x,y+t]])];
  }
  // 写时复制，拖动从静态快照重算。移动通道时同步移动共享路口，反向亦然。
  function edit(base,id,handle,x,y){
    const doc={...base,buildingSpots:base.buildingSpots.slice(),waypoints:base.waypoints.slice()};
    let wi=base.waypoints.findIndex(w=>w.id===id);
    const link=Object.keys(M.links).find(k=>M.links[k]===id);
    const i=base.buildingSpots.findIndex(h=>h.id===(link||id));
    check(i>=0||wi>=0,'找不到坐标');
    if(i>=0){
      const h=clone(base.buildingSpots[i]);
      if(handle===0){
        const dx=x-h.x,dy=y-h.y;
        h.anchor=[x,y];
        if(h.poly)h.poly=h.poly.map(([a,b])=>[a+dx,b+dy]);
        else {h.rect[0]+=dx;h.rect[1]+=dy;}
        if(h.type==='link')wi=base.waypoints.findIndex(w=>w.id===h.waypoint);
      }else if(h.poly)h.poly[handle-1]=[x,y];
      else{
        const [l,t,w,b]=h.rect,left=handle===1||handle===4,top=handle<=2;
        h.rect=[left?x:l,top?y:t,left?l+w-x:x-l,top?t+b-y:y-t];
      }
      validate(h);doc.buildingSpots[i]=h;
    }
    if(wi>=0){
      check(valid([x,y]),'路点超出底图');
      check(!base.waypoints.some((w,k)=>k!==wi&&w.x===x&&w.y===y),'不能与其他路点重合');
      doc.waypoints[wi]={...base.waypoints[wi],x,y};
    }
    return doc;
  }
  function insert(doc,roadId,segment,x,y){
    const road=doc.roadPaths.find(r=>r.id===roadId);
    check(road&&Number.isInteger(segment)&&segment>=0&&segment+1<road.waypointIds.length,'请先选择路段');
    const [a,b]=road.waypointIds.slice(segment,segment+2);
    const taken=new Set(doc.waypoints.map(w=>w.id));
    let n=1;while(taken.has('pt_'+n))n++;
    const id='pt_'+n,raw=exportData(doc);
    raw.waypoints.push({id,x,y});
    for(const {waypointIds:ids} of raw.roadPaths){
      const i=ids.indexOf(a),j=ids.indexOf(b);
      if(i>=0&&j>=0&&Math.abs(i-j)===1)ids.splice(Math.max(i,j),0,id);
    }
    return load(raw);
  }
  function protectedReason(doc,id){
    if(locked.has(id))return locked.get(id)+'，可拖动，不能删除';
    if(doc.roadPaths.some(r=>r.waypointIds.includes(id)&&r.waypointIds.length<=2))return '每条道路至少保留两个路点';
    return '';
  }
  function remove(doc,id){
    const reason=protectedReason(doc,id);
    check(!reason,reason);
    check(doc.waypoints.some(w=>w.id===id),'未找到路点');
    const raw=exportData(doc);
    raw.waypoints=raw.waypoints.filter(w=>w.id!==id);
    for(const r of raw.roadPaths)r.waypointIds=r.waypointIds.filter(k=>k!==id);
    return load(raw);
  }
  // 沿用原寻路选中的路口序列，在相邻路口间展开校准后的折线，不改变游戏通勤分钟。
  function project(raw){
    const doc=load(raw),{buildingSpots,waypoints}=doc;
    const spots=new Map(buildingSpots.map(h=>[h.id,h]));
    const wp=new Map(waypoints.map(w=>[w.id,[w.x,w.y]]));
    const parts=spans(doc.roadPaths),roadEdges=[];
    const roadPaths=doc.roadPaths.map((r,i)=>{
      const ids=r.waypointIds;
      for(let j=1;j<ids.length;j++)roadEdges.push([ids[j-1],ids[j]]);
      return {...M.roadPaths[i],waypointIds:ids,points:ids.map(k=>wp.get(k))};
    });
    for(const h of buildingSpots)if(h.via)h.via=wp.get(h.waypoint);
    function pixelPath(a,b){
      const p=M.pixelPath(a,b);
      if(!p)return null;
      const wpIds=[];
      for(const id of p.wpIds){
        if(!locked.has(id))continue;
        if(wpIds.length)wpIds.push(...parts.get(wpIds[wpIds.length-1]+':'+id));
        wpIds.push(id);
      }
      const points=[spots.get(M.aliases[a]).anchor];let length=0;
      for(const q of [...wpIds.map(id=>wp.get(id)),spots.get(M.aliases[b]).anchor]){
        const last=points[points.length-1],d=Math.hypot(q[0]-last[0],q[1]-last[1]);
        if(d){points.push(q);length+=d;}
      }
      return {...p,points,wpIds,length};
    }
    return {...doc,hotspots:buildingSpots,dormSpots:buildingSpots.filter(h=>h.type==='dorm'),roadPaths,roadEdges,pixelPath};
  }
  N.mapGeometry={roads,exportData,load,handles,edit,insert,remove,protectedReason,project};
})(window.NLGG);
