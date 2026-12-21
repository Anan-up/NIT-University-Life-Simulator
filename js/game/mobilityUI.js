(function (N) {
  'use strict';
  const cfg = N.data.mobility, sys = N.systems, $ = id => document.getElementById(id);
  const paths = {
    sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
    rain:'M5 14a4 4 0 0 1 1-8 6 6 0 0 1 11 1 4 4 0 0 1 2 7H5 M8 17l-1 3m6-3-1 4m6-4-1 3',
    moon:'M20 15A9 9 0 0 1 9 3a9.5 9.5 0 1 0 11 12Z',
    walk:'M15 4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0 M5 12l2-4 5-1 3 5 4 1 M12 7l-2 7 5 3 1 5 M10 14l-2 5-4 2',
    bike:'M9 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M23 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M5 16l4-7h7l-5 7-3-9H6m13 9L15 4h3',
    ebike:'M8 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M22 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M3 11h5l2 5h4l3-6-2-6h-2 M9 2 6 6h4l-2 3',
    bus:'M5 18V5Q5 3 8 3H16Q19 3 19 5V18H5Z M5 7h14M5 13h14M8 16h1m6 0h1M7 18v3m10-3v3',
    flag:'M5 22V3q4-2 8 0t8 0v10q-4 2-8 0t-8 0'
  };
  const icon = key => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[key] + '"/></svg>';
  const state = () => N.game.engine.state();
  const owned = (s,id) => s.mobility.owned.includes(id);
  const modes = Object.entries(cfg.modes);
  function render(s) {
    const w = sys.mobility.weather(s), mode = s.mobility.mode;
    const badge = $('trip-weather');
    badge.className = w.night ? 'night' : w.rain ? 'rain' : 'sun';
    badge.innerHTML = icon(w.rain ? 'rain' : w.night ? 'moon' : 'sun') + w.label;
    $('trip-modes').innerHTML = modes.map(([id,item]) =>
      '<button type="button" data-mode="' + id + '" aria-pressed="' + (id === mode) + '">' +
      icon(id) + item.name + (item.price && !owned(s,id) ? '<small>¥' + item.price + '</small>' : '') + '</button>'
    ).join('');
    $('trip-items').innerHTML = [...modes, ...Object.entries(cfg.gear)].filter(([,g])=>g.price).map(([id,g]) => {
      const desc = g.factor ? '用时约为步行的 ' + Math.round(g.factor*100) + '% · 每次 ¥' + g.fare :
        '雨天用时 +' + Math.round(g.delay*100) + '% · 心情 −' + g.mood;
      return '<button type="button" data-buy="' + id + '"' + (owned(s,id) || s.ended ? ' disabled' : '') + '>' +
        '<b>' + g.name + ' · ' + (owned(s,id) ? '已拥有' : '购买 ¥' + g.price) + '</b><small>' + desc + '</small></button>';
    }).join('');
    const dorm = sys.dorm.get(s.nodeId);
    const bus = sys.mobility.busTime(s, dorm ? dorm.commuteBias || 0 : 0);
    const hint = [mode === 'bus' ? '跨校区 ¥' + cfg.modes.bus.fare + ' · ' + (bus ? '下一班 ' + bus.time + '，每 ' + cfg.bus.interval + ' 分钟一班' : '已停运') + '，同校区步行'
      : (cfg.modes[mode].fare ? '每次 ¥' + cfg.modes[mode].fare : '免费出行')];
    if (w.rain) hint.push((w.gear || '未带雨具') + ' · 路程用时 +' + Math.round(w.delay*100) + '%，早八迟到风险增加');
    else if (sys.mischief?.available(s)) hint.push('点地跑动 · R 变身 · Shift 拖图');
    else if (!w.night) hint.push('悬停建筑查看耗时和消耗，点击出发');
    if (w.night) hint.push('夜间减速 · 宿舍 ' + cfg.curfew + ' 门禁');
    $('trip-hint').textContent = hint.join('　·　');
    const r = sys.phone.runStatus(s);
    N.game.campusUI?.sync(s,r);
    $('run-open').innerHTML = icon('flag') + '校园跑';
    $('run-status').textContent = '本周 ' + r.weekCount + '/' + r.weekTarget + ' 次　学期 ' + r.km + '/' + r.termTargetKm + ' km';
    const action = $('run-do');
    action.disabled = !!r.reason && (r.here || r.reason !== '请先到操场');
    if (!r.reason) action.textContent = '打卡 ' + r.kmPerRun + ' km · 精力 −' + r.rules.energy;
    else if (action.disabled) action.textContent = r.reason;
    else {
      const route = r.rules.points.map(id => sys.move.preview(s,id)).filter(Boolean).sort((a,b) => a.cost-b.cost)[0];
      action.dataset.to = route.to;
      action.textContent = '去' + sys.map.getNode(route.to).name + ' · ' + route.cost + ' 分钟' + (route.fare ? ' ¥' + route.fare : '');
    }
    sys.map.render();
  }
  function bind(moveTo, busy, toast, preview) {
    function shop(show) {
      $('trip-items').hidden = !show;
      $('trip-shop').setAttribute('aria-expanded', String(show));
      $('trip-shop').textContent = show ? '收起' : '装备';
    }
    function finish(res) {
      toast(res.msg, res.ok ? 'ok' : 'err');
      if (!res.ok) return;
      const target = $('sel-goto').value;
      N.game.ui.refresh();
      N.game.ui.autosave();
      $('sel-goto').value = target;
      preview(target);
      N.game.phoneUI.refresh();
    }
    $('trip-shop').onclick = () => shop($('trip-items').hidden);
    $('trip').addEventListener('click', ev => {
      const btn = ev.target.closest('[data-mode],[data-buy]');
      if (!btn || busy()) return;
      const id = btn.dataset.mode || btn.dataset.buy;
      if (btn.dataset.mode && cfg.modes[id].price && !owned(state(),id)) {
        shop(true);
        $('trip-items').querySelector('[data-buy="' + id + '"]').focus();
        return;
      }
      const res = sys.mobility.choose(state(),id,!!btn.dataset.buy);
      if (res.ok) shop(false);
      finish(res);
    });
    $('run-open').onclick = () => N.game.phoneUI.openRun();
    $('run-do').onclick = () => {
      if (busy()) return;
      if (!sys.phone.runStatus(state()).here) moveTo($('run-do').dataset.to);
      else finish(sys.phone.runCheckin(state()));
    };
    $('sel-goto').addEventListener('change', () => preview($('sel-goto').value));
  }
  N.game.mobilityUI = {bind, render};
})(window.NLGG);
