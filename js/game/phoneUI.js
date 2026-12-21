/**
 * 阶段8 界面：游戏内手机 / 通知（game/phoneUI.js）
 * ------------------------------------------------------------------
 * 只负责「把 state.phone 画成一台手机 + 把点击交给 PhoneSystem」，不碰时间 / 属性 / 事件规则。
 *   - 右侧抽屉（fixed，不锁页面、无遮罩）：打开时调 engine.pause('phone') 暂停时间推进，收起后恢复
 *   - 6 个 App：教务系统 / 微信群 / 表白墙·集市 / 校园跑 / 外卖·食堂 / 校园卡
 *   - 通知中心：消息倒序、未读高亮、单条点击已读、全部已读
 *   - 入口：顶栏「手机」按钮（带未读徽标）+ 右下角悬浮按钮
 *   - 地图点击时若手机开着，先自动收起手机再移动（不挡地图点击）
 *
 * 视图状态（不写入存档）：view='home'|'messages'|'unread'|'app'|'cursor'|'music'|'system'、appId、openGroup、sub（App 内 tab）
 * 存档状态全部在 state.phone（PhoneSystem.ensure 维护）。
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const PhoneUI = (function () {
    let inited = false;
    let isOpen = false;
    let view = 'home';
    let appId = '';
    let openGroup = '';
    let crash = null;            // 抢课崩溃提示 { courseId, name }
    let draft = '';              // 群聊输入框草稿
    let pendingRender = false;
    let toastTimer = null;
    const sub = { edu: 'timetable', eduDay: -1, wall: 'love', food: 'canteen' };

    function $(sel) { return document.querySelector(sel); }

    function esc(s) {
      return NLGG.util.displayText(s).replace(/[&<>"]/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
      });
    }

    function money(n) { return '¥' + Math.round(Number(n) || 0); }

    function P() { return NLGG.systems && NLGG.systems.phone; }

    function S() {
      const e = NLGG.game && NLGG.game.engine;
      return (e && e.isReady && e.isReady()) ? e.state() : null;
    }

    function cfg() { return (NLGG.data && NLGG.data.phone) || { apps: [], groups: [], appsMap: {} }; }

    function appOf(id) {
      if (id==='war') return {id,name:'战报',color:'#114f50',soft:'#d9f5ec'};
      if (id==='skills') return {id,name:'流派',color:'#5d4294',soft:'#efe9ff'};
      if (id==='pulse') return {id,name:'校园圈',color:'#12695b',soft:'#deefe9'};
      if (id==='collection') return {id,name:'图鉴',color:'#106757',soft:'#e0f5ea'};
      return (cfg().apps || []).find(function (a) { return a.id === id; }) ||
        { id: id, name: id, icon: '?', color: '#64748b', soft: '#f8fafc', sub: '' };
    }

    function groupUnread(s) {
      const ph = s && s.phone;
      if (!ph || !ph.groups) return 0;
      let n = 0;
      Object.keys(ph.groups).forEach(function (k) { n += (ph.groups[k].unread || 0); });
      return n;
    }

    /** 顶栏 / 桌面「未读」只统计通知中心（state.phone.unread）；微信群图标另叠加各群未读 */
    function totalUnread(s) {
      if (!s) return 0;
      const p = P();
      if (!p) return 0;
      return p.unreadOf(s);
    }

    function statusNow() {
      const e = NLGG.game && NLGG.game.engine;
      return (e && e.status) ? (e.status() || {}) : {};
    }

    function curSlot() {
      const t = NLGG.systems.time;
      return (t && t.isReady && t.isReady()) ? t.now() : null;
    }

    /* —————————————————— 手机提示条 —————————————————— */

    function phToast(msg, type) {
      NLGG.audioUI?.feedback(type);
      const el = document.getElementById('phone-toast');
      if (!el) return;
      el.className = 'phone-toast ' + (type || '');
      el.textContent = NLGG.util.displayText(msg);
      el.hidden = false;
      el.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { el.classList.remove('show'); el.hidden = true; }, 2200);
    }

    /* —————————————————— 开关 —————————————————— */

    function renderBadges() {
      const s = S();
      const total = totalUnread(s);
      const txt = total > 99 ? '99+' : String(total);
      ['#phone-badge', '#phone-fab-badge', '#phone-nav-badge'].forEach(function (sel) {
        const el = $(sel);
        if (!el) return;
        if (total > 0) {
          const grew = total > Number(el.textContent || 0);
          el.hidden = false; el.textContent = txt;
          if (grew) NLGG.game.campusUI?.pulse(el);
        }
        else { el.hidden = true; el.textContent = '0'; }
      });
      const btn = $('#btn-phone');
      if (btn) {
        btn.classList.toggle('is-on', isOpen);
        btn.setAttribute('aria-expanded', String(isOpen));
      }
      const fab = $('#phone-fab');
      if (fab) {
        fab.classList.toggle('is-on', isOpen);
        fab.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      }
      const tag = $('#phone-paused-tag');
      if (tag) tag.hidden = !isOpen;
      const panel = $('#phone-panel');
      if (panel) panel.classList.toggle('is-open', isOpen);
    }

    // 手机内的工具页复用同一暂停状态，不写入 state.phone。
    function showPage(page) {
      const music = page === 'music', system = page === 'system';
      $('#phone-screen').hidden = music || system;
      $('#phone-system').hidden = !system;
      $('#phone-music').hidden = !music;
      if (!system) $('#hub-debug').open = false;
      NLGG.audioUI?.phonePage(music);
      for (const button of document.querySelectorAll('#phone-nav [data-hub]')) {
        if (button.dataset.hub === (page==='skills'?'system':page)) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      }
    }

    function openPhone() {
      const s = S();
      if (!s || isOpen) return;
      isOpen = true;
      view = 'home';
      appId = '';
      openGroup = '';
      crash = null;
      draft = '';
      const panel = $('#phone-panel');
      if (panel) panel.hidden = false;
      if (global.document && document.body) document.body.classList.add('phone-open');
      if (NLGG.game.engine && NLGG.game.engine.pause) NLGG.game.engine.pause('phone');
      renderBadges();
      renderScreen();
      const close = $('#phone-close');
      if (close && close.focus) close.focus({preventScroll:true});
      if (panel && global.matchMedia('(max-width:760px)').matches) panel.scrollIntoView({block:'nearest'});
      NLGG.systems.map.resize();
    }

    function closePhone() {
      $('#phone-screen .nit-mini')?.dispose?.();
      if (!isOpen) return;
      isOpen = false;
      showPage('home');
      const panel = $('#phone-panel');
      if (panel) panel.hidden = true;
      if (global.document && document.body) document.body.classList.remove('phone-open');
      if (NLGG.game.engine && NLGG.game.engine.resume) NLGG.game.engine.resume('phone');
      renderBadges();
      NLGG.systems.map.resize();
      NLGG.game.ui.afterPhone();
    }

    function toggle() { if (isOpen) closePhone(); else openPhone(); }

    /** 读档保留当前页与暂停，重开收起手机 */
    function onStateReplaced(keepPhone=false) {
      $('#phone-screen .nit-mini')?.dispose?.();
      if(keepPhone){
        view='save';
        NLGG.game.engine.pause('phone');
      }else{
        closePhone();
        view='home';
      }
      appId = '';
      openGroup = '';
      crash = null;
      draft = '';
      sub.edu = 'timetable';
      sub.eduDay = -1;
      sub.wall = 'love';
      sub.food = 'canteen';
      renderBadges();
    }

    /* —————————————————— 通用小组件 —————————————————— */

    function head(title, right) {
      return '<div class="ph-head">' +
        '<button class="ph-back" type="button" data-back>← 桌面</button>' +
        '<b class="ph-head-title">' + esc(title) + '</b>' +
        (right || '<span class="ph-head-pad"></span>') +
      '</div>';
    }

    function tabs(items, cur, attr) {
      return '<div class="ph-tabs">' + items.map(function (it) {
        return '<button class="ph-tab' + (it.id === cur ? ' is-on' : '') + '" type="button" ' + attr + '="' + it.id + '">' +
          esc(it.name) + '</button>';
      }).join('') + '</div>';
    }

    function miniMsg(m) {
      const a = appOf(m.app);
      return '<button class="ph-mini' + (m.read ? '' : ' is-unread') + '" type="button" data-msg-id="' + esc(m.id) + '">' +
        '<span class="ph-mini-app" style="color:' + a.color + ';background:' + a.soft + '">' + esc(a.name) + '</span>' +
        '<span class="ph-mini-main"><b>' + esc(m.title) + '</b><small>' + esc(m.text) + '</small></span>' +
        '<span class="ph-mini-time">' + esc(m.atLabel) + '</span>' +
      '</button>';
    }

    /* —————————————————— 视图：桌面 —————————————————— */

    // Inline paths keep the launcher usable offline. Unknown apps keep their own glyph.
    const appIcons = {
      edu:'M2 9l10-5 10 5-10 5z M6 12v5q6 5 12 0v-5 M22 9v7',
      wechat:'M14 14H9l-5 3v-4a6 6 0 0 1-2-4Q2 3 10 3q7 0 8 5 M7 8h.1 M12 8h.1 M9 15q0-5 7-5 6 0 6 5l-1 3v3l-4-1q-8 0-8-5 M14 15h.1 M18 15h.1',
      wall:'M12 20S2 14 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 6-10 12-10 12Z M7 10h3l2-3 2 6 1-3h2',
      run:'M14 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M4 11l4-4 6 1 3 4h4 M14 8l-4 6 5 2-1 6 M10 14l-3 4H2',
      food:'M2 11h20q-1 7-7 8H9q-6-1-7-8Z M8 21h8 M6 8q2-2 0-4 M12 8q2-3 0-6 M18 8q2-2 0-4',
      card:'M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3Z M2 9h20 M6 15h4 M17 15h1',
      collection:'M3 4h6l3 2 3-2h6v15h-6l-3 2-3-2H3Z M12 6v15 M6 9h3 M6 13h2 M16 4v8l1.5-2 1.5 2V4'
    };
    function appIcon(id,fallback) {
      const path=appIcons[id];
      return path?'<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="'+path+'" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>':esc(fallback);
    }
    function renderHome(s) {
      const p = P();
      const st = statusNow();
      const total = totalUnread(s);
      const bookUnread = p.unreadOf(s,'collection');
      const apps = (cfg().apps || []).map(function (a) {
        if (p.isUnlocked && !p.isUnlocked(s, a.id)) return '';
        let un = p.unreadOf(s, a.id);
        if (a.id === 'wechat') un += groupUnread(s);
        return '<button class="ph-app" type="button" data-open-app="' + a.id + '" style="--c:' + a.color + ';--soft:' + a.soft + '">' +
          '<span class="ph-app-icon">' + appIcon(a.id,a.icon) + '</span>' +
          '<span class="ph-app-name">' + esc(a.name) + '</span>' +
          '<span class="ph-app-sub">' + esc(a.sub) + '</span>' +
          (un > 0 ? '<span class="ph-dot">' + (un > 99 ? '99+' : un) + '</span>' : '') +
        '</button>';
      }).join('');
      const all = p.list(s);
      // 同时获得多枚毕业成就时，仍保留毕业报告入口。
      const report = s.ended && all.find(m=>m.goto==='career' && m.title==='毕业报告已生成');
      const recent = (report?[report,...all.filter(m=>m.id!==report.id)]:all).slice(0,3).map(miniMsg).join('');
      const when = (st.termLabel || s.termLabel || '') + ' · 第' + (st.weekIndex || 1) + '周 ' +
        (st.isWeekend ? '周末' : ((st.dayLabel || '') + ' · ' + (st.slotName || '')));
      return '<div class="ph-scroll">' +
        '<div class="ph-home-top">' +
          '<div>' +
            '<div class="ph-hello">' + esc(when) + '</div>' +
            '<div class="ph-sub">' + esc((s.collegeName || '') + ' · ' + (s.majorName || '')) + '</div>' +
          '</div>' +
          '<button class="ph-pill' + (total ? ' is-alert' : '') + '" type="button" data-view="messages">未读 ' + total + '</button>' +
        '</div>' +
        NLGG.game.pulseUI.shortcut(s) +
        '<div class="ph-apps">' + apps +
        '<button class="ph-app" type="button" data-open-app="collection" style="--c:#106757;--soft:#e0f5ea">'+
        '<span class="ph-app-icon">'+appIcon('collection','册')+'</span><span class="ph-app-name">图鉴</span><span class="ph-app-sub">收藏大厅</span>'+
        (bookUnread?'<span class="ph-dot">'+bookUnread+'</span>':'')+'</button>' +
        '<button class="ph-app" type="button" data-view="cursor" style="--c:#215db2;--soft:#e5f0ff">' +
          '<span class="ph-app-icon"><svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true">' +
            '<path fill="currentColor" stroke="currentColor" stroke-linejoin="round" d="M4 3l16 9-7 1.5 4.2 6.2-3 1.6-4-6.4-4.4 5z"/></svg></span>' +
          '<span class="ph-app-name">鼠标指针</span><span class="ph-app-sub">' +
          (NLGG.cursors.theme === 'naiwa' ? '奶蛙 · 大号' : 'W11 · 常规') + '</span></button></div>' +
        '<div class="ph-section"><span>通知中心</span><button class="ph-link" type="button" data-view="messages">共 ' + all.length + ' 条 →</button></div>' +
        '<div class="ph-minis">' + (recent || '<div class="ph-empty">还没有通知。</div>') + '</div>' +
        '<p class="ph-home-tip">手机打开时时间已暂停，收起手机后继续游戏。</p>' +
      '</div>';
    }

    /* —————————————————— 视图：鼠标指针 —————————————————— */

    function renderCursors() {
      const option = (id, name, size, folder) =>
        '<button type="button" class="ph-cursor" data-theme-choice="' + id + '" aria-pressed="' +
        (id === NLGG.cursors.theme) + '">' +
          '<span class="ph-cursor-preview"><img alt="" src="assets/cursors/' + folder + 'pointer.cur"></span>' +
          '<span><b>' + name + '</b><small>' + size + '</small></span>' +
          '<span class="ph-cursor-check" aria-hidden="true">✓</span></button>';
      return head('鼠标指针') + '<div class="ph-scroll ph-cursors">' +
        '<div class="ph-section">选择指针样式</div>' +
        option('w11','W11 浅色','常规 · 32 px','w11/') +
        option('naiwa','奶蛙','大号 · 96 px','') +
        '<p role="status" id="cursor-status">仅在游戏内生效，所有存档共用。触屏设备连接鼠标后可见。</p>' +
        '<p class="ph-cursor-credit">W11 CC v2.2 · <a href="https://www.deviantart.com/jepricreations" target="_blank" rel="noopener noreferrer">Jepri</a></p>' +
      '</div>';
    }

    /* —————————————————— 视图：通知中心 —————————————————— */
    function renderMessages(s) {
      const p = P();
      const unreadOnly = view === 'unread';
      const list = p.list(s).filter(m => !unreadOnly || !m.read);
      const rows = list.length ? list.map(function (m) {
        const a = appOf(m.app);
        return '<button class="ph-msg' + (m.read ? '' : ' is-unread') + '" type="button" data-msg-id="' + esc(m.id) + '">' +
          '<span class="ph-msg-top">' +
            '<span class="ph-mini-app" style="color:' + a.color + ';background:' + a.soft + '">' + esc(a.name) + '</span>' +
            '<b>' + esc(m.title) + '</b>' +
            (m.read ? '' : '<i class="ph-unread-dot"></i>') +
          '</span>' +
          '<span class="ph-msg-text">' + esc(m.text) + '</span>' +
          '<span class="ph-msg-time">' + esc(m.atLabel) + (m.goto ? ' · 点击查看' : '') + '</span>' +
        '</button>';
      }).join('') : '<div class="ph-empty">' + (unreadOnly ? '没有未读通知。' : '还没有通知。') + '</div>';
      return head('通知中心', '<button class="ph-link" type="button" data-mark-all>全部已读</button>') +
        '<div class="ph-tabs">' +
          '<button type="button" data-view="messages" class="ph-tab' + (!unreadOnly ? ' is-on' : '') + '">全部通知</button>' +
          '<button type="button" data-view="unread" class="ph-tab' + (unreadOnly ? ' is-on' : '') + '">未读 ' + totalUnread(s) + '</button>' +
          '<button type="button" class="ph-tab" data-open-app="wechat">群聊 ' + (groupUnread(s) || '') + ' →</button>' +
        '</div><div class="ph-scroll"><div class="ph-msgs">' + rows + '</div></div>';
    }

    /* —————————————————— 视图：教务系统 —————————————————— */

    function eduTimetable(s) {
      const tt = P().timetableOf(s);
      const st = statusNow();
      let day = sub.eduDay;
      if (day == null || day < 0) day = tt.now ? tt.now.d : 0;
      if (day > 4) day = 0;
      const chips = tt.days.map(function (name, i) {
        const isToday = tt.now && tt.now.d === i;
        return '<button class="ph-day' + (i === day ? ' is-on' : '') + '" type="button" data-act="edu-day" data-day="' + i + '">' +
          esc(name) + (isToday ? ' · 今' : '') + '</button>';
      }).join('');
      const row = tt.grid[day] || [];
      const cards = tt.slots.map(function (sn, si) {
        const cell = row[si];
        const isNow = tt.now && tt.now.d === day && tt.now.s === si;
        return '<div class="ph-course' + (isNow ? ' is-now' : '') + '">' +
          '<span class="ph-course-slot">' + esc(sn) + (isNow ? ' · 当前时段' : '') + '</span>' +
          (cell
            ? '<b>' + esc(cell.name) + '</b><span>' + esc(cell.place) + ' · ' + esc(cell.type || cell.teacher) + '</span>' +
              (cell.kind === 'practice' && !NLGG.systems.academics.storyDone(s)
                ? '<span class="ph-special">专业故事 · 完成实践课后有机会触发</span>' : '') +
              (isNow ? '<button class="ph-btn ph-btn-main" type="button" data-act="attend-course">' + (s.nodeId === cell.nodeId ? '开始上课' : '前往上课') + '</button>' : '')
            : '<span class="ph-course-empty">没课，可以自习或休息</span>') +
        '</div>';
      }).join('');
      const a = s.academics;
      const progress = a ? '<div class="ph-study">' + esc(s.majorName) + ' · ' +
        esc(NLGG.systems.map.getNode(a.homeNodeId).name) + (a.shared ? '（模拟合班）' : '') +
        '<br>累计到课 ' + a.progress.attended + ' 次 · 实践 ' + a.progress.practice + ' 次 · 迟到 ' + a.progress.late + ' 次</div>' : '';
      return '<div class="ph-card"><div class="ph-sub">第 ' + (s.termIndex || 1) + ' 学期 · 模拟课表</div>' + progress +
        '<div class="ph-day-row">' + chips + '</div>' +
        (st.isWeekend ? '<p class="ph-hint">今天是周末，没有排课。工作日再来看看当天课表吧。</p>' : '') +
        '<div class="ph-courses">' + cards + '</div></div>';
    }

    function eduGrades(s) {
      const g = P().gradesOf(s);
      let html = '<div class="ph-card ph-gpa-card"><span>当前绩点</span><b>' + Number(g.gpa || 0).toFixed(2) + '</b>' +
        '<small>已结束 ' + (s.termsFinished || 0) + ' 个学期</small></div>';
      if (!g.list.length) {
        html += '<div class="ph-empty">' + esc(g.note || '暂无成绩') + '</div>';
      } else {
        html += g.list.map(function (t) {
          return '<div class="ph-grade-card"><div class="ph-grade-head"><b>' + esc(t.termLabel) + '</b><span>均分 ' + t.avg + '</span></div>' +
            t.courses.map(function (c) {
              return '<div class="ph-grade-row"><span>' + esc(c.name) + '</span><b class="' + (c.score < 65 ? 'is-low' : '') + '">' + c.score + '</b></div>';
            }).join('') + '</div>';
        }).join('');
      }
      return html;
    }

    function eduCourses(s) {
      const p = P();
      const list = p.coursesOf(s);
      const credits = list.filter(function (c) { return c.selected; }).reduce(function (a, c) { return a + c.credit; }, 0);
      let html = '';
      if (crash) {
        html += '<div class="ph-crash"><div class="ph-crash-code">502 Bad Gateway</div>' +
          '<b>教务系统崩溃了</b>' +
          '<p>抢「' + esc(crash.name) + '」的时候页面白屏了，选课没提交上。别急，刷新重试一次。</p>' +
          '<div class="ph-crash-ops">' +
            '<button class="ph-btn ph-btn-light" type="button" data-act="retry-pick">刷新重试</button>' +
            '<button class="ph-btn ph-btn-ghost" type="button" data-act="dismiss-crash">算了</button>' +
          '</div></div>';
      }
      html += '<div class="ph-card ph-sub-line"><span>本学期已选 <b>' + list.filter(function (c) { return c.selected; }).length + '</b> 门 / <b>' + credits + '</b> 学分</span>' +
        '<small>抢课可能挤崩教务处，崩溃后可以重试</small></div>';
      html += list.map(function (c) {
        return '<div class="ph-course-card">' +
          '<div class="ph-course-card-top"><b>' + esc(c.name) + '</b>' +
            '<span class="ph-tag">' + esc(c.kind) + '</span>' +
            (c.hot ? '<span class="ph-tag is-hot">热门</span>' : '') +
          '</div>' +
          '<div class="ph-sub">' + esc(c.teacher) + ' · ' + c.credit + ' 学分 · 已选 ' + c.taken + '/' + c.cap + '</div>' +
          '<div class="ph-progress"><i style="width:' + Math.round(c.taken / c.cap * 100) + '%"></i></div>' +
          '<button class="ph-btn' + (c.selected ? ' is-done' : ' ph-btn-main') + '" type="button" data-act="pick-course" data-id="' + c.id + '"' +
            (c.selected ? ' disabled' : '') + '>' + (c.selected ? '已选上' : '抢课') + '</button>' +
          (!c.selected && !s.ended && !s.pendingEvent ? '<button class="ph-btn stage-opt" data-act="mini-pick" data-id="'+esc(c.id)+'">卡点抢课 · 命中绿区，拥堵概率减半</button>' : '') +
        '</div>';
      }).join('');
      return html;
    }

    function renderEdu(s) {
      const tab = sub.edu || 'timetable';
      const html = head('教务系统') +
        tabs([{ id: 'timetable', name: '课表' }, { id: 'grades', name: '成绩' }, { id: 'courses', name: '选课' }], tab, 'data-tab') +
        '<div class="ph-scroll">' +
          (tab === 'timetable' ? eduTimetable(s) : (tab === 'grades' ? eduGrades(s) : eduCourses(s))) +
        '</div>';
      return html;
    }

    /* —————————————————— 视图：微信群 —————————————————— */

    function renderWechat(s) {
      const list = P().groupList(s);
      const rows = list.map(function (g) {
        return '<button class="ph-chat-row" type="button" data-group="' + g.id + '">' +
          '<span class="ph-avatar">' + esc(g.icon) + '</span>' +
          '<span class="ph-chat-main">' +
            '<b>' + esc(g.name) + '</b>' +
            '<small>' + esc(g.last ? (g.last.from + '：' + g.last.text) : g.desc) + '</small>' +
          '</span>' +
          '<span class="ph-chat-side">' +
            (g.unread ? '<i class="ph-unread-num">' + g.unread + '</i>' : '') +
            '<small>' + esc(g.last ? g.last.atLabel : '') + '</small>' +
          '</span>' +
        '</button>';
      }).join('');
      return head('微信群') + '<div class="ph-scroll"><div class="ph-chat-list">' + rows + '</div></div>';
    }

    function renderChat(s) {
      const p = P();
      const meta = p.groupMeta(openGroup) || { icon: '群', replies: [] };
      const info = p.groupList(s).find(function (g) { return g.id === openGroup; });
      const msgs = p.groupMessages(s, openGroup);
      const bubbles = msgs.map(function (m) {
        return '<div class="ph-bubble-wrap' + (m.mine ? ' is-mine' : '') + '">' +
          (!m.mine ? '<span class="ph-bubble-from">' + esc(m.from) + '</span>' : '') +
          '<div class="ph-bubble">' + esc(m.text) + '</div>' +
          '<span class="ph-bubble-time">' + esc(m.atLabel || '') + '</span>' +
        '</div>';
      }).join('');
      const invite=NLGG.systems.pulse.active(s);
      const link=invite && NLGG.systems.pulse.details(invite).group===openGroup?
        '<button class="ph-quick" data-open-app="pulse">去校园圈回复 →</button>':'';
      const quicks = (meta.replies || []).map(function (t) {
        return '<button class="ph-quick" type="button" data-quick="' + esc(t) + '">' + esc(t) + '</button>';
      }).join('');
      return '<div class="ph-head">' +
          '<button class="ph-back" type="button" data-act="leave-group">← 群列表</button>' +
          '<b class="ph-head-title">' + esc(info ? info.name : '群聊') + '</b>' +
          '<span class="ph-head-pad"></span>' +
        '</div>' +
        '<div class="ph-scroll ph-chat-scroll"><div class="ph-bubbles">' + bubbles + '</div></div>' +
        '<div class="ph-composer">' +
          '<div class="ph-quicks">' + link + quicks + '</div>' +
          '<div class="ph-send-row">' +
            '<input id="phone-chat-input" type="text" maxlength="60" placeholder="说点什么…" value="' + esc(draft) + '" autocomplete="off">' +
            '<button class="ph-btn ph-send" type="button" data-send-chat>发送</button>' +
          '</div>' +
        '</div>';
    }

    /* —————————————————— 视图：表白墙 / 集市 —————————————————— */

    function renderWall(s) {
      const p = P();
      const tab = sub.wall || 'love';
      const posts = p.wallPosts(s, tab);
      // 从既有历史派生，回看或读档不会重复发帖和增加未读。
      const recaps = tab!=='love' ? '' : (s.eventHistory||[])
        .filter(e=>NLGG.systems.event.get(e.id)?.stage?.wall).slice(-5).reverse()
        .map(e=>'<div class="ph-post stage-post"><div class="ph-post-head"><b>匿名投稿 · '+esc(e.title)+
          '</b><small>'+esc(e.termLabel)+'</small></div><p>'+esc(e.result.split('\n')[1]||e.result)+'</p></div>').join('');
      const boards = (cfg().wallBoards || []).map(function (b) { return { id: b.id, name: b.name }; });
      const cards = posts.map(function (post) {
        let action = '';
        if (post.board === 'love') {
          action = '<button class="ph-btn' + (post.liked ? ' is-liked' : '') + '" type="button" data-act="like" data-id="' + post.id + '">' +
            (post.liked ? '♥ 已赞' : '♡ 点赞') + '</button>';
        } else if (post.board === 'market') {
          action = '<button class="ph-btn' + (post.bought ? ' is-done' : ' ph-btn-main') + '" type="button" data-act="buy" data-id="' + post.id + '"' +
            (post.bought ? ' disabled' : '') + '>' + (post.bought ? '已买下' : '买下 ¥' + post.price) + '</button>';
        } else {
          action = '<button class="ph-btn' + (post.claimed ? ' is-done' : '') + '" type="button" data-act="claim" data-id="' + post.id + '"' +
            (post.claimed ? ' disabled' : '') + '>' + (post.claimed ? '已登记' : '我捡到了 / 认领') + '</button>';
        }
        return '<div class="ph-post">' +
          '<div class="ph-post-head">' +
            '<span class="ph-avatar is-small">' + esc((post.author || '匿').slice(0, 1)) + '</span>' +
            '<b>' + esc(post.author) + '</b>' +
            '<small>' + esc(post.meta) + '</small>' +
          '</div>' +
          '<p>' + esc(post.text) + '</p>' +
          (post.price ? '<div class="ph-price">¥' + post.price + '</div>' : '') +
          '<div class="ph-post-foot">' + action + '<span class="ph-likes">♡ ' + post.likes + '</span></div>' +
        '</div>';
      }).join('');
      return head('表白墙 · 集市') + tabs(boards, tab, 'data-tab') +
        '<div class="ph-scroll"><div class="ph-posts">' + (tab==='love'?NLGG.game.mischiefUI.wall(s)+NLGG.game.lensUI.wall(s)+NLGG.game.factionUI.wall(s)+NLGG.game.cultivationUI.wall(s):'') + recaps + (tab==='love'?NLGG.game.pulseUI.wall(s):'') + cards + '</div></div>';
    }

    /* —————————————————— 视图：校园跑 —————————————————— */

    function renderRun(s) {
      const r = P().runStatus(s);
      const point = NLGG.systems.map.getNode(r.rules.dailyPoint)?.name;
      const pct = Math.max(0, Math.min(100, r.pct));
      const logs = r.log.length
        ? r.log.map(function (x) {
            return '<li><span>' + esc(x.t) + '</span><b>+' + x.km + ' km</b></li>';
          }).join('')
        : '<li class="ph-empty">还没有打卡记录，去操场跑两圈吧。</li>';
      return head('校园跑') + '<div class="ph-scroll">' +
        '<div class="ph-card ph-run-card">' +
          '<div class="ph-run-km"><b>' + r.km + '</b><span>/ ' + r.termTargetKm + ' km</span></div>' +
          '<div class="ph-sub">本学期阳光长跑进度</div>' +
          '<div class="ph-progress"><i style="width:' + pct + '%"></i></div>' +
          '<div class="ph-run-stats">' +
            '<div><b>' + r.weekCount + ' / ' + r.weekTarget + '</b><span>本周打卡</span></div>' +
            '<div><b>' + r.runs + '</b><span>累计次数</span></div>' +
            '<div><b>' + r.kmPerRun + ' km</b><span>每次里程</span></div>' +
          '</div>' +
          '<button class="ph-btn ph-btn-main" type="button" data-act="run"' + (r.reason || r.ranThisSlot ? ' disabled' : '') + '>' +
            (r.rules.fixed && r.reason==='请先到操场'?'请前往'+esc(point):r.reason || '打卡 +' + r.kmPerRun + ' km') +
          '</button>' +
          (!r.reason && !r.ranThisSlot && !s.ended && !s.pendingEvent ? '<button class="ph-btn stage-opt" data-act="mini-run">节奏打卡 · 亮灯踩中三拍，心情 +1</button>' : '') +
          '<p class="ph-hint"><b>' + (r.rules.fixed?'今日指定':'今日推荐')+' · '+esc(point)+'</b><br>'+
          (r.rules.fixed?'仅限今日指定操场':'可任选一处橙旗操场')+'，每次用时 ' + r.rules.minutes + ' 分钟，精力 −' + r.rules.energy + '。每天限 ' + r.rules.dailyLimit + ' 次，每周限 ' + r.rules.weeklyLimit + ' 次。周达标体质 +' + r.rules.weekFitness + '，学期达标体质 +' + r.rules.termFitness + '。</p>' +
        '</div>' +
        '<div class="ph-section"><span>最近打卡</span></div>' +
        '<ul class="ph-list">' + logs + '</ul>' +
      '</div>';
    }

    /* —————————————————— 视图：外卖 / 食堂 —————————————————— */

    function renderFood(s) {
      const p = P();
      const tab = sub.food || 'canteen';
      const menu = p.foodMenu(s);
      const orders = p.ordersOf(s);
      const slot = curSlot();
      const pos = slot ? slot.position : 0;

      const ordersHtml = orders.length ? orders.slice(0, 5).map(function (o) {
        let stateText = '', cls = '', extra = '';
        if (o.state === 'preparing') {
          const left = Math.max(0, o.readyAt - pos);
          stateText = left > 0 ? ('还需 ' + left + ' 个时段') : '马上到';
          cls = ' is-preparing';
        } else if (o.state === 'done') {
          stateText = o.kind === 'delivery' ? '已送达' : '可取餐';
          cls = ' is-done';
        } else if (o.state === 'stolen') {
          stateText = '被偷了！';
          cls = ' is-stolen';
          extra = '<div class="ph-order-ops">' +
            '<button class="ph-btn ph-btn-light" type="button" data-act="appeal" data-id="' + o.id + '">申请赔付</button>' +
            '<button class="ph-btn ph-btn-ghost" type="button" data-act="giveup" data-id="' + o.id + '">认栽</button>' +
          '</div>';
        } else if (o.state === 'refunded') {
          stateText = '已赔付';
          cls = ' is-done';
        } else {
          stateText = '已认栽';
          cls = ' is-lost';
        }
        return '<div class="ph-order' + cls + '">' +
          '<div class="ph-order-top"><b>' + esc(o.name) + '</b><span class="ph-order-state">' + stateText + '</span></div>' +
          '<div class="ph-sub">' + esc(o.shop) + ' · ' + money(o.price) +
            (o.queue ? ' · 排队 ' + o.queue + ' 人' : '') + ' · ' + esc(o.atLabel) + '</div>' +
          extra +
        '</div>';
      }).join('') : '';

      const menuHtml = tab === 'canteen'
        ? menu.canteens.map(function (c) {
            return '<div class="ph-shop"><div class="ph-shop-head"><b>' + esc(c.name) + '</b><span class="ph-queue">排队 ' + c.queue + ' 人</span></div>' +
              c.dishes.map(function (d) {
                return '<div class="ph-dish"><span>' + esc(d.name) + '</span><b>' + money(d.price) + '</b>' +
                  '<button class="ph-btn" type="button" data-act="order-canteen" data-shop="' + c.id + '" data-dish="' + d.id + '">点餐</button></div>';
              }).join('') +
            '</div>';
          }).join('')
        : menu.deliveries.map(function (d) {
            return '<div class="ph-shop"><div class="ph-shop-head"><b>' + esc(d.name) + '</b><span class="ph-queue">约 ' + d.etaSlots + ' 个时段</span></div>' +
              '<div class="ph-sub">' + esc(d.note || '') + '</div>' +
              '<div class="ph-dish"><span>配送到宿舍楼下</span><b>' + money(d.price) + '</b>' +
                '<button class="ph-btn" type="button" data-act="order-delivery" data-shop="' + d.id + '">下单</button></div>' +
            '</div>';
          }).join('');

      return head('外卖 · 食堂') + tabs([{ id: 'canteen', name: '食堂点餐' }, { id: 'delivery', name: '外卖' }], tab, 'data-tab') +
        '<div class="ph-scroll">' +
          (ordersHtml ? '<div class="ph-section"><span>我的订单</span></div>' + ordersHtml : '') +
          '<div class="ph-section"><span>' + (tab === 'canteen' ? '食堂窗口' : '外卖商家') + '</span></div>' +
          '<div class="ph-shops">' + menuHtml + '</div>' +
          '<p class="ph-hint">每时段限 1 单；收起手机推进 1~2 个时段后送达。外卖有概率在楼下被偷，可在订单里申诉。</p>' +
        '</div>';
    }

    /* —————————————————— 视图：校园卡 —————————————————— */

    function tailNo(s) {
      const digits = String(s.seed || '2026').replace(/\D/g, '');
      return String(1000 + (parseInt(digits.slice(-4) || '2026', 10) % 9000));
    }

    let ledgerFilter='all',ledgerPage=0;
    function renderCard(s) {
      const c = P().cardInfo(s);
      const selected=c.entries.filter(e=>ledgerFilter==='all'||(ledgerFilter==='out'?e.delta<0:e.delta>0));
      const pages=Math.max(1,Math.ceil(selected.length/12));
      ledgerPage=Math.min(ledgerPage,pages-1);
      const totals=selected.slice(ledgerPage*12,ledgerPage*12+12);
      const shops=s.economy&&!s.ended?Object.entries(NLGG.data.economy.shop).map(([id,item])=>{
        const bought=s.economy.orders[id+'-'+s.termIndex];
        return '<button type="button" data-act="campus-buy" data-id="'+id+'" '+(bought?'disabled':'')+'>'+
          '<b>'+item.name+'　'+(bought?'已办理':'¥'+item.price)+'</b><small>'+item.hint+'</small></button>';
      }).join(''):'';
      const rule=NLGG.data.economy,q=rule?.scholarship;
      const week=s.weeksFinished||0;
      const next=rule?rule.weeksPerMonth-week%rule.weeksPerMonth:0;
      const forecast=rule&&!s.ended?
        '<div class="bill-plan">每周生活费 ¥'+NLGG.data.timeline.settlement.week.allowance+' · '+
        (next===1?'本周末':next+' 周后')+'检查月末余额'+
        '<small>发放前低于 ¥'+rule.low+' 会吃土。学期绩点 ≥ '+q.gpa+' 且上课 ≥ '+q.classes+' 节可获 ¥'+q.amount+'。</small></div>':'';
      const rows = totals.length ? totals.map(function (e) {
        return '<li class="' + (e.delta < 0 ? 'is-out' : 'is-in') + '">' +
          '<span class="ph-card-text">' + esc(e.text) + '<small>' + esc(e.t) + '</small></span>' +
          '<b>' + (e.delta > 0 ? '+' : '') + e.delta + '</b>' +
          '<span class="ph-card-bal">余 ' + e.balance + '</span>' +
        '</li>';
      }).join('') : '<li class="ph-empty">暂无消费记录</li>';
      return head('校园卡') + '<div class="ph-scroll">' +
        '<div class="ph-bank-card' + (c.lost ? ' is-lost' : '') + '">' +
          '<span class="ph-bank-tag">' + (c.lost ? '已挂失' : '正常') + '</span>' +
          '<div class="ph-bank-label">校园卡余额</div>' +
          '<div class="ph-bank-num">' + money(c.balance) + '</div>' +
          '<div class="ph-bank-sub">' + esc(s.majorName || '') + ' · 尾号 ' + tailNo(s) + '</div>' +
        '</div>' +
        '<div class="ph-run-stats">' +
          '<div><b>' + money(c.spent) + '</b><span>累计支出</span></div>' +
          '<div><b>' + money(c.income) + '</b><span>累计入账</span></div>' +
          '<div><b>' + c.entries.length + '</b><span>流水条数</span></div>' +
        '</div>' +
        '<button class="ph-btn" type="button" data-act="card-lost">' + (c.lost ? '解挂校园卡' : '挂失校园卡') + '</button>' +
        forecast+
        (shops?'<div class="bill-buy">'+shops+'</div><div class="bill-foot">每学期各一次'+
          (NLGG.data.timeline.plans.find(p=>p.id===s.plan)?.progress?' · 每项去向进度 +1':'')+'</div>':'')+
        (c.balance<60?'<div class="bill-tip">余额偏低，可选步行、食堂简餐或校门口兼职。</div>':'')+
        (s.economy?.legacy?'<div class="bill-foot">旧档累计仅含留存流水和升级后的新交易</div>':'')+
        '<div class="bill-filter"><b>收支账单</b>'+['全部','支出','入账'].map((label,i)=>{
          const id=['all','out','in'][i];
          return '<button type="button" data-act="bill-filter" data-id="'+id+'" aria-pressed="'+(ledgerFilter===id)+'">'+label+'</button>';
        }).join('')+'</div>'+
        (pages>1?'<div class="bill-pager"><button data-act="bill-prev" '+(!ledgerPage?'disabled':'')+'>上一页</button>'+
          (ledgerPage+1)+' / '+pages+'<button data-act="bill-next" '+(ledgerPage+1>=pages?'disabled':'')+'>下一页</button></div>':'')+
        '<ul class="ph-card-log">' + rows + '</ul>' +
      '</div>';
    }

    /* —————————————————— 渲染入口 —————————————————— */

    function renderScreen() {
      $('#phone-screen .nit-mini')?.dispose?.();
      const s = S();
      const scr = $('#phone-screen');
      if (!scr || !s) return;
      const p = P();
      if (p && p.ensure) p.ensure(s);

      const clockEl = $('#phone-clock');
      if (clockEl) {
        const sl = curSlot();
        if (sl && NLGG.systems.move && NLGG.systems.move.slotClock) {
          clockEl.textContent = NLGG.systems.move.slotClock(sl, s.slotMinutes || 0).hhmm;
        } else {
          clockEl.textContent = '--:--';
        }
      }

      const inbox = view === 'messages' || view === 'unread' || (view === 'app' && appId === 'wechat');
      showPage(view==='skills'||view==='war'?'skills':inbox ? 'messages' : view === 'app' || view === 'cursor' ? 'home' : view);
      if(view==='system') $('#cult-hub').innerHTML=NLGG.game.cultivationUI.hub(s)+NLGG.game.factionUI.hub(s)+NLGG.game.lensUI.hub(s);
      if (view === 'music' || view === 'system') return;
      let html = '';
      if (view === 'app') {
        if (appId==='pulse') {
          const tab=sub.pulse;
          html=head('NIT 校园圈')+tabs([{id:'letters',name:'来信'},{id:'flags',name:'Flag'},
            {id:'daily',name:'日报'},{id:'weekly',name:'周报'}],tab,'data-tab')+NLGG.game.pulseUI.render(s,tab);
        }
        else if (appId === 'edu') html = renderEdu(s);
        else if (appId === 'wechat') html = openGroup ? renderChat(s) : renderWechat(s);
        else if (appId === 'wall') html = renderWall(s);
        else if (appId === 'run') html = renderRun(s);
        else if (appId === 'food') html = renderFood(s);
        else if (appId === 'card') html = renderCard(s);
        else html = renderHome(s);
      } else if (view === 'war') {
        html=NLGG.game.factionUI.page(s,sub.war);
      } else if (view === 'skills') {
        html=NLGG.game.cultivationUI.page(s,sub.path);
      } else if (view === 'save') {
        html=head('存档 / 读档')+NLGG.game.ui.savePage();
      } else if (view === 'cursor') {
        html = renderCursors();
      } else if (view === 'messages' || view === 'unread') {
        html = renderMessages(s);
      } else {
        html = renderHome(s);
      }
      scr.innerHTML = html;
      if (s.ended) {
        for (const btn of scr.querySelectorAll('[data-act]')) {
          if (['buy','claim','order-canteen','order-delivery','appeal','giveup'].includes(btn.dataset.act)) {
            btn.disabled = true;
            btn.textContent = '已毕业';
          }
        }
      }

      const scrollEl = scr.querySelector('.ph-scroll');
      if (scrollEl) {
        if (view==='skills' && sub.skillFocus){
          const target=scrollEl.querySelector(sub.skillFocus);
          if(target){
            scrollEl.scrollTop=target.getBoundingClientRect().top-scrollEl.getBoundingClientRect().top-8;
            target.classList.add('cult-focus');
          }
        } else if (view === 'app' && appId === 'wechat' && openGroup) scrollEl.scrollTop = scrollEl.scrollHeight;
        else scrollEl.scrollTop = 0;
      }
      renderBadges();
    }

    function scheduleRender() {
      renderBadges();
      if (!isOpen || pendingRender) return;
      pendingRender = true;
      const run = function () {
        pendingRender = false;
        if (isOpen) renderScreen();
      };
      if (global.requestAnimationFrame) global.requestAnimationFrame(run);
      else setTimeout(run, 16);
    }

    /* —————————————————— 交互 —————————————————— */

    function readPulse(s,tab){
      if(tab!=='flags'&&tab!=='letters')return;
      const p=P();
      for(const m of p.list(s)){
        if(!m.read && m.goto==='pulse' && (m.kind==='flag')===(tab==='flags'))p.markRead(s,m.id);
      }
    }
    function openSkills(s,msg){
      sub.skillFocus=!msg?null:msg.kind==='achievement'?'[data-cult-medals]':'[data-cult-at="'+Number(msg.at)+'"]';
      sub.path=NLGG.game.cultivationUI.chosen(s)?.path||'study';
      view=s.cultivation?'skills':'system';
      renderScreen();
    }
    function onWar(e){
      const btn=e.target.closest('[data-war]');
      if(!btn||btn.disabled||!isOpen||!['system','war'].includes(view))return;
      const s=S(),F=NLGG.systems.factions;
      if(!F.enabled(s))return;
      const {war,target}=btn.dataset;
      if(war==='back'){view='system';renderScreen();return;}
      if(war==='open'||war==='tab'){
        view='war';sub.war=target||'map';renderScreen();return;
      }
      if(view!=='war'||document.querySelector('#map.is-moving'))return;
      const scroll=$('.ft-body')?.scrollTop||0;
      if(war==='capture'){
        closePhone();NLGG.game.sandbox.focus(true);return;
      }
      if(war==='provoke'&&!NLGG.game.sandbox.atSite()){phToast('先在地图走到据点','err');return;}
      const text=F.command(s,war,target);
      if(!text){phToast('当前条件不足，请查看据点与冷却','err');return;}
      NLGG.game.ui.refresh();
      const saved=NLGG.game.ui.autosave();
      renderScreen();
      $('.ft-body').scrollTop=scroll;
      if(saved&&(!saved.ok||!saved.persisted))phToast('行动已生效，存储不可用','err');
      else phToast(text,'ok');
    }
    function onCultivation(e){
      const btn=e.target.closest('[data-cult-mode],[data-cult-open],[data-cult-return],[data-cult-path],[data-cult-equip]');
      if(!btn||!isOpen||btn.disabled||!['system','skills'].includes(view))return;
      const s=S(),sys=NLGG.systems.cultivation, d=btn.dataset;
      sub.skillFocus=null;
      if('cultOpen' in d)return openSkills(s);
      if('cultReturn' in d){view='system';renderScreen();return;}
      if(d.cultPath){sub.path=d.cultPath;renderScreen();return;}
      const change='cultMode' in d;
      const ok=change?sys.setMode(s,d.cultMode==='true'):sys.equip(s,d.cultEquip);
      if(!ok)return;
      if(change)NLGG.game.ui.refresh();
      const saved=NLGG.game.ui.autosave();
      renderScreen();
      if(saved && (!saved.ok||!saved.persisted))phToast('当前页已生效，未能写入浏览器存储','err');
      else phToast(change?(sys.enabled(s)?'已开启 · 选择化身，直接上地图':'已切回正常模式'):'已装备 · '+sys.node(s,d.cultEquip).title,'ok');
    }
    function openApp(id, groupId) {
      const s = S();
      if (!s || !id) return;
      const p = P();
      if(id==='collection'){
        NLGG.game.collectionUI.open('hall');
        if(!isOpen && p.markAppRead(s,id))saveSoon();
        return;
      }
      if(id==='pulse'){
        view='app';appId=id;openGroup='';
        sub.pulse=groupId==='flags'||groupId==='letters'?groupId:NLGG.systems.pulse.active(s)?'letters':s.ended?'weekly':'flags';
        readPulse(s,sub.pulse);
        saveSoon();
        renderScreen();
        return;
      }
      if (p.isUnlocked && !p.isUnlocked(s, id)) { phToast('这个 App 还没解锁', 'err'); return; }
      view = 'app';
      appId = id;
      openGroup = groupId || '';
      crash = null;
      draft = '';
      if(id==='card'){ledgerFilter='all';ledgerPage=0;}
      if (id === 'edu') { sub.edu = 'timetable'; sub.eduDay = -1; }
      p.markAppRead(s, id);
      if (openGroup) p.groupMessages(s, openGroup);
      saveSoon();
      renderScreen();
    }

    function sendChat(text) {
      const s = S();
      const p = P();
      if (!s || !p || !openGroup) return;
      const value = text != null ? text : draft;
      if (!String(value || '').trim()) { phToast('说点什么吧', 'err'); return; }
      const res = p.sendGroup(s, openGroup, value);
      if (!res.ok) { phToast(res.msg || '发送失败', 'err'); return; }
      NLGG.audioUI?.sync(s,'social');
      draft = '';
      if (res.msg) phToast(res.msg, 'ok');
      saveSoon();
      renderScreen();
    }

    function handleAct(name, el, timing) {
      const s = S();
      const p = P();
      if (!s || !p) return;
      const id = el.getAttribute('data-id') || '';
      const ok = function (res, afterRefresh) {
        phToast((res && res.msg) || '', res && res.ok ? 'ok' : 'err');
        if (res && res.ok) {
          if (afterRefresh && NLGG.game.ui && NLGG.game.ui.refresh) NLGG.game.ui.refresh();
          saveSoon();
        }
        renderScreen();
      };

      if(name==='pulse-reply'){
        const answer=NLGG.systems.pulse.reply(s,Number(id),Number(el.dataset.index));
        if(!answer){renderScreen();return;}
        NLGG.game.ui.refresh('social');
        phToast(answer.gain,'ok');
        saveSoon();
        renderScreen();
        return;
      }
      if (name==='mini-pick' || name==='mini-run') {
        if (s.ended || s.pendingEvent || !NLGG.game.micro || $('#phone-screen .nit-mini')) return;
        const box=document.createElement('div'), run=name==='mini-run';
        el.after(box);
        el.hidden=true;
        $('#phone-screen').querySelectorAll('[data-act]').forEach(b=>b.disabled=true);
        NLGG.game.micro.mount(box,run?'beat':'pick',{phone:true,done(result){
          if (!isOpen || S()!==s || !box.isConnected) return;
          if (result==='skip' || s.ended || s.pendingEvent) {renderScreen();return;}
          handleAct(run?'run':'pick-course',el,result);
        }});
        return;
      }
      if (name === 'attend-course') return NLGG.game.ui.goClass();
      if (name === 'edu-day') {
        sub.eduDay = parseInt(el.getAttribute('data-day'), 10) || 0;
        renderScreen();
        return;
      }
      if (name === 'pick-course' || name === 'retry-pick') {
        const cid = name === 'retry-pick' ? (crash && crash.courseId) : id;
        if (!cid) return;
        const res = p.pickCourse(s, cid, timing==='win');
        if (res.crash) {
          const c = p.coursesOf(s).find(function (x) { return x.id === cid; });
          crash = { courseId: cid, name: c ? c.name : cid };
        } else {
          crash = null;
        }
        if (timing && (res.ok || res.crash)) {
          res.msg=(timing==='win'?'命中 · 拥堵概率减半。':'失手 · 按普通概率抢课。')+res.msg;
          NLGG.game.engine.recordUpdate(res.msg);
        }
        phToast(res.msg || '', res.ok ? 'ok' : 'err');
        if (res.ok || res.crash) saveSoon();
        renderScreen();
        return;
      }
      if (name === 'dismiss-crash') { crash = null; renderScreen(); return; }
      if (name === 'leave-group') { openGroup = ''; draft = ''; renderScreen(); return; }
      if (name === 'like') {
        const res = p.likePost(s, id);
        if (!res.ok) phToast(res.msg || '操作失败', 'err');
        renderScreen();
        return;
      }
      if (name === 'buy') { ok(p.buyPost(s, id), true); return; }
      if (name === 'claim') { ok(p.claimPost(s, id), true); return; }
      if (name === 'run') {
        const res=p.runCheckin(s);
        if(timing && res.ok){
          let feedback='失拍 · 照常打卡，无额外奖励。';
          if(timing==='win'){
            const bonus=NLGG.systems.settlement.applyDeltas(s.attrs,{mood:1});
            s.attrs=bonus.attrs;
            feedback='合拍 · '+(bonus.deltas.mood?'心情 +1。':'心情已满。');
          }
          res.msg=feedback+res.msg;
          NLGG.game.engine.recordUpdate(res.msg);
        }
        ok(res,true);
        return;
      }
      if (name === 'order-canteen') {
        ok(p.orderFood(s, { kind: 'canteen', shopId: el.getAttribute('data-shop'), dishId: el.getAttribute('data-dish') }), true);
        return;
      }
      if (name === 'order-delivery') {
        ok(p.orderFood(s, { kind: 'delivery', shopId: el.getAttribute('data-shop') }), true);
        return;
      }
      if (name === 'appeal') { ok(p.appealOrder(s, id, 'appeal'), true); return; }
      if (name === 'giveup') { ok(p.appealOrder(s, id, 'giveup'), true); return; }
      if(name==='campus-buy'){
        const result=NLGG.systems.economy.buy(s,id);
        if(result.ok){ledgerFilter='all';ledgerPage=0;}
        ok(result,true);return;
      }
      if(name==='bill-filter'||name==='bill-prev'||name==='bill-next'){
        if(name==='bill-filter'){ledgerFilter=id;ledgerPage=0;}
        else ledgerPage+=name==='bill-prev'?-1:1;
        renderScreen();
        const bar=document.querySelector('.bill-filter');
        if(bar)bar.closest('.ph-scroll').scrollTop=bar.offsetTop-bar.closest('.ph-scroll').offsetTop;
        return;
      }
      if (name === 'card-lost') { ok(p.toggleCardLost(s), false); return; }
    }

    function saveSoon() {
      if (NLGG.game.ui && NLGG.game.ui.autosave) NLGG.game.ui.autosave();
    }

    function onClick(ev) {
      const t = ev.target;
      if (!t || !t.closest) return;
      const slotButton=t.closest('[data-slot-op],[data-slot-confirm],[data-slot-cancel]');
      if(slotButton && isOpen && view==='save'){
        NLGG.game.ui.onSlotButton(slotButton);
        renderScreen();
        $('#phone-screen [data-slot-cancel]')?.focus({preventScroll:true});
        return;
      }
      const choice = t.closest('[data-theme-choice]');
      if (choice) {
        const saved = NLGG.cursors.select(choice.dataset.themeChoice);
        for (const item of document.querySelectorAll('#phone-screen [data-theme-choice]')) {
          item.setAttribute('aria-pressed', String(item === choice));
        }
        const name = choice.querySelector('b').textContent;
        $('#cursor-status').textContent = '已切换到' + name + (saved ? '，所有存档共用。' : '，当前浏览器无法保存设置。');
        return;
      }
      const el = t.closest('[data-open-app],[data-back],[data-view],[data-mark-all],[data-msg-id],[data-tab],[data-group],[data-send-chat],[data-quick],[data-act]');
      if (!el) return;

      const s = S();
      const p = P();
      if (!s || !p) return;

      if (el.hasAttribute('data-open-app')) { openApp(el.getAttribute('data-open-app')); return; }
      if (el.hasAttribute('data-back')) { NLGG.game.ui.resetSavePage(); view = 'home'; appId = ''; openGroup = ''; crash = null; draft = ''; renderScreen(); return; }
      if (el.hasAttribute('data-view')) { view = el.getAttribute('data-view'); appId = ''; openGroup = ''; crash = null; renderScreen(); return; }
      if (el.hasAttribute('data-mark-all')) {
        const n = p.markAllRead(s);
        phToast(n ? '已把 ' + n + ' 条消息标为已读' : '没有未读消息', n ? 'ok' : '');
        saveSoon();
        renderScreen();
        return;
      }
      if (el.hasAttribute('data-msg-id')) {
        const mid = el.getAttribute('data-msg-id');
        const m = p.list(s).find(function (x) { return x.id === mid; });
        p.markRead(s, mid);
        saveSoon();
        if (m?.goto==='war') {
          view=NLGG.systems.factions.enabled(s)?'war':'system';sub.war='news';renderScreen();return;
        }
        if (m?.goto==='skills') {openSkills(s,m);return;}
        if (m?.goto==='pulse') {openApp('pulse',m.kind==='flag'?'flags':'letters');return;}
        if (m?.goto === 'career') { closePhone(); NLGG.game.ui.openCareer(); return; }
        if (m?.goto === 'collection') { closePhone(); NLGG.game.collectionUI.open(); return; }
        if (m && m.goto) openApp(m.goto, m.group || '');
        else renderScreen();
        return;
      }
      if (el.hasAttribute('data-tab')) {
        sub[appId] = el.getAttribute('data-tab');
        if(appId==='pulse'){readPulse(s,sub.pulse);saveSoon();}
        renderScreen();
        return;
      }
      if (el.hasAttribute('data-group')) {
        openGroup = el.getAttribute('data-group');
        draft = '';
        p.groupMessages(s, openGroup);
        saveSoon();
        renderScreen();
        return;
      }
      if (el.hasAttribute('data-send-chat')) { sendChat(); return; }
      if (el.hasAttribute('data-quick')) { sendChat(el.getAttribute('data-quick')); return; }
      if (el.hasAttribute('data-act')) { handleAct(el.getAttribute('data-act'), el); return; }
    }

    function init() {
      if (inited) return;
      inited = true;
      $('#phone-panel').addEventListener('click',onCultivation);
      $('#phone-panel').addEventListener('click',onWar);
      $('#cult-hub').addEventListener('click',e=>{
        const enter=e.target.closest('[data-enter]');
        if(enter&&isOpen&&view==='system')return NLGG.game.mischiefUI.enter(enter.dataset.enter);
        const button=e.target.closest('[data-lens-open]');
        if(button&&isOpen&&view==='system')NLGG.game.lensUI.open(button.dataset.lensOpen);
      });
      $('#hub-version').textContent = 'v' + NLGG.meta.version;
      $('#phone-nav').addEventListener('click', event => {
        const tab = event.target.closest('[data-hub]');
        if (!tab) return;
        NLGG.game.ui.resetSavePage();
        view = tab.dataset.hub;
        if(view==='system')$('#phone-system .ph-scroll').scrollTop=0;
        appId = openGroup = draft = '';
        crash = null;
        renderScreen();
      });
      const btn = $('#btn-phone');
      if (btn) btn.addEventListener('click', toggle);
      const fab = $('#phone-fab');
      if (fab) {
        fab.addEventListener('click', toggle);
        // 窄屏地图占满页面宽度。浮钮碰到地图时停靠在工具行末尾。
        const map = $('#map');
        let frame = 0;
        function placeShortcut() {
          frame = 0;
          if (isOpen) return;
          const bounds = map.getBoundingClientRect();
          const y = global.innerHeight - parseFloat(getComputedStyle(fab).bottom);
          const touches = bounds.right >= global.innerWidth - fab.offsetWidth - 18 &&
            bounds.bottom >= y - fab.offsetHeight - 4 && bounds.top <= y + 3;
          const lift = touches ? Math.max(0, y - bounds.top + 5) : 0;
          fab.style.setProperty('--dock-offset', -lift + 'px');
        }
        function scheduleShortcut() {
          if (!frame) frame = global.requestAnimationFrame(placeShortcut);
        }
        global.addEventListener('scroll', scheduleShortcut, {passive:true});
        global.addEventListener('resize', scheduleShortcut);
        if (global.ResizeObserver) {
          const observer = new ResizeObserver(scheduleShortcut);
          observer.observe(map);
          observer.observe(fab);
          observer.observe(map.closest('.s3-map-card'));
        }
        scheduleShortcut();
      }
      const close = $('#phone-close');
      if (close) close.addEventListener('click', closePhone);

      const scr = $('#phone-screen');
      if (scr) {
        scr.addEventListener('click', onClick);
        scr.addEventListener('input', function (ev) {
          if (ev.target && ev.target.id === 'phone-chat-input') draft = ev.target.value;
        });
        scr.addEventListener('keydown', function (ev) {
          if (ev.target && ev.target.id === 'phone-chat-input' && ev.key === 'Enter') {
            ev.preventDefault();
            sendChat();
          }
        });
      }
      document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape' && isOpen && $('#s3-modal').hidden) closePhone();
      });

      const p = P();
      if (p && p.on) p.on(scheduleRender);
      renderBadges();
    }

    return {
      init: init,
      open: openPhone,
      openChat: function (group) {
        if (!isOpen) openPhone();
        openApp('wechat',group);
      },
      openSchedule: function () {
        if (!isOpen) openPhone();
        openApp('edu');
      },
      openRun: function () { if (!isOpen) openPhone(); openApp('run'); },
      close: closePhone,
      toggle: toggle,
      isOpen: function () { return isOpen; },
      refresh: scheduleRender,
      onStateReplaced: onStateReplaced
    };
  })();

  NLGG.game = NLGG.game || {};
  NLGG.game.phoneUI = PhoneUI;
})(window);
