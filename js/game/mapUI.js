/**
 * 阶段2 界面：校区地图与通勤（game/mapUI.js）
 * ------------------------------------------------------------------
 * 只做本阶段的事：
 *   - 开局在初始宿舍节点出生（红点「你」落在宿舍上）
 *   - 点击地图节点 / 下拉选择目的地 → 预览路线与耗时 → 沿路径移动并消耗时间
 *   - 到达后自动打开「到达面板」：地点信息 + 早八预警 + 该地点可做的活动（阶段3 才可执行）
 *   - 左栏显示当前校区、当前时间、宿舍→教学楼/图书馆/食堂/操场的通勤分钟与早八迟到概率
 *   - 换宿舍（测试）：更新出生点、通勤、迟到率，并向 dormHistory 追加记录
 *
 * 地址栏调试：
 *   index.html                                  默认档案：计软男 seed 2026
 *   index.html?college=cs&major=m_cs&gender=男&seed=2026   来自 assign.html 的「进入校园」
 *   index.html#demo=comm_male                   使用阶段1 测试样例（传媒男 → 22# 东校区）
 *   index.html#demo=comm_male&to=nw_teach1&instant=1       打开后自动走一段（验收 22# → 西北）
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  function $(sel) { return document.querySelector(sel); }

  function esc(s) {
    return NLGG.util.displayText(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function pct(v) { return Math.round((v || 0) * 100) + '%'; }

  const ATTR_LABELS = {
    gpa: '绩点', energy: '精力', mood: '心情', money: '金钱', social: '社交', fitness: '体质',
    cert: '证书', internship: '实习', kaoyan: '考研', job: '就业', civil: '考公'
  };
  const TYPE_GLYPH = {
    dorm: '', teach: '教', lib: '书', canteen: '食', field: '场',
    club: '社', lab: '实', service: '办', gate: '门', link: '通'
  };
  const SLOT_LABELS = { morning: '上午', afternoon: '下午', evening: '晚上', weekend: '周末' };

  let moving = false;       // 移动动画进行中：禁止再次点击
  let current = null;       // 当前玩家档案（NLGG.game.state 里的同一个对象）
  let sourceLabel = '默认档案';
  let rollCount = 0;        // 早八模拟的计数，用于可复现掷骰
  let toastTimer = null;

  function toast(msg, type) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  function prefersReducedMotion() {
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  // —————————————————— 启动 ——————————————————

  function init() {
    NLGG.systems.assign.init();
    NLGG.systems.dorm.init(NLGG.data.dorms);
    NLGG.systems.map.init($('#map'), NLGG.data.mapData);
    NLGG.systems.move.init();
    NLGG.systems.activity.init(NLGG.data.activities);

    buildDormSelect();
    buildGotoSelect();
    bindMapEvents();
    bindDomEvents();

    const initial = resolveInitialPlayer();
    if (!initial || !initial.state) {
      toast('初始化玩家档案失败，请打开控制台查看错误', 'err');
      return;
    }
    current = NLGG.game.state.set(initial.state);
    sourceLabel = initial.source;

    NLGG.systems.map.clearRoute();
    NLGG.systems.map.setPlayerNode(current.nodeId);
    NLGG.systems.map.setHighlight([current.nodeId]);

    renderAll();
    openPanel(current.nodeId, { note: '你在 ' + current.dormNo + '# 宿舍醒来，新的一天开始了。' });

    // 地址栏自动移动（验收用）：#demo=comm_male&to=nw_teach1&instant=1
    const to = hashParam('to');
    if (to) {
      setTimeout(function () {
        moveTo(to, { instant: /instant=1/.test(global.location.hash) });
      }, 350);
    }
  }

  function hashParam(name) {
    const h = String(global.location.hash || '');
    const m = h.match(new RegExp('[#&]' + name + '=([^&]+)'));
    return m ? decodeURIComponent(m[1]) : '';
  }

  /** 初始档案解析顺序：URL 参数（来自 assign.html）→ hash 样例 → 默认档案 */
  function resolveInitialPlayer() {
    const q = new URLSearchParams(global.location.search || '');
    if (q.get('college')) {
      const r = NLGG.game.state.create({
        collegeId: q.get('college'),
        majorId: q.get('major'),
        gender: q.get('gender') || '男',
        seed: q.get('seed') || '2026',
        mode: q.get('mode') === 'union' ? 'union' : 'primary',
        fixedDormId: q.get('fixed') || null
      });
      if (r.ok) return { state: r.state, source: '报到档案' };
      toast('URL 档案无效：' + r.error + '，已回落到默认档案', 'err');
    }

    const demo = hashParam('demo');
    if (demo) {
      const sample = NLGG.systems.assign.samples().find(function (s) { return s.key === demo; });
      if (sample) {
        const r = NLGG.game.state.create(sample.input);
        if (r.ok) return { state: r.state, source: '测试样例 · ' + sample.label };
      }
    }

    const def = NLGG.game.state.create({ collegeId: 'cs', majorId: 'm_cs', gender: '男', seed: '2026' });
    if (def.ok) return { state: def.state, source: '默认档案' };
    return null;
  }

  // —————————————————— 下拉选项 ——————————————————

  function buildDormSelect() {
    const sel = $('#sel-new-dorm');
    if (!sel) return;
    const DR = NLGG.data.dorms;
    sel.innerHTML = '';
    Object.keys(DR.campuses).forEach(function (cid) {
      const meta = DR.campuses[cid];
      const grp = document.createElement('optgroup');
      grp.label = meta.name;
      NLGG.systems.dorm.list({ campus: cid }).forEach(function (d) {
        const opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = d.no + '# · ' + d.gender + '生 · ' + (d.elevator ? '电梯' : '步梯');
        grp.appendChild(opt);
      });
      sel.appendChild(grp);
    });
  }

  function renderDormSelect() {
    const sel = $('#sel-new-dorm');
    if (sel && current) sel.value = current.dorm;
  }

  function buildGotoSelect() {
    const sel = $('#sel-goto');
    if (!sel) return;
    const order = { teach: 1, lib: 2, canteen: 3, field: 4, club: 5, lab: 6, service: 7, gate: 8, link: 9, dorm: 10 };
    const groups = [
      { campus: 'nw', label: '西北校区' },
      { campus: 'se', label: '东南校区' },
      { campus: 'e', label: '东校区' },
      { campus: null, label: '校区通道' }
    ];
    sel.innerHTML = '';
    groups.forEach(function (g) {
      const list = NLGG.data.mapData.nodes.filter(function (n) {
        return g.campus === null ? !n.campus : n.campus === g.campus;
      }).slice().sort(function (a, b) {
        const oa = order[a.type] || 20, ob = order[b.type] || 20;
        if (oa !== ob) return oa - ob;
        return a.id < b.id ? -1 : 1;
      });
      if (!list.length) return;
      const grp = document.createElement('optgroup');
      grp.label = g.label;
      list.forEach(function (n) {
        const opt = document.createElement('option');
        opt.value = n.id;
        opt.textContent = n.type === 'dorm' ? (n.short + ' · ' + n.name) : n.name;
        grp.appendChild(opt);
      });
      sel.appendChild(grp);
    });
  }

  // —————————————————— 渲染：左栏 ——————————————————

  function renderAll() {
    if (!current) return;
    renderIdentity();
    renderCommute();
    renderHistory();
    renderAcceptance();
    renderMapStatus();
    const goto = $('#sel-goto');
    if (goto) goto.value = current.nodeId;
  }

  function renderIdentity() {
    const p = current;
    const node = NLGG.systems.map.getNode(p.nodeId);
    const clock = NLGG.game.state.clock();

    $('#player-source').textContent = sourceLabel;
    const avatar = $('#player-avatar');
    NLGG.portraits.player(avatar, p.gender);
    avatar.className = 's2-avatar ' + (p.gender === '女' ? 'is-female' : 'is-male');
    $('#player-major').textContent = p.majorName || p.major;
    $('#player-college').textContent = (p.collegeName || p.college) + ' · ' + p.gender + '生 · seed ' + p.seed;

    $('#player-dorm').textContent = p.dormName || (p.dormNo + '#学生公寓');
    $('#player-dorm-campus').textContent = p.campusName;
    $('#player-node').textContent = node ? node.name : p.nodeId;
    $('#player-campus').textContent = NLGG.game.state.currentCampusName();
    $('#player-clock').textContent = clock.label;

    const back = $('#btn-back-dorm');
    if (back) back.disabled = (p.nodeId === p.dorm);
  }

  function renderCommute() {
    const p = current;
    const box = $('#commute-list');
    const tag = $('#commute-dorm-tag');
    if (tag) tag.textContent = p.dormNo + '# · ' + p.campusName;

    const s = NLGG.systems.dorm.commuteSummary(p.dorm);
    const groups = [
      ['teach', '教学楼'], ['lib', '图书馆'], ['canteen', '食堂'], ['field', '操场']
    ];
    box.innerHTML = s ? groups.map(function (g) {
      const it = s[g[0]];
      if (!it) return '';
      return '<div class="s2-commute-row">' +
        '<span class="s2-commute-key">' + g[1] + '</span>' +
        '<b>' + esc(it.name) + '</b>' +
        '<em>' + it.minutes + ' 分钟</em>' +
      '</div>';
    }).join('') : '<div class="s2-empty-inline">通勤数据不可用</div>';

    renderLateBox();
  }

  function renderLateBox() {
    const box = $('#late-box');
    if (!box) return;
    const p = current;
    const detail = NLGG.systems.move.lateRiskDetail(p.dorm);
    if (!detail) { box.innerHTML = ''; return; }

    const level = detail.risk >= 0.25 ? 'high' : (detail.risk >= 0.12 ? 'mid' : 'low');
    box.innerHTML =
      '<div class="s2-late-head">' +
        '<span>早八迟到概率</span>' +
        '<b class="s2-late-risk is-' + level + '">' + pct(detail.risk) + '</b>' +
      '</div>' +
      '<div class="s2-late-desc">最近教学楼：<b>' + esc(detail.teachName) + '</b> · 通勤 ' + detail.minutes + ' 分钟' +
        '（≤ 4 分钟不加风险，之后每多 1 分钟 +2%，再叠加楼栋修正 ' + (detail.bias >= 0 ? '+' : '') + Math.round(detail.bias * 100) + '%）</div>' +
      '<div class="s2-late-actions">' +
        '<button id="btn-roll-late" class="btn" type="button">模拟明早</button>' +
        '<span id="late-roll-result" class="s2-late-roll"></span>' +
      '</div>';

    const btn = document.getElementById('btn-roll-late');
    if (btn) {
      btn.addEventListener('click', function () {
        const r = NLGG.systems.move.rollLate({ dormId: p.dorm, seed: p.seed + '|late|' + (rollCount++) });
        if (!r) return;
        const res = document.getElementById('late-roll-result');
        if (!res) return;
        res.textContent = r.late
          ? '迟到了（掷点 ' + r.roll.toFixed(3) + ' < 风险 ' + pct(r.risk) + '）'
          : '赶上了（掷点 ' + r.roll.toFixed(3) + ' ≥ 风险 ' + pct(r.risk) + '）';
        res.className = 's2-late-roll ' + (r.late ? 'is-late' : 'is-ok');
      });
    }
  }

  function renderHistory() {
    const box = $('#dorm-history');
    if (!box || !current) return;
    const list = current.dormHistory || [];
    box.innerHTML = list.map(function (h, i) {
      const isLast = i === list.length - 1;
      return '<div class="s2-history-item' + (isLast ? ' is-current' : '') + '">' +
        '<span class="s2-history-term">' + esc(h.termLabel || '') + '</span>' +
        '<b>' + esc(h.dormNo != null ? h.dormNo + '#' : h.dormId) + '</b>' +
        '<span>' + esc(h.campusName || '') + '</span>' +
        '<em>' + esc(h.reasonLabel || h.reason || '') + '</em>' +
      '</div>';
    }).join('');
  }

  // —————————————————— 渲染：验收表 ——————————————————

  function byRoad(a,b) {
    const m=NLGG.data.mapData;
    return Math.ceil(m.pixelPath(a,b).length/m.pixelsPerMinute)+NLGG.systems.dorm.get(a).commuteBias;
  }
  const ACCEPTANCE = [
    { label: '19# 宿舍 → 14号教学楼', from: 'd19', to: 'se_teach14', rule: '绕操场，按道路长度折算', ok: c=>c===byRoad('d19','se_teach14') },
    { label: '22# 宿舍 → 东区教学楼', from: 'd22', to: 'e_teach5', rule: '同校区（≤ 5 分钟）', ok: function (c) { return c <= 5; } },
    { label: '22# 宿舍 → 1号教学楼（西北）', from: 'd22', to: 'nw_teach1', rule: '跨校区应明显更远（≥ 25 分钟）', ok: function (c) { return c >= 25; } },
    { label: '22# 宿舍 → 图书馆（东南）', from: 'd22', to: 'se_lib', rule: '跨校区（≥ 12 分钟）', ok: function (c) { return c >= 12; } },
    { label: '1# 宿舍 → 第一教学楼', from: 'd1', to: 'nw_teach1', rule: '按校内道路长度折算', ok: c=>c===byRoad('d1','nw_teach1') }
  ];

  function renderAcceptance() {
    const box = $('#acceptance-table');
    if (!box) return;
    const rows = ACCEPTANCE.map(function (item) {
      const plan = NLGG.systems.move.travelCost(item.from, item.to);
      const cost = plan ? plan.cost : null;
      const pass = cost != null && item.ok(cost);
      const cross = plan && plan.crossCampus;
      return '<div class="s2-accept-row ' + (pass ? 'is-pass' : 'is-fail') + '">' +
        '<div class="s2-accept-route"><b>' + esc(item.label) + '</b><span>' + esc(item.rule) + '</span></div>' +
        '<div class="s2-accept-cost">' + (cost == null ? '—' : cost + ' 分钟') +
          (cross ? '<i class="s2-cross">跨校区</i>' : '<i class="s2-same">同校区</i>') +
        '</div>' +
        '<div class="s2-accept-flag">' + (pass ? '<span class="pill ok">符合预期</span>' : '<span class="pill err">待调整</span>') + '</div>' +
      '</div>';
    }).join('');
    box.innerHTML =
      '<div class="s2-accept-row s2-accept-head">' +
        '<div>路线（从宿舍出发，含下楼修正）</div><div>通勤耗时</div><div>判定</div>' +
      '</div>' + rows;
  }

  function renderMapStatus() {
    const el = $('#map-status');
    if (!el || !current) return;
    const clock = NLGG.game.state.clock();
    const last = current.lastMove
      ? ' ｜ 上一段：' + esc(current.lastMove.fromName) + ' → ' + esc(current.lastMove.toName) + '（' + current.lastMove.cost + ' 分钟）'
      : '';
    el.innerHTML =
      '当前位置：<b>' + esc(NLGG.game.state.nodeName()) + '</b> · <b>' + esc(NLGG.game.state.currentCampusName()) + '</b>' +
      ' ｜ 当前时间：<b>' + esc(clock.label) + '</b>' +
      ' ｜ 已移动 ' + current.steps + ' 次 · 累计 ' + current.travelMinutes + ' 分钟' + last;
  }

  // —————————————————— 地图交互：路线预览与移动 ——————————————————

  function routeSummaryText(plan, toNode) {
    const fromNode = NLGG.systems.map.getNode(plan.from);
    const crossTxt = plan.crossCampus ? '跨校区' : '同校区';
    const biasTxt = plan.bias ? '（含下楼 ' + plan.bias + ' 分钟）' : '';
    return '<b>' + esc(fromNode ? fromNode.name : plan.from) + '</b> → <b>' + esc(toNode.name) + '</b> · ' +
      '全程 <b>' + plan.cost + ' 分钟</b>' + biasTxt + ' · ' + crossTxt;
  }

  function showDefaultBar() {
    const bar = $('#route-bar');
    const text = $('#route-text');
    if (bar) bar.dataset.mode = 'idle';
    if (text) text.textContent = '点击地图上的地点，或用右侧下拉选目的地后点「前往」。悬停可预览路线与耗时。';
  }

  function showArrivedBar(move) {
    const bar = $('#route-bar');
    const text = $('#route-text');
    if (bar) bar.dataset.mode = 'arrived';
    if (!text || !move) return;
    const cross = move.crossCampus ? '跨校区' : '同校区';
    text.innerHTML = '已到达 <b>' + esc(move.toName) + '</b> · 从 ' + esc(move.fromName) +
      ' 走了 <b>' + move.cost + ' 分钟</b>' + (move.bias ? '（路径 ' + move.base + ' + 下楼 ' + move.bias + '）' : '') +
      ' · ' + cross + ' · ' + esc(move.clockLabel);
  }

  function restoreRoute() {
    if (!current) return;
    if (current.lastMove) {
      NLGG.systems.map.setRoute(current.lastMove.from, current.lastMove.to);
    } else {
      NLGG.systems.map.clearRoute();
    }
  }

  function restoreBar() {
    if (current && current.lastMove) showArrivedBar(current.lastMove);
    else showDefaultBar();
  }

  function previewHover(id) {
    if (moving || !current) return;
    if (!id || id === current.nodeId) {
      restoreRoute();
      restoreBar();
      return;
    }
    const plan = NLGG.systems.move.travelCost(current.nodeId, id);
    const target = NLGG.systems.map.getNode(id);
    if (!plan || !target) return;
    NLGG.systems.map.setRoute(current.nodeId, id);
    const bar = $('#route-bar');
    const text = $('#route-text');
    if (bar) bar.dataset.mode = 'preview';
    if (text) text.innerHTML = '预览 · ' + routeSummaryText(plan, target) + ' · 点击即出发';
  }

  function bindMapEvents() {
    NLGG.systems.map.on('click', function (id) {
      if (moving || !id) return;
      moveTo(id);
    });
    NLGG.systems.map.on('hover', function (id) {
      previewHover(id);
    });
  }

  /**
   * 走到目标节点：先画路线 → 结算状态 → 播放红线动画 → 到达后打开面板
   * @param {string} targetId
   * @param {{instant?:boolean}} [opts]
   */
  function moveTo(targetId, opts) {
    if (moving || !current) return;
    if (!targetId) return;
    const map = NLGG.systems.map;

    const toNode = map.getNode(targetId);
    if (!toNode) { toast('地点不存在：' + targetId, 'err'); return; }
    if (targetId === current.nodeId) { toast('你已经在这里了'); return; }

    const plan = NLGG.systems.move.travelCost(current.nodeId, targetId);
    if (!plan) { toast('走不到 ' + toNode.name, 'err'); return; }

    // 先结算（状态立刻更新；界面在动画结束后统一刷新，避免时钟跳变）
    const res = NLGG.game.state.moveTo(targetId);
    if (!res.ok) { toast(res.error || '移动失败', 'err'); return; }

    moving = true;
    $('#map').classList.add('is-moving');
    const bar = $('#route-bar');
    if (bar) bar.dataset.mode = 'moving';
    $('#route-text').innerHTML = '正在前往 <b>' + esc(toNode.name) + '</b> · 全程 <b>' + res.cost + ' 分钟</b>' +
      (res.crossCampus ? ' · 跨校区' : '') + '，红点正沿路线移动…';
    map.setRoute(res.from, res.to);
    map.setHighlight([targetId]);

    const instant = (opts && opts.instant) || prefersReducedMotion();
    const duration = instant ? 0 : Math.min(1800, Math.max(420, 300 + res.cost * 38));

    function finish() {
      moving = false;
      $('#map').classList.remove('is-moving');
      map.setPlayerNode(current.nodeId);
      map.setHighlight([current.nodeId]);
      map.setRoute(res.from, res.to);
      renderAll();
      showArrivedBar(res.lastMove);
      openPanel(current.nodeId, {
        fromName: res.lastMove.fromName,
        toName: toNode.name,
        cost: res.cost,
        base: res.base,
        bias: res.bias,
        cross: res.crossCampus,
        clock: res.clock
      });
      toast('到达 ' + toNode.name + ' · 用时 ' + res.cost + ' 分钟' + (res.crossCampus ? '（跨校区）' : ''), 'ok');
    }

    if (duration <= 0) finish();
    else map.movePlayerAlong(res.path.nodes, duration, finish);
  }

  // —————————————————— 到达面板 ——————————————————

  function typeGlyph(node) {
    if (node.type === 'dorm') return node.short;
    return TYPE_GLYPH[node.type] || '·';
  }

  function openLabel(open) {
    const list = open || [];
    if (list.length >= 3) return '全天';
    return list.map(function (s) { return SLOT_LABELS[s] || s; }).join(' / ') || '—';
  }

  function fmtCost(cost) {
    const bits = ['占 1 个时段'];
    if (cost && cost.energy) bits.push('精力 -' + cost.energy);
    if (cost && cost.money) bits.push('¥' + cost.money);
    return bits.join(' · ');
  }

  function fmtEffects(effects) {
    return Object.keys(effects || {}).map(function (k) {
      const v = effects[k];
      if (!v) return '';
      const label = ATTR_LABELS[k] || k;
      if (k === 'gpa') return label + ' ' + (v > 0 ? '+' : '') + (Math.round(v * 100) / 100);
      return label + ' ' + (v > 0 ? '+' : '') + v;
    }).filter(Boolean).join(' · ');
  }

  function actCard(act, ctx) {
    const ev = NLGG.systems.activity.evaluate(act, ctx);
    const cat = (NLGG.systems.activity.categories()[act.category] || { name: act.category, color: '#64748b' });
    const slots = (act.slots || []).map(function (s) { return SLOT_LABELS[s] || s; }).join(' / ');
    const reasons = (ev.reasons || []).join('；');
    return '<div class="s2-act ' + (ev.ok ? 'is-ok' : 'is-no') + '">' +
      '<div class="s2-act-icon" style="background:' + cat.color + '18;color:' + cat.color + '">' + esc(act.icon || '活') + '</div>' +
      '<div class="s2-act-main">' +
        '<div class="s2-act-top">' +
          '<b>' + esc(act.name) + '</b>' +
          '<span class="tag">' + esc(cat.name) + '</span>' +
          (ev.ok
            ? '<span class="pill ok">此时可做</span>'
            : '<span class="pill warn" title="' + esc(reasons) + '">' + esc(ev.reasons[0] || '不可做') + '</span>') +
        '</div>' +
        '<div class="s2-act-desc">' + esc(act.desc) + '</div>' +
        '<div class="s2-act-meta">' + esc(fmtCost(act.cost)) + ' · ' + esc(fmtEffects(act.effects)) + ' · 时段 ' + esc(slots) + '</div>' +
      '</div>' +
      '<button class="btn s2-act-btn" type="button" disabled title="活动执行与结算已接入阶段3 主游戏 index.html">阶段3 已接入</button>' +
    '</div>';
  }

  /**
   * 打开「到达面板」
   * @param {string} nodeId
   * @param {{note?:string, fromName?:string, cost?:number, bias?:number, cross?:boolean, clock?:object}} [meta]
   */
  function openPanel(nodeId, meta) {
    const map = NLGG.systems.map;
    const node = map.getNode(nodeId);
    if (!node) return;
    const m = meta || {};
    const campusMeta = node.campus ? NLGG.data.dorms.campuses[node.campus] : null;
    const clock = NLGG.game.state.clock();

    const tag = $('#arrival-campus');
    tag.textContent = campusMeta ? campusMeta.name : '校区通道';
    tag.style.color = campusMeta ? campusMeta.color : '#64748b';
    $('#arrival-empty').hidden = true;
    const body = $('#arrival-body');
    body.hidden = false;

    const typeMeta = NLGG.data.mapData.nodeTypes[node.type] || { label: '地点' };
    const metaBits = [];
    if (m.note) {
      metaBits.push(esc(m.note));
    } else if (m.cost != null) {
      metaBits.push('从 <b>' + esc(m.fromName || '') + '</b> 走到这里：<b>' + m.cost + ' 分钟</b>' +
        (m.bias ? '（路径 ' + m.base + ' + 下楼 ' + m.bias + '）' : '') +
        (m.cross ? ' · 跨校区' : ' · 同校区'));
    } else {
      metaBits.push('你在这里。');
    }
    metaBits.push('当前时间 <b>' + esc(clock.label) + '</b>');

    let inner =
      '<div class="s2-arrival-head">' +
        '<div class="s2-arrival-icon s2-type-' + node.type + '">' + esc(typeGlyph(node)) + '</div>' +
        '<div class="s2-arrival-title">' +
          '<div class="s2-arrival-name">' + esc(node.name) + '</div>' +
          '<div class="s2-arrival-sub">' + esc(typeMeta.label) + ' · ' +
            esc(campusMeta ? campusMeta.name : '跨校区通道') + ' · 开放 ' + esc(openLabel(node.open)) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="s2-arrival-meta">' + metaBits.join(' · ') + '</div>' +
      '<p class="s2-arrival-desc">' + esc(node.desc || '') + '</p>';

    // 宿舍：规格 + 室友（复用阶段0 的室友生成，确定性）
    if (node.type === 'dorm') {
      const d = NLGG.systems.dorm.get(node.id);
      if (d) {
        const roommates = NLGG.systems.dorm.roommates(node.id, current.seed, 3);
        inner +=
          '<div class="s2-arrival-block">' +
            '<div class="s2-arrival-block-title">宿舍档案</div>' +
            '<div class="s2-arrival-tags">' +
              '<span class="tag">' + d.capacity + ' 人间</span>' +
              '<span class="tag">' + esc(d.bedType) + '</span>' +
              '<span class="tag">' + esc(d.bathroom) + '</span>' +
              '<span class="tag">' + (d.elevator ? '有电梯' : '步梯') + '</span>' +
              '<span class="tag">' + esc(d.gender) + '生楼</span>' +
            '</div>' +
            '<div class="s2-roommates">' + roommates.map(function (r) {
              return '<span class="s2-roommate"><b>' + esc(r.name) + '</b><em>' + esc(r.profileName) + '</em></span>';
            }).join('') + '</div>' +
          '</div>';
      }
    }

    // 教学楼：从当前宿舍到这里上早八的迟到概率
    if (node.type === 'teach') {
      const detail = NLGG.systems.move.lateRiskDetail(current.dorm, node.id);
      if (detail) {
        inner +=
          '<div class="s2-arrival-block s2-late-inline">' +
            '<div class="s2-arrival-block-title">早八预警</div>' +
            '<div class="s2-late-line">从 ' + esc(NLGG.game.state.dormLabel()) + ' 到 ' + esc(node.name) +
              '：<b>' + detail.minutes + ' 分钟</b> · 迟到概率 <b>' + pct(detail.risk) + '</b></div>' +
          '</div>';
      }
    }

    // 活动面板：只列出「地点匹配」的活动，时段/年级/属性是否满足由 ActivitySystem 判定
    const ctx = NLGG.game.state.activityContext();
    const acts = NLGG.systems.activity.list().filter(function (act) {
      return NLGG.systems.activity.locationsOf(act.id, ctx).indexOf(node.id) >= 0;
    });
    inner +=
      '<div class="s2-arrival-block">' +
        '<div class="s2-arrival-block-title">这里能做什么 <span>活动来自 activities.js · 执行结算在阶段3</span></div>';
    if (!acts.length) {
      const notMyDorm = node.type === 'dorm' && node.id !== current.dorm;
      inner += '<div class="s2-empty-inline">' + (notMyDorm
        ? '这不是你的宿舍（你的宿舍是 ' + esc(NLGG.game.state.dormLabel()) + '）。宿舍类活动只在自己宿舍可做，这里可以看看宿舍档案。'
        : esc(node.name) + ' 暂时没有配置活动，阶段3 会继续补充。') + '</div>';
    } else {
      inner += '<div class="s2-act-list">' + acts.map(function (act) { return actCard(act, ctx); }).join('') + '</div>';
    }
    inner += '</div>';

    body.innerHTML = inner;
    body.classList.remove('s2-pop');
    void body.offsetWidth;
    body.classList.add('s2-pop');
  }

  // —————————————————— 换宿舍 / 回到宿舍 / 清空路线 ——————————————————

  function doChangeDorm() {
    if (moving || !current) return;
    const id = $('#sel-new-dorm').value;
    if (!id) return;
    const r = NLGG.game.state.changeDorm(id, { reason: 'manual_change', reasonLabel: '测试：更换宿舍' });
    if (!r.ok) { toast(r.error || '换宿舍失败', 'err'); return; }

    const map = NLGG.systems.map;
    map.clearRoute();
    map.setPlayerNode(current.nodeId);
    map.setHighlight([current.nodeId]);

    renderAll();
    renderDormSelect();
    showDefaultBar();
    openPanel(current.nodeId, {
      note: '已从 ' + r.fromNo + '# 换到 ' + r.dorm.no + '#，出生点与通勤已同步更新' +
        (r.moved ? '（你正在宿舍，已随迁到新楼）' : '（你人在外面，位置不变）')
    });
    toast('已换到 ' + r.dorm.no + '# · 出生点 ' + r.spawnNode + ' · 通勤与早八概率已重算', 'ok');
  }

  function bindDomEvents() {
    const back = $('#btn-back-dorm');
    if (back) {
      back.addEventListener('click', function () {
        if (current && current.nodeId !== current.dorm) moveTo(current.dorm);
      });
    }

    const go = $('#btn-goto');
    if (go) {
      go.addEventListener('click', function () {
        const target = $('#sel-goto').value;
        if (target) moveTo(target);
      });
    }

    const clear = $('#btn-clear-route');
    if (clear) {
      clear.addEventListener('click', function () {
        if (moving || !current) return;
        NLGG.systems.map.clearRoute();
        NLGG.systems.map.setHighlight([current.nodeId]);
        showDefaultBar();
      });
    }

    const change = $('#btn-change-dorm');
    if (change) change.addEventListener('click', doChangeDorm);

    const check = $('#btn-selfcheck');
    if (check) check.addEventListener('click', function () { runSelfCheck(false); });

    let resizeTimer = null;
    global.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { NLGG.systems.map.resize(); }, 80);
    });
  }

  function runSelfCheck(silent) {
    const r = NLGG.dev.validator.run();
    const s = r.summary || {};
    if (!r.ok) console.warn('[validator] 发现错误', r.errors);
    if (!silent) {
      toast(
        r.ok
          ? '自检通过：' + s.mapNodes + ' 节点 / ' + s.mapEdges + ' 道路（跨校区 ' + s.mapRoadEdges + ' 条）· ' + r.warnings.length + ' 条提示'
          : '自检发现 ' + r.errors.length + ' 个错误，详见控制台',
        r.ok ? 'ok' : 'err'
      );
    }
    return r;
  }

  function renderBuildInfo() {
    const r = runSelfCheck(true);
    const s = r.summary || {};
    const el = $('#build-info');
    if (el) {
      el.textContent = 'v' + NLGG.meta.version + ' · ' + NLGG.meta.phase +
        ' · 自检 ' + r.errors.length + ' 错误 / ' + r.warnings.length + ' 提示' +
        ' · ' + s.mapNodes + ' 节点 / ' + s.mapEdges + ' 道路（跨校区 ' + (s.mapRoadEdges || 0) + '）';
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    init();
    renderBuildInfo();
  });
})(window);
