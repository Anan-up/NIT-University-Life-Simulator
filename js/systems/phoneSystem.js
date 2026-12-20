/**
 * 系统：游戏内手机 / 通知（PhoneSystem · 阶段8 · P0 拓展）
 * ------------------------------------------------------------------
 * 只读写 state.phone（随存档整体序列化，不改存档版本），不碰时间 / 属性 / 事件核心规则。
 * 唯一会动到的属性是「校园卡消费」：通过 SettlementSystem.applyDeltas 走同一套上下限。
 *
 * state.phone 结构（见 defaults）：
 *   unlocked   已解锁 App（默认 6 个，随存档保存）
 *   msgs       通知中心消息（**最新在前**，最多 msgMax=60 条，超出丢最旧）
 *   unread     { total, byApp } 未读缓存（任何变更后 recalcUnread 重算，保证与 msgs 一致）
 *   seq        消息自增序号（id = 'm' + seq）
 *   groups     { class / dorm / club / counselor } 群消息（每群最多 40 条）
 *   courses    { picked, crash, attempts, lastAttempt, slotKey, slotCount } 选课 / 抢课崩溃
 *   wall       { liked, bought, claimed } 表白墙 / 集市互动记录
 *   run        { km, runs, weeks, lastSlot, log } 校园跑打卡
 *   food       { orders, seq, lastOrderSlot } 订单（最多 12 单）
 *   card       { log, lost } 校园卡流水（最多 30 条）
 *   marks      { lastTermNotice, lastWeekKey } 跨学期 / 跨周去重标记
 *
 * 防无限增长：msgs 60 / 群 40 / 卡流水 30 / 订单 12 / 跑步日志 10；
 *   每时间槽限：抢课 6 次、点餐 1 单、校园跑 1 次、每群发言 3 条；自动消息按周去重。
 *
 * 对外接口（NLGG.systems.phone）：
 *   init(cfg) / conf()
 *   defaults(state) / ensure(state)
 *   push(state, msg) / list(state, filter) / unreadOf(state, app?)
 *   markRead(state, id) / markAppRead(state, app) / markAllRead(state)
 *   —— 教务：timetableOf / gradesOf / coursesOf / pickCourse
 *   —— 微信群：groupList / groupMessages / sendGroup / groupName
 *   —— 集市：wallPosts / likePost / buyPost / claimPost
 *   —— 校园跑：runStatus / runCheckin
 *   —— 外卖：foodMenu / orderFood / ordersOf / appealOrder
 *   —— 校园卡：cardInfo / toggleCardLost / cardLog
 *   —— 生命周期钩子（引擎调用）：onSlotAdvance(state, prevSlot) / onEventTriggered(state, ev, opts)
 *   —— 订阅：on(fn) / off(fn)
 */
