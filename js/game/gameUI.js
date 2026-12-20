/**
 * 阶段3 界面：全阶段时间与活动（game/gameUI.js）
 * ------------------------------------------------------------------
 * 只负责「把引擎状态画出来 + 把点击交给引擎」：
 *   - 顶部时间条：学期 / 代表周 / 星期 / 时段 / 钟点 / 进度 / 学年节点
 *   - 左栏：档案 + 6 个基础属性条 + 6 个四年进度条
 *   - 中间：校园地图（点击移动，只花分钟不占时段）+ 最近动态
 *   - 右栏：当前地点的活动列表（可执行 / 不可执行原因）、最近周结/学期结算摘要、跳过本时段
 *   - 学期结束弹窗 / 毕业结局面板
 *   - 阶段5：HUD 校区与去向标签、结算面板、localStorage 存档/读档、重开、自动存档
 *
 * 地址栏调试：
 *   index.html                                         默认档案（计软男 seed 2026）
 *   index.html?college=cs&major=m_cs&gender=男&seed=2026  来自 assign.html 的「进入校园」
 *   index.html#demo=comm_male                          使用阶段1 测试样例（传媒男 → 22# 东校区）
 *   index.html#demo=cs_male&to=se_teach3&act=act_class&instant=1   打开后自动移动并上一节课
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

  const SLOT_LABELS = { morning: '上午', afternoon: '下午', evening: '晚上', weekend: '周末' };

  let planner;
  let current = null;
  let sourceLabel = '默认档案';
  let busy = false;
  let toastTimer = null;
  let modalLocked = false;   // 事件未选择时锁住弹窗，防止误关后卡死
  let suppressAutoSave = false;   // 地址栏 #demo 演示模式不写自动存档，避免覆盖真实进度

  function toast(msg, type) {
    NLGG.audioUI?.feedback(type);
    const el = document.getElementById('toast');
    if (!el) return;
    el.className = 'toast ' + (type || '');
    el.textContent = NLGG.util.displayText(msg);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  function prefersReducedMotion() {
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function hashParam(name) {
    const h = String(global.location.hash || '');
    const m = h.match(new RegExp('[#&]' + name + '=([^&]+)'));
    return m ? decodeURIComponent(m[1]) : '';
  }

  // —————————————————— 启动 ——————————————————

  function init() {
    NLGG.systems.assign.init();
    NLGG.systems.dorm.init(NLGG.data.dorms);
    NLGG.systems.map.init($('#map'), NLGG.data.mapData);
    NLGG.systems.move.init();
    NLGG.systems.settlement.init(NLGG.data.timeline, NLGG.data.colleges);
    NLGG.systems.activity.init(NLGG.data.activities);
    NLGG.systems.npc.init(NLGG.data.npcs);
    NLGG.systems.event.init(NLGG.data.events);
    if (NLGG.systems.save) NLGG.systems.save.init({ prefix: 'nlgg_v2_slot_', version: 2 });

    buildGotoSelect();
    bindMapEvents();
    bindDomEvents();
    planner = NLGG.game.createWeekPlan({
      state:()=>current, blocked:()=>busy || !$('#s3-modal').hidden,
      render:renderAll, actions:renderActs, arrived:showArrivedBar, report:handleReports,
      format:fmtDeltas, log:renderLog, save:autosave, toast
    });
    NLGG.game.mobilityUI.bind(moveTo, () => busy, toast, previewHover);

    const initial = resolveInitialPlayer();
    if (!initial || !initial.state) {
      toast('初始化玩家档案失败，请打开控制台查看错误', 'err');
      return;
    }
    current = NLGG.game.state.set(initial.state);
    sourceLabel = initial.source;
    const st = NLGG.game.engine.init(current);
    if (!st) { toast('游戏引擎初始化失败', 'err'); return; }
    // 页面由玩家做选择：事件挂起后弹窗，选完才继续
    NLGG.game.engine.setAutoEvents(false);

    NLGG.systems.map.clearRoute();
    NLGG.systems.map.setPlayerNode(current.nodeId);
    NLGG.systems.map.setHighlight([current.nodeId]);

    renderAll();
    showDefaultBar();
    // 阶段8：游戏内手机（顶栏按钮 + 右下角悬浮按钮 + 右侧抽屉）
    if (NLGG.game.phoneUI) NLGG.game.phoneUI.init();

    // 阶段5：演示模式（#demo）不写自动存档；自动读档 / 挂起事件 / 已毕业的恢复提示
    suppressAutoSave = !!hashParam('demo');
    if (initial.resumed) {
      updateSaveHint('自动存档：已读取（' + fmtSavedAt(initial.savedAt) + '）');
      toast('已读取自动存档：' + (current.majorName || '') + ' · ' + current.termLabel, 'ok');
    } else if (initial.fresh) {
      updateSaveHint('自动存档：新档（?fresh=1 跳过读档）· 下次行动后覆盖');
    } else {
      updateSaveHint();
    }
    if (current.ended) {
      setTimeout(showEndingModal, 160);
    } else if (current.pendingEvent) {
      setTimeout(function () {
        const p = NLGG.game.engine.pendingEvent();
        if (p) showEventModal(p);
      }, 160);
    }

    // 地址栏自动演示：先移动，再执行（验收/截图用）
    const to = hashParam('to');
    const act = hashParam('act');
    const instant = /instant=1/.test(global.location.hash);
    if (to) {
      setTimeout(function () { moveTo(to, { instant: instant, thenAct: act || null }); }, 280);
    } else if (act) {
      setTimeout(function () { doAct(act); }, 280);
    }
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
        challengeId: q.get('challenge'),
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

    // 阶段5：没有指定档案时优先恢复「自动存档」；?fresh=1 可跳过自动读档
    const fresh = q.get('fresh') === '1' || hashParam('fresh') === '1';
    if (!fresh && NLGG.systems.save) {
      const auto = NLGG.systems.save.load('auto');
      if (auto.ok && auto.state) {
        return { state: auto.state, source: '自动存档', resumed: true, savedAt: auto.savedAt };
      }
    }

    const def = NLGG.game.state.create({ collegeId: 'cs', majorId: 'm_cs', gender: '男', seed: '2026' });
    if (def.ok) return { state: def.state, source: '默认档案', fresh: fresh };
    return null;
  }

  // —————————————————— 下拉：目的地 ——————————————————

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

  // —————————————————— 渲染总入口 ——————————————————

  function renderAll(audioHint) {
    if (!current) return;
    NLGG.audioUI?.sync(current,audioHint);
    renderTime();
    renderProfile();
    renderCareer();
    renderAttrs();
    renderMapStatus();
    NLGG.game.mobilityUI.render(current);
    renderCourse();
    renderSettle();
    renderNpcs();
    planner.paint();
    renderActs();
    renderLog();
    const goto = $('#sel-goto');
    if (goto) goto.value = current.nodeId;
    if ($('#route-bar').dataset.mode === 'preview') { restoreBar(); restoreRoute(); }
    const back = $('#btn-back-dorm');
    if (back) back.disabled = current.nodeId === current.dorm || current.ended;
    const wait = $('#btn-wait');
    if (wait) wait.disabled = !!current.ended;
  }

  function renderTime() {
    const stt = NLGG.game.engine.status();
    if (!stt) return;
    updateHudChips();
    const fill = $('#s3-bar-fill');
    if (stt.ended) {
      $('#s3-term').textContent = '已毕业';
      $('#s3-slot').textContent = '四年 · 448 个时间槽全部走完';
      $('#s3-clock').textContent = '—';
      $('#s3-term-theme').textContent = '毕业';
      $('#s3-week-theme').textContent = '结局已判定';
      $('#s3-week-tag').hidden = true;
      if (fill) fill.style.width = '100%';
      $('#s3-progress-text').textContent = stt.total + ' / ' + stt.total + ' 槽';
      $('#s3-grade-node').textContent = '大四 · 毕业';
      $('#s3-grade-desc').textContent = '四年结束，结局见弹窗；也可以点「手机 → 系统 → 新生报到」再来一次。';
      return;
    }
    $('#s3-term').textContent = stt.termLabel;
    $('#s3-slot').textContent = stt.isWeekend
      ? ('第' + stt.weekIndex + '周 · 周末')
      : ('第' + stt.weekIndex + '周 · ' + stt.dayLabel + ' · ' + stt.slotName);
    $('#s3-clock').textContent = stt.clock ? stt.clock.hhmm : '';
    $('#s3-term-theme').textContent = stt.termTheme || '';
    $('#s3-week-theme').textContent = stt.weekTheme || '';
    const tag = $('#s3-week-tag');
    tag.textContent = stt.weekTag || '';
    tag.hidden = !stt.weekTag;
    if (fill) fill.style.width = Math.round(stt.progress * 100) + '%';
    $('#s3-progress-text').textContent = stt.position + ' / ' + stt.total + ' 槽';
    const gn = stt.gradeNode;
    $('#s3-grade-node').textContent = '大' + '一二三四'[stt.grade - 1] + ' · ' + (gn ? gn.title : '');
    $('#s3-grade-desc').textContent = gn ? gn.desc : '';
  }

  function renderProfile() {
    const p = current;
    $('#player-source').textContent = sourceLabel;
    const avatar = $('#player-avatar');
    NLGG.portraits.player(avatar, p.gender);
    avatar.className = 's2-avatar ' + (p.gender === '女' ? 'is-female' : 'is-male');
    $('#player-major').textContent = p.majorName || p.major;
    const challenge=NLGG.systems.challenge.description(p);
    $('#player-college').textContent = (p.collegeName || p.college) + ' · ' + p.gender + '生 · '+(challenge?'挑战模式':'标准模式');
    $('#game-seed').value=p.seed;
    const box=$('#challenge-status');
    box.hidden=!challenge;
    if(challenge){
      box.dataset.status=challenge.status;
      const phase={active:'进行中',failed:'挑战失败',passed:'挑战成功'}[challenge.status];
      box.innerHTML='<b>'+esc(challenge.name)+' · '+phase+'</b><p>'+esc(challenge.progress)+'</p>'+
        (challenge.reason?'<p>'+esc(challenge.reason)+(p.ended?'。':'，可继续游戏。')+'</p>':'')+
        '<details><summary>规则与徽章</summary>'+esc(challenge.rule)+'<p>徽章 · '+esc(challenge.badge)+'</p></details>';
    }
    $('#player-dorm').textContent = p.dormName || (p.dormNo + '#学生公寓');
    $('#player-dorm-campus').textContent = p.campusName;
    $('#player-node').textContent = NLGG.game.state.nodeName();
    $('#player-campus').textContent = NLGG.game.state.currentCampusName();
    const planEl = $('#player-plan');
    if (planEl) {
      const pMeta = planOf(p.plan);
      planEl.textContent = pMeta ? pMeta.label : '未分流';
      planEl.title = pMeta ? pMeta.desc : '大三上「毕业去向分流」后确定';
    }
    $('#player-actions').textContent = (p.actionsDone || 0) + ' 个行动 · ' + (p.weeksFinished || 0) + '/28 周';
  }

  function barWidth(v, max) {
    return Math.max(0, Math.min(100, (v / max) * 100)) + '%';
  }

  function renderAttrs() {
    const a = current.attrs;
    const rows = [
      { key: 'gpa', label: '绩点', max: 4, cls: 'is-gpa', text: Number(a.gpa).toFixed(2) },
      { key: 'energy', label: '精力', max: 100, cls: 'is-energy', text: Math.round(a.energy), low: a.energy < 25 },
      { key: 'mood', label: '心情', max: 100, cls: 'is-mood', text: Math.round(a.mood), low: a.mood < 25 },
      { key: 'money', label: '金钱', max: 5000, cls: 'is-money', text: '¥' + Math.round(a.money) },
      { key: 'social', label: '社交', max: 100, cls: 'is-social', text: Math.round(a.social) },
      { key: 'fitness', label: '体质', max: 100, cls: 'is-health', text: Math.round(a.fitness) }
    ];
    $('#s3-attrs-main').innerHTML = rows.map(function (r) {
      return '<div class="s3-attr ' + r.cls + (r.low ? ' is-low' : '') + '">' +
        '<span class="s3-attr-label">' + r.label + '</span>' +
        '<div class="s3-attr-bar"><i style="width:' + barWidth(a[r.key], r.max) + '"></i></div>' +
        '<span class="s3-attr-val">' + r.text + '</span>' +
      '</div>';
    }).join('');

    // 阶段5：7 项四年进度（新增创业），当前去向对应的那一项高亮
    const curPlan = planOf(current.plan);
    const ext = [
      ['cert', '证书'], ['internship', '实习'], ['kaoyan', '考研'],
      ['job', '就业'], ['civil', '考公'], ['startup', '创业'], ['teacher','教资'], ['thesis', '毕设']
    ];
    $('#s3-attrs-ext').innerHTML = ext.map(function (e) {
      const v = a[e[0]] || 0;
      const isPlan = !!(curPlan && curPlan.progress === e[0]);
      return '<div class="s3-ext-item' + (isPlan ? ' is-plan' : '') + '" title="' +
        (isPlan ? ('当前毕业去向：' + esc(curPlan.label)) : esc(e[1] + '进度')) + '">' +
        '<div class="s3-ext-top"><span>' + e[1] + '</span><b>' + Math.round(v) + '</b></div>' +
        '<div class="s3-ext-bar"><i style="width:' + barWidth(v, 100) + '"></i></div>' +
      '</div>';
    }).join('');
  }

  // —————————————————— 阶段5：去向 / 存档辅助 ——————————————————

  /** 去向配置：id → { id, label, flag, color, progress, desc } */
  function planOf(id) {
    if (!id) return null;
    const plans = (NLGG.data.timeline && NLGG.data.timeline.plans) || [];
    for (let i = 0; i < plans.length; i++) {
      if (plans[i].id === id) return plans[i];
    }
    return null;
  }

  /** 事件标记使用配置里的中文名称。 */
  function flagLabel(flag) {
    const plans = (NLGG.data.timeline && NLGG.data.timeline.plans) || [];
    for (let i = 0; i < plans.length; i++) {
      if (plans[i].flag === flag) return '去向 · ' + plans[i].label;
    }
    return NLGG.data.events.flagNames?.[flag] || String(flag == null ? '' : flag);
  }

  /** ISO 时间 → 「7月5日 14:20」 */
  function fmtSavedAt(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }

  /** 档案卡下方的自动存档提示；传 text 可覆盖本次文案 */
  function updateSaveHint(text) {
    const el = $('#save-hint');
    if (!el) return;
    if (text) { el.textContent = text; return; }
    const sv = NLGG.systems.save;
    if (suppressAutoSave) {
      el.textContent = '自动存档：演示模式（#demo）不写入，避免覆盖真实进度';
      return;
    }
    if (sv && !sv.available()) {
      el.textContent = '自动存档：浏览器禁用了 localStorage，仅本次会话有效';
      return;
    }
    const auto = sv ? sv.list().find(function (x) { return x.slotId === 'auto'; }) : null;
    el.textContent = auto
      ? ('自动存档：' + fmtSavedAt(auto.savedAt) + ' · 每次行动后自动写入')
      : '自动存档：尚未触发（每次行动后自动写入）';
  }

  /** 时间条里的校区 / 去向两个 HUD 标签 */
  function updateHudChips() {
    const campusEl = $('#s3-campus');
    if (campusEl) campusEl.textContent = NLGG.game.state.currentCampusName();
    const planEl = $('#s3-plan');
    if (!planEl) return;
    const pm = planOf(current.plan);
    if (current.ended) {
      planEl.textContent = '已毕业' + (pm ? ' · ' + pm.label : '');
      planEl.setAttribute('data-plan', pm ? pm.id : 'undecided');
      planEl.title = '结局：' + (current.ending ? current.ending.name : '—');
      return;
    }
    if (pm) {
      planEl.textContent = '去向 · ' + pm.label;
      planEl.setAttribute('data-plan', pm.id);
      planEl.title = pm.desc;
    } else {
      planEl.textContent = '去向 · 未分流';
      planEl.setAttribute('data-plan', '');
      planEl.title = '大三上「毕业去向分流」后确定';
    }
  }

  /** 自动存档：每次行动后写 auto 槽（#demo 演示模式不写） */
  function autosave() {
    if (suppressAutoSave || !current) return null;
    if (!NLGG.game.engine.isReady()) return null;
    const r = NLGG.game.engine.save('auto');
    if (r && r.ok) {
      updateSaveHint();
      // 从报到页进入时，首次成功写盘后移除一次性建档参数，避免刷新覆盖刚才的进度。
      if (r.persisted && global.location.search) {
        const url = new URL(global.location.href);
        if (url.searchParams.has('college') || url.searchParams.has('fresh')) {
          ['college','major','gender','seed','mode','fixed','fresh','challenge'].forEach(k => url.searchParams.delete(k));
          try { global.history.replaceState(null, '', url.href); } catch (_) { /* 受限的 file 协议 */ }
        }
      }
    }
    return r;
  }

  function renderMapStatus() {
    const el = $('#map-status');
    if (!el || !current) return;
    const last = current.lastMove
      ? '上一段：' + current.lastMove.fromName + ' → ' + current.lastMove.toName + '（' + current.lastMove.cost + ' 分钟）'
      : '';
    el.innerHTML =
      '<b>' + esc(NLGG.game.state.nodeName()) + '</b> · 本时段已用 ' + (current.slotMinutes || 0) + ' 分钟';
    el.title = last || '点击建筑前往';
  }

  function fmtDeltas(deltas) {
    return Object.keys(deltas || {}).filter(function (k) { return deltas[k]; }).map(function (k) {
      if(k==='favor')return '好感 '+(deltas[k]>0?'+':'')+deltas[k];
      return NLGG.systems.settlement.describe(k, deltas[k]);
    }).join(' · ');
  }

  function renderSettle() {
    const box = $('#s3-settle');
    if (!box) return;
    const rep = (current.recentReports || []).find(function (r) {
      return r.type === 'week' || r.type === 'term' || r.type === 'final';
    });
    if (!rep) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    const deltas = fmtDeltas(rep.deltas);
    box.innerHTML =
      '<details><summary class="s3-settle-head"><span>最近结算 · ' + esc(rep.title) + '</span><span>' +
        (rep.type === 'week' ? '周结' : (rep.type === 'term' ? '学期' : '毕业')) + '</span></summary>' +
      '<ul>' + (rep.lines || []).slice(0, 4).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' +
      (deltas ? '<div class="s3-settle-deltas">' + esc(deltas) + '</div>' : '') + '</details>';
  }

  // —————————————————— 活动面板 ——————————————————

  function costText(act) {
    const c = act.cost || {};
    const bits = [((c.time || 1) > 1) ? ('占 ' + c.time + ' 个连续时段') : '占 1 个时段'];
    if (c.energy) bits.push('精力 -' + c.energy);
    if (c.money) bits.push('¥' + c.money);
    return bits.join(' · ');
  }

  function effectsText(act) {
    return Object.keys(act.effects || {}).map(function (k) {
      const v = act.effects[k];
      if (!v) return '';
      const label = (NLGG.ATTR_LABELS && NLGG.ATTR_LABELS[k]) || k;
      const num = k === 'gpa' ? (Math.round(v * 1000) / 1000) : v;
      return label + ' ' + (num > 0 ? '+' : '') + num;
    }).filter(Boolean).join(' · ');
  }

  function slotsText(slots) {
    return (slots || []).map(function (s) { return SLOT_LABELS[s] || s; }).join(' / ');
  }

  function renderActs() {
    const node = NLGG.systems.map.getNode(current.nodeId);
    const box = $('#s3-acts');
    if (!node || !box) return;

    const campusMeta = node.campus ? NLGG.data.dorms.campuses[node.campus] : null;
    const typeMeta = NLGG.data.mapData.nodeTypes[node.type] || { label: '地点' };
    $('#s3-node-tag').textContent = (campusMeta ? campusMeta.name : '校区通道');
    $('#s3-node-tag').style.color = campusMeta ? campusMeta.color : '#64748b';
    $('#s3-node-name').textContent = node.name;
    $('#s3-node-sub').textContent = typeMeta.label + ' · 开放 ' + slotsText(node.open);

    if (current.ended) {
      box.innerHTML = '<div class="s3-act-empty">' +
        '<b>四年已经结束。</b><br>结局：' + esc(current.ending ? current.ending.name : '—') +
        '。可以点下方地图回顾校园，或到「新生报到」重新开始。</div>';
      return;
    }

    const pending = NLGG.game.engine.pendingEvent();
    if (pending) {
      const pev = NLGG.systems.event.get(pending.eventId);
      box.innerHTML = '<div class="s4-pending">' +
        '<b>有待处理的事件：' + esc(pev ? pev.title : pending.eventId) + '</b>' +
        '先做出选择，才能继续行动。<br>' +
        '<button class="btn" type="button" data-reopen-event>去选择</button></div>';
      return;
    }

    const member=NLGG.systems.life.summary(current).member;
    const opts = NLGG.game.engine.optionsAt().filter(o=>{
      const id=o.activity.id;
      if(id==='act_life_plant')return !current.life.dorm.plant;
      if(id==='act_life_join'||id==='act_life_found')return !member && current.life.club.role!=='left';
      if(id==='act_life_plan'||id==='act_life_sponsor')return member;
      return true;
    });
    const {visible,more} = planner.recommend(opts);
    if (!opts.length && !visible.length) {
      const notMyDorm = node.type === 'dorm' && node.id !== current.dorm;
      box.innerHTML = '<div class="s3-act-empty">' + (notMyDorm
        ? '这不是你的宿舍（你的宿舍是 ' + esc(NLGG.game.state.dormLabel()) + '）。宿舍类活动只在自己宿舍可做，回宿舍后再看。'
        : '这里暂时没有配置活动。点地图换个地方，或「跳过本时段」。') + '</div>';
      return;
    }

    box.scrollTop = 0;
    const cats = NLGG.systems.activity.categories();
    // 仅排列视图副本，保留同类活动的配置顺序。
    more.sort((a,b)=>Number(b.ok)-Number(a.ok));
    const row = function (o) {
      const act = o.activity;
      const cat = cats[act.category] || { name: act.category, color: '#64748b' };
      const trip = o.trip;
      const travel = trip ? NLGG.systems.map.getNode(o.target).name+' · '+trip.cost+' 分钟'+(trip.fare?' · ¥'+trip.fare:'') : '';
      const reason = o.reasons.join('；');
      const ok = o.ok;
      return '<div class="s2-act s3-act ' + (ok ? 'is-ok' : 'is-no') + '">' +
        '<div class="s2-act-icon" style="background:' + cat.color + '18;color:' + cat.color + '">' + esc(act.icon) + '</div>' +
        '<div class="s2-act-main">' +
          '<details class="action-info"><summary class="s2-act-top">' +
            '<b>' + esc(act.name + (ok && act.id === 'act_class' ? ' · ' + (NLGG.game.engine.context().scheduledClass?.name || act.name) : '')) + '</b>' +
            '<span class="tag">' + esc(cat.name) + '</span>' +
            (ok
              ? '<span class="pill ok">' + (act.cost.money ? '¥'+act.cost.money : act.cost.time>1 ? act.cost.time+' 格' : '可执行') + '</span>'
              : '<span class="pill warn" title="' + esc(reason) + '">' + esc(o.reasons[0] || '不可执行') + '</span>') +
          '</summary>' +
          '<div class="s2-act-desc">' + esc(act.desc) + (reason?' · '+esc(reason):'') + '</div>' +
          '<div class="s2-act-meta">' + esc(costText(act)) + ' · ' + esc(effectsText(act)) + ' · 仅 ' + esc(slotsText(act.slots)) + '</div></details>' +
          (trip ? '<small class="plan-route">'+esc(travel)+'</small>' : '') +
        '</div>' +
        '<button class="btn s2-act-btn ' + (ok ? 'is-go' : '') + '" type="button" data-act="' + act.id + '" ' +
          (trip ? 'data-travel="'+esc(o.target)+'" ' : '') +
          (ok ? '' : 'disabled') + ' title="' + esc(ok ? (travel+' 执行「' + act.name + '」') : reason) + '">' +
          (trip ? (act.id==='act_class'?'去上课':'去执行') : ok ? '执行' : '不可做') + '</button>' +
      '</div>';
    };
    const otherDorm = node.type === 'dorm' && node.id !== current.dorm;
    const hasClass = NLGG.game.engine.context().scheduledClass;
    box.innerHTML = (otherDorm ? '<small>你的宿舍是 '+esc(NLGG.game.state.dormLabel())+'，可前往其他地点。</small>' : '') +
      (hasClass ? '<small class="plan-warning">本时段有课，做其他活动会缺课</small>' : '') +
      visible.map(row).join('') +
      (more.length ? '<details class="plan-more"><summary>更多 · '+more.length+' 项</summary>'+more.map(row).join('')+'</details>' : '');
  }

  // —————————————————— 人物面板 / 事件弹窗 ——————————————————

  function taskRow(id,full=false){
    const q=NLGG.systems.economy?.status(current,id);
    if(!q)return '';
    const {step,done,line,total}=q;
    const age=step&&step.grade>current.grade?'大'+['','一','二','三','四'][step.grade]+'开放 · ':'';
    const wait=done.at(-1)?.position===current.timeIndex?'下个时段起 · ':'';
    const detail=step?age+wait+'好感 ≥ '+step.favor+' · '+q.task:'全部完成，毕业时查看寄语';
    const expected=full&&step?'<small>奖励　'+esc(fmtDeltas(step.reward))+'</small>':'';
    const history=full?done.map(d=>'<small>✓ '+esc(d.title)+'　'+esc(fmtDeltas(d.reward))+'</small>').join(''):'';
    return '<div class="bond-task"><b>'+done.length+'/'+total+'　'+esc(step?.title||'同行纪念')+'</b>'+
      '<span>'+esc(detail)+'</span>'+expected+(full?'<small>'+esc(line.where)+'</small>'+history:'')+'</div>';
  }

  function renderNpcs() {
    const box = $('#s3-npcs');
    const cnt = $('#s3-npc-count');
    if (!box) return;
    if (current.ended) {
      if (cnt) cnt.textContent = '—';
      box.innerHTML = '<div class="s4-npc-empty">四年已经结束。点右上角「人物志」看看大家最后的好感度。</div>';
      return;
    }
    const list = NLGG.game.engine.presentNpcs();
    if (cnt) cnt.textContent = list.length ? (list.length + ' 人') : '无人';
    if (!list.length) {
      box.innerHTML = '<div class="s4-npc-empty">这里暂时没有熟人。去图书馆找林知夏、活动中心找苏晴、食堂或校门口找罗老板，回宿舍还能碰到许嘉、陈晨和方杰。</div>';
      return;
    }
    const talkGain = (NLGG.data.npcs.interaction && NLGG.data.npcs.interaction.talkFavor) || 2;
    box.innerHTML = list.map(function (it) {
      const npc = it.npc;
      const max = (npc.favor && npc.favor.max) || 100;
      const pct = Math.max(0, Math.min(100, (it.favor / max) * 100));
      return '<div class="s4-npc tier-' + it.tier + '">' +
        NLGG.portraits.npc(npc) +
        '<div class="s4-npc-main">' +
          '<div class="s4-npc-top"><b>' + esc(npc.name) + '</b>' +
            '<span class="s4-npc-role">' + esc(npc.role) + ' · ' + esc(it.tierName) + '</span>' +
            '<span class="s4-npc-favor tier-' + it.tier + '">好感 ' + Math.round(it.favor) + '</span></div>' +
          '<div class="s4-favor-bar"><i style="width:' + pct + '%"></i></div>' +
          '<div class="s4-npc-line">' + esc(it.line) + '</div>' + taskRow(npc.id) +
        '</div>' +
        '<button class="s4-npc-talk" type="button" data-talk="' + esc(npc.id) + '" ' + (it.canTalk ? '' : 'disabled') +
          ' title="' + esc(it.canTalk ? ('和' + npc.name + '聊两句（好感 +' + talkGain + '）') : it.talkReason) + '">' +
          (it.canTalk ? '聊两句' : '刚聊过') + '</button>' +
      '</div>';
    }).join('');
  }

  function showLife() {
    if (!current || busy) return;
    if (NLGG.game.phoneUI.isOpen()) NLGG.game.phoneUI.close();
    if (current.pendingEvent) return showEventModal(current.pendingEvent);
    $('#toast')?.classList.remove('show');
    const sys=NLGG.systems, x=sys.life.summary(current), c=x.club;
    const mates=NLGG.data.campusLife.mates, here=current.nodeId===current.dorm;
    const people=NLGG.game.engine.presentNpcs();
    const cards=mates.map(id=>{
      const npc=sys.npc.get(id), p=people.find(v=>v.npc.id===id);
      const chat=p && !current.ended?'<button type="button" data-mate="'+id+'" '+(p.canTalk?'':'disabled')+'>'+
        (p.canTalk?'聊两句':'刚聊过')+'</button>':'';
      return '<div class="mate">'+NLGG.portraits.npc(npc)+
        '<div><b>'+esc(npc.name)+' · '+esc(npc.character)+'</b><small>'+esc(npc.routine)+'</small></div>'+
        '<div>好感 '+sys.npc.favorOf(current,id)+chat+'</div></div>';
    }).join('');
    const go=(id,label)=>'<button type="button" data-life-go="'+id+'">'+label+'</button>';
    const group=id=>'<button type="button" data-life-chat="'+id+'">'+(id==='dorm'?'宿舍群':'社团群')+' ↗</button>';
    const plant=x.plant?'窗台有绿植 · 复习心情额外 +1':'在自己宿舍可花 ¥18 摆一盆绿植';
    const clubTitle=x.name+' · '+x.role;
    const clubSite=['nw_club','e_club'].includes(current.nodeId)?current.nodeId:'e_club';
    const ids=!x.member?(c.role==='left'?[]:['act_life_join','act_life_found']):
      [...(c.planned?(c.sponsored?[]:['act_life_sponsor']):['act_life_plan']),'act_club'];
    function action(id,site) {
      if(current.ended)return '';
      const act=sys.life.adjust(sys.activity.get(id),x);
      if(current.nodeId!==site) return '';
      const ev=sys.activity.evaluate(act,NLGG.game.engine.context());
      return '<button type="button" data-life-act="'+id+'" '+(ev.ok?'':'disabled')+'>'+esc(act.name)+
        ' · '+(ev.ok?'精力 −'+act.cost.energy:esc(ev.reasons[0]))+'</button>';
    }
    const sign=!x.fair?'大一上第 3 周招新，可加入或创办社团。':
      !x.member?(c.role==='left'?'你已退出社团，曾经的活动仍计入毕业成就。':'还可前往活动中心补报或创办。'):
      c.sponsored?'展板赞助已到位，下一步举办影展。':c.planned?'影展待举办，可先拉一次物料赞助。':
      '每周可策划一场影展。活跃度达到 40，参加活动的社交和心情基础收益各增加 1。';
    const report=Object.keys(current.firedEvents).map(id=>sys.event.get(id)).filter(e=>e?.phone?.group==='dorm')
      .map(e=>esc(e.title)).join('、');
    const html='<div class="life-sheet"><div class="life-head"><h2>宿舍与社团</h2><button type="button" data-close>关闭</button></div>'+
      '<div class="life-head"><b>'+current.dormNo+'# 学生公寓 · '+x.atmosphere+' '+x.score+'/100</b>'+group('dorm')+'</div>'+
      cards+'<p>好感达到 40 后，帮这位室友可额外获得 2 点心情。氛围达到 40，宿舍复习和开黑也会多 1 点心情。'+plant+'。</p>'+
      (current.ended?'':here?(x.plant?'':action('act_life_plant',current.dorm)):go(current.dorm,'回宿舍'))+
      (report?'<details><summary>宿舍回忆</summary><p>'+report+'</p></details>':'')+
      '<div class="life-head club-head"><b>'+esc(clubTitle)+'</b>'+group('club')+'</div>'+
      '<div class="life-meter"><span style="width:'+c.activity+'%"></span></div>'+
      '<b>活跃度 '+c.activity+'/100　办展 '+c.hosted+' 场　赞助 '+c.sponsors+' 次</b><p>'+sign+'</p>'+
      (!current.ended&&ids.length&&x.fair?(clubSite===current.nodeId?
        '<div class="life-actions">'+ids.map(id=>action(id,clubSite)).join('')+'</div>':go(clubSite,'前往大学生活动中心')):'')+'</div>';
    showModal(html);
    const el=$('.life-sheet');
    el.querySelectorAll('[data-mate]').forEach(b=>b.onclick=()=>{doTalk(b.dataset.mate);showLife();});
    el.querySelectorAll('[data-life-chat]').forEach(b=>b.onclick=()=>{
      closeModal();NLGG.game.phoneUI.openChat(b.dataset.lifeChat);
    });
    el.querySelectorAll('[data-life-go]').forEach(b=>b.onclick=()=>{
      closeModal();moveTo(b.dataset.lifeGo);
    });
    el.querySelectorAll('[data-life-act]').forEach(b=>b.onclick=()=>{
      closeModal();doAct(b.dataset.lifeAct);
    });
  }

  function doTalk(npcId) {
    if (busy || !current) return;
    const r = NLGG.game.engine.talkTo(npcId);
    if (!r.ok) { toast(r.reason || '现在聊不了', 'err'); return; }
    renderAll('social');
    autosave();
    const fv = r.favor ? ('好感 ' + (r.delta > 0 ? '+' : '') + r.delta + '（' + r.favorBefore + ' → ' + r.favorAfter + '）') : '';
    toast((r.quest?'完成「'+r.quest+'」 · ':'和' + r.npc.name + '聊了两句 · ') + fv +
      (r.tierChanged ? ' · 关系变为「' + NLGG.systems.npc.tierName(r.tier) + '」' : ''), 'ok');
  }

  function choiceMetaText(ch) {
    const bits = [];
    Object.keys(ch.effects || {}).forEach(function (k) {
      const v = ch.effects[k];
      if (!v) return;
      const label = (NLGG.ATTR_LABELS && NLGG.ATTR_LABELS[k]) || k;
      const num = k === 'gpa' ? (Math.round(v * 1000) / 1000) : v;
      bits.push(label + ' ' + (num > 0 ? '+' : '') + num);
    });
    Object.keys(ch.favor || {}).forEach(function (id) {
      const v = ch.favor[id];
      if (!v) return;
      const npc = NLGG.systems.npc.get(id);
      bits.push((npc ? npc.name : id) + ' 好感' + (v > 0 ? '+' : '') + v);
    });
    return bits.join(' · ');
  }

  function showEventModal(pending) {
    if (!pending) return;
    const es = NLGG.systems.event;
    const ev = es.get(pending.eventId,current.college);
    if (!ev) {
      // 极端情况：事件配置不存在，直接清掉挂起状态避免卡死
      current.pendingEvent = null;
      closeModal();
      return;
    }
    const ctx = pending.ctx || {};
    const typeMeta = ev.story ? {name:'专业实践'} : es.types()[ev.type] || { name: ev.type };
    const npc = ev.npc ? NLGG.systems.npc.get(ev.npc) : null;
    const when = (ctx.termLabel || '') +
      (ctx.weekIndex != null ? (' · 第' + ctx.weekIndex + '周') : '') +
      (ctx.slot === 'weekend' ? ' · 周末' : (ctx.slot ? (' · ' + (SLOT_LABELS[ctx.slot] || ctx.slot)) : ''));

    const course=ev.story && NLGG.data.academics.subjects[current.major]?.[2];
    let html = '<div class="s3m-kicker">校园小剧场 · ' + esc(when) + '</div>' +
      '<div class="s3m-title">' + esc(ev.title) + '</div>' +
      '<div class="s4-ev-badges">' +
        '<span class="s4-ev-badge is-' + esc(ev.type) + '">' + esc(typeMeta.name) + '</span>' +
        (npc ? '<span class="s4-ev-badge is-npc">' + esc(npc.name) + ' · ' + esc(npc.role) + '</span>' : '') +
        (pending.forced ? '<span class="s4-ev-badge is-forced">周末补触发</span>' : '') +
      '</div>' +
      '<div class="stage-frame">' +
        (npc ? NLGG.portraits.npc(npc) : '') +
        '<div><b>' + esc(ev.stage?.scene || typeMeta.name) + (course?' · '+esc(course):'') + '</b>' +
        '<p class="s4-ev-desc">' + esc(ev.desc) + '</p></div></div>' +
      (ev.stage?.micro ? '<div class="mini-host"></div>' : '') +
      '<div class="s4-ev-choices">';

    ev.choices.forEach(function (ch, i) {
      if (ev.more && i === ev.more.start) {
        html += '<details class="stage-more"><summary class="s4-choice">' + esc(ev.more.text) + '</summary>';
      } else if (ev.more && i === ev.more.start+2) {
        html += '<details class="stage-extra"><summary class="s4-choice">暂不决定，或备考教资</summary>';
      }
      const reason = es.choiceReason(ch, current, ctx);
      const adjusted=NLGG.systems.life.choice(ev,ch,current);
      const meta = choiceMetaText(NLGG.systems.economy?.choice(current,ev,adjusted)||adjusted);
      html += '<button class="s4-choice" type="button" data-choice="' + i + '" ' + (reason ? 'disabled' : '') + '>' +
        '<span class="s4-choice-text">' + esc(ch.text) + '</span>' +
        (meta ? '<span class="s4-choice-meta">' + esc(meta) + '</span>' : '') +
        (reason ? '<span class="s4-choice-reason">' + esc(reason) + '</span>' : '') +
      '</button>';
    });
    if (ev.more && ev.choices.length>ev.more.start+2) html += '</details>';
    if (ev.more) html += '</details>';
    html += '</div>';
    showModal(html, { locked: true });

    const body = $('#s3-modal-body');
    if (!body) return;
    NLGG.game.micro?.eventGame(body,ev,pending,autosave);
    body.querySelectorAll('[data-choice]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.disabled || btn.closest('.s4-ev-choices').hidden ||
            NLGG.game.engine.pendingEvent() !== pending) return;
        const idx = parseInt(btn.getAttribute('data-choice'), 10);
        const res = NLGG.game.engine.resolveEvent(idx);
        if (!res.ok) { toast(res.reason || '选择失败', 'err'); return; }
        NLGG.audioUI?.choice(ev.id,idx);
        renderAll();
        autosave();
        showEventResult(res, pending);
      });
    });
  }

  function showEventResult(res, pending) {
    const ev = res.event || {};
    const typeMeta = NLGG.systems.event.types()[ev.type] || { name: '事件' };
    const pills = [];
    Object.keys(res.deltas || {}).forEach(function (k) {
      if (!res.deltas[k]) return;
      pills.push('<span class="s4-ev-pill' + (res.deltas[k] < 0 ? ' is-minus' : '') + '">' +
        esc(NLGG.systems.settlement.describe(k, res.deltas[k])) + '</span>');
    });
    (res.favorChanges || []).forEach(function (f) {
      if (!f.delta) return;
      pills.push('<span class="s4-ev-pill is-favor">' + esc(f.name) + ' 好感 ' +
        (f.delta > 0 ? '+' : '') + f.delta + '（' + f.before + ' → ' + f.after + '）</span>');
    });
    (res.flags || []).forEach(function (fl) {
      const flText = flagLabel(fl);
      pills.push('<span class="s4-ev-pill is-flag">' + (flText.indexOf('去向') === 0 ? esc(flText) : '标记 ' + esc(flText)) + '</span>');
    });

    const [outcome,...lines] = (res.result||'').split('\n');
    const html = '<div class="s3m-kicker">事件结果 · ' + esc(typeMeta.name) + '</div>' +
      '<div class="s3m-title">' + esc(ev.title || '结果') + '</div>' +
      '<div class="s4-ev-result">' +
        '<span class="s4-ev-choice-line">你的选择：' + esc(res.choice ? res.choice.text : '') + '</span>' +
        esc(outcome) + lines.map(line=>'<p class="stage-aside">'+esc(line)+'</p>').join('') +
        (res.choice?.hint ? '<p class="stage-hint">伏笔 · '+esc(res.choice.hint)+'</p>' : '') +
        (pills.length ? '<div class="s4-ev-effects">' + pills.join('') + '</div>' : '') +
      '</div>' +
      '<p class="s3m-sub">已记入最近动态和手机通知。'+(ev.stage?.wall?'表白墙上多了一条匿名投稿。':'在「人物志」可查看好感变化。')+'</p>' +
      '<div class="s3m-actions">' +
        ((res.ended || current.ended)
          ? '<button class="btn primary" type="button" data-show-ending>查看毕业结局</button>'
          : '<button class="btn primary" type="button" data-close>继续</button>') +
      '</div>';
    showModal(html);
    const body = $('#s3-modal-body');
    if (!body) return;
    const resume = planner.takeResume(pending);
    // 周末有待选事件时先显示事件。跨学期后仍提供原结算明细入口，包括读档后。
    const term = pending.ctx?.termIndex !== current.termIndex &&
      current.recentReports?.find(r=>r.type==='term' && r.termIndex===pending.ctx?.termIndex);
    if (term && !current.ended) {
      const next = body.querySelector('[data-close]');
      next.textContent = '查看学期结算';
      next.addEventListener('click',()=>showTermModal(term));
    }
    if (resume && !current.ended) {
      const button = document.createElement('button');
      button.className = 'btn primary';
      button.type = 'button';
      button.id = 'plan-resume';
      button.textContent = resume === 'week' ? '继续周计划' : '继续快进';
      button.onclick = ()=>{closeModal();planner.begin(resume);};
      const manual = body.querySelector('[data-close]');
      manual.textContent = '转手动';
      manual.classList.remove('primary');
      manual.after(button);
    }
    const endingBtn = body.querySelector('[data-show-ending]');
    if (endingBtn) endingBtn.addEventListener('click', function () { closeModal(); showEndingModal(); });
  }

  function showNpcRoster() {
    if (!current) return;
    const list = NLGG.game.engine.allNpcs();
    const summary = NLGG.systems.npc.summary(current);
    const html = '<div class="s3m-kicker">人物志 · ' + summary.total + ' 位 · 常驻 ' + summary.permanent + ' 位</div>' +
      '<div class="s3m-title">身边的人</div>' +
      '<p class="s3m-sub">好感分档：陌生（< 40）→ 熟络（40~74）→ 铁杆（≥ 75）。聊天 +2 好感。五位常驻人物各有三段任务，先当面聊天，再按提示行动。完成第二段且好感达到 40 后，相关友好选项额外增加心情。</p>' +
      '<div class="s4-roster">' + list.map(function (it) {
        const npc = it.npc;
        const max = (npc.favor && npc.favor.max) || 100;
        const pct = Math.max(0, Math.min(100, (it.favor / max) * 100));
        const tags = (npc.tags || []).slice(0, 2).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('');
        return '<div class="s4-roster-item tier-' + it.tier + '">' +
          NLGG.portraits.npc(npc) +
          '<div class="s4-roster-main">' +
            '<div class="s4-roster-top"><b>' + esc(npc.name) + '</b>' +
              '<span class="role">' + esc(npc.role) + (npc.permanent ? ' · 常驻' : ' · 阶段人物') + '</span>' + tags + '</div>' +
            '<div class="s4-roster-intro">' + esc(npc.intro) + '</div>' + taskRow(npc.id,true) +
            '<div class="s4-favor-bar"><i style="width:' + pct + '%"></i></div>' +
          '</div>' +
          '<div class="s4-roster-right"><b>' + Math.round(it.favor) + ' / ' + max + '</b>' + esc(it.tierName) +
            (it.present ? '<div class="present">在此地</div>' : '') + '</div>' +
        '</div>';
      }).join('') + '</div>' +
      '<div class="s3m-actions"><button class="btn primary" type="button" data-close>知道了</button></div>';
    showModal(html);
    const body = $('#s3-modal-body');
    if (!body) return;
    const b = body.querySelector('[data-close]');
    if (b) b.addEventListener('click', closeModal);
  }

  function renderLog() {
    const box = $('#s3-log');
    if (!box) return;
    const list = current.log || [];
    const cnt = $('#s3-log-count');
    if (cnt) cnt.textContent = list.length + ' 条';
    if (!list.length) {
      box.innerHTML = '<div class="s3-log-empty">选择一项活动，开始你的一天。</div>';
      return;
    }
    box.innerHTML = list.slice(0, 40).map(function (it) {
      return '<div class="s3-log-item is-' + it.kind + (it.late ? ' is-late' : '') + '">' +
        '<span>' + esc(it.text) + '</span></div>';
    }).join('');
  }

  // —————————————————— 执行 / 跳过 / 弹窗 ——————————————————

  function handleReports(res) {
    if (res && res.pendingEvent) { showEventModal(res.pendingEvent); return; }
    if ((res && res.ended) || current.ended) { showEndingModal(); return; }
    const termRep = (res.reports || []).find(function (r) { return r.type === 'term'; });
    if (termRep) showTermModal(termRep);
  }

  function renderCourse() {
    const bar = $('#course-strip');
    const en = NLGG.game.engine;
    const a = current.academics;
    bar.hidden = !a || !!current.ended;
    if (bar.hidden) return;
    const c = en.context().scheduledClass;
    const here = c && c.nodeId === current.nodeId;
    const quote = c && !here && NLGG.systems.move.preview(current,c.nodeId);
    const next = a.grid.flat().find(cell => cell && cell.dayIndex*3 + (cell.slot === 'morning' ? 0 : 1) >
      (current.dayIndex == null ? 15 : current.dayIndex*3 + NLGG.data.academics.slots.indexOf(current.slotKey)));
    const info = c || next;
    const stamp = info && info.dayLabel + (info.slot === 'morning' ? ' 08:00' : ' 14:00');
    const subtitle = c ? c.place + ' · ' + (here ? '已在教室' : quote?.ok ? '通勤 ' + quote.cost + ' 分钟' : quote?.error || '路线不可用') :
      next ? '下节课 · ' + stamp + ' · ' + next.name + ' · ' + next.place : '本周课程已结束';
    bar.innerHTML = '<div><strong>' + esc(c ? stamp + ' · ' + c.type + ' · ' + c.name : '本时段无课') +
      '</strong><small>' + esc(subtitle) + '</small></div>' +
      '<button type="button" id="open-schedule">课表</button>' +
      (c ? '<button type="button" id="go-class">' + (here ? '开始上课' : '前往上课') + '</button>' : '');
    $('#open-schedule').onclick = () => { if (!busy) NLGG.game.phoneUI.openSchedule(); };
    if (c) $('#go-class').onclick = goClass;
  }

  function goClass() {
    if (busy || !current || current.ended) return;
    const en = NLGG.game.engine, ctx = en.context(), c = ctx.scheduledClass;
    if (!c) return;
    if (NLGG.game.phoneUI.isOpen()) NLGG.game.phoneUI.close();
    if (current.pendingEvent) return showEventModal(current.pendingEvent);
    const sys = NLGG.systems.activity;
    const trip = current.nodeId === c.nodeId ? null : NLGG.systems.move.preview(current,c.nodeId);
    if (trip && !trip.ok) return toast(trip.error,'err');
    const attrs = {...ctx.attrs,energy:ctx.attrs.energy - (trip?.energy || 0)};
    const check = sys.evaluate(sys.get('act_class'),{...ctx,attrs,nodeId:c.nodeId});
    if (!check.ok) return toast((trip?.energy ? '扣除路上精力后，' : '') + check.reasons[0],'err');
    if (current.nodeId === c.nodeId) return doAct('act_class');
    moveTo(c.nodeId,{thenAct:'act_class',course:c.id});
  }

  function doAct(id, beforeTrip) {
    if (busy || !current) return;
    if (current.ended) { toast('四年已经结束，点「手机 → 系统 → 新生报到」再来一次'); return; }
    const before = beforeTrip || {...current.attrs};
    const res = NLGG.game.engine.act(id);
    if (!res.ok) {
      toast((res.reasons && res.reasons[0]) || '现在不能做这个活动', 'err');
      if (res.pendingEvent) showEventModal(res.pendingEvent);
      return;
    }
    planner.feedback(res,before);
    renderAll(id);
    const isLate = !!(res.late && res.late.late);
    toast('完成「' + (res.course?.name || res.activity.name) + '」：' + (fmtDeltas(res.deltas) || '无属性变化') +
      (isLate ? '（早八迟到）' : '') + (res.pendingEvent ? ' · 触发事件' : ''), isLate ? 'err' : 'ok');
    handleReports(res);
    autosave();
  }

  function doWait() {
    if (busy || !current) return;
    if (current.ended) return;
    const before = {...current.attrs};
    const res = NLGG.game.engine.wait();
    if (!res.ok) {
      toast((res.reasons && res.reasons[0]) || '现在不能跳过', 'err');
      if (res.pendingEvent) showEventModal(res.pendingEvent);
      return;
    }
    planner.feedback(res,before);
    renderAll();
    toast(res.pendingEvent ? '跳过本时段 · 触发事件' : '跳过本时段', '');
    handleReports(res);
    autosave();
  }

  function showModal(html, opts) {
    const modal = $('#s3-modal');
    const body = $('#s3-modal-body');
    if (!modal || !body) return;
    modalLocked = !!(opts && opts.locked);
    modal.querySelector('.s3-modal-box').classList.toggle('grad-box',!!opts?.report);
    body.innerHTML = html;
    modal.hidden = false;
    NLGG.game.campusUI?.reveal(body);
    modal.querySelector('.s3-modal-box').scrollTop=0;
    const closeBtn = body.querySelector('[data-close]');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
  }

  function closeModal() {
    if (modalLocked) return;
    const modal = $('#s3-modal');
    if (modal) modal.hidden = true;
  }

  function showTermModal(rep) {
    const time = NLGG.systems.time;
    const nextTerm = time.termMeta(current.termIndex);
    const oldUnlocked = NLGG.game.engine.unlockedAt(rep.termIndex);
    const newUnlocked = (current.unlocked || []).filter(function (k) { return oldUnlocked.indexOf(k) < 0; });
    const names = (NLGG.data.timeline.meta && NLGG.data.timeline.meta.unlockNames) || {};
    const gn = (NLGG.data.timeline.gradeNodes || []).find(function (g) { return g.termIndex === current.termIndex; });

    let html = '<div class="s3m-kicker">学期结算 · 第 ' + rep.termIndex + ' / 8 学期</div>' +
      '<div class="s3m-title">' + esc(rep.termLabel) + ' 结束</div>' +
      '<ul class="s3m-lines">' + (rep.lines || []).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' +
      '<div class="s3m-grid">' +
        '<div class="s3m-stat"><span>当前绩点</span><b>' + Number(current.attrs.gpa).toFixed(2) + '</b></div>' +
        '<div class="s3m-stat"><span>本学期行动</span><b>' + (rep.stats ? rep.stats.actions : 0) + '</b></div>' +
        '<div class="s3m-stat"><span>累计迟到</span><b>' + (current.lateCount || 0) + '</b></div>' +
      '</div>';

    if (nextTerm) {
      html += '<p class="s3m-sub">进入 <b>' + esc(current.termLabel) + '</b>（' + esc(nextTerm.theme) + '）' +
        (newUnlocked.length ? ' · 新解锁：<b>' + esc(newUnlocked.map(function (k) { return names[k] || k; }).join('、')) + '</b>' : '') +
        '</p>';
    }
    if (gn && gn.grade === current.grade) {
      html += '<p class="s3m-sub">学年节点 · 大' + gn.grade + ' <b>' + esc(gn.title) + '</b>：' + esc(gn.desc) + '</p>';
    }
    html += '<div class="s3m-actions"><button class="btn primary" type="button" data-close>继续 · ' + esc(current.termLabel) + '</button></div>';
    showModal(html);
  }

  function showEndingModal() {
    if (!current?.ended) return;
    $('#toast')?.classList.remove('show');
    const report = NLGG.systems.career.graduate(current,true);
    const ui = NLGG.game.graduationUI;
    showModal(ui.page(report),{report:true});
    const button=$('#save-report');
    $('#open-share').onclick=()=>NLGG.game.shareUI.open(report,current.collection);
    button.onclick=async function(){
      button.disabled=true;
      try { await ui.download(report); }
      catch(e) { $('#grad-status').textContent='导出失败，请重试。'+e.message; }
      finally { button.disabled=false; }
    };
  }

  function renderCareer() {
    const panel=$('#career-panel');
    const x=NLGG.systems.career.status(current);
    const title=current.ended?'查看毕业报告':x?esc(x.p.label)+' · '+x.c.done.length+'/'+x.t.tasks.length+' 项':'生涯路线';
    panel.innerHTML='<button class="career-launch" id="open-career" type="button"><span>'+title+
      '</span><span aria-hidden="true">→</span></button>'+(x?'<small>'+esc(x.label)+
      (x.open?'':' · '+esc(x.availableAt)+'开放')+'</small>':'');
    $('#open-career').onclick=openCareer;
  }

  function openCareer() {
    if (busy || !current) return;
    if (NLGG.game.phoneUI.isOpen()) NLGG.game.phoneUI.close();
    if (current.ended) return showEndingModal();
    if (current.pendingEvent) return showEventModal(current.pendingEvent);
    const sys=NLGG.systems, x=sys.career.status(current);
    const header='<div class="s3m-kicker">NIT 四年 · 生涯路线</div>';
    const close='<button class="btn" type="button" data-close>返回校园</button>';
    if (!x) {
      const overview=NLGG.data.timeline.plans.filter(p=>p.progress).map(p=>'<li><b>'+esc(p.label)+
        '</b><div>'+esc(NLGG.data.career.tracks[p.id].tasks.map(t=>t.name).join(' → '))+'</div></li>').join('');
      showModal(header+'<h2 class="s3m-title">'+(current.plan==='undecided'?'暂未确定去向':'大三上学期选择去向')+
        '</h2><p class="s3m-sub">'+(current.plan==='undecided'?'本局不绑定路线任务，仍可参加校园活动并获得综合类结局。':
        '第 5 学期第 1 周触发分流。选定后，在这里按顺序完成任务。')+'</p><ol class="path-list">'+overview+'</ol>'+close);
      return;
    }
    const {c,t,p,task,nodeId}=x;
    const here=nodeId===current.nodeId;
    const quote=here?null:sys.move.preview(current,nodeId);
    const rows=t.tasks.map(q=>{
      const done=c.done.find(d=>d.id===q.id);
      const stage=done?'已完成':q===task && x.ready?'进行中':NLGG.data.timeline.terms[q.term-1].label+'第'+q.week+'周起';
      return '<li class="'+(done?'done':q===task?'active':'')+'"><b>'+esc(done?.name||q.name)+'</b><span>'+stage+'</span></li>';
    }).join('');
    const cost=NLGG.data.career.energy;
    const error=!x.open?x.availableAt+'开放':!x.ready?'进度已满':
      !here&&!quote?.ok?(quote?.error||'暂无路线'):current.attrs.energy<cost+(quote?.energy||0)?'精力不足，请先休息':'';
    const place=sys.map.getNode(nodeId).name;
    const hint=here?'已在此处':quote?.ok?'通勤 '+quote.cost+' 分钟 · 路费 ¥'+quote.fare:'';
    const gain=x.ready?sys.settlement.applyActivity(current.attrs,sys.activity.get(x.actionId)).deltas[p.progress]:0;
    showModal(header+'<h2 class="s3m-title">'+esc(p.label)+' · '+x.value+' / 100</h2>'+
      '<p class="s3m-sub">'+(c.legacy?'旧档按进度判定，无需补任务。':'按顺序完成全部任务，')+'目标进度 '+x.target+
      '。任务结束后可继续训练。每次行动占用当前时段。</p>'+
      '<ol class="path-list tasks">'+rows+'</ol><div class="path-action"><b>'+esc(x.label)+'</b> · '+esc(place)+
      '<div>'+esc(hint)+' · 1 时段 · 精力 −'+(cost+(quote?.energy||0))+(gain?' · '+esc(p.label)+' +'+gain:'')+'</div></div>'+
      '<div class="s3m-actions">'+close+'<button class="btn primary" id="do-career" type="button" '+
      (error?'disabled':'')+'>'+esc(error||(here?(x.finished?'继续训练':'开始任务'):'前往并执行'))+'</button></div>');
    $('#do-career').onclick=()=>{
      if (error || busy || x.actionId!==sys.career.status(current)?.actionId) return;
      closeModal();
      if (here) doAct(x.actionId);
      else moveTo(nodeId,{thenAct:x.actionId,career:true});
    };
  }

  // —————————————————— 阶段5：存档 / 读档 / 重开 / 结算面板 ——————————————————

  const SAVE_SLOTS = [
    { id: 'auto', name: '自动存档', sub: 'AUTO' },
    { id: 'slot1', name: '存档 1', sub: 'SLOT 1' },
    { id: 'slot2', name: '存档 2', sub: 'SLOT 2' },
    { id: 'slot3', name: '存档 3', sub: 'SLOT 3' }
  ];

  function slotName(id) {
    for (let i = 0; i < SAVE_SLOTS.length; i++) {
      if (SAVE_SLOTS[i].id === id) return SAVE_SLOTS[i].name;
    }
    return id;
  }

  function saveRowHtml(slot, rec) {
    const isAuto = slot.id === 'auto';
    if (!rec) {
      return '<div class="s5-save-row' + (isAuto ? ' is-auto' : '') + ' is-empty" data-slot="' + slot.id + '">' +
        '<div class="s5-save-name">' + esc(slot.name) + '<small>' + esc(slot.sub) + '</small></div>' +
        '<div class="s5-save-empty">' + (isAuto
          ? '空档位 — 完成一次行动后自动写入'
          : '空档位 — 可以把当前进度保存在这里') + '</div>' +
        '<div class="s5-save-ops">' +
          '<button class="s5-op' + (isAuto ? '' : ' is-primary') + '" type="button" data-slot-op="save" data-slot="' + slot.id + '"' +
            (isAuto && current.ended ? ' disabled title="已毕业，不再写入自动档"' : '') + '>' +
            (isAuto ? '立即写入' : '保存到此') + '</button>' +
        '</div>' +
      '</div>';
    }
    const m = rec.meta || {};
    const planChip = m.planLabel ? '<span class="s5-save-plan">去向 · ' + esc(m.planLabel) + '</span>' : '';
    const endChip = m.ended ? '<span class="s5-save-end">已毕业 · ' + esc(m.endingName || '结局') + '</span>' : '';
    return '<div class="s5-save-row' + (isAuto ? ' is-auto' : '') + '" data-slot="' + slot.id + '">' +
      '<div class="s5-save-name">' + esc(slot.name) + '<small>' + esc(slot.sub) + '</small></div>' +
      '<div class="s5-save-meta">' +
        '<b>' + esc((m.collegeName || '—') + ' · ' + (m.majorName || '—')) + '</b>' + planChip + endChip + '<br>' +
        esc(m.termLabel || ('第 ' + (m.termIndex || 1) + ' 学期')) + ' · ' + esc(m.slotText || '—') +
        ' · 进度 ' + esc(m.progress || '—') + (m.challenge?' · 挑战 '+esc(m.challenge):'') +
        ' · 绩点 ' + (m.gpa != null ? Number(m.gpa).toFixed(2) : '—') +
        ' · 金钱 ¥' + Math.round(m.money || 0) +
        '<span class="s5-save-time">' + esc(fmtSavedAt(rec.savedAt)) + ' · v' + esc(rec.version) + ' · ' + Math.round((rec.bytes || 0) / 1024) + ' KB</span>' +
      '</div>' +
      '<div class="s5-save-ops">' +
        '<button class="s5-op is-primary" type="button" data-slot-op="load" data-slot="' + slot.id + '">读取</button>' +
        (isAuto ? '' : '<button class="s5-op" type="button" data-slot-op="save" data-slot="' + slot.id + '">覆盖</button>') +
        (isAuto ? '' : '<button class="s5-op is-danger" type="button" data-slot-op="delete" data-slot="' + slot.id + '">删除</button>') +
      '</div>' +
    '</div>';
  }

  function showSaveModal() {
    if (!current) return;
    const sv = NLGG.systems.save;
    const recs = {};
    if (sv) sv.list().forEach(function (r) { recs[r.slotId] = r; });
    const avail = sv ? sv.available() : false;
    const curPlan = planOf(current.plan);
    const html =
      '<div class="s3m-kicker">存档 / 读档 · localStorage</div>' +
      '<div class="s3m-title">进度存档</div>' +
      '<p class="s5-storage-note' + (avail ? '' : ' is-warn') + '">' +
        (avail
          ? 'NIT 会在每次行动后自动保存进度。存档只保存在当前浏览器中，清除站点数据会删除存档。'
          : '当前浏览器禁用了 localStorage（隐私模式或站点设置），存档只在本次会话内有效，刷新页面就会丢失。') +
      '</p>' +
      '<p class="s3m-sub">当前进度：<b>' + esc(current.collegeName || '') + ' · ' + esc(current.majorName || '') + '</b>' +
        ' · ' + esc(current.termLabel) + ' · 去向 ' + esc(curPlan ? curPlan.label : '未分流') +
        ' · 绩点 ' + Number(current.attrs.gpa).toFixed(2) + '</p>' +
      '<div class="s5-save-list">' + SAVE_SLOTS.map(function (s) { return saveRowHtml(s, recs[s.id]); }).join('') + '</div>' +
      '<div class="s5-save-actions">' +
        '<button class="btn" type="button" data-close>关闭</button>' +
      '</div>';
    showModal(html);

    const body = $('#s3-modal-body');
    if (!body) return;
    body.querySelectorAll('[data-slot-op]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.disabled) return;
        const op = btn.getAttribute('data-slot-op');
        const slotId = btn.getAttribute('data-slot');
        if (op === 'save') doSave(slotId);
        else if (op === 'load') doLoad(slotId);
        else if (op === 'delete') doDeleteSave(btn, slotId);
      });
    });
  }

  function doSave(slotId) {
    if (!current) return;
    const r = NLGG.game.engine.save(slotId);
    if (!r.ok) { toast(r.error || '保存失败', 'err'); return; }
    toast('已保存到「' + slotName(slotId) + '」' + (r.persisted === false ? '（localStorage 不可用，仅本次会话有效）' : ''), 'ok');
    if (slotId === 'auto') updateSaveHint();
    showSaveModal();
  }

  /** 读档后把界面重新对齐到新状态（地图、弹窗、存档提示） */
  function applyLoadedState(res, label) {
    modalLocked = false;
    closeModal();
    if (NLGG.game.phoneUI && NLGG.game.phoneUI.onStateReplaced) NLGG.game.phoneUI.onStateReplaced();
    planner.reset();
    current = res.state;
    sourceLabel = label;
    busy = false;
    const mapEl = $('#map');
    if (mapEl) mapEl.classList.remove('is-moving');
    NLGG.systems.map.clearRoute();
    NLGG.systems.map.setPlayerNode(current.nodeId);
    NLGG.systems.map.setHighlight([current.nodeId]);
    renderAll();
    showDefaultBar();
    if (current.lastMove) showArrivedBar(current.lastMove);
    updateSaveHint();
  }

  function doLoad(slotId) {
    const r = NLGG.game.engine.load(slotId);
    if (!r.ok) { toast(r.error || '读档失败', 'err'); return; }
    applyLoadedState(r, slotName(slotId) + ' · ' + fmtSavedAt(r.savedAt));
    const src = sourceLabel;
    toast('已读取「' + src + '」：' + (current.majorName || '') + ' · ' + (current.ended ? '已毕业' : current.termLabel), 'ok');
    if (r.ended) {
      setTimeout(showEndingModal, 120);
    } else if (r.pendingEvent) {
      setTimeout(function () {
        const p = NLGG.game.engine.pendingEvent();
        if (p) showEventModal(p);
      }, 120);
    }
  }

  /** 删除手动存档：第一次点击变成「确认删除？」，第二次才真删 */
  function doDeleteSave(btn, slotId) {
    const sv = NLGG.systems.save;
    if (!sv) return;
    if (btn.getAttribute('data-confirm') !== '1') {
      btn.setAttribute('data-confirm', '1');
      btn.textContent = '确认删除？';
      return;
    }
    sv.remove(slotId);
    toast('已删除「' + slotName(slotId) + '」', 'ok');
    showSaveModal();
  }

  function showRestartConfirm() {
    if (!current) return;
    const entry = NLGG.systems.assign.entryOptions({
      collegeId: current.college,
      majorId: current.major,
      gender: current.gender,
      seed: current.seed,
      challengeId: current.challenge?.id,
      fixedDormId: current.poolSource==='fixed'?current.dormHistory[0]?.dormId:null,
      mode: current.poolMode === 'union' ? 'union' : 'primary'
    }, true);
    const collegeName = NLGG.systems.assign.getCollege(entry.collegeId)?.name || current.collegeName;
    const changed = entry.collegeId !== current.college || (current.poolSource==='fixed' && !entry.fixedDormId);
    const html =
      '<div class="s3m-kicker">重新开始</div>' +
      '<div class="s3m-title">重开四年？</div>' +
      '<p class="s3m-sub">使用报到信息（' + esc(collegeName || '') + ' · ' + esc(current.majorName || '') +
        ' · ' + esc(current.gender) + '生 · seed ' + esc(current.seed) + '）从大一上第 1 周重新开始：</p>' +
      '<ul class="s3m-lines">' +
        (changed ? '<li>原档案使用旧版分配，重开将按 2026 级规则重新匹配学院与宿舍。</li>' : '') +
        '<li>时间、属性、事件历史、NPC 好感、去向与结局全部回到初始状态；</li>' +
        '<li>手动存档「存档 1~3」不受影响；自动存档会在重开后被新进度覆盖；</li>' +
        '<li>想保留当前进度，请先点「手机 → 存档」保存到手动档位。</li>' +
      '</ul>' +
      '<div class="s5-save-actions">' +
        '<button class="btn" type="button" data-close>再想想</button>' +
        '<button class="btn primary" type="button" data-do-restart>确认重开</button>' +
      '</div>';
    showModal(html);

    const body = $('#s3-modal-body');
    if (!body) return;
    const ok = body.querySelector('[data-do-restart]');
    if (!ok) return;
    ok.addEventListener('click', function () {
      const r = NLGG.game.engine.restart(entry);
      if (!r.ok) { toast(r.error || '重开失败', 'err'); return; }
      NLGG.game.engine.setAutoEvents(false);
      applyLoadedState({ state: r.state, ended: false }, '重新报到 · 同档案');
      autosave();
      toast('已重开：' + current.majorName + ' · ' + current.termLabel, 'ok');
    });
  }

  function reportHtml(rep) {
    const isFinal = rep.type === 'final';
    const isTerm = rep.type === 'term';
    const badge = isFinal ? '毕业结算' : (isTerm ? '学期结算' : (rep.type === 'week' ? '周结算' : '日结算'));
    const badgeCls = isFinal ? ' is-final' : (isTerm ? ' is-term' : '');
    const deltas = Object.keys(rep.deltas || {}).filter(function (k) { return rep.deltas[k]; });
    return '<div class="s5-report' + badgeCls + '">' +
      '<div class="s5-report-head">' +
        '<span class="s5-badge' + badgeCls + '">' + badge + '</span>' +
        '<b>' + esc(rep.title || badge) + '</b>' +
        (rep.dateLabel ? '<span class="s5-report-date">' + esc(rep.dateLabel) + '</span>' : '') +
      '</div>' +
      ((rep.lines && rep.lines.length)
        ? '<ul>' + rep.lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>'
        : '') +
      (deltas.length
        ? '<div class="s5-report-deltas">' + deltas.map(function (k) {
            return '<span class="s5-pill' + (rep.deltas[k] < 0 ? ' is-minus' : '') + '">' +
              esc(NLGG.systems.settlement.describe(k, rep.deltas[k])) + '</span>';
          }).join('') + '</div>'
        : '') +
    '</div>';
  }

  /** 结算面板：最近 16 条日 / 周 / 学期 / 毕业报告 */
  function showSettlePanel() {
    if (!current) return;
    const list = (current.recentReports || []).filter(function (r) {
      return r && (r.type === 'week' || r.type === 'term' || r.type === 'final' || r.type === 'day');
    });
    const html =
      '<div class="s3m-kicker">结算面板 · 最近 ' + list.length + ' 条</div>' +
      '<div class="s3m-title">周结 / 学期结算 / 毕业结算</div>' +
      '<p class="s3m-sub">每次日末、周末、学期末与毕业都会生成一条结算报告；这里保留最近 16 条，随存档一并保存。</p>' +
      (list.length
        ? '<div class="s5-reports">' + list.map(reportHtml).join('') + '</div>'
        : '<div class="s5-empty">还没有结算记录。完成或跳过一个时段后，日结就会出现在这里。</div>') +
      '<div class="s3m-actions"><button class="btn primary" type="button" data-close>关闭</button></div>';
    showModal(html);
  }

  // —————————————————— 地图移动 ——————————————————

  function routeSummaryText(plan, toNode) {
    const fromNode = NLGG.systems.map.getNode(plan.from);
    const crossTxt = plan.crossCampus ? '跨校区' : '同校区';
    const biasTxt = plan.bias ? '（含下楼 ' + plan.bias + ' 分钟）' : '';
    return '<b>' + esc(fromNode ? fromNode.name : plan.from) + '</b> → <b>' + esc(toNode.name) + '</b> · ' +
      plan.label + ' <b>' + plan.cost + ' 分钟</b>' + biasTxt + ' · ' + crossTxt +
      (plan.departure ? ' · ' + plan.departure + ' 发车，等 ' + plan.wait + ' 分钟' : '') +
      (plan.fallback ? ' · ' + plan.fallback : '') +
      (plan.fare ? ' · ¥' + plan.fare : '') + (plan.energy ? ' · 精力 −' + plan.energy : '') +
      (plan.mood ? ' · 心情 −' + plan.mood : '');
  }

  function showDefaultBar() {
    const bar = $('#route-bar');
    const text = $('#route-text');
    if (bar) bar.dataset.mode = 'idle';
    if (text) text.textContent = '点击建筑出发，或选择目的地预览路线。';
  }

  function showArrivedBar(move) {
    const bar = $('#route-bar');
    const text = $('#route-text');
    if (bar) bar.dataset.mode = 'arrived';
    if (!text || !move) return;
    const cross = move.crossCampus ? '跨校区' : '同校区';
    text.innerHTML = '已到达 <b>' + esc(move.toName) + '</b> · 从 ' + esc(move.fromName) +
      ' ' + esc(move.label || '步行') + ' <b>' + move.cost + ' 分钟</b>' +
      (move.wait ? '（含候车 ' + move.wait + ' 分钟）' : '') +
      (move.fallback ? ' · ' + esc(move.fallback) : ' · ' + cross) +
      (fmtDeltas(move.deltas) ? ' · ' + esc(fmtDeltas(move.deltas)) : '');
  }

  function restoreRoute() {
    if (!current) return;
    if (current.lastMove) NLGG.systems.map.setRoute(current.lastMove.from, current.lastMove.to);
    else NLGG.systems.map.clearRoute();
  }

  function restoreBar() {
    if (current && current.lastMove) showArrivedBar(current.lastMove);
    else showDefaultBar();
  }

  function previewHover(id) {
    if (busy || !current || current.ended) return;
    if (!id || id === current.nodeId) { restoreRoute(); restoreBar(); return; }
    const plan = NLGG.systems.move.preview(current, id);
    const target = NLGG.systems.map.getNode(id);
    if (!plan || !target) return;
    NLGG.systems.map.setRoute(current.nodeId, id);
    const bar = $('#route-bar');
    const text = $('#route-text');
    if (bar) bar.dataset.mode = 'preview';
    if (text) text.innerHTML = '预览 · ' + routeSummaryText(plan, target) + (plan.error ? ' · ' + esc(plan.error) : '');
  }

  function bindMapEvents() {
    NLGG.systems.map.on('click', function (id) {
      if (busy || !id) return;
      // 阶段8：手机开着时点地图 → 先自动收起手机（不挡地图点击），再走原有移动逻辑
      if (NLGG.game.phoneUI && NLGG.game.phoneUI.isOpen()) NLGG.game.phoneUI.close();
      moveTo(id);
    });
    NLGG.systems.map.on('hover', function (id) {
      previewHover(id);
    });
  }

  function moveTo(targetId, opts) {
    if (busy || !current) return;
    if (current.ended) { toast('四年已经结束，点「手机 → 系统 → 新生报到」再来一次'); return; }
    const map = NLGG.systems.map;
    const toNode = map.getNode(targetId);
    if (!toNode) { toast('地点不存在：' + targetId, 'err'); return; }
    if (targetId === current.nodeId) { toast('你已经在这里了'); return; }

    if (NLGG.game.phoneUI.isOpen()) NLGG.game.phoneUI.close();
    const beforeTrip = {...current.attrs};
    const res = NLGG.game.engine.moveTo(targetId);
    if (!res.ok) { toast(res.error || '移动失败', 'err'); return; }
    NLGG.audioUI?.depart(current,res.lastMove);

    busy = true;
    $('#map').classList.add('is-moving');
    const bar = $('#route-bar');
    const text = $('#route-text');
    if (bar) bar.dataset.mode = 'moving';
    if (text) {
      text.innerHTML = '正在前往 <b>' + esc(toNode.name) + '</b> · 全程 <b>' + res.cost + ' 分钟</b>' +
        (res.crossCampus ? ' · 跨校区' : '') + '，红点正沿路线移动…';
    }
    map.setRoute(res.from, res.to);
    map.setHighlight([targetId]);

    const instant = (opts && opts.instant) || prefersReducedMotion();
    const duration = instant ? 0 : Math.min(1800, Math.max(420, 300 + res.cost * 38));

    function finish() {
      busy = false;
      $('#map').classList.remove('is-moving');
      map.setPlayerNode(current.nodeId);
      map.setHighlight([current.nodeId]);
      map.setRoute(res.from, res.to);
      renderAll();
      showArrivedBar(res.lastMove);
      autosave();
      toast('到达 ' + toNode.name + ' · 用时 ' + res.cost + ' 分钟' + (res.crossCampus ? '（跨校区）' : ''), 'ok');
      if (opts && opts.thenAct) {
        if (opts.career) {
          if (NLGG.systems.career.status(current)?.actionId===opts.thenAct) doAct(opts.thenAct,beforeTrip);
        } else if (opts.course) {
          if (NLGG.game.engine.context().scheduledClass?.id === opts.course) doAct(opts.thenAct,beforeTrip);
        } else if (opts.quick) doAct(opts.thenAct,beforeTrip);
        else setTimeout(function () { doAct(opts.thenAct,beforeTrip); }, 140);
      }
    }

    if (duration <= 0) finish();
    else map.movePlayerAlong(res.path.nodes, duration, finish);
  }

  // —————————————————— 事件绑定 ——————————————————

  function bindDomEvents() {
    $('#copy-seed').onclick=async()=>{
      const field=$('#game-seed');
      try{
        await navigator.clipboard.writeText(field.value);
        toast('种子已复制 · '+field.value,'ok');
      }catch{
        field.focus();field.select();
        let copied=false;
        try{copied=document.execCommand('copy');}catch{}
        toast(copied?'种子已复制':'已选中种子，请复制选中文本');
      }
    };
    $('#open-life').onclick=showLife;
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
        if (busy || !current) return;
        NLGG.systems.map.clearRoute();
        NLGG.systems.map.setHighlight([current.nodeId]);
        showDefaultBar();
      });
    }

    const acts = $('#s3-acts');
    if (acts) {
      acts.addEventListener('click', function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
        if (!btn || btn.disabled) return;
        if (btn.hasAttribute('data-reopen-event')) {
          const p = NLGG.game.engine.pendingEvent();
          if (p) showEventModal(p);
          return;
        }
        if (!btn.hasAttribute('data-act')) return;
        const id = btn.getAttribute('data-act');
        if (btn.dataset.travel) {
          if (id === 'act_class') return goClass();
          return moveTo(btn.dataset.travel,{thenAct:id,quick:true});
        }
        doAct(id);
      });
    }

    const npcsBox = $('#s3-npcs');
    if (npcsBox) {
      npcsBox.addEventListener('click', function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest('button[data-talk]') : null;
        if (!btn || btn.disabled) return;
        doTalk(btn.getAttribute('data-talk'));
      });
    }

    const npcAll = $('#btn-npcs');
    if (npcAll) npcAll.addEventListener('click', showNpcRoster);

    const saveBtn = $('#btn-save');
    if (saveBtn) saveBtn.addEventListener('click', showSaveModal);

    $('#btn-enroll').addEventListener('click', function () {
      showModal('<div class="s3m-kicker">新生报到</div><div class="s3m-title">离开当前校园，重新报到？</div>' +
        '<p class="s3m-sub">进入新游戏后，自动存档会被新进度覆盖。手动存档会保留。要保留当前进度，请先到手机「存档」中保存。</p>' +
        '<div class="s5-save-actions"><button class="btn" type="button" data-close>取消</button>' +
        '<button class="btn primary" type="button" data-do-enroll>确认前往报到</button></div>');
      $('#s3-modal-body [data-do-enroll]').onclick = () => { closeModal(); global.location.assign('assign.html'); };
    });

    const restartBtn = $('#btn-restart');
    if (restartBtn) restartBtn.addEventListener('click', showRestartConfirm);

    const settleBtn = $('#btn-settle');
    if (settleBtn) settleBtn.addEventListener('click', showSettlePanel);

    const wait = $('#btn-wait');
    if (wait) wait.addEventListener('click', doWait);

    const modal = $('#s3-modal');
    if (modal) {
      document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape' && !modal.hidden && !modalLocked &&
            modal.querySelector('[data-do-enroll],[data-do-restart],[data-slot-op]')) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          closeModal();
        }
      },true);
      modal.addEventListener('click', function (ev) {
        if (ev.target === modal) closeModal();
      });
    }

    const check = $('#btn-selfcheck');
    if (check) check.addEventListener('click', function () {
      const result = runSelfCheck(false);
      $('#hub-check').textContent = (result.ok ? '自检通过' : '自检未通过') + ' · ' +
        result.errors.length + ' 个错误 · ' + result.warnings.length + ' 条提示';
    });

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
          ? '自检通过：' + s.activities + ' 个活动 · ' + s.events + ' 个事件 · ' + s.npcs + ' 位 NPC · ' + s.plans + ' 个去向 · ' + s.timeSlots + ' 个时间槽 · ' + r.warnings.length + ' 条提示'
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
        ' · ' + s.activities + ' 活动 / ' + s.events + ' 校园事件 + ' + Object.keys(NLGG.data.academics.stories).length + ' 专业故事 / ' + s.npcs + ' NPC / ' + s.plans + ' 去向 / ' + s.timeSlots + ' 时间槽 / ' + s.weeks + ' 周';
    }
  }

  // 阶段8：暴露给手机界面的回调（手机内消费 / 打卡后刷新 HUD 并写自动存档）
  NLGG.game.ui = {
    goClass: goClass,
    openCareer: openCareer,
    refresh: function (hint) { renderAll(hint==='social'?hint:undefined); },
    autosave: function () { autosave(); }
  };

  document.addEventListener('DOMContentLoaded', function () {
    init();
    renderBuildInfo();
  });
})(window);
