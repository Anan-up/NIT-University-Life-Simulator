/**
 * 开发工具：阶段0 调试台（console.js）
 * ------------------------------------------------------------------
 * 只做三件事，用来证明「配置能读、系统能调、地图能画」：
 *   1. 新生档案 → 调 DormSystem.assign 走一遍分配表，展示宿舍/通勤/室友
 *   2. 地图 → 调 MapSystem 渲染，点击节点查信息与通勤分钟
 *   3. 自检 → 调 validator 检查 7 个配置文件是否自洽
 * 这些交互都不是正式游戏流程（选专业、过剧情、点行动）。
 * 阶段1 起正式界面由 index.html（js/game/assignUI.js）承担，
 * 本文件保留在 dev.html 作为阶段0 调试台。
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  function $(sel) { return document.querySelector(sel); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  const state = {
    collegeId: null,
    majorId: null,
    gender: '男',
    dormId: null,
    seed: 0
  };

  let toastTimer = null;
  function toast(msg, type) {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      document.body.appendChild(el);
    }
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  // —————————————————— 初始化 ——————————————————

  function init() {
    NLGG.systems.time.init(NLGG.data.timeline);
    NLGG.systems.map.init($('#map'), NLGG.data.mapData);
    NLGG.systems.dorm.init(NLGG.data.dorms);
    NLGG.systems.activity.init(NLGG.data.activities);
    NLGG.systems.event.init(NLGG.data.events);
    NLGG.systems.save.init({ prefix: 'nlgg_v1_slot_', version: 1 });

    buildSelects();
    renderTime();
    runValidation();
    renderBuildInfo();

    NLGG.systems.map.render();
    NLGG.systems.map.on('click', onNodeClick);

    $('#btn-assign').addEventListener('click', doAssign);
    $('#btn-validate').addEventListener('click', function () {
      runValidation();
      toast('已重新检查 7 个配置文件', 'ok');
    });
    $('#btn-save').addEventListener('click', saveTest);
    $('#sel-college').addEventListener('change', function () { refreshMajors(); });
    $('#sel-gender').addEventListener('change', function () {
      state.gender = $('#sel-gender').value;
    });

    // 窗口尺寸变化：重绘地图（Canvas 按容器宽度等比缩放）
    let resizeTimer = null;
    global.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { NLGG.systems.map.resize(); }, 80);
    });

    // 调试开关：地址栏加 #demo 或 #demo=cs 会自动跑一次「分配宿舍」演示
    // 例：dev.html#demo=cs → 打开就展示计软新生的宿舍与路线
    autoDemo();
  }

  function autoDemo() {
    const m = String(global.location.hash || '').match(/demo(?:=([a-zA-Z]+))?/);
    if (!m) return;
    if (m[1]) {
      const c = NLGG.data.colleges.colleges.find(function (x) { return x.id === m[1]; });
      if (c) {
        $('#sel-college').value = c.id;
        refreshMajors();
      }
    }
    doAssign();
  }

  // —————————————————— 表单 ——————————————————

  function buildSelects() {
    const collegeSel = $('#sel-college');
    NLGG.data.colleges.colleges.forEach(function (c) {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.name;
      collegeSel.appendChild(opt);
    });
    state.collegeId = collegeSel.value;
    refreshMajors();
    $('#sel-gender').value = state.gender;
  }

  function refreshMajors() {
    const collegeSel = $('#sel-college');
    const majorSel = $('#sel-major');
    state.collegeId = collegeSel.value;
    majorSel.innerHTML = '';

    const college = NLGG.data.colleges.colleges.find(function (c) { return c.id === state.collegeId; });
    if (!college) return;

    college.majorIds.forEach(function (mid) {
      const m = NLGG.data.colleges.majors.find(function (x) { return x.id === mid; });
      if (!m) return;
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.name + '（' + m.degree + ' · ' + m.durationYears + '年 · 难度' + m.difficulty + '）';
      majorSel.appendChild(opt);
    });
    state.majorId = majorSel.value;
  }

  // —————————————————— 分配宿舍 ——————————————————

  function doAssign() {
    const box = $('#assign-result');
    state.collegeId = $('#sel-college').value;
    state.majorId = $('#sel-major').value;
    state.gender = $('#sel-gender').value;
    state.seed += 1;

    const result = NLGG.systems.dorm.assign({
      collegeId: state.collegeId,
      gender: state.gender,
      seed: state.seed
    });

    if (!result.ok) {
      box.innerHTML = '<div class="pill err">分配失败</div> ' + esc(result.error);
      return;
    }

    state.dormId = result.dormId;
    const dorm = result.dorm;
    const campus = NLGG.data.dorms.campuses[dorm.campus];
    const summary = NLGG.systems.dorm.commuteSummary(dorm.id);
    const circle = NLGG.systems.dorm.activityCircle(dorm.id);
    const roommates = NLGG.systems.dorm.roommates(dorm.id, state.seed, 3);
    const moveTo = NLGG.systems.dorm.moveTargetOf(dorm.id, 2, state.collegeId);

    // 通勤列表
    let commuteHtml = '';
    if (summary) {
      const rows = [
        { label: '到最近教学楼', v: summary.teach },
        { label: '到图书馆', v: summary.lib },
        { label: '到最近食堂', v: summary.canteen },
        { label: '到运动场', v: summary.field }
      ];
      commuteHtml = rows.filter(function (r) { return r.v; }).map(function (r) {
        return '<li><span>' + r.label + '</span><b>' + r.v.minutes + ' 分钟 · ' + esc(r.v.name) + '</b></li>';
      }).join('');
    }

    // 早八迟到率
    const risk = NLGG.systems.dorm.morningLateRisk(dorm.id);

    const moveHtml = moveTo
      ? '<div class="assign-note">大二会触发「回迁」事件，搬到 <b>' + esc(moveTo) + '</b></div>'
      : '';

    box.innerHTML =
      '<div class="assign-card">' +
        '<div class="assign-top">' +
          '<span class="dorm-tag" style="background:' + campus.soft + ';color:' + campus.color + ';border-color:' + campus.color + '">' + esc(dorm.no) + '#</span>' +
          '<div>' +
            '<div class="assign-title">' + esc(dorm.name) + '</div>' +
            '<div class="assign-sub">' + esc(campus.name) + ' · ' + dorm.capacity + '人间 · ' + esc(dorm.bedType) + ' · ' + esc(dorm.bathroom) + (dorm.elevator ? ' · 有电梯' : '') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="assign-reason">' + esc(result.reason) + '</div>' +
        '<ul class="stat-list">' +
          commuteHtml +
          (risk != null ? '<li><span>早八迟到率</span><b>' + (risk * 100).toFixed(1) + '%</b></li>' : '') +
        '</ul>' +
        '<div class="circle-line"><span class="dot" style="background:' + campus.color + '"></span>活动圈：' + esc(circle.name) + ' — ' + esc(circle.motto) + '</div>' +
        '<div class="roommates">' +
          roommates.map(function (r) {
            return '<div class="rm"><b>' + esc(r.name) + '</b><span>' + esc(r.profileName) + '</span></div>';
          }).join('') +
        '</div>' +
        moveHtml +
        '<div class="assign-note">分配种子 #' + state.seed + '（同一种子结果可复现）</div>' +
      '</div>';

    // 地图：标出玩家位置，并画出到图书馆的路线
    NLGG.systems.map.setPlayerNode(dorm.id);
    const route = NLGG.systems.map.setRoute(dorm.id, 'se_lib');
    if (route) {
      showNodeInfo(NLGG.systems.map.getNode('se_lib'), route, '已高亮：宿舍 → 图书馆');
    }
  }

  // —————————————————— 地图交互 ——————————————————

  function onNodeClick(nodeId, node) {
    if (!node) return;
    NLGG.systems.map.setHighlight([nodeId]);
    if (state.dormId) {
      const p = NLGG.systems.map.setRoute(state.dormId, nodeId);
      showNodeInfo(node, p, '从 ' + state.dormId + ' 出发');
    } else {
      NLGG.systems.map.clearRoute();
      showNodeInfo(node, null, '');
    }
  }

  function showNodeInfo(node, path, prefix) {
    const box = $('#node-info');
    if (!node) { box.innerHTML = '尚未选择节点'; return; }
    const type = NLGG.data.mapData.nodeTypes[node.type];
    const campus = node.campus ? NLGG.data.dorms.campuses[node.campus] : null;
    const dorm = state.dormId ? NLGG.systems.dorm.get(state.dormId) : null;

    let minutes = null;
    if (path && path.minutes != null) {
      minutes = path.minutes + (dorm ? (dorm.commuteBias || 0) : 0);
    }

    box.innerHTML =
      '<div class="ni-head">' +
        '<b>' + esc(node.name) + '</b>' +
        '<span class="ni-type">' + esc(type ? type.label : node.type) + '</span>' +
        (campus ? '<span class="ni-campus" style="color:' + campus.color + '">' + esc(campus.name) + '</span>' : '') +
      '</div>' +
      '<div class="ni-desc">' + esc(node.desc) + '</div>' +
      (minutes != null
        ? '<div class="ni-path">' + esc(prefix || '') + ' 步行 <b>' + minutes + ' 分钟</b>（路径 ' + (path.nodes.length - 1) + ' 段）</div>'
        : '') +
      '<div class="ni-tags">' + (node.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div>';
  }

  // —————————————————— 时间结构 ——————————————————

  function renderTime() {
    const box = $('#time-stats');
    const ts = NLGG.systems.time;
    const stats = ts.stats();
    const now = ts.now();
    box.innerHTML =
      '<div class="kv-row"><span>学期 / 年级</span><b>' + stats.terms + ' 学期 · 4 个年级</b></div>' +
      '<div class="kv-row"><span>代表周</span><b>' + stats.weeks + ' 周（每学期 3~4 周）</b></div>' +
      '<div class="kv-row"><span>时间槽</span><b>' + stats.total + ' 个（行动 ' + stats.actions + ' + 周末结算 ' + stats.weekends + '）</b></div>' +
      '<div class="kv-row"><span>每周结构</span><b>5 天 × 3 时段 + 周末结算</b></div>' +
      '<div class="kv-row"><span>当前槽</span><b>' + esc(ts.describe(now)) + '</b></div>';
  }

  // —————————————————— 自检 ——————————————————

  function runValidation() {
    const r = NLGG.dev.validator.run();
    const s = r.summary;
    const sum = $('#check-summary');
    const list = $('#check-list');

    sum.innerHTML =
      '<div class="check-pills">' +
        (r.ok ? '<span class="pill ok">自检通过</span>' : '<span class="pill err">' + r.errors.length + ' 项错误</span>') +
        '<span class="pill warn">' + r.warnings.length + ' 项提示</span>' +
      '</div>' +
      '<div class="counts">' +
        '学院 ' + s.colleges + ' · 专业 ' + s.majors + ' · 宿舍 ' + s.dorms + ' · 节点 ' + s.mapNodes + ' · 道路 ' + s.mapEdges +
        ' · 活动 ' + s.activities + ' · 事件 ' + s.events + ' · NPC ' + s.npcs + '（常驻 ' + s.permanentNpcs + '）' +
        ' · 时间槽 ' + s.timeSlots +
      '</div>';

    const items = r.errors.map(function (e) { return '<li class="err">✕ ' + esc(e) + '</li>'; })
      .concat(r.warnings.map(function (w) { return '<li class="warn">! ' + esc(w) + '</li>'; }));

    list.innerHTML = items.length
      ? items.slice(0, 40).join('') + (items.length > 40 ? '<li class="warn">… 其余 ' + (items.length - 40) + ' 条已省略</li>' : '')
      : '<li class="ok">没有错误，也没有提示。</li>';

    if (!r.ok) console.warn('[validator] 发现错误', r.errors);
  }

  // —————————————————— 存档测试 ——————————————————

  function saveTest() {
    const save = NLGG.systems.save;
    const demo = {
      collegeId: state.collegeId,
      majorId: state.majorId,
      gender: state.gender,
      dormId: state.dormId,
      time: NLGG.systems.time.toSnapshot()
    };
    const w = save.save('demo', demo, { label: '阶段0 演示存档', dormId: state.dormId });
    if (!w.ok) { toast(w.error, 'err'); return; }

    const r = save.load('demo');
    if (!r.ok) { toast(r.error, 'err'); return; }

    toast('存档写入 ' + w.bytes + ' 字节（' + (w.persisted ? 'localStorage' : '内存降级') + '），读回宿舍：' + (r.state.dormId || '未分配'), 'ok');
  }

  function renderBuildInfo() {
    const el = $('#build-info');
    if (el) {
      el.textContent = 'v' + NLGG.meta.version + ' · ' + NLGG.meta.phase + ' · 已加载 ' + NLGG.meta.loaded.length + ' 个配置';
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
