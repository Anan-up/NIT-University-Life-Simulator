/* 通勤报价不扣款，真正移动时才结算。独立种子不改变分配与剧情。 */
(function (N) {
  'use strict';
  const cfg = N.data.mobility, sys = N.systems;
  const has = (obj, id) => Object.prototype.hasOwnProperty.call(obj, id);
  const fail = error => ({ok:false, error, msg:error});
  function ensure(s) {
    const m = s.mobility || (s.mobility = {});
    if (!Array.isArray(m.owned)) m.owned = [];
    if (!has(cfg.modes, m.mode) || (cfg.modes[m.mode].price && !m.owned.includes(m.mode))) m.mode = 'walk';
    return m;
  }
  function day(s) {
    return [s.termIndex, s.weekIndex, s.dayIndex == null ? 'we' : s.dayIndex].join('-');
  }
  // 当天的抽签结果跟随 v2 存档，旧档沿用原种子补齐。夜间和装备效果仍实时计算。
  function syncWeather(s) {
    const key = day(s);
    const saved = s.mobility.weather;
    if (saved?.day !== key || typeof saved.rain !== 'boolean') {
      s.mobility.weather = {day:key, rain:N.util.mulberry32(s.seed + '|weather|' + key)() < cfg.rainChance};
    }
    return s.mobility.weather;
  }
  function weather(s) {
    const {rain} = syncWeather(s);
    const night = s.slotKey === 'evening';
    const gear = s.mobility.owned.filter(k => has(cfg.gear, k)).map(k => cfg.gear[k]).sort((a,b) => a.delay - b.delay)[0];
    const effect = rain ? gear || cfg.rain : { delay:0, mood:0, late:0 };
    return { rain, night, gear:gear && gear.name, delay:effect.delay, late:effect.late,
      mood:effect.mood, label:(rain ? '雨' : '晴') + (night ? '夜' : '天') };
  }
  function paymentError(s, amount) {
    if (!amount) return '';
    if (s.phone.card.lost) return '校园卡已挂失，请先解挂';
    if (s.attrs.money < amount) return '余额不足，可改用步行';
    return '';
  }
  function apply(s, changes, title) {
    const ap = sys.settlement.applyDeltas(s.attrs, changes);
    s.attrs = ap.attrs;
    if (ap.deltas.money) sys.phone.cardLog(s, title, ap.deltas.money);
    return ap.deltas;
  }
  function choose(s, id, purchase) {
    if (s.ended || s.pendingEvent) return fail('当前无法更换装备');
    const isMode = has(cfg.modes, id);
    if (!isMode && !has(cfg.gear, id)) return fail('未知装备');
    const item = (isMode ? cfg.modes : cfg.gear)[id], m = s.mobility;
    if (item.price && !m.owned.includes(id)) {
      if (!purchase) return fail('请先解锁' + item.name);
      const error = paymentError(s, item.price);
      if (error) return fail(error);
      apply(s, { money:-item.price }, '购置 · ' + item.name);
      m.owned.push(id);
    } else if (purchase) return fail('已拥有，无需重复购买');
    if (isMode) m.mode = id;
    return {ok:true, msg:(purchase ? '已购入并启用' : '已切换至') + item.name};
  }
  function busTime(s, bias) {
    const b = cfg.bus;
    const now = N.data.mapData.clock.slotStarts[s.slotKey] + (s.slotMinutes || 0) + bias;
    const departure = b.first + Math.max(0, Math.ceil((now - b.first) / b.interval)) * b.interval;
    if (departure > b.last) return null;
    return { wait:departure - now, time:Math.floor(departure / 60) + ':' + String(departure % 60).padStart(2,'0') };
  }
  function quote(s, route) {
    const w = weather(s);
    let mode = s.mobility.mode, bus = null, fallback = '';
    if (mode === 'bus') {
      if (!route.crossCampus || !route.fromCampus || !route.toCampus) fallback = '仅跨校区站点可乘';
      else if (!(bus = busTime(s, route.bias))) fallback = '已过末班车';
      if (fallback) mode = 'walk';
    }
    const item = cfg.modes[mode], wait = bus ? bus.wait : 0;
    // 浮点乘法可能把整数算成 33.00000000000001。
    const ride = Math.max(1, Math.ceil(route.base * item.factor * (1 + w.delay) * (w.night ? cfg.nightFactor : 1) - 1e-9));
    const cost = ride + route.bias + wait;
    const energy = item.energy ? Math.ceil(route.base / item.energy) : 0;
    const plan=Object.assign({}, route, { mode, label:item.name, fare:item.fare,
      cost, ride, wait, departure:bus && bus.time, fallback, energy, mood:w.mood,
      weather:w.label, lateBonus:w.late, slot:s.timeIndex });
    sys.factions?.quote(s,plan);
    plan.error=paymentError(s,plan.fare);
    plan.ok=!plan.error;
    return plan;
  }
  function payTravel(s, plan) {
    return apply(s, { money:-plan.fare, energy:-plan.energy, mood:-plan.mood }, '出行 · ' + plan.label);
  }
  // 在教学楼切换交通方式或买雨具不能追溯修改已发生的通勤。
  function risk(s, detail) {
    const trip = s.lastMove;
    const arrived = trip && trip.to === detail.teachId && trip.slot === s.timeIndex;
    const w = weather(s);
    const bias = sys.dorm.get(s.dorm).commuteBias || 0;
    // 已在本节教室且本槽没移动，无需再估算一段宿舍出发的路程。
    const inRoom = s.academics && s.nodeId === detail.teachId && !arrived;
    const minutes = inRoom ? 0 : arrived ? s.slotMinutes : Math.ceil((detail.minutes - bias) *
      (1 + w.delay) - 1e-9) + bias;
    const bonus = inRoom ? 0 : arrived ? trip.lateBonus : w.late;
    const base = Math.min(0.55, Math.max(0.02, 0.02 + Math.max(0, minutes - 4) * 0.02 + detail.bias));
    if(sys.factions?.live(s)&&(sys.mischief?.held(s,detail.teachId)||
       sys.mischief?.data(s)?.sites[detail.teachId]?.blastUntil>s.timeIndex))return {minutes,risk:0};
    return {minutes, risk:Math.round(Math.min(0.95, base + bonus) * 1000) / 1000};
  }
  sys.mobility = {ensure, day, syncWeather, weather, choose, quote, payTravel, risk, busTime};
})(window.NLGG);
