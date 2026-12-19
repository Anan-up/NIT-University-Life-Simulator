/**
 * 阶段1 界面：新生报到（学院 → 专业 → 性别 → 初始宿舍 → 校区）
 * ------------------------------------------------------------------
 * 只做本阶段的事：
 *   - 选学院 / 选专业 / 选性别，显示当前学院男女楼号池（主池 / 兼容池）
 *   - 调 AssignSystem.assign 执行随机或固定分配，渲染结果卡与 JSON 输出
 *   - 跑 3 个固定样例（计软男 / 范蠡商女 / 传媒男）
 *   - 在地图上标出出生节点（不做移动、不做路线、不写事件）
 *
 * 地址栏调试：index.html#demo=cs_male / #demo=biz_female / #demo=comm_male
 *             打开后自动跑对应样例，方便截图与复测。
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

  const state = {
    collegeId: null,
    majorId: null,
    gender: '男',
    mode: 'primary',
    fixedDormId: '',
    seed: '2026',
    lastResult: null,
    lastOutputJson: ''
  };

  let toastTimer = null;
  function toast(msg, type) {
    NLGG.audioUI?.feedback(type);
    const el = document.getElementById('toast');
    if (!el) return;
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  function dormOf(id) { return NLGG.systems.dorm.get(id); }

  function campusNameOf(campusId) {
    const c = NLGG.data.dorms.campuses[campusId];
    return c ? c.name : campusId;
  }

  // —————————————————— 初始化 ——————————————————

  function init() {
    NLGG.systems.assign.init();
    NLGG.systems.map.init($('#map'), NLGG.data.mapData);

    $('#catalog-count').textContent = NLGG.data.colleges.majors.filter(m => !m.legacyOnly).length + ' 个专业';
    buildCollegeSelect();
    for(const q of NLGG.data.challenges){
      $('#sel-challenge').add(new Option('挑战 · '+q.name,q.id));
    }
    describeChallenge();
    bindEvents();

    renderCampusMap();
    renderConflicts();
    renderNotes();
    renderSamples();

    state.collegeId = $('#sel-college').value;
    state.gender = '男';
    refreshCollegeUI();
    syncGenderUI();

    renderBuildInfo();
    NLGG.systems.map.render();

    // 地址栏样例：#demo=cs_male
    autoDemo();
  }

  function optionsFor(collegeId) {
    return NLGG.systems.assign.getMajors(collegeId, $('#show-legacy').checked);
  }

  function buildCollegeSelect() {
    const sel = $('#sel-college');
    sel.innerHTML = '';
    NLGG.systems.assign.getColleges().forEach(function (c) {
      const options = optionsFor(c.id);
      if (!options.length) return;
      const old = options.every(m => m.legacyOnly || m.collegeId !== c.id);
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.name + '（' + c.short + '）' + (old ? ' · 旧版' : '');
      sel.appendChild(opt);
    });
  }

  // —————————————————— 学院 / 专业 ——————————————————

  /** 学院变化后：刷新学院信息、专业下拉、楼号池预览、固定楼号选项 */
  function refreshCollegeUI() {
    renderCollegeInfo();
    refreshMajors();
    refreshPoolBox();
    refreshFixedOptions();
  }

  function renderCollegeInfo() {
    const box = $('#college-info');
    const c = NLGG.systems.assign.getCollege(state.collegeId);
    if (!c) { box.innerHTML = ''; return; }
    const majors = optionsFor(c.id);
    const tags = (c.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('');

    box.innerHTML =
      '<div class="s1-info-top">' +
        '<b>' + esc(c.short) + '</b>' +
        '<span>' + esc(c.name) + '</span>' +
        tags +
        '<span class="tag">' + majors.length + ' 个选项</span>' +
      '</div>' +
      '<div class="s1-info-desc">' + esc(c.intro) + '</div>';
  }

  function refreshMajors() {
    const sel = $('#sel-major');
    sel.innerHTML = '';
    const majors = optionsFor(state.collegeId);
    majors.forEach(function (m) {
      const opt = document.createElement('option');
      opt.value = m.id;
      const old = m.legacyOnly || m.collegeId !== state.collegeId;
      opt.textContent = (old ? '旧版 · ' : '') + m.name + '（' + m.degree + ' · ' + m.durationYears + '年）';
      sel.appendChild(opt);
    });
    state.majorId = majors.length ? majors[0].id : null;
    sel.value = state.majorId || '';
    renderMajorInfo();
  }

  function renderMajorInfo() {
    const box = $('#major-info');
    const m = NLGG.systems.assign.getMajor(state.majorId);
    if (!m) { box.innerHTML = ''; return; }

    const stars = '●'.repeat(m.difficulty) + '○'.repeat(Math.max(0, 5 - m.difficulty));
    const loadLabel = { light: '轻', normal: '适中', heavy: '重' }[m.courseLoad] || m.courseLoad;
    const gp = m.gradPaths || {};
    const school = NLGG.data.academics.schools[state.collegeId];
    const old = m.legacyOnly || m.collegeId !== state.collegeId;
    const room = NLGG.systems.map.getNode('teach_' + school.building);
    const campus = NLGG.data.dorms.campuses[room.campus].name;
    const subjects = NLGG.data.academics.subjects[m.id];

    box.innerHTML =
      '<div class="s1-info-top">' +
        '<b>' + esc(m.name) + '</b>' +
        (old ? '<span class="tag">旧版选项</span>' : '<span class="tag major-code">专业代码 ' + esc(m.code) + '</span>') +
        '<span class="tag">' + esc(m.degree) + '</span>' +
        '<span class="tag">' + m.durationYears + ' 年制</span>' +
      '</div>' +
      '<div class="s1-info-desc">' + esc(m.desc) + '</div>' +
      '<div class="s1-info-sub"><b>专业课 · ' + esc(campus + ' ' + room.name) + (school.shared ? '（模拟合班）' : '') + '</b></div>' +
      '<div class="s1-info-sub">模拟课程 · ' + esc(subjects[0] + ' / ' + subjects[2]) + '</div>' +
      '<div class="s1-info-sub">难度 <span class="s1-stars">' + stars + '</span> · 课业' + loadLabel + ' · ' + esc(m.examStyle) + '</div>' +
      '<div class="s1-info-sub">去向倾向：考研 ' + pct(gp.kaoyan) + ' / 就业 ' + pct(gp.job) + ' / 考公 ' + pct(gp.civil) + '</div>' +
      (m.durationYears !== 4
        ? '<div class="s1-info-sub" style="color:var(--warn)">五年制专业，主线统一按 4 年 8 学期结算</div>'
        : '');
  }

  // —————————————————— 性别 / 楼号池 ——————————————————

  function setGender(g) {
    state.gender = g === '女' ? '女' : '男';
    syncGenderUI();
    refreshPoolBox();
    refreshFixedOptions();
  }

  function syncGenderUI() {
    document.querySelectorAll('.s1-gender-btn').forEach(function (btn) {
      const on = btn.getAttribute('data-gender') === state.gender;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }

  function poolChip(id, type) {
    const d = dormOf(id);
    const label = d ? d.no + '#' : id;
    const tip = (type === 'compat'
      ? '辅表兼容楼号（切到「主池 + 兼容池」才参与随机）'
      : '主表楼号（默认随机池）') + (d ? ' · ' + campusNameOf(d.campus) : '');
    return '<span class="s1-chip ' + type + '" title="' + esc(tip) + '">' + esc(label) + '</span>';
  }

  function refreshPoolBox() {
    const box = $('#pool-box');
    if (!box) return;
    const pools = NLGG.systems.assign.getPools(state.collegeId);
    if (!pools) { box.innerHTML = ''; return; }

    const compatTotal = pools.male.compat.length + pools.female.compat.length;

    function row(label, key, active) {
      const grp = pools[key];
      const chips =
        grp.primary.map(function (id) { return poolChip(id, 'primary'); }).join('') +
        (state.mode === 'union' ? grp.compat.map(function (id) { return poolChip(id, 'compat'); }).join('') : '');
      const ids = state.mode === 'union' ? grp.union : grp.primary;
      const campuses = [...new Set(ids.map(id=>campusNameOf(dormOf(id)?.campus)))].join(' / ');
      return '<div class="s1-pool-row' + (active ? ' active' : '') + '">' +
        '<span class="s1-pool-label">' + label + '</span>' +
        (chips || '<span class="s1-chip">—</span>') + '<small>'+esc(campuses)+'</small>' +
        '</div>';
    }

    box.innerHTML =
      '<div class="s1-pool-head">' +
        '<b>可分配宿舍</b>' +
        '<span>' + (state.mode === 'union' ? '兼容模式 · 另 '+compatTotal+' 栋' : '2026 级新生') + '</span>' +
      '</div>' +
      row('男生', 'male', state.gender === '男') +
      row('女生', 'female', state.gender === '女') +
      crossCampusNote(pools);
  }

  /** 主池跨校区提示：例如土木男生 1#（西北）/ 21#（东南），校区由命中的楼栋决定 */
  function crossCampusNote(pools) {
    const grp = state.gender === '女' ? pools.female : pools.male;
    const ids = state.mode === 'union' ? grp.union : grp.primary;
    const camps = [];
    ids.forEach(function (id) {
      const d = dormOf(id);
      if (d && camps.indexOf(d.campus) < 0) camps.push(d.campus);
    });
    if (camps.length < 2) return '';
    const detail = ids.map(function (id) {
      const d = dormOf(id);
      return d ? d.no + '# ' + (d.campus === 'nw' ? '西北' : d.campus === 'se' ? '东南' : '东区') : id;
    }).join(' / ');
    return '<div class="s1-pool-note">当前池跨校区：' + esc(detail) + '，最终校区按命中的楼栋自动映射。</div>';
  }

  /** 固定楼号下拉：只列出当前 学院 + 性别 + 模式 下真正可抽的楼栋 */
  function refreshFixedOptions() {
    const sel = $('#sel-fixed');
    const prev = state.fixedDormId;
    const pool = NLGG.systems.assign.poolOf({
      collegeId: state.collegeId, gender: state.gender, mode: state.mode
    });

    let html = '<option value="">随机（按 seed 抽取）</option>';
    if (pool) {
      pool.used.forEach(function (id) {
        const d = dormOf(id);
        const meta = d ? NLGG.data.dorms.campuses[d.campus] : null;
        html += '<option value="' + id + '">固定 ' + (d ? d.no + '#' : id) +
          ' · ' + (meta ? meta.short : '') + (d ? ' · ' + d.capacity + '人间' : '') + '</option>';
      });
    }
    sel.innerHTML = html;
    sel.value = pool && prev && pool.used.indexOf(prev) >= 0 ? prev : '';
    state.fixedDormId = sel.value;
  }

  // —————————————————— 分配 ——————————————————

  function doAssign() {
    const errBox = $('#assign-error');
    errBox.hidden = true;

    const seedInput = $('#inp-seed').value.trim();
    state.seed = seedInput || NLGG.systems.assign.DEFAULT_SEED;
    $('#inp-seed').value=state.seed;

    const result = NLGG.systems.assign.assign({
      collegeId: state.collegeId,
      majorId: state.majorId,
      gender: state.gender,
      seed: state.seed,
      mode: state.mode,
      fixedDormId: state.fixedDormId || null
    });

    if (!result.ok) {
      errBox.textContent = result.error || '分配失败';
      errBox.hidden = false;
      return;
    }

    state.lastResult = result;
    renderResult(result);

    // 地图只标出生点，不画路线（阶段1 不做地图移动）
    NLGG.systems.map.clearRoute();
    NLGG.systems.map.setPlayerNode(result.dorm);
  }

  function renderResult(r) {
    const assign = NLGG.systems.assign;
    const challenge=NLGG.data.challenges.find(q=>q.id===$('#sel-challenge').value);

    $('#result-mode').textContent =
      (r.poolMode === 'union' ? '主池 + 兼容池' : '主表池') + ' · ' +
      (r.poolSource === 'fixed' ? '固定楼号' : 'seed 随机');
    $('#result-dot').style.background = r.campusColor;
    $('#result-empty').hidden = true;

    const body = $('#result-body');
    body.hidden = false;

    const cores = [
      ['college', r.college, r.collegeName],
      ['major', r.major, r.majorName],
      ['gender', r.gender, r.gender + '生'],
      ['dorm', r.dorm, r.dormName],
      ['campus', r.campus, r.campusName],
      ['spawnNode', r.spawnNode, r.dormNo + '#（宿舍节点）']
    ];

    const coreHtml = cores.map(function (c) {
      return '<div class="s1-core">' +
        '<span>' + c[0] + '</span>' +
        '<b>' + esc(c[1]) + '</b>' +
        '<em>' + esc(c[2]) + '</em>' +
      '</div>';
    }).join('');

    const poolChips = r.usedPool.map(function (id) {
      const d = dormOf(id);
      const isCompat = r.primaryPool.indexOf(id) < 0;
      return '<span class="s1-chip ' + (isCompat ? 'compat' : 'primary') + (id === r.dorm ? ' used' : '') + '">' +
        (d ? d.no + '#' : id) + '</span>';
    }).join('');

    const historyHtml = (r.dormHistory || []).map(function (h) {
      return '<div class="s1-history-item">' +
        '<b>' + esc(h.termLabel) + '</b>' +
        '<span>' + esc(h.dormNo + '#') + ' · ' + esc(h.campusName) + '</span>' +
        '<em>' + esc(h.reasonLabel) + ' · seed ' + esc(h.seed) + '</em>' +
      '</div>';
    }).join('');

    const json = JSON.stringify({...assign.toOutput(r),poolMode:r.poolMode,
      fixedDormId:r.poolSource==='fixed'?r.dorm:null,challengeId:challenge?.id||null}, null, 2);
    state.lastOutputJson = json;

    body.innerHTML =
      '<div class="s1-result-grid">' +
        '<div class="s1-result">' +
          '<div class="s1-result-hero">' +
            '<div class="s1-dorm-badge" style="background:' + r.campusSoft + ';color:' + r.campusColor + ';border-color:' + r.campusColor + '">' +
              r.dormNo + '#' +
            '</div>' +
            '<div class="s1-hero-text">' +
              '<div class="s1-hero-title">' + esc(r.dormName) + '</div>' +
              '<div class="s1-hero-sub">' + esc(r.campusName) + ' · ' + r.dormCapacity + '人间 · ' + esc(r.dormBedType) + ' · ' + esc(r.dormBathroom) + (r.dormElevator ? ' · 有电梯' : '') + '</div>' +
              '<div class="s1-hero-pool">' + (r.poolSource === 'fixed' ? '固定楼号' : '种子随机') + ' · seed <b>' + esc(r.seed) + '</b> · 命中 <b>' + r.dormNo + '#</b></div>' +
            '</div>' +
          '</div>' +
          '<div class="s1-core-grid">' + coreHtml + '</div>' +
          '<a class="btn primary s1-enter" href="index.html?college=' + encodeURIComponent(r.college) +
            '&major=' + encodeURIComponent(r.major) +
            '&gender=' + encodeURIComponent(r.gender) +
            '&seed=' + encodeURIComponent(r.seed) +
            '&mode=' + encodeURIComponent(r.poolMode || 'primary') +
            (challenge?'&challenge='+encodeURIComponent(challenge.id):'')+
            (r.poolSource === 'fixed' ? '&fixed=' + encodeURIComponent(r.dorm) : '') +
            '">进入校园 · '+(challenge?esc(challenge.name):'标准模式')+' →</a>' +
          '<div class="s1-reason">' + esc(r.reason) + (r.ruleNote ? '<small>' + esc(r.ruleNote) + '</small>' : '') + '</div>' +
          '<div class="s1-used"><span>本次楼号池</span>' + poolChips +
            '<em>（' + (r.poolSource === 'fixed' ? '指定楼号' : '从 ' + r.usedPool.length + ' 栋中抽 1 栋') + '）</em></div>' +
          '<div class="s1-history">' +
            '<div class="s1-history-title">dormHistory · 换宿舍历史（预留字段，本阶段只有大一入学的第 1 条）</div>' +
            historyHtml +
          '</div>' +
        '</div>' +
        '<div class="s1-json-wrap">' +
          '<div class="s1-json-head">' +
            '<span>开局档案 JSON · 含种子和模式</span>' +
            '<button id="btn-copy" class="btn" type="button">复制</button>' +
          '</div>' +
          '<pre class="s1-json" id="result-json">' + esc(json) + '</pre>' +
        '</div>' +
      '</div>';

    const copyBtn = $('#btn-copy');
    if (copyBtn) copyBtn.addEventListener('click', copyJson);
  }

  // —————————————————— 测试样例 ——————————————————

  function renderSamples() {
    const btnBox = $('#sample-btns');
    const listBox = $('#sample-list');
    const samples = NLGG.systems.assign.runAllSamples();

    btnBox.innerHTML = samples.map(function (s) {
      return '<button type="button" class="btn" data-sample="' + s.key + '">' + esc(s.label) + '</button>';
    }).join('');

    btnBox.querySelectorAll('button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const s = NLGG.systems.assign.samples().find(function (x) { return x.key === btn.getAttribute('data-sample'); });
        if (s) applySample(s);
      });
    });

    listBox.innerHTML = samples.map(function (s) {
      const res = s.result;
      if (!res || !res.ok) {
        return '<div class="s1-sample"><div class="s1-sample-top"><b>' + esc(s.label) + '</b><span class="pill err">失败</span></div>' +
          '<div class="s1-sample-out">' + esc(res ? res.error : '无结果') + '</div></div>';
      }
      const out = NLGG.systems.assign.toOutput(res);
      return '<div class="s1-sample">' +
        '<div class="s1-sample-top"><b>' + esc(s.label) + '</b>' +
          (s.pass ? '<span class="pill ok">符合预期</span>' : '<span class="pill err">不符预期</span>') +
        '</div>' +
        '<div class="s1-sample-desc">' + esc(s.desc) + '</div>' +
        '<div class="s1-sample-out">' +
          'seed <code>' + esc(s.input.seed) + '</code> → ' +
          '<code>' + esc(out.dorm) + '</code>（' + res.dormNo + '#）· ' +
          esc(res.campusName) + ' · spawnNode <code>' + esc(out.spawnNode) + '</code> · ' +
          esc(s.expect.note) +
        '</div>' +
      '</div>';
    }).join('');
  }

  /** 点击样例按钮：把表单填成样例输入，再跑一次分配 */
  function applySample(sample) {
    const input = sample.input;

    $('#sel-college').value = input.collegeId;
    state.collegeId = input.collegeId;
    refreshCollegeUI();

    // 选中样例指定的专业（refreshMajors 默认选了该学院第一个专业）
    $('#sel-major').value = input.majorId;
    state.majorId = input.majorId;
    renderMajorInfo();

    state.mode = 'primary';
    $('#sel-poolmode').value = 'primary';
    state.seed = String(input.seed);
    $('#inp-seed').value = state.seed;
    state.fixedDormId = '';
    setGender(input.gender);

    doAssign();
  }

  // —————————————————— 静态区块：校区映射 / 冲突 / 说明 ——————————————————

  function renderCampusMap() {
    const box = $('#campus-map');
    const rows = NLGG.systems.assign.getCampusMap();
    box.innerHTML = rows.map(function (r) {
      const rooms = r.dorms.map(function (d) {
        return '<span class="s1-room ' + (d.gender === '男' ? 'male' : 'female') + '" title="' +
          esc(d.name + ' · ' + d.gender + '生楼') + '">' + d.no + '#<i>' + d.gender + '</i></span>';
      }).join('');
      return '<div class="s1-campus-block">' +
        '<div class="s1-campus-head">' +
          '<i style="background:' + r.color + '"></i><b>' + esc(r.name) + '</b>' +
          '<span>' + esc(r.range) + ' · ' + r.count + ' 栋（男 ' +
            r.dorms.filter(function (d) { return d.gender === '男'; }).length + ' / 女 ' +
            r.dorms.filter(function (d) { return d.gender === '女'; }).length + '）</span>' +
        '</div>' +
        '<div class="s1-rooms">' + rooms + '</div>' +
      '</div>';
    }).join('');
  }

  function renderConflicts() {
    const box = $('#conflict-list');
    const list = NLGG.systems.assign.getConflicts();
    if (!list.length) {
      box.innerHTML = '<div class="s1-conflict-empty">两表在楼号池上没有差异。</div>';
      return;
    }
    box.innerHTML = list.map(function (c) {
      const p = c.primary.map(function (x) { return x.label; }).join(' ');
      const cp = c.compat.map(function (x) { return x.label; }).join(' ');
      return '<div class="s1-conflict">' +
        '<div class="s1-conflict-head"><b>' + esc(c.collegeShort) + ' · ' + c.gender + '生</b>' +
          '<span>' + esc(c.primaryCampusName) + '</span></div>' +
        '<div class="s1-conflict-body">' +
          '<span class="s1-chip primary">主池 ' + esc(p) + '</span>' +
          '<span class="s1-arrow">→</span>' +
          '<span class="s1-chip compat">兼容 ' + esc(cp) + '</span>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function renderNotes() {
    const box = $('#data-notes');
    const notes = [].concat(
      NLGG.data.colleges.sourceNotes || [],
      NLGG.data.dorms.sourceNotes || []
    );
    box.innerHTML = notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('');
  }

  // —————————————————— 自检 / 复制 / 构建信息 ——————————————————

  function runSelfCheck(silent) {
    const r = NLGG.dev.validator.run();
    const s = r.summary;
    if (!r.ok) console.warn('[validator] 错误', r.errors);
    if (!silent) {
      toast(
        r.ok
          ? '自检通过：' + s.undergraduate + ' 个本科专业 / ' + (s.majors - s.undergraduate) + ' 个旧版专业 / ' + s.dorms + ' 栋，' + r.warnings.length + ' 条提示'
          : '自检发现 ' + r.errors.length + ' 个错误，详见控制台',
        r.ok ? 'ok' : 'err'
      );
    }
    return r;
  }

  function copyJson() {
    const text = state.lastOutputJson;
    if (!text) { toast('还没有可复制的 JSON', 'err'); return; }

    function fallback() {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? '已复制 JSON' : '复制失败，请手动选中复制', ok ? 'ok' : 'err');
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () { toast('已复制 JSON', 'ok'); },
        fallback
      );
    } else {
      fallback();
    }
  }

  function renderBuildInfo() {
    const r = runSelfCheck(true);
    const s = r.summary;
    const el = $('#build-info');
    if (el) {
      el.textContent = 'v' + NLGG.meta.version + ' · ' + NLGG.meta.phase +
        ' · 自检 ' + r.errors.length + ' 错误 / ' + r.warnings.length + ' 提示' +
        ' · ' + s.undergraduate + ' 个本科专业 / ' + (s.majors - s.undergraduate) + ' 个旧版专业 / ' + s.dorms + ' 栋 / ' +
        (s.dormCompatPairs || 0) + ' 组兼容池';
    }
  }

  // —————————————————— 事件绑定 ——————————————————

  function describeChallenge(){
    const q=NLGG.data.challenges.find(v=>v.id===$('#sel-challenge').value);
    $('#challenge-preview').innerHTML=q?
      '<b>挑战徽章 · '+esc(q.badge)+'</b><p>'+esc(q.rule)+'</p>失败后仍可继续游戏。':
      '<b>标准模式</b><p>自由体验四年校园生活。相同种子和报到设置可复现开局，校园跑可任选操场。</p>';
  }

  function bindEvents() {
    const invalidate=()=>{
      if(!state.lastResult)return;
      state.lastResult=null;
      $('#result-body').hidden=true;
      $('#result-empty').hidden=false;
      $('#result-mode').textContent='请重新分配';
      NLGG.systems.map.setPlayerNode(null);
    };
    $('#show-legacy').addEventListener('change', () => {
      const previous = state.majorId;
      buildCollegeSelect();
      const college = $('#sel-college');
      if (optionsFor(state.collegeId).length) college.value = state.collegeId;
      if (college.value === state.collegeId && optionsFor(college.value).some(m => m.id === previous)) {
        renderCollegeInfo();
        refreshMajors();
        $('#sel-major').value = state.majorId = previous;
        renderMajorInfo();
      } else {
        invalidate();
        state.collegeId = college.value;
        refreshCollegeUI();
      }
    });
    $('#sel-challenge').onchange=()=>{
      describeChallenge();
      if(state.lastResult)renderResult(state.lastResult);
    };
    for(const id of ['sel-college','sel-major','sel-poolmode','sel-fixed']){
      $('#'+id).addEventListener('change',invalidate);
    }
    $('#sel-college').addEventListener('change', function (e) {
      state.collegeId = e.target.value;
      refreshCollegeUI();
    });

    $('#sel-major').addEventListener('change', function (e) {
      state.majorId = e.target.value;
      renderMajorInfo();
    });

    document.querySelectorAll('.s1-gender-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if(state.gender!==btn.getAttribute('data-gender'))invalidate();
        setGender(btn.getAttribute('data-gender'));
      });
    });

    $('#sel-poolmode').addEventListener('change', function (e) {
      state.mode = e.target.value === 'union' ? 'union' : 'primary';
      refreshPoolBox();
      refreshFixedOptions();
    });

    $('#sel-fixed').addEventListener('change', function (e) {
      state.fixedDormId = e.target.value;
    });

    $('#inp-seed').addEventListener('input', function (e) {
      invalidate();
      state.seed = e.target.value;
    });

    $('#inp-seed').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') doAssign();
    });

    $('#btn-random-seed').addEventListener('click', function () {
      const s = NLGG.util.newSeed();
      $('#inp-seed').value = s;
      state.seed = s;
      if(state.lastResult)doAssign();
    });

    $('#btn-assign').addEventListener('click', doAssign);
    $('#btn-selfcheck').addEventListener('click', function () { runSelfCheck(false); });

    let resizeTimer = null;
    global.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { NLGG.systems.map.resize(); }, 80);
    });
  }

  function autoDemo() {
    const m = String(global.location.hash || '').match(/demo=([a-z_]+)/);
    if (!m) return;
    const sample = NLGG.systems.assign.samples().find(function (s) { return s.key === m[1]; });
    if (sample) applySample(sample);
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
