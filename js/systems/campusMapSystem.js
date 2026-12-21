/** 图 2 像素热区、宿舍、道路与 Canvas 底图。 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const CampusMapSystem = (function () {
    let data = null;
    let ready = false;

    let hotspots = [];
    let byNode = {};
    let byBuilding = {};

    let waypoints = [];
    let wpIndex = {};
    let image = null;
    let imgState = 'idle';    // idle | loading | ok | fail
    let imgCbs = [];

    let fit = null;           // 校准拟合结果
    let lastFitError = null;

    const DEG = Math.PI / 180;
    const EARTH_R = 6378137;

    function isNum(v) { return typeof v === 'number' && isFinite(v); }

    /* —————————————————— 初始化 —————————————————— */

    function buildHotspots() {
      hotspots = (data.hotspots || []).slice();
      byNode = {};
      byBuilding = {};
      hotspots.forEach(function (h) {
        const nid = h.nodeId || h.buildingId;
        if (!h.nodeId) h.nodeId = nid;
        byNode[nid] = h;
        byBuilding[h.buildingId] = h;
        (h.aliases||[]).forEach(k=>{byNode[k]=byBuilding[k]=h;});
        if (!h.anchor) {
          // 没写 anchor 时退化为矩形中心
          const r = h.rect || [0, 0, 0, 0];
          h.anchor = [Math.round(r[0] + r[2] / 2), Math.round(r[1] + r[3] / 2)];
        }
      });
    }

    function buildRoadGraph() {
      waypoints = (data.waypoints || []).slice();
      wpIndex = {};
      waypoints.forEach(w=>{wpIndex[w.id]=w;});
    }

    /* ——— 底图加载 —————————————————— */

    function loadImage(cb) {
      if (cb) imgCbs.push(cb);
      if (imgState === 'ok' || imgState === 'fail') {
        flushImgCbs();
        return;
      }
      if (imgState === 'loading') return;
      if (!data || !data.base || !data.base.src) { imgState = 'fail'; flushImgCbs(); return; }
      if (typeof global.Image !== 'function') { imgState = 'fail'; flushImgCbs(); return; }
      imgState = 'loading';
      const im = new global.Image();
      im.onload = function () {
        image = im;
        imgState = 'ok';
        flushImgCbs();
      };
      im.onerror = function () {
        image = null;
        imgState = 'fail';
        flushImgCbs();
      };
      im.src = data.base.src;
    }

    function flushImgCbs() {
      const list = imgCbs.slice();
      imgCbs = [];
      list.forEach(function (fn) {
        try { fn(imgState === 'ok', image); } catch (e) { /* 回调异常不影响主流程 */ }
      });
    }

    /* —————————————————— 几何：热区 —————————————————— */

    function rectOf(h) {
      return h.rect || [0, 0, 0, 0];
    }

    /** 点在多边形内（射线法） */
    function inPoly(poly, x, y) {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0], yi = poly[i][1];
        const xj = poly[j][0], yj = poly[j][1];
        const hit = ((yi > y) !== (yj > y)) &&
          (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-9) + xi);
        if (hit) inside = !inside;
      }
      return inside;
    }

    function contains(h, x, y) {
      if (!h) return false;
      if (h.poly && h.poly.length >= 3) return inPoly(h.poly, x, y);
      const r = rectOf(h);
      const rx = r[0], ry = r[1], rw = r[2], rh = r[3];
      if (h.shape === 'ellipse') {
        const cx = rx + rw / 2, cy = ry + rh / 2;
        const nx = (x - cx) / (rw / 2 || 1), ny = (y - cy) / (rh / 2 || 1);
        return nx * nx + ny * ny <= 1;
      }
      return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh;
    }

    /** 命中热区：优先小面积（避免大热区盖住小热区），返回 hotspot */
    function hitTest(x, y) {
      let best = null, bestArea = Infinity;
      for (let i = 0; i < hotspots.length; i++) {
        const h = hotspots[i];
        if (!contains(h, x, y)) continue;
        const r = rectOf(h);
        const area = Math.max(1, r[2] * r[3]);
        if (area < bestArea) { bestArea = area; best = h; }
      }
      return best;
    }

    function hotspotOf(nodeId) { return byNode[nodeId] || null; }
    function hotspotByBuilding(id) { return byBuilding[id] || null; }
    function anchorOf(nodeId) {
      const h = byNode[nodeId];
      return h ? h.anchor : [0, 0];
    }
    function hotspotsOfCampus(campusId) {
      return hotspots.filter(function (h) { return h.campus === campusId; });
    }

    /* —————————————————— 宿舍点 —————————————————— */

    /** 全部宿舍出生点：[{ dormId, buildingId, name, campus, x, y, rect, alias }] */
    function dormSpots() {
      return hotspots.filter(function (h) { return h.type === 'dorm'; }).map(function (h) {
        return {
          dormId: h.buildingId, buildingId: h.buildingId, name: h.name, campus: h.campus,
          x: h.anchor[0], y: h.anchor[1], rect: h.rect, alias: h.alias || ''
        };
      });
    }

    /**
     * 宿舍出生点：支持 'd19' / '19#' / '19' / 楼名或别名（如 '十九号公寓'）等写法
     * @returns {null | { dormId, buildingId, name, campus, x, y, rect }}
     */
    function dormSpawn(dormId) {
      if (dormId == null) return null;
      let key = String(dormId).trim();
      key=data.aliases[key]||key;
      if (/^\d+$/.test(key)) key = 'd' + key;
      else if (/^\d+#$/.test(key)) key = 'd' + key.replace('#', '');
      let h = byBuilding[key];
      if (!h) {
        h = hotspots.find(function (x) {
          return x.type === 'dorm' && (x.alias === key || x.name === key || x.short === key);
        });
      }
      if (!h || h.type !== 'dorm') return null;
      return {
        dormId: h.buildingId, buildingId: h.buildingId, name: h.name, campus: h.campus,
        x: h.anchor[0], y: h.anchor[1], rect: h.rect, alias: h.alias || ''
      };
    }

    /* —————————————————— 路网：像素最短路 —————————————————— */

    function nearestWaypoint(x, y, filterFn) {
      let best = null, bd = Infinity;
      for (let i = 0; i < waypoints.length; i++) {
        const w = waypoints[i];
        if (filterFn && !filterFn(w)) continue;
        const d = Math.hypot(w.x - x, w.y - y);
        if (d < bd) { bd = d; best = w; }
      }
      return best;
    }

    function pixelPath(a,b){ return data.pixelPath(a,b); }

    /** 逻辑节点序列（MapSystem.path().nodes）→ 沿道路路径点的像素折线 */
    function routeForNodes(nodeIds) {
      const ids = (nodeIds || []).slice();
      if (!ids.length) return [];
      // 自绘路网只按新路口寻路，不强制经过旧的跨区中转点。
      if(data.freeRoads){
        const path=pixelPath(ids[0],ids[ids.length-1]);
        return path?path.points:[];
      }
      const out = [[anchorOf(ids[0])[0], anchorOf(ids[0])[1]]];
      for (let i = 1; i < ids.length; i++) {
        const seg = pixelPath(ids[i - 1], ids[i]);
        seg.points.forEach(function (p) {
          const last = out[out.length - 1];
          if (last[0] === p[0] && last[1] === p[1]) return;
          out.push([p[0], p[1]]);
        });
      }
      return out;
    }

    /** 绘制用：全部道路边（含端点坐标） */
    function roadPointsForRender() {
      return (data && data.roadEdges || []).map(function (e) {
        const a = wpIndex[e[0]], b = wpIndex[e[1]];
        return a && b ? { a: a, b: b } : null;
      }).filter(Boolean);
    }

    /* —————————————————— 校准：经纬度 ↔ 底图像素 —————————————————— */

    function lonLatToLocalMeters(lon, lat) {
      const ref = data.calibration.ref;
      return {
        x: (lon - ref.lon) * DEG * EARTH_R * Math.cos(ref.lat * DEG),  // 东向，米
        y: (lat - ref.lat) * DEG * EARTH_R                            // 北向，米
      };
    }

    /**
     * 相似变换最小二乘（复数 Procrustes）：
     *   px = tx + scale * ( cos(r) * mx - sin(r) * my )
     *   py = ty + scale * ( sin(r) * mx + cos(r) * my )
     * 至少 2 个锚点；返回 { scale(px/m), metersPerPixel, rotationDeg, tx, ty, residuals[] }
     */
    function fitCalibration(anchors) {
      const list = (anchors || data.calibration.anchors || []).filter(function (a) {
        return isNum(a.lon) && isNum(a.lat) && a.px && isNum(a.px[0]) && isNum(a.px[1]);
      });
      if (list.length < 2) return null;
      const ms = list.map(function (a) { return lonLatToLocalMeters(a.lon, a.lat); });
      const ps = list.map(function (a) { return a.px; });
      let mmx = 0, mmy = 0, ppx = 0, ppy = 0;
      ms.forEach(function (m, i) { mmx += m.x; mmy += m.y; ppx += ps[i][0]; ppy += ps[i][1]; });
      mmx /= list.length; mmy /= list.length; ppx /= list.length; ppy /= list.length;
      let numRe = 0, numIm = 0, den = 0;
      ms.forEach(function (m, i) {
        const zx = m.x - mmx, zy = m.y - mmy;
        const px = ps[i][0] - ppx, py = ps[i][1] - ppy;
        numRe += px * zx + py * zy;
        numIm += py * zx - px * zy;
        den += zx * zx + zy * zy;
      });
      if (den === 0) return null;
      const aRe = numRe / den, aIm = numIm / den;
      const scale = Math.hypot(aRe, aIm);
      const rotation = Math.atan2(aIm, aRe);
      const tx = ppx - (aRe * mmx - aIm * mmy);
      const ty = ppy - (aIm * mmx + aRe * mmy);
      const res = list.map(function (a, i) {
        const m = ms[i];
        const ex = tx + (aRe * m.x - aIm * m.y);
        const ey = ty + (aIm * m.x + aRe * m.y);
        return {
          id: a.id || ('a' + i), name: a.name || '',
          expect: a.px, got: [Math.round(ex * 10) / 10, Math.round(ey * 10) / 10],
          errorPx: Math.round(Math.hypot(ex - a.px[0], ey - a.px[1]) * 10) / 10
        };
      });
      return {
        scale: scale,
        metersPerPixel: scale > 0 ? 1 / scale : null,
        rotation: rotation,
        rotationDeg: rotation / DEG,
        tx: tx, ty: ty,
        anchors: list.length,
        residuals: res
      };
    }

    function ensureFit() {
      if (!fit) fit = fitCalibration();
      return fit;
    }

    /** 经纬度 → 底图像素（校准后） */
    function lonLatToPixel(lon, lat) {
      const f = ensureFit();
      if (!f) return null;
      const m = lonLatToLocalMeters(lon, lat);
      const cos = Math.cos(f.rotation), sin = Math.sin(f.rotation);
      return [
        f.tx + f.scale * (cos * m.x - sin * m.y),
        f.ty + f.scale * (sin * m.x + cos * m.y)
      ];
    }

    /** 底图像素 → 经纬度（逆变换） */
    function pixelToLonLat(x, y) {
      const f = ensureFit();
      if (!f) return null;
      const dx = (x - f.tx) / f.scale, dy = (y - f.ty) / f.scale;
      const cos = Math.cos(-f.rotation), sin = Math.sin(-f.rotation);
      const mx = cos * dx - sin * dy;
      const my = sin * dx + cos * dy;
      const ref = data.calibration.ref;
      return {
        lon: ref.lon + (mx / (DEG * EARTH_R * Math.cos(ref.lat * DEG))),
        lat: ref.lat + (my / (DEG * EARTH_R))
      };
    }

    function calibrationReport() {
      const f = fitCalibration();
      let refPx = null;
      if (f) {
        const ref = data.calibration.ref;
        if (isNum(ref.lon) && isNum(ref.lat)) {
          const p = (function () {
            const old = fit;
            fit = f;
            const q = lonLatToPixel(ref.lon, ref.lat);
            fit = old;
            return q;
          })();
          refPx = [Math.round(p[0]), Math.round(p[1])];
        }
      }
      return {
        metersPerPixel: f ? Math.round(f.metersPerPixel * 1000) / 1000 : null,
        rotationDeg: f ? Math.round(f.rotationDeg * 100) / 100 : null,
        anchors: f ? f.anchors : 0,
        residuals: f ? f.residuals : [],
        maxErrorPx: f ? Math.max.apply(null, f.residuals.map(function (r) { return r.errorPx; })) : null,
        refPx: refPx
      };
    }

    function line(ctx,points,closed){
      ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
      if(closed)ctx.closePath();
      ctx.stroke();
    }
    function drawBackdrop(ctx,bounds,clean){
      const {width,height}=data.base;
      ctx.save();
      if(image)ctx.drawImage(image,0,0,width,height);
      else {
        ctx.fillStyle='#d8eff3';ctx.fillRect(0,0,width,height);
        ctx.fillStyle='#18354c';ctx.font='bold 32px sans-serif';
        ctx.fillText(imgState==='fail'?'手绘图加载失败，请检查 '+data.base.src:'正在加载校园手绘图…',65,95);
        ctx.lineWidth=5;ctx.strokeStyle='#fff';
        data.roadPaths.forEach(r=>line(ctx,r.points));
      }
      for(const c of data.campusBounds){
        ctx.strokeStyle=c.color;
        if(bounds||!image){
          ctx.save();ctx.lineWidth=4;ctx.setLineDash([14,9]);
          line(ctx,c.poly,true);ctx.globalAlpha=.09;ctx.fillStyle=c.color;ctx.fill();ctx.restore();
        }
        ctx.save();
        if(clean){ctx.restore();continue;}
        ctx.translate(...c.label);ctx.fillStyle=c.color;
        ctx.beginPath();ctx.roundRect(-86,-24,172,48,24);ctx.fill();
        ctx.fillStyle='white';ctx.font='bold 29px "Microsoft YaHei", sans-serif';
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(c.name,0,1);ctx.restore();
      }
      ctx.restore();
    }
    function drawCalibration(ctx){
      const {width,height}=data.base;
      ctx.save();ctx.strokeStyle='rgba(7,57,75,.34)';ctx.lineWidth=1;
      for(let x=0;x<width;x+=100)line(ctx,[[x,0],[x,height]]);
      for(let y=0;y<height;y+=100)line(ctx,[[0,y],[width,y]]);
      ctx.strokeStyle='#b92368';ctx.lineWidth=2.5;
      data.roadPaths.forEach(r=>line(ctx,r.points));
      ctx.fillStyle='#912552';
      waypoints.forEach(w=>ctx.fillRect(w.x-3,w.y-3,6,6));
      ctx.setLineDash([4,4]);ctx.lineWidth=1;ctx.strokeStyle='#18354c';
      hotspots.forEach(h=>{const w=wpIndex[h.waypoint];if(w)line(ctx,[h.anchor,[w.x,w.y]]);});
      ctx.restore();
    }

    const api = {
      init: function (campusMapData) {
        data = campusMapData || (NLGG.data && NLGG.data.campusMap) || null;
        if (!data) { ready = false; return false; }
        buildHotspots();
        buildRoadGraph();
        fit = null;
        ready = true;
        return true;
      },

      isReady: function () { return ready; },
      data: function () { return data; },
      worldSize: function () {
        return data && data.base && data.base.world
          ? { width: data.base.world.width, height: data.base.world.height }
          : { width: 2048, height: 1346 };
      },
      imageState: function () { return imgState; },
      isImageReady: function () { return imgState === 'ok'; },
      loadImage: loadImage,
      onImage: function (cb) { imgCbs.push(cb); },

      // 热区
      getHotspots: function () { return hotspots.slice(); },
      hotspotOf: hotspotOf,
      hotspotByBuilding: hotspotByBuilding,
      anchorOf: anchorOf,
      hotspotsOfCampus: hotspotsOfCampus,
      contains: contains,
      hitTest: hitTest,

      // 宿舍
      dormSpots: dormSpots,
      dormSpawn: dormSpawn,

      // 路网
      getWaypoints: function () { return waypoints.slice(); },
      nearestWaypoint: nearestWaypoint,
      pixelPath: pixelPath,
      routeForNodes: routeForNodes,
      roadPointsForRender: roadPointsForRender,

      // 校准
      fitCalibration: fitCalibration,
      calibrationReport: calibrationReport,
      lonLatToPixel: lonLatToPixel,
      pixelToLonLat: pixelToLonLat,

      // 绘制
      drawBackdrop: drawBackdrop,
      drawCalibration: drawCalibration
    };

    return api;
  })();

  NLGG.systems.campusMap = CampusMapSystem;
})(window);
