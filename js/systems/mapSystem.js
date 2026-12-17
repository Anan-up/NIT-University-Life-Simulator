/**
 * 系统：地图系统（MapSystem · 阶段2 升级）
 * ------------------------------------------------------------------
 * 负责「在哪儿、怎么走」：
 *   - 一张 Canvas 2D 的简化俯视底图（校区色块 + 道路 + 节点），不做 3D/CAD
 *   - 节点点击/悬停拾取（hitTest）
 *   - 最短路（Dijkstra，按每条边的 cost 计）：返回经过节点、总分钟数、是否跨校区
 *   - 路线与高亮（setRoute / setHighlight）
 *   - 玩家移动动画（movePlayerAlong）：红点「你」沿路径匀速滑动，到达后回调
 *
 * 坐标体系：世界坐标 1000 × 700，画布按容器宽度等比缩放，绘图用 setTransform 统一映射。
 *
 * 对外接口：
 *   init(canvas, mapData)            绑定画布与数据，构图
 *   isReady()
 *   resize()                         容器尺寸变化后重绘
 *   render()                         重绘一帧
 *   getNode(id) / findNode(key) / getNodesByTypes() / neighbors(id)
 *   path(fromId, toId)               最短路 { nodes, minutes, distance, segments, crossCampus }
 *   pathMinutes(fromId, toId)        只要分钟数
 *   streetCost(aId, bId)             单条边的 cost（相邻节点间）
 *   setRoute(fromId, toId) / clearRoute()
 *   setHighlight(ids) / setHover(id) / setPlayerNode(id)
 *   movePlayerAlong(nodeIds, ms, onDone) / stopAnimation()
 *   on('click' | 'hover', handler)
 *   stats()                          节点数 / 边数 / 跨校区边数 / 连通分量
 *
 * 状态：渲染、最短路、移动动画均已实现（阶段2 可演示）
 */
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
    const handlers = { click: [], hover: [] };

    const W = 1000, H = 700;

    const FALLBACK_CAMPUS = {
      nw: { color: '#2f6fed', soft: '#e6eefc', name: '西北校区' },
      se: { color: '#2f9e6e', soft: '#e4f4ec', name: '东南校区' },
      e: { color: '#d9822b', soft: '#fbeee1', name: '东校区' }
    };

    const TYPE_GLYPH = {
      teach: '教', club: '社', canteen: '食', lib: '书', lab: '实',
      service: '办', gate: '门'
    };

    function campusMeta(id) {
      const d = NLGG.data.dorms;
      if (d && d.campuses && d.campuses[id]) return d.campuses[id];
      return FALLBACK_CAMPUS[id] || { color: '#64748b', soft: '#eef1f5', name: id };
    }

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
    function buildGraph() {
      nodeIndex = {};
      adj = {};
      nodes = data.nodes;
      nodes.forEach(function (n) { nodeIndex[n.id] = n; adj[n.id] = []; });
      data.edges.forEach(function (e) {
        const a = nodeIndex[e.a], b = nodeIndex[e.b];
        if (!a || !b) return;
        const type = e.type || 'walk';
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const cost = (typeof e.cost === 'number' && e.cost > 0)
          ? e.cost
          : Math.max(1, Math.round(dist / data.canvas.speed));
        const crossCampus = type === 'road';
        adj[e.a].push({ to: e.b, minutes: cost, cost: cost, distance: dist, type: type, crossCampus: crossCampus });
        adj[e.b].push({ to: e.a, minutes: cost, cost: cost, distance: dist, type: type, crossCampus: crossCampus });
      });
    }

    /** Dijkstra（节点数 < 100，O(n²) 足够，省掉优先队列） */
    function shortestPath(fromId, toId) {
      if (!nodeIndex[fromId] || !nodeIndex[toId]) return null;
      if (fromId === toId) {
        return { from: fromId, to: toId, nodes: [fromId], minutes: 0, distance: 0, segments: [], crossCampus: false, crossCount: 0 };
      }

      const dist = {}, prev = {}, done = {};
      Object.keys(adj).forEach(function (id) { dist[id] = Infinity; prev[id] = null; });
      dist[fromId] = 0;

      while (true) {
        let u = null, best = Infinity;
        for (const id in dist) {
          if (!done[id] && dist[id] < best) { best = dist[id]; u = id; }
        }
        if (u === null || u === toId) break;
        done[u] = true;
        adj[u].forEach(function (e) {
          const nd = dist[u] + e.cost;
          if (nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = u; }
        });
      }

      if (dist[toId] === Infinity) return null;
      const seq = [];
      let cur = toId;
      while (cur) { seq.unshift(cur); cur = prev[cur]; }
      let distance = 0, crossCount = 0;
      const segments = [];
      for (let i = 1; i < seq.length; i++) {
        const a = nodeIndex[seq[i - 1]], b = nodeIndex[seq[i]];
        distance += Math.hypot(a.x - b.x, a.y - b.y);
        // 从邻接表里取这一步的 cost 与类型（同一条边只建一次，直接找）
        const step = adj[seq[i - 1]].find(function (x) { return x.to === seq[i]; });
        const cost = step ? step.cost : 0;
        const type = step ? step.type : 'walk';
        const cross = !!(step && step.crossCampus);
        if (cross) crossCount++;
        segments.push({ from: seq[i - 1], to: seq[i], cost: cost, type: type, crossCampus: cross });
      }
      return {
        from: fromId, to: toId, nodes: seq,
        minutes: dist[toId], cost: dist[toId],
        distance: Math.round(distance),
        segments: segments, crossCampus: crossCount > 0, crossCount: crossCount
      };
    }

    // —————————————————— 绘制 ——————————————————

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
    }

    function drawPaper() {
      ctx.fillStyle = '#fbf8f0';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#eee7d8';
      for (let x = 16; x < W; x += 40) {
        for (let y = 16; y < H; y += 40) {
          ctx.beginPath();
          ctx.arc(x, y, 1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function drawCampuses() {
      data.campusRects.forEach(function (r) {
        const c = campusMeta(r.id);
        rr(r.x, r.y, r.w, r.h, 18);
        ctx.fillStyle = c.soft;
        ctx.fill();
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([8, 6]);
        ctx.stroke();
        ctx.restore();

        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillStyle = c.color;
        ctx.font = 'bold 14px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(c.name, r.x + r.w - 14, r.y + 11);
        ctx.globalAlpha = 0.7;
        ctx.font = '10px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText((c.range || '') + ' 学生公寓', r.x + r.w - 14, r.y + 29);
        ctx.globalAlpha = 1;
      });
    }

    function drawEdges() {
      data.edges.forEach(function (e) {
        const a = nodeIndex[e.a], b = nodeIndex[e.b];
        if (!a || !b) return;
        const isRoad = (e.type || 'walk') === 'road';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineCap = 'round';
        if (isRoad) {
          ctx.setLineDash([7, 7]);
          ctx.strokeStyle = 'rgba(150,135,112,0.55)';
          ctx.lineWidth = 4;
        } else {
          ctx.setLineDash([]);
          ctx.strokeStyle = 'rgba(255,255,255,0.92)';
          ctx.lineWidth = 6;
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // 跨校区道路标出耗时（分钟），让「跨校区明显更久」在地图上看得见
        if (isRoad) {
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          const label = e.cost + ' 分';
          ctx.save();
          ctx.font = 'bold 9.5px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const w = ctx.measureText(label).width + 9;
          rr(mx - w / 2, my - 8.5, w, 17, 8);
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(150,135,112,0.5)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#8a6d3b';
          ctx.fillText(label, mx, my + 0.5);
          ctx.restore();
        }
      });
      ctx.setLineDash([]);
    }

    function drawRoute() {
      if (!route || !route.path || route.path.nodes.length < 2) return;
      const seq = route.path.nodes;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(37,99,235,0.75)';
      ctx.lineWidth = 4.5;
      ctx.setLineDash([2, 9]);
      ctx.beginPath();
      seq.forEach(function (id, i) {
        const n = nodeIndex[id];
        if (!n) return;
        if (i === 0) ctx.moveTo(n.x, n.y); else ctx.lineTo(n.x, n.y);
      });
      ctx.stroke();
      // 经过节点的小亮点
      ctx.setLineDash([]);
      seq.forEach(function (id) {
        const n = nodeIndex[id];
        if (!n) return;
        ctx.beginPath();
        ctx.arc(n.x, n.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#2563eb';
        ctx.fill();
      });
      ctx.restore();
    }

    function nodeRadius(n) {
      const t = data.nodeTypes[n.type];
      return t ? t.radius : 14;
    }

    function drawNodes() {
      nodes.forEach(function (n) {
        const t = data.nodeTypes[n.type] || { radius: 14 };
        const c = n.campus ? campusMeta(n.campus) : null;
        const isHover = hoverId === n.id;
        const isHi = !!highlights[n.id];
        const r = t.radius + (isHover ? 1.5 : 0);

        ctx.save();
        if (isHover) {
          ctx.shadowColor = 'rgba(15,23,42,0.25)';
          ctx.shadowBlur = 12;
          ctx.shadowOffsetY = 3;
        }

        if (n.type === 'dorm') {
          rr(n.x - r, n.y - r, r * 2, r * 2, 6);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.lineWidth = isHi ? 2.4 : 1.4;
          ctx.strokeStyle = c ? c.color : '#64748b';
          ctx.stroke();
          ctx.fillStyle = '#2b3a4a';
          ctx.font = 'bold 10px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(n.short, n.x, n.y + 0.5);

        } else if (n.type === 'field') {
          ctx.beginPath();
          ctx.ellipse(n.x, n.y, 36, 21, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#e6f4ea';
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = '#2f9e6e';
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(n.x, n.y, 22, 10.5, 0, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(47,158,110,0.45)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(n.x - 22, n.y);
          ctx.lineTo(n.x + 22, n.y);
          ctx.stroke();

        } else if (n.type === 'canteen') {
          ctx.beginPath();
          ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
          ctx.fillStyle = '#fff8ea';
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = '#d9822b';
          ctx.stroke();
          ctx.fillStyle = '#b45309';
          ctx.font = 'bold 14px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('食', n.x, n.y + 1);

        } else if (n.type === 'lib') {
          rr(n.x - r, n.y - r, r * 2, r * 2, 10);
          ctx.fillStyle = '#eaf1ff';
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#2f6fed';
          ctx.stroke();
          ctx.fillStyle = '#1e4ed8';
          ctx.font = 'bold 16px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('书', n.x, n.y + 1);

        } else if (n.type === 'link') {
          ctx.beginPath();
          ctx.moveTo(n.x, n.y - 13);
          ctx.lineTo(n.x + 13, n.y);
          ctx.lineTo(n.x, n.y + 13);
          ctx.lineTo(n.x - 13, n.y);
          ctx.closePath();
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = '#94a3b8';
          ctx.stroke();
          ctx.setLineDash([]);

        } else {
          // teach / club / lab / service / gate
          let stroke = '#8fa3b8';
          if (n.type === 'club') stroke = '#c2410c';
          if (n.type === 'lab') stroke = '#7c3aed';
          if (n.type === 'service') stroke = '#0f766e';
          if (n.type === 'gate') stroke = '#475569';
          rr(n.x - r, n.y - r, r * 2, r * 2, 9);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = stroke;
          ctx.stroke();
          ctx.fillStyle = stroke;
          ctx.font = 'bold 14px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(TYPE_GLYPH[n.type] || '·', n.x, n.y + 1);
        }

        // 高亮光环
        if (isHi) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, r + 7, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(37,99,235,0.55)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
      });
    }

    function drawLabels() {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      nodes.forEach(function (n) {
        if (n.type === 'dorm') return;         // 宿舍楼号已画在方块内
        if (n.type === 'link') {
          ctx.fillStyle = '#94a3b8';
          ctx.font = '10px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.fillText('通道', n.x, n.y + 16);
          return;
        }
        const isLib = n.type === 'lib';
        const dy = n.type === 'field' ? 26 : (data.nodeTypes[n.type].radius + 6);
        ctx.font = (isLib ? 'bold ' : '') + '11px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillStyle = isLib ? '#1e4ed8' : '#5b6875';
        ctx.fillText(n.name, n.x, n.y + dy);
      });
    }

    function drawPlayer() {
      if (!playerNodeId && !playerPos) return;
      let px, py;
      if (playerPos) {
        px = playerPos.x;
        py = playerPos.y;
      } else {
        const n = nodeIndex[playerNodeId];
        if (!n) return;
        px = n.x + 16;
        py = n.y - 16;
      }
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 10px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('你', px + 11, py);
      ctx.restore();
    }

    // —————————————————— 对外接口 ——————————————————

    const api = {
      init: function (cv, mapData) {
        if (!cv || !mapData) return false;
        canvas = cv;
        ctx = canvas.getContext('2d');
        data = mapData;
        headless = false;
        buildGraph();

        // 交互：点击 / 悬停
        canvas.addEventListener('click', function (ev) {
          const id = api.hitTest(ev.clientX, ev.clientY);
          handlers.click.forEach(function (fn) { fn(id, id ? nodeIndex[id] : null); });
        });
        canvas.addEventListener('mousemove', function (ev) {
          const id = api.hitTest(ev.clientX, ev.clientY);
          if (id !== hoverId) {
            hoverId = id;
            canvas.style.cursor = id ? 'pointer' : 'default';
            handlers.hover.forEach(function (fn) { fn(id, id ? nodeIndex[id] : null); });
            api.render();
          }
        });
        canvas.addEventListener('mouseleave', function () {
          if (hoverId) {
            hoverId = null;
            handlers.hover.forEach(function (fn) { fn(null, null); });
            api.render();
          }
        });
        return true;
      },

      /** 无画布初始化：Node 测试里只需要图结构（最短路/通勤计算），不渲染 */
      initData: function (mapData) {
        if (!mapData) return false;
        data = mapData;
        headless = true;
        buildGraph();
        return true;
      },

      isReady: function () { return !!data && (headless || !!ctx); },

      resize: function () { if (this.isReady()) this.render(); },

      render: function () {
        if (!this.isReady()) return;
        beginFrame();
        drawPaper();
        drawCampuses();
        drawEdges();
        drawRoute();
        drawNodes();
        drawLabels();
        drawPlayer();
      },

      getNodes: function () { return nodes.slice(); },
      getNode: function (id) { return nodeIndex[id] || null; },

      /**
       * 宽松检索：支持 id / 全名 / 短标签 / 带不带 # 的楼号
       * 例：findNode('19#') → 19号公寓；findNode('14号教学楼') → se_teach14
       * 注意：'14#' 会命中宿舍 14#（d14），而不是 14 号教学楼。
       */
      findNode: function (key) {
        if (key == null) return null;
        const k = String(key).trim();
        if (!k) return null;
        if (nodeIndex[k]) return nodeIndex[k];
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
      neighbors: function (id) { return (adj[id] || []).slice(); },

      path: function (fromId, toId) { return shortestPath(fromId, toId); },
      pathMinutes: function (fromId, toId) {
        const p = shortestPath(fromId, toId);
        return p ? p.minutes : null;
      },

      /** 相邻节点的单条边 cost（不是最短路）；不相邻返回 null */
      streetCost: function (aId, bId) {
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
        (ids || []).forEach(function (id) { highlights[id] = true; });
        this.render();
      },

      setHover: function (id) { hoverId = id; this.render(); },
      setPlayerNode: function (id) {
        playerNodeId = id;
        playerPos = null;
        if (anim) { cancelAnimationFrame(anim.raf); anim = null; }
        this.render();
      },
      getPlayerNode: function () { return playerNodeId; },
      getRoute: function () { return route; },

      /**
       * 玩家沿路径移动动画
       * @param {string[]} nodeIds     最短路的节点序列（path.nodes）
       * @param {number} durationMs    动画总时长（毫秒），0 表示直接到达
       * @param {function} onDone      到达后的回调（动画结束或被新动画打断时只调用一次）
       */
      movePlayerAlong: function (nodeIds, durationMs, onDone) {
        if (!this.isReady()) return false;
        const ids = (nodeIds || []).slice();
        if (ids.length < 2) {
          playerNodeId = ids[0] || playerNodeId;
          playerPos = null;
          this.render();
          if (typeof onDone === 'function') onDone();
          return true;
        }
        const pts = ids.map(function (id) { return nodeIndex[id]; });
        if (pts.some(function (p) { return !p; })) return false;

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
          x: (clientX - rect.left) / rect.width * W,
          y: (clientY - rect.top) / rect.height * H
        };
      },

      hitTest: function (clientX, clientY) {
        if (!this.isReady()) return null;
        const p = this.toWorld(clientX, clientY);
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