(function (global) {
  'use strict';

  const NLGG = global.NLGG;

  const PhoneSystem = (function () {
    let cfg = null;
    const listeners = [];

    const MSG_MAX_FALLBACK = 60;
    const GROUP_MAX = 40;
    const CARD_LOG_MAX = 30;
    const RUN_LOG_MAX = 10;
    const ORDERS_MAX = 12;
    const PICK_PER_SLOT = 6;
    const SEND_PER_SLOT = 3;

    function conf() {
      if (!cfg) cfg = (NLGG.data && NLGG.data.phone) || null;
      return cfg;
    }

    function msgMax() {
      const c = conf();
      return (c && c.msgMax) || MSG_MAX_FALLBACK;
    }

    function nowSlot() {
      const t = NLGG.systems && NLGG.systems.time;
      if (t && t.isReady && t.isReady()) return t.now();
      return null;
    }

    function slotPos(state) {
      const s = nowSlot();
      return s ? s.position : (state && typeof state.timeIndex === 'number' ? state.timeIndex : 0);
    }

    function fmtSlot(slot) {
      if (!slot) return '开学';
      const names = { morning: '上午', afternoon: '下午', evening: '晚上', weekend: '周末' };
      if (slot.kind === 'weekend') return slot.termLabel + ' · 第' + slot.weekIndex + '周 · 周末';
      return slot.termLabel + ' · 第' + slot.weekIndex + '周 ' + (slot.dayLabel || '') + ' · ' + (names[slot.slot] || slot.slot);
    }

    function slotKeyNow() {
      const s = nowSlot();
      if (!s) return '0-0-0';
      return s.position + '';
    }

    function weekKeyNow(state) {
      const s = nowSlot();
      if (!s) return (state.termIndex || 1) + '-1';
      return s.termIndex + '-' + s.weekIndex;
    }

    function rng(state, salt) {
      return NLGG.util.mulberry32(String((state && state.seed) || '0') + '|' + salt);
    }

    function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

    function emit(phone) {
      listeners.forEach(function (fn) {
        try { fn(phone); } catch (e) { /* 订阅方异常不影响主流程 */ }
      });
    }

    /* —————————————————— 默认结构 & 补齐 —————————————————— */

    function defaults(state) {
      const c = conf() || {};
      const unlocked = (c.apps || []).map(function (a) { return a.id; });
      return {
        version: 1,
        unlocked: unlocked,
        msgs: [],
        unread: { total: 0, byApp: {} },
        seq: 0,
        groups: {},
        courses: { picked: [], crash: 0, attempts: 0, lastAttempt: null, slotKey: '', slotCount: 0 },
        grades: null,
        wall: { liked: [], bought: [], claimed: [] },
        run: { km: 0, runs: 0, weeks: {}, lastSlot: -1, termKey: 0, log: [] },
        food: { orders: [], seq: 0, lastOrderSlot: -1 },
        card: { log: [], lost: false },
        marks: { lastTermNotice: 0, lastWeekKey: '' },
        fresh: true
      };
    }

    function pushRaw(state, phone, opts) {
      const o = opts || {};
      const now = nowSlot();
      // 延迟结算的消息按实际触发时段显示，不能把上一天的选择标为今天。
      const slot = now && Number.isInteger(o.at) && o.at !== now.position
        ? NLGG.systems.time.peek(o.at - now.position) || now : now;
      phone.seq = (phone.seq || 0) + 1;
      const msg = {
        id: 'm' + phone.seq,
        app: o.app || 'system',
        group: o.group || null,
        kind: o.kind || 'notice',
        ...(o.eventId ? { eventId:o.eventId } : {}),
        title: String(o.title || '通知'),
        text: String(o.text || ''),
        at: o.at ?? slot?.position ?? state?.timeIndex ?? 0,
        atLabel: o.atLabel || (slot ? fmtSlot(slot) : ((state && state.termLabel) || '开学')),
        read: !!o.read,
        goto: o.goto || null
      };
      phone.msgs.unshift(msg);
      return msg;
    }

    function recalcUnread(phone) {
      let total = 0;
      const by = {};
      (phone.msgs || []).forEach(function (m) {
        if (m && !m.read) {
          total++;
          by[m.app] = (by[m.app] || 0) + 1;
        }
      });
      phone.unread = { total: total, byApp: by };
      return phone.unread;
    }

    function trim(phone) {
      const max = msgMax();
      if (phone.msgs.length > max) phone.msgs.length = max;
      Object.keys(phone.groups || {}).forEach(function (gid) {
        const g = phone.groups[gid];
        if (g && Array.isArray(g.msgs) && g.msgs.length > GROUP_MAX) g.msgs = g.msgs.slice(-GROUP_MAX);
        if (g?.msgs) g.unread=Math.min(g.msgs.length,Math.max(0,g.unread||0));
      });
      if (phone.card.log.length > CARD_LOG_MAX) phone.card.log.length = CARD_LOG_MAX;
      if (phone.run.log.length > RUN_LOG_MAX) phone.run.log.length = RUN_LOG_MAX;
      const oMax = (conf() && conf().food && conf().food.maxOrders) || ORDERS_MAX;
      if (phone.food.orders.length > oMax) phone.food.orders.length = oMax;
    }

    /**
     * 补齐 state.phone（幂等）：新档 / 旧档 / 读档都会经过这里。
     * 已有 phone 不会重置，只补缺失字段；首次创建会写入 2 条欢迎未读 + 各群 seed 消息。
     */
    function ensure(state) {
      if (!state || typeof state !== 'object') return null;
      const c = conf() || {};
      const base = defaults(state);
      let phone = state.phone;
      const first = !phone || typeof phone !== 'object';
      if (first) {
        phone = base;
        state.phone = phone;
      } else {
        if (!Array.isArray(phone.unlocked)) phone.unlocked = base.unlocked.slice();
        base.unlocked.forEach(function (id) { if (phone.unlocked.indexOf(id) < 0) phone.unlocked.push(id); });
        if (!Array.isArray(phone.msgs)) phone.msgs = [];
        if (!phone.unread || typeof phone.unread !== 'object') phone.unread = { total: 0, byApp: {} };
        if (typeof phone.seq !== 'number') phone.seq = phone.msgs.length;
        if (!phone.groups || typeof phone.groups !== 'object') phone.groups = {};
        phone.courses = Object.assign({}, base.courses, phone.courses || {});
        if (!Array.isArray(phone.courses.picked)) phone.courses.picked = [];
        phone.wall = Object.assign({}, base.wall, phone.wall || {});
        ['liked', 'bought', 'claimed'].forEach(function (k) {
          if (!Array.isArray(phone.wall[k])) phone.wall[k] = [];
        });
        phone.run = Object.assign({}, base.run, phone.run || {});
        if (!phone.run.weeks || typeof phone.run.weeks !== 'object') phone.run.weeks = {};
        if (!Array.isArray(phone.run.log)) phone.run.log = [];
        phone.food = Object.assign({}, base.food, phone.food || {});
        if (!Array.isArray(phone.food.orders)) phone.food.orders = [];
        phone.card = Object.assign({}, base.card, phone.card || {});
        if (!Array.isArray(phone.card.log)) phone.card.log = [];
        phone.marks = Object.assign({}, base.marks, phone.marks || {});
      }

      // 群：只补缺的群；已有群不重置
      (c.groups || []).forEach(function (g) {
        if (!phone.groups[g.id]) {
          const seed = (c.groupSeed && c.groupSeed[g.id]) || [];
          phone.groups[g.id] = {
            msgs: seed.map(function (m, i) {
              return { from: m.from, text: m.text, mine: false, at: 0, atLabel: '开学' };
            }),
            unread: first ? 1 : 0,
            slotKey: '',
            slotCount: 0
          };
        } else {
          const grp = phone.groups[g.id];
          if (!Array.isArray(grp.msgs)) grp.msgs = [];
          if (typeof grp.unread !== 'number') grp.unread = 0;
        }
      });

      // 校园卡初始流水：只在完全没有记录时补一条开学充值
      if (!phone.card.log.length) {
        const bal = Math.round((state.attrs && state.attrs.money) || 0);
        phone.card.log.push({ t: '开学', text: '家长打款 · 校园卡充值', delta: bal, balance: bal });
      }

      // 新档欢迎通知（两条未读，给红点一个初始状态）
      if (first || phone.fresh) {
        phone.fresh = false;
        (c.welcome || []).forEach(function (w) {
          const course = w.app === 'edu' && NLGG.systems.academics?.generate(state,state.termIndex || 1)?.grid[0][0];
          pushRaw(state, phone, course ? {...w,goto:'edu',
            text:state.majorName + '模拟课表已发布。周一早八 ' + course.name + ' · ' + course.place} : w);
        });
      }

      trim(phone);
      recalcUnread(phone);
      return phone;
    }

    /* —————————————————— 通知中心 —————————————————— */

    function push(state, opts) {
      const phone = ensure(state);
      if (!phone) return null;
      const msg = pushRaw(state, phone, opts);
      trim(phone);
      recalcUnread(phone);
      emit(phone);
      return msg;
    }

    function list(state, filter) {
      const phone = ensure(state);
      if (!phone) return [];
      const f = filter || {};
      return phone.msgs.filter(function (m) {
        if (f.app && m.app !== f.app) return false;
        if (f.onlyUnread && m.read) return false;
        return true;
      }).map(function (m) { return Object.assign({}, m); });
    }

    function unreadOf(state, app) {
      const phone = ensure(state);
      if (!phone) return 0;
      if (app) return (phone.unread.byApp && phone.unread.byApp[app]) || 0;
      return phone.unread.total || 0;
    }

    function markRead(state, id) {
      const phone = ensure(state);
      if (!phone) return false;
      let changed = false;
      phone.msgs.forEach(function (m) {
        if (m.id === id && !m.read) { m.read = true; changed = true; }
      });
      if (changed) { recalcUnread(phone); emit(phone); }
      return changed;
    }

    function markAppRead(state, app) {
      const phone = ensure(state);
      if (!phone) return 0;
      let n = 0;
      phone.msgs.forEach(function (m) {
        if (m.app === app && !m.read) { m.read = true; n++; }
      });
      if (n) { recalcUnread(phone); emit(phone); }
      return n;
    }

    function markAllRead(state) {
      const phone = ensure(state);
      if (!phone) return 0;
      let n = 0;
      phone.msgs.forEach(function (m) {
        if (!m.read) { m.read = true; n++; }
      });
      recalcUnread(phone);
      if (n) emit(phone);
      return n;
    }

    /* —————————————————— 教务系统 —————————————————— */

    function timetableOf(state) {
      const c = conf() || {};
      const grade = clamp(state.grade || 1, 1, 4);
      const grid = NLGG.systems.academics?.visibleGrid(state) || (c.timetable && c.timetable[grade]) || [];
      const slot = nowSlot();
      let now = null;
      if (slot && slot.kind === 'action' && typeof slot.dayIndex === 'number') {
        const si = slot.slot === 'morning' ? 0 : (slot.slot === 'afternoon' ? 1 : 2);
        if (slot.dayIndex >= 0 && slot.dayIndex < 5) now = { d: slot.dayIndex, s: si };
      }
      return {
        grade: grade,
        days: c.dayNames || ['周一', '周二', '周三', '周四', '周五'],
        slots: c.slotNames || ['上午', '下午', '晚上'],
        grid: grid,
        now: now
      };
    }

    function gradesOf(state) {
      const attrs = state.attrs || {};
      const done = Math.max(0, Math.min(8, state.termsFinished || 0));
      const labels = ['大一上', '大一下', '大二上', '大二下', '大三上', '大三下', '大四上', '大四下'];
      const list = [];
      for (let t = done; t >= 1; t--) {
        const grade = Math.floor((t - 1) / 2) + 1;
        const grid = NLGG.systems.academics?.generate(state,t)?.grid || (conf().timetable && conf().timetable[grade]) || [];
        const names = [];
        grid.forEach(function (day) {
          (day || []).forEach(function (cell) {
            if (cell && names.indexOf(cell.name) < 0 && cell.name !== '晚自习' && cell.name !== '社团活动') names.push(cell.name);
          });
        });
        const pick = names.slice(0, 4);
        if (!pick.length) pick.push('专业导论', '大学英语', '体育', '思政实践');
        const gpa = typeof attrs.gpa === 'number' ? attrs.gpa : 2.5;
        const courses = pick.map(function (name, i) {
          const r = rng(state, 'grade|' + t + '|' + name + '|' + i)();
          let score = Math.round(60 + gpa * 8 + (r - 0.5) * 14);
          score = clamp(score, 60, 100);
          return { name: name, score: score };
        });
        const avg = Math.round(courses.reduce(function (s, x) { return s + x.score; }, 0) / courses.length * 10) / 10;
        list.push({ termIndex: t, termLabel: labels[t - 1] || ('第' + t + '学期'), courses: courses, avg: avg });
      }
      return { list: list, gpa: attrs.gpa, note: list.length ? '' : '本学期成绩还没出，期末考试结束后公布。' };
    }

    function courseById(id) {
      return ((conf() && conf().courses) || []).find(function (x) { return x.id === id; }) || null;
    }

    function coursesOf(state) {
      const phone = ensure(state);
      const term = state.termIndex || 1;
      return ((conf() && conf().courses) || []).filter(function (c) {
        return (c.terms || []).indexOf(term) >= 0;
      }).map(function (c) {
        const r = rng(state, 'cap|' + c.id)();
        const cap = c.hot ? 40 : 60;
        return {
          id: c.id, name: c.name, teacher: c.teacher, credit: c.credit, kind: c.kind, hot: !!c.hot,
          cap: cap,
          taken: Math.floor(cap * (c.hot ? 0.88 : 0.55) + r * 4),
          selected: phone.courses.picked.indexOf(c.id) >= 0
        };
      });
    }

    function pickCourse(state, courseId, timedHit=false) {
      const phone = ensure(state);
      const c = courseById(courseId);
      if (!phone || !c) return { ok: false, msg: '课程不存在' };
      const term = state.termIndex || 1;
      if ((c.terms || []).indexOf(term) < 0) return { ok: false, msg: '本学期未开设这门课' };
      if (phone.courses.picked.indexOf(courseId) >= 0) return { ok: false, already: true, msg: '这门课已经选上了' };

      const key = slotKeyNow();
      if (phone.courses.slotKey !== key) { phone.courses.slotKey = key; phone.courses.slotCount = 0; }
      if (phone.courses.slotCount >= PICK_PER_SLOT) {
        return { ok: false, limited: true, msg: '这个时段抢课次数太多了，歇一会儿再试' };
      }
      phone.courses.slotCount++;
      phone.courses.attempts++;

      const r = rng(state, 'pick|' + courseId + '|' + key + '|' + phone.courses.attempts)();
      const crash = r < (c.hot ? 0.55 : 0.28) * (timedHit ? 0.5 : 1);

      if (crash) {
        phone.courses.crash++;
        phone.courses.lastAttempt = { courseId: courseId, ok: false, crash: true, at: slotPos(state) };
        push(state, {
          app: 'edu', kind: 'alert', title: '教务系统崩溃（502）',
          text: '抢「' + c.name + '」时教务系统开小差了，页面一片白屏，请稍后重试。', goto: 'edu'
        });
        return { ok: false, crash: true, msg: '教务系统崩溃（502），请重试' };
      }

      phone.courses.picked.push(courseId);
      phone.courses.lastAttempt = { courseId: courseId, ok: true, crash: false, at: slotPos(state) };
      push(state, {
        app: 'edu', kind: 'notice', title: '选课成功',
        text: '已选上「' + c.name + '」· ' + c.teacher + ' · ' + c.credit + ' 学分。', goto: 'edu'
      });
      return { ok: true, crash: false, msg: '选课成功：' + c.name };
    }

    /* —————————————————— 微信群 —————————————————— */

    function groupMeta(gid) {
      return ((conf() && conf().groups) || []).find(function (g) { return g.id === gid; }) || null;
    }

    function groupName(state, g) {
      if (!g) return '';
      if (g.id === 'class') return (state.majorName || '本专业') + ' · 班级群';
      if (g.id === 'dorm') return (state.dormNo ? state.dormNo + '#' : '宿舍') + ' 宿舍群';
      if(g.id==='club' && state.life?.club.kind) return NLGG.data.campusLife.clubs[state.life.club.kind]+' · 社团群';
      return g.name;
    }

    function groupList(state) {
      const phone = ensure(state);
      return ((conf() && conf().groups) || []).map(function (g) {
        const st = phone.groups[g.id] || { msgs: [], unread: 0 };
        const last = st.msgs.length ? st.msgs[st.msgs.length - 1] : null;
        return {
          id: g.id, name: groupName(state, g), desc: g.id==='club' && state.life ?
            NLGG.data.campusLife.roles[state.life.club.role]+' · 活跃度 '+state.life.club.activity : g.desc, icon: g.icon,
          unread: st.unread || 0, count: st.msgs.length,
          last: last ? { from: last.mine ? '我' : last.from, text: last.text, atLabel: last.atLabel } : null
        };
      });
    }

    function groupMessages(state, gid) {
      const phone = ensure(state);
      const st = phone.groups[gid];
      if (!st) return [];
      st.unread = 0;
      return st.msgs.map(function (m) { return Object.assign({}, m); });
    }

    function sendGroup(state, gid, text) {
      const phone = ensure(state);
      const st = phone.groups[gid];
      const meta = groupMeta(gid);
      if (!st || !meta) return { ok: false, msg: '群不存在' };
      const content = String(text == null ? '' : text).trim().slice(0, 60);
      if (!content) return { ok: false, msg: '说点什么吧' };
      const key = slotKeyNow();
      if (st.slotKey !== key) { st.slotKey = key; st.slotCount = 0; }
      if (st.slotCount >= SEND_PER_SLOT) return { ok: false, limited: true, msg: '这个时段在这个群说得够多了' };
      st.slotCount++;

      st.msgs.push({ from: '我', text: content, mine: true, at: slotPos(state), atLabel: fmtSlot(nowSlot()) });

      const replies = [];
      if (gid !== 'counselor') {
        const r = rng(state, 'reply|' + gid + '|' + key + '|' + st.msgs.length)();
        if (r < 0.65) {
          const pool = (conf().groupReplyPool || ['哈哈', '收到']);
          const whoPool = gid === 'class' ? ['班长', '学委', '同学'] : (gid === 'dorm' ? ['陈晨', '方杰', '许嘉'] : ['社长', '学姐', '社员']);
          const who = whoPool[Math.floor(rng(state, 'who|' + gid + '|' + st.msgs.length)() * whoPool.length) % whoPool.length];
          const line = pool[Math.floor(rng(state, 'line|' + gid + '|' + st.msgs.length)() * pool.length) % pool.length];
          st.msgs.push({ from: who, text: line, mine: false, at: slotPos(state), atLabel: fmtSlot(nowSlot()) });
          replies.push({ from: who, text: line });
        }
      }
      st.unread = 0;
      trim(phone);
      emit(phone);
      return { ok: true, replies: replies, msg: replies.length ? replies[0].from + '：' + replies[0].text : '' };
    }

    /** 跨周自动群消息（每群 1 条；不进入通知中心，只增加群未读） */
    function weeklyChatter(state, phone, slot) {
      const cfgObj = conf() || {};
      const wk = slot.termIndex + '-' + slot.weekIndex;
      ((cfgObj.groups) || []).forEach(function (g) {
        const st = phone.groups[g.id];
        if (g.id==='club' && state.life && ['left','none'].includes(state.life.club.role)) return;
        const pool = (cfgObj.groupWeekly && cfgObj.groupWeekly[g.id]) || [];
        if (!st || !pool.length) return;
        const r = rng(state, 'weekly|' + g.id + '|' + wk)();
        let i = Math.floor(r * pool.length) % pool.length;
        if ((g.id==='club'||g.id==='dorm') && st.msgs.at(-1)?.text===pool[i].text) i=(i+1)%pool.length;
        const item = pool[i];
        st.msgs.push({ from: item.from, text: item.text, mine: false, at: slot.position, atLabel: fmtSlot(slot) });
        st.unread = Math.min(GROUP_MAX,(st.unread || 0) + 1);
        if (st.msgs.length > GROUP_MAX) st.msgs = st.msgs.slice(-GROUP_MAX);
      });
    }

    /* —————————————————— 表白墙 / 集市 —————————————————— */

    function wallPosts(state, board) {
      const phone = ensure(state);
      const c = conf() || {};
      return (c.wallPosts || []).filter(function (p) {
        return !board || p.board === board;
      }).map(function (p) {
        const liked = phone.wall.liked.indexOf(p.id) >= 0;
        return {
          id: p.id, board: p.board, author: p.author, text: p.text, meta: p.meta,
          price: p.price || 0,
          likes: p.likes + (liked ? 1 : 0),
          liked: liked,
          bought: phone.wall.bought.indexOf(p.id) >= 0,
          claimed: phone.wall.claimed.indexOf(p.id) >= 0
        };
      });
    }

    function likePost(state, id) {
      const phone = ensure(state);
      const post = ((conf() || {}).wallPosts || []).find(function (p) { return p.id === id; });
      if (!post || post.board !== 'love') return { ok: false, msg: '帖子不存在' };
      const idx = phone.wall.liked.indexOf(id);
      let liked;
      if (idx >= 0) { phone.wall.liked.splice(idx, 1); liked = false; }
      else { phone.wall.liked.push(id); liked = true; }
      emit(phone);
      return { ok: true, liked: liked, likes: post.likes + (liked ? 1 : 0) };
    }

    function buyPost(state, id) {
      if (state.ended) return { ok:false, msg:'已毕业，不能再进行这项操作' };
      const phone = ensure(state);
      const post = ((conf() || {}).wallPosts || []).find(function (p) { return p.id === id; });
      if (!post || post.board !== 'market' || !post.price) return { ok: false, msg: '商品不存在' };
      if (phone.wall.bought.indexOf(id) >= 0) return { ok: false, bought: true, msg: '已经买过了' };
      if (phone.card.lost) return { ok: false, msg: '校园卡已挂失，先解挂再付款' };
      const money = (state.attrs && state.attrs.money) || 0;
      if (money < post.price) return { ok: false, msg: '余额不足，可选食堂简餐或兼职（还差 ¥' + Math.ceil(post.price - money) + '）' };

      const ap = NLGG.systems.settlement.applyDeltas(state.attrs, { money: -post.price, mood: 2 });
      state.attrs = ap.attrs;
      phone.wall.bought.push(id);
      cardLog(state, '校园集市 · ' + post.text.slice(0, 10), -post.price);
      push(state, {
        app: 'wall', kind: 'order', title: '集市交易成功',
        text: '买下「' + post.text.slice(0, 16) + '…」，花了 ¥' + post.price + '，心情 +2。', goto: 'wall'
      });
      return { ok: true, price: post.price, msg: '已买下，¥' + post.price };
    }

    function claimPost(state, id) {
      if (state.ended) return { ok:false, msg:'已毕业，不能再进行这项操作' };
      const phone = ensure(state);
      const post = ((conf() || {}).wallPosts || []).find(function (p) { return p.id === id; });
      if (!post || post.board !== 'lost') return { ok: false, msg: '帖子不存在' };
      if (phone.wall.claimed.indexOf(id) >= 0) return { ok: false, claimed: true, msg: '已经登记过了' };
      phone.wall.claimed.push(id);
      const ap = NLGG.systems.settlement.applyDeltas(state.attrs, { mood: 1 });
      state.attrs = ap.attrs;
      push(state, {
        app: 'wall', kind: 'notice', title: '失物招领 · 已登记',
        text: '「' + post.text.slice(0, 18) + '…」已登记，等失主联系。心情 +1。', goto: 'wall'
      });
      return { ok: true, msg: '已登记失物信息（心情 +1）' };
    }

    /* —————————————————— 校园跑 —————————————————— */

    function runRules(state) {
      const cfg = NLGG.data.mobility;
      if (!cfg) return conf().run;
      const c = cfg.run;
      const weeks = NLGG.systems.time.termMeta(state.termIndex).weeks.length;
      const dailyPoint=NLGG.systems.challenge?.point(state,c.points);
      const fixed=state.challenge?.id==='runner' && !!dailyPoint;
      return Object.assign({}, c, {termTargetKm: weeks * c.weekTarget * c.kmPerRun,
        dailyPoint,fixed,points:fixed?[dailyPoint]:c.points});
    }

    function runGate(s, run, c, weekCount) {
      if (!c.points) return {};
      const day = NLGG.systems.mobility.day(s);
      const last = NLGG.systems.time.peek(run.lastSlot - s.timeIndex);
      const today = run.day === day ? run.dayCount :
        (last && NLGG.systems.mobility.day(last) === day ? 1 : 0);
      const here = c.points.includes(s.nodeId);
      let reason = '';
      if (s.ended || s.pendingEvent) reason = '当前无法打卡';
      else if (weekCount >= c.weeklyLimit) reason = '本周已达上限';
      else if (today >= c.dailyLimit) reason = '今天已打卡';
      else if (!here) reason = '请先到操场';
      else if (s.attrs.energy < c.energy) reason = '精力不足，先休息';
      else if (s.slotMinutes + c.minutes >= NLGG.data.mapData.clock.slotSpan) reason = '本时段时间不足';
      return { here, reason, today, day, rules:c };
    }

    // 周末槽退出前结算，包含毕业周。达标奖励已在越过门槛时发放。
    function settleRun(s, isLastWeek) {
      const r = runStatus(s);
      if (r.weekCount < r.weekTarget) push(s, {
        app:'run', kind:'notice', goto:'run', title:'本周校园跑未达标',
        text:'第' + s.weekIndex + '周完成 ' + r.weekCount + '/' + r.weekTarget + ' 次。'
      });
      if (isLastWeek && r.km < r.termTargetKm) push(s, {
        app:'run', kind:'notice', goto:'run', title:s.termLabel + '校园跑未达标',
        text:'本学期完成 ' + r.km + '/' + r.termTargetKm + ' km。'
      });
      return r;
    }

    function runStatus(state) {
      const phone = ensure(state);
      const c = runRules(state);
      const term = state.termIndex || 1;
      if (phone.run.termKey !== term) { phone.run.termKey = term; phone.run.km = 0; }
      const wk = weekKeyNow(state);
      const weekCount = phone.run.weeks[wk] || 0;
      return {
        ...runGate(state, phone.run, c, weekCount),
        km: phone.run.km || 0,
        runs: phone.run.runs || 0,
        weekKey: wk,
        weekCount: weekCount,
        weekTarget: c.weekTarget || 3,
        termTargetKm: c.termTargetKm || 60,
        kmPerRun: c.kmPerRun || 2,
        pct: clamp(Math.round((phone.run.km || 0) / (c.termTargetKm || 60) * 100), 0, 100),
        ranThisSlot: phone.run.lastSlot === slotPos(state),
        log: (phone.run.log || []).slice(0, 10)
      };
    }

    function runCheckin(state) {
      const phone = ensure(state);
      const c = runRules(state);
      const pos = slotPos(state);
      if (phone.run.lastSlot === pos) return { ok: false, limited: true, msg: '这个时段已经打过卡了' };
      const term = state.termIndex || 1;
      if (phone.run.termKey !== term) { phone.run.termKey = term; phone.run.km = 0; }
      const wk = weekKeyNow(state);
      const before = phone.run.weeks[wk] || 0;
      const kmNow = c.kmPerRun || 2;
      let weekGain = 0, termGain = 0;
      const gainText = gain => gain ? '体质 +' + gain : '体质已达上限';

      if (c.points) {
        const gate = runGate(state, phone.run, c, before);
        if (gate.reason) return {ok:false, limited:true, msg:gate.reason};
        phone.run.day = gate.day;
        phone.run.dayCount = gate.today + 1;
        const weekBonus = before + 1 === c.weekTarget ? c.weekFitness : 0;
        const termBonus = phone.run.km < c.termTargetKm && phone.run.km + kmNow >= c.termTargetKm ? c.termFitness : 0;
        const applied = NLGG.systems.settlement.applyDeltas(state.attrs, {
          energy:-c.energy, fitness:weekBonus + termBonus
        });
        state.attrs = applied.attrs;
        // 同一趟同时达成两项目标时，实际到账先计入周奖励，再计入学期奖励。
        const gained = applied.deltas.fitness || 0;
        weekGain = Math.min(weekBonus, gained);
        termGain = gained - weekGain;
        // 与操场活动共用运动统计，避免周结误判「本周没运动」。
        [state.dayStats, state.weekStats, state.termStats].forEach(stats => {
          stats.sport = (stats.sport || 0) + 1;
        });
        state.slotMinutes += c.minutes;
        state.clock = (state.clock || 0) + c.minutes;
      }
      phone.run.lastSlot = pos;
      phone.run.runs = (phone.run.runs || 0) + 1;
      phone.run.km = Math.round(((phone.run.km || 0) + kmNow) * 10) / 10;
      phone.run.weeks[wk] = before + 1;
      phone.run.log.unshift({ t: fmtSlot(nowSlot()), node:state.nodeId, km: kmNow, week: wk });

      const weekTarget = c.weekTarget || 3;
      if (before < weekTarget && phone.run.weeks[wk] >= weekTarget) {
        push(state, {
          app: 'run', kind: 'notice', title: '校园跑周目标达成',
          text: '本周已打卡 ' + phone.run.weeks[wk] + ' 次（' + (phone.run.weeks[wk] * kmNow) + ' km）' + (c.points ? '，' + gainText(weekGain) : '，继续保持！'), goto: 'run'
        });
      }
      if (phone.run.km >= (c.termTargetKm || 60) && (phone.run.km - kmNow) < (c.termTargetKm || 60)) {
        push(state, {
          app: 'run', kind: 'notice', title: '校园跑学期目标达成',
          text: '本学期累计 ' + phone.run.km + ' km，阳光长跑达标！' + (c.points ? gainText(termGain) : ''), goto: 'run'
        });
      }
      trim(phone);
      emit(phone);
      NLGG.systems.collection?.sync(state);
      return {
        ok: true, km: phone.run.km, weekCount: phone.run.weeks[wk], weekTarget: weekTarget,
        msg: '打卡 +' + kmNow + ' km（本周 ' + phone.run.weeks[wk] + '/' + weekTarget + '）'
      };
    }

    /* —————————————————— 外卖 / 食堂 —————————————————— */

    function queueNow(state, canteen, slot) {
      const pos = slot ? slot.position : slotPos(state);
      const seedNum = parseInt(String(state.seed || '0').replace(/\D/g, '').slice(-3), 10) || 7;
      return 3 + ((pos * 5 + canteen.queueBase * 3 + seedNum) % 9);
    }

    function foodMenu(state) {
      const c = conf() && conf().food;
      if (!c) return { canteens: [], deliveries: [] };
      const slot = nowSlot();
      return {
        canteens: (c.canteens || []).map(function (x) {
          return { id: x.id, name: x.name, queue: queueNow(state, x, slot), dishes: (x.dishes || []).map(function (d) { return Object.assign({}, d); }) };
        }),
        deliveries: (c.deliveries || []).map(function (x) { return Object.assign({}, x); })
      };
    }

    function ordersOf(state) {
      const phone = ensure(state);
      return (phone.food.orders || []).map(function (o) { return Object.assign({}, o); });
    }

    function orderFood(state, payload) {
      if (state.ended) return { ok:false, msg:'已毕业，不能再进行这项操作' };
      const phone = ensure(state);
      const p = payload || {};
      const cfgFood = conf().food || {};
      const pos = slotPos(state);
      if (phone.food.lastOrderSlot === pos) return { ok: false, limited: true, msg: '这个时段已经下过单了，先吃上一单' };
      if (phone.card.lost) return { ok: false, msg: '校园卡已挂失，先解挂再付款' };

      let shop = '', name = '', price = 0, etaSlots = 1, kind = p.kind === 'delivery' ? 'delivery' : 'canteen', queue = 0;
      if (kind === 'delivery') {
        const d = (cfgFood.deliveries || []).find(function (x) { return x.id === p.shopId; });
        if (!d) return { ok: false, msg: '商家不存在' };
        shop = d.name; name = d.name; price = d.price; etaSlots = d.etaSlots || 2;
      } else {
        const c = (cfgFood.canteens || []).find(function (x) { return x.id === p.shopId; });
        if (!c) return { ok: false, msg: '窗口不存在' };
        const d = (c.dishes || []).find(function (x) { return x.id === p.dishId; });
        if (!d) return { ok: false, msg: '菜品不存在' };
        shop = c.name; name = d.name; price = d.price; etaSlots = 1;
        queue = queueNow(state, c, nowSlot());
      }

      const money = (state.attrs && state.attrs.money) || 0;
      const total = NLGG.systems.time?.total();
      if (total && pos + etaSlots > total) return { ok:false, msg:'毕业前无法送达，未扣款' };
      if (money < price) return { ok: false, msg: '余额不足，可选食堂简餐或兼职（还差 ¥' + Math.ceil(price - money) + '）' };

      const ap = NLGG.systems.settlement.applyDeltas(state.attrs, { money: -price });
      state.attrs = ap.attrs;

      phone.food.seq = (phone.food.seq || 0) + 1;
      const order = {
        id: 'fo' + phone.food.seq,
        ...(state.cultivation?.enabled?{shopId:p.shopId}:{}),
        kind: kind, shop: shop, name: name, price: price, queue: queue,
        at: pos, atLabel: fmtSlot(nowSlot()), readyAt: pos + etaSlots, etaSlots: etaSlots,
        state: 'preparing', handled: ''
      };
      phone.food.orders.unshift(order);
      if (phone.food.orders.length > (cfgFood.maxOrders || ORDERS_MAX)) phone.food.orders.length = (cfgFood.maxOrders || ORDERS_MAX);
      phone.food.lastOrderSlot = pos;
      cardLog(state, (kind === 'delivery' ? '外卖 · ' : '食堂 · ') + name, -price);
      push(state, {
        app: 'food', kind: 'order',
        title: kind === 'delivery' ? '外卖下单成功' : '食堂点餐成功',
        text: name + ' ¥' + price + '，' + (kind === 'delivery' ? '预计 ' + etaSlots + ' 个时段后送到宿舍楼下' : '预计 ' + etaSlots + ' 个时段后可取餐（当前排队 ' + queue + ' 人）') + '。',
        goto: 'food'
      });
      return { ok: true, order: Object.assign({}, order), msg: '下单成功：' + name + '（¥' + price + '）' };
    }

    /** 槽推进：把到点的订单翻状态（送达 / 被偷），每单只处理一次，不会重复推送 */
    function tickOrders(state, slot) {
      const phone = ensure(state);
      const cfgFood = conf().food || {};
      const stealRate = typeof cfgFood.stealRate === 'number' ? cfgFood.stealRate : 0.18;
      (phone.food.orders || []).forEach(function (o) {
        if (o.state !== 'preparing') return;
        if (slot.position < o.readyAt) return;
        const faction=NLGG.systems.factions?.order(state,o,slot.position)||'';
        if (o.kind === 'delivery'&&!faction) {
          const r = rng(state, 'food|' + o.id + '|' + o.readyAt)();
          if (r < stealRate) {
            o.state = 'stolen';
            push(state, {
              app: 'food', kind: 'alert', title: '外卖被偷了！',
              text: '你的「' + o.name + '」放在宿舍楼下不见了。点开外卖 App 申请赔付或认栽。',
              goto: 'food'
            });
            return;
          }
        }
        o.state = 'done';
        const ap = NLGG.systems.settlement.applyDeltas(state.attrs, { mood: 1 });
        state.attrs = ap.attrs;
        push(state, {
          app: 'food', kind: 'notice', title: o.kind === 'delivery' ? '外卖已送达' : '食堂取餐提醒',
          text: '「' + o.name + '」' + (o.kind === 'delivery' ? '已送到宿舍楼下' : '已出餐，可到 ' + o.shop + ' 取餐') + '，记得趁热吃～'+faction,
          goto: 'food'
        });
      });
    }

    function appealOrder(state, orderId, action) {
      if (state.ended) return { ok:false, msg:'已毕业，不能再进行这项操作' };
      const phone = ensure(state);
      const o = (phone.food.orders || []).find(function (x) { return x.id === orderId; });
      if (!o) return { ok: false, msg: '订单不存在' };
      if (o.handled) return { ok: false, done: true, msg: '这个订单已经处理过了' };
      if (o.state !== 'stolen') return { ok: false, msg: '这个订单不需要处理' };

      if (action === 'giveup') {
        o.handled = 'giveup';
        o.state = 'lost';
        const ap = NLGG.systems.settlement.applyDeltas(state.attrs, { mood: -1 });
        state.attrs = ap.attrs;
        emit(phone);
        return { ok: true, refund: 0, msg: '认栽了，下次放外卖记得备注放外卖柜（心情 -1）' };
      }

      const r = rng(state, 'appeal|' + o.id + '|' + (o.readyAt || 0))();
      o.handled = 'appeal';
      if (r < 0.45) {
        const ap = NLGG.systems.settlement.applyDeltas(state.attrs, { money: Math.round(o.price * 0.5) });
        const refund = ap.deltas.money || 0;
        state.attrs = ap.attrs;
        o.state = 'refunded';
        if(ap.deltas.money)cardLog(state, '外卖赔付 · ' + o.name, ap.deltas.money);
        push(state, { app: 'food', kind: 'notice', title: '客服赔付到账', text: '「' + o.name + '」申诉成功，赔付 ¥' + refund + ' 已退回校园卡。', goto: 'food' });
        return { ok: true, refund: refund, msg: '申诉成功，赔付 ¥' + refund };
      }
      o.state = 'lost';
      const ap = NLGG.systems.settlement.applyDeltas(state.attrs, { mood: -1 });
      state.attrs = ap.attrs;
      push(state, { app: 'food', kind: 'alert', title: '申诉被驳回', text: '骑手称已送达指定位置，客服无法认定责任。下次记得早点下楼取。', goto: 'food' });
      return { ok: true, refund: 0, msg: '申诉被驳回（心情 -1）' };
    }

    /* —————————————————— 校园卡 —————————————————— */

    function cardLog(state, text, delta, slot) {
      const phone = ensure(state);
      if (!phone) return;
      const bal = Math.round((state.attrs && state.attrs.money) || 0);
      phone.card.log.unshift({
        t: fmtSlot(slot||nowSlot()),
        text: String(text || '消费'),
        delta: Math.round((Number(delta) || 0) * 100) / 100,
        balance: bal
      });
      if (phone.card.log.length > CARD_LOG_MAX) phone.card.log.length = CARD_LOG_MAX;
      if(state.economy)state.economy.ledger.unshift({...phone.card.log[0],position:slot?.position??state.timeIndex});
      NLGG.systems.collection?.spend(state,delta,slot);
    }

    function cardInfo(state) {
      const phone = ensure(state);
      const entries = (state.economy?.ledger || phone.card.log || []).map(function (x) { return Object.assign({}, x); });
      const spent = Math.abs(entries.reduce(function (s, x) { return s + (x.delta < 0 ? x.delta : 0); }, 0));
      const income = entries.reduce(function (s, x) { return s + (x.delta > 0 ? x.delta : 0); }, 0);
      return {
        balance: Math.round((state.attrs && state.attrs.money) || 0),
        lost: !!phone.card.lost,
        entries: entries,
        spent: Math.round(spent * 100) / 100,
        income: Math.round(income * 100) / 100
      };
    }

    function toggleCardLost(state) {
      const phone = ensure(state);
      if (!phone) return { ok: false };
      phone.card.lost = !phone.card.lost;
      emit(phone);
      return { ok: true, lost: phone.card.lost, msg: phone.card.lost ? '校园卡已挂失（消费将失败）' : '校园卡已解挂' };
    }

    /* —————————————————— 已解锁 App（随存档保存，预留后续按学期解锁新 App） —————————————————— */

    function isUnlocked(state, appId) {
      const phone = ensure(state);
      return !!(phone && phone.unlocked.indexOf(appId) >= 0);
    }

    function unlock(state, appId) {
      const phone = ensure(state);
      if (!phone || !appId) return false;
      if (phone.unlocked.indexOf(appId) >= 0) return false;
      phone.unlocked.push(appId);
      emit(phone);
      return true;
    }

    /* —————————————————— 引擎生命周期钩子 —————————————————— */

    function appendChat(state,gid,from,text,eventId) {
      const group=ensure(state).groups[gid], slot=nowSlot();
      if(!group)return;
      group.msgs.push({from,text,mine:false,at:slotPos(state),atLabel:fmtSlot(slot),...(eventId?{eventId}:{})});
      group.unread=Math.min(GROUP_MAX,(group.unread||0)+1);
    }

    function postGroup(state,gid,from,text,destination='wechat') {
      const g=groupMeta(gid);
      if(!g)return;
      appendChat(state,gid,from,text);
      return push(state,{app:'wechat',group:gid,goto:destination,title:groupName(state,g),text,kind:'notice'});
    }

    /** 事件触发 → 推送到手机（辅导员通知/事件提醒），由 game.js 调用 */
    function onEventTriggered(state, ev, opts) {
      if (!state || !ev) return null;
      const desc = String(ev.desc || '').replace(/\s+/g, ' ').trim();
      const route = ev.phone || {app:'wechat', group:'counselor'};
      const record = opts && opts.record;
      const prior=state.phone?.msgs.find(m=>m.eventId===ev.id && m.at===slotPos(state));
      if(prior)return prior;
      if (route.group==='class' || route.group==='dorm' || route.group==='club') {
        const who=route.group==='class'?'学委':NLGG.systems.npc?.get(ev.npc)?.name || '宿舍长';
        appendChat(state,route.group,who,ev.title+' · '+(record?eventResult(record):desc),ev.id);
      }
      return push(state, {
        app:route.app, group:route.group, kind:'event', eventId:ev.id,
        title:'事件提醒 · ' + ev.title,
        text:record ? eventResult(record) :
          (desc.length > 66 ? desc.slice(0, 66) + '…' : desc) + (opts?.forced ? '（周末补触发）' : ''),
        goto:ev.id==='ev_g3_branch' ? 'career' : route.app
      });
    }

    function eventResult(record) {
      return '你选了「' + record.choiceText + '」' + (record.result || '');
    }

    // 手动选择可能跨周或读档。用触发时的槽号找到原通知，不另发一条、不重置已读。
    function onEventResolved(state, record) {
      const phone = state.phone;
      const msg = phone?.msgs.find(m => m.kind === 'event' && m.eventId === record.id && m.at === record.position);
      if (!msg) return;
      msg.text = eventResult(record);
      const chat = phone.groups?.[msg.group]?.msgs.find(m => m.eventId === record.id && m.at === record.position);
      if (chat) chat.text = record.title + ' · ' + msg.text;
      emit(phone);
    }

    /** 时间槽推进（finishSlot 里 t.next() 之后调用）：订单流转 + 学期提醒 + 跨周群消息 / 周报 */
    function onSlotAdvance(state, prevSlot) {
      if (!state) return;
      const phone = ensure(state);
      const slot = nowSlot();
      if (!phone || !slot) return;

      tickOrders(state, slot);

      // 新学期提醒：每个学期一条（按 slot.termIndex 去重）
      if (phone.marks.lastTermNotice !== slot.termIndex) {
        phone.marks.lastTermNotice = slot.termIndex;
        const plan = NLGG.systems.academics?.generate(state,slot.termIndex);
        const practice = plan?.grid.flat().find(c=>c?.kind === 'practice');
        pushRaw(state, phone, {
          app: 'edu', kind: 'notice', title: '新学期 · ' + (slot.termLabel || ('第' + slot.termIndex + '学期')),
          text: practice ? '本学期实践课 · ' + practice.dayLabel + (practice.slot === 'morning' ? '上午' : '下午') +
            ' · ' + practice.name + ' · ' + practice.place + (NLGG.systems.factions?.live(state)?'（常规安排，临时调课见本周课表）':'') : '课表与选课已更新，点开教务系统看看本周的课表和可选课程。', goto: 'edu'
        });
      }

      // 跨周（每学期 4 个代表周）：上周校园跑周报 + 各群 1 条新消息
      const wk = slot.termIndex + '-' + slot.weekIndex;
      if (phone.marks.lastWeekKey !== wk) {
        const prev = phone.marks.lastWeekKey;
        phone.marks.lastWeekKey = wk;
        if (prev && !NLGG.data.mobility) {
          const c = conf().run || { weekTarget: 3 };
          const cnt = phone.run.weeks[prev] || 0;
          if (cnt >= (c.weekTarget || 3)) {
            pushRaw(state, phone, {
              app: 'run', kind: 'notice', title: '上周校园跑达标',
              text: '上周打卡 ' + cnt + ' 次，阳光长跑任务完成，继续加油！', goto: 'run'
            });
          }
          // 未达标不推送：避免每周一条「未达标」刷屏，进度只在校园跑 App 里看
        }
        weeklyChatter(state, phone, slot);
      }

      trim(phone);
      recalcUnread(phone);
      emit(phone);
    }

    return {
      MSG_MAX: MSG_MAX_FALLBACK,

      init: function (cfgArg) {
        cfg = cfgArg || (NLGG.data && NLGG.data.phone) || null;
        return !!cfg;
      },

      conf: conf,
      defaults: defaults,
      ensure: ensure,

      push: push,
      list: list,
      unreadOf: unreadOf,
      markRead: markRead,
      markAppRead: markAppRead,
      markAllRead: markAllRead,
      recalcUnread: recalcUnread,
      isUnlocked: isUnlocked,
      unlock: unlock,

      timetableOf: timetableOf,
      gradesOf: gradesOf,
      coursesOf: coursesOf,
      pickCourse: pickCourse,

      groupMeta: groupMeta,
      groupName: groupName,
      postGroup:postGroup,
      groupList: groupList,
      groupMessages: groupMessages,
      sendGroup: sendGroup,

      wallPosts: wallPosts,
      likePost: likePost,
      buyPost: buyPost,
      claimPost: claimPost,

      settleRun: settleRun,
      runStatus: runStatus,
      runCheckin: runCheckin,

      foodMenu: foodMenu,
      ordersOf: ordersOf,
      orderFood: orderFood,
      appealOrder: appealOrder,

      cardInfo: cardInfo,
      cardLog: cardLog,
      toggleCardLost: toggleCardLost,

      onSlotAdvance: onSlotAdvance,
      onEventTriggered: onEventTriggered,
      onEventResolved: onEventResolved,

      on: function (fn) { if (typeof fn === 'function' && listeners.indexOf(fn) < 0) listeners.push(fn); },
      off: function (fn) { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }
    };
  })();

  NLGG.systems.phone = PhoneSystem;
})(window);
