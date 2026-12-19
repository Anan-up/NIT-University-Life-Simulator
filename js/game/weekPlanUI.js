// NIT · 仅在当前页面的本周运行。引擎仍逐格结算，绝不自动处理事件选项。
(function (N) {
  'use strict';
  const S = N.systems;
  const goals = {
    study: ['学习', 'act_library', 'act_dorm_study', 'act_online_course'],
    social: ['社交', 'act_club', 'act_ball', 'act_room_game'],
    sport: ['运动', 'act_morning_run', 'act_ball', 'act_run'],
    work: ['兼职', 'act_parttime'],
    rest: ['休息', 'act_nap', 'act_early_sleep', 'act_sleep_in', 'act_drama']
  };
  const meals = ['act_breakfast','act_meal'];
  const recovery = ['act_nap','act_early_sleep'];
  const remarks = {
    act_library:'书翻了几页，脑子也开机了。', act_dorm_study:'床在身后，书在眼前。', act_online_course:'进度条终于动了！',
    act_club:'又多了几个见面会打招呼的人。', act_ball:'这一球，够吹到晚饭了。', act_room_game:'宿舍默契，语音为证。',
    act_morning_run:'今天跑赢了闹钟。', act_run:'把烦恼甩在最后一圈。', act_parttime:'钱包终于等到顺风局。',
    act_nap:'午睡重启成功。', act_early_sleep:'今天被窝赢了。', act_sleep_in:'闹钟先下班了。', act_drama:'这集看完真就睡。',
    act_breakfast:'趁热吃，今天有劲了。', act_meal:'食堂给续上电了。'
  };
  const $ = id => document.getElementById(id);
  const weekOf = s => s.termIndex + '/' + s.weekIndex;
  const danger = a => a.energy <= 14 ? '精力告急，先休息' : a.mood <= 15 ? '心情低落，先放松' :
    a.money < 15 ? '余额不足 15 元，先看看校园卡' : '';
  function diff(before, after) {
    const changes = {};
    for (const key of Object.keys(before)) {
      const delta = +(after[key]-before[key]).toFixed(4);
      if (delta) changes[key] = delta;
    }
    return changes;
  }

  // 同一份预检用于推荐和自动行动。保留真实通勤、地点、时段、费用及精力门槛。
  function offer(s, ctx, id, auto = false) {
    const a = S.activity.get(id);
    if (!a || S.activity.timeCost(a) !== 1 || !a.slots.includes(ctx.slot)) return null;
    const act = S.life.adjust(a, ctx.life) || a;
    const sites = id === 'act_class' ? [ctx.scheduledClass?.nodeId] : S.activity.locationsOf(id, ctx);
    let best = null;
    for (const target of sites) {
      const node = S.map.getNode(target);
      if (!node) continue;
      const here = node.id === s.nodeId;
      const trip = here ? null : S.move.preview(s,node.id);
      if (!here && !trip?.ok) continue;
      const attrs = {...s.attrs};
      attrs.energy -= trip?.energy || 0;
      attrs.mood -= trip?.mood || 0;
      attrs.money -= trip?.fare || 0;
      if (!S.activity.evaluate(act,{...ctx,nodeId:node.id,attrs}).ok) continue;
      const expense = (trip?.fare || 0) + (act.cost.money || 0);
      if (auto && (expense && s.challenge?.id === 'frugal' ||
          danger({...attrs,energy:attrs.energy-act.cost.energy,money:attrs.money-act.cost.money,
            mood:attrs.mood+Math.min(0,act.effects.mood || 0)}))) continue;
      const minutes = trip?.cost || 0;
      if (!best || minutes < best.minutes) best = {activity:act,ok:true,reasons:[],target:node.id,trip,minutes};
    }
    return best;
  }

  function pick(s, ctx, goal) {
    if (ctx.scheduledClass) return offer(s,ctx,'act_class',true);
    const wants = goals[goal].slice(1);
    const hungry = !s.dayStats?.meals && ctx.slot !== 'weekend';
    const tired = s.attrs.energy < 45 || (ctx.slot === 'evening' && s.dayStats?.classes >= 2);
    // 优先腾出精力给下一节课。一天最多主动安排一餐，不报名、不购买装备、不选路线。
    const ids = [
      ...(hungry && (tired || ctx.slot === 'morning' && !['sport','rest'].includes(goal)) ? meals : []),
      ...(tired ? recovery : []), ...wants, ...(hungry ? meals : []),
      ...recovery, 'act_dorm_study', 'act_online_course', 'act_morning_run'
    ];
    for (const id of new Set(ids)) {
      const choice = offer(s,ctx,id,true);
      if (choice) return choice;
    }
    return null;
  }

  N.game.createWeekPlan = function (ui) {
    const engine = N.game.engine;
    let goal = 'study', week = '', run = null, resume = null, fade;
    const panel = $('week-plan'), status = $('plan-status'), bubble = $('plan-float');
    const start = $('plan-start'), fast = $('plan-fast');
    $('plan-goals').innerHTML = Object.entries(goals).map(([id,[name]])=>
      '<button type="button" data-goal="'+id+'">'+name+'</button>').join('');

    function paint() {
      const s = ui.state();
      if (week !== weekOf(s)) { week = weekOf(s); goal = 'study'; }
      panel.hidden = s.ended;
      panel.classList.toggle('running',!!run);
      start.textContent = run ? '暂停 · 转手动' : '执行周计划';
      start.disabled = !!s.pendingEvent;
      fast.disabled = !!run || !!s.pendingEvent;
      panel.querySelectorAll('[data-goal]').forEach(b=>{
        b.setAttribute('aria-pressed',String(goal === b.dataset.goal));
        b.disabled = !!run;
      });
    }
    function recommend(options) {
      const s = ui.state(), ctx = engine.context();
      const favored = ['act_class',...(s.attrs.energy<35 ? [...recovery,...meals] : []),...goals[goal].slice(1)];
      const rank = o => {
        const i = favored.indexOf(o.activity.id);
        return i < 0 ? 100 : i;
      };
      const visible = options.filter(o=>o.ok).sort((a,b)=>rank(a)-rank(b)).slice(0,4);
      const more = options.filter(o=>!visible.includes(o));
      const add = id => {
        if (options.some(o=>o.activity.id===id)) return;
        const o = offer(s,ctx,id);
        if (o?.trip) visible.push(o);
      };
      if (ctx.scheduledClass) add('act_class');
      for (const id of new Set([...favored.slice(1),...meals,'act_morning_run','act_library','act_club','act_run','act_early_sleep','act_nap','act_sleep_in'])) {
        if (visible.length >= 3) break;
        add(id);
      }
      visible.sort((a,b)=>rank(a)-rank(b));
      return {visible,more};
    }
    function note(text) {
      engine.recordUpdate(text);
      ui.log();
    }
    function feedback(res,before,manual = true) {
      const delta = diff(before,ui.state().attrs);
      const id = res.activity?.id;
      const title = res.course?.name || res.activity?.name || '跳过一格';
      const quip = res.late?.late ? '赶上了课，没赶上点名。' :
        res.course ? '这节课，笔记多了一页。' :
        remarks[id] || (id ? '今天又攒了一点经验。' : '给日程留点空白。');
      const changes = ui.format(delta);
      const caption = title+' · '+quip;
      status.textContent = (run ? '第 '+run.count+' 格 · ' : '') + caption;
      bubble.textContent = changes || caption;
      bubble.hidden = false;
      clearTimeout(fade);
      bubble.getAnimations?.().forEach(a=>{a.cancel();a.play();});
      fade = setTimeout(()=>{bubble.hidden=true;},1500);
      if (manual) note(caption+(changes?' '+changes:''));
      return caption;
    }
    function reset() {
      clearTimeout(run?.timer);
      run = resume = null;
      week = '';
      bubble.hidden = true;
      status.textContent = '优先上课，空档按目标安排';
    }
    function stop(reason, event) {
      if (!run) return;
      const batch = run, s = ui.state();
      clearTimeout(batch.timer);
      run = null;
      if (batch.owner !== s || s !== engine.state()) return;
      const label = batch.mode === 'fast' ? '快进' : goals[batch.goal][0]+'计划';
      const count = batch.count;
      resume = event && !s.ended && batch.week === weekOf(s) ? {event,mode:batch.mode} : null;
      const summary = label+' · '+count+' 格 · '+reason;
      status.textContent = count ? summary : reason;
      paint();
      if (count) {
        const net = ui.format(diff(batch.initial,s.attrs));
        note(summary+'。'+batch.caption+(net ? ' 合计 '+net : ''));
        ui.save();
      }
      if (!event && !s.ended) ui.toast(status.textContent);
    }
    function step(batch) {
      if (batch !== run) return;
      const s = ui.state();
      if (batch.owner !== s || engine.state() !== s) return reset();
      if (ui.blocked() || document.hidden || engine.isPaused() || engine.isAutoEvents()) return stop('已转手动');
      if (s.ended || weekOf(s)!==batch.week || batch.count>=16) return stop('本周完成');
      if (s.pendingEvent) return stop('等待选择',s.pendingEvent);
      if (danger(s.attrs)) return stop(danger(s.attrs));
      const ctx = engine.context(), skip = batch.mode === 'fast';
      if (skip && ctx.scheduledClass) return stop('该上「'+ctx.scheduledClass.name+'」了');
      if (skip && ctx.slot === 'weekend') return stop('周末到了，等你安排');
      const choice = skip ? null : pick(s,ctx,batch.goal);
      if (!skip && !choice) return stop('没有安全可行的安排，请手动选择');
      const before = {...s.attrs};
      let moved;
      if (choice?.trip) {
        moved = engine.moveTo(choice.target);
        if (!moved.ok) return stop(moved.error || '请先检查路线');
        N.audioUI?.depart(s,moved.lastMove);
        S.map.setPlayerNode(s.nodeId);
        S.map.setHighlight([s.nodeId]);
        S.map.setRoute(moved.from,moved.to);
      }
      const result = skip ? engine.wait() : engine.act(choice.activity.id);
      ui.render(choice?.activity.id);
      if (moved) ui.arrived(moved.lastMove);
      if (!result.ok) {
        if (moved) ui.save();
        return stop(result.reasons?.[0] || '请手动选择');
      }
      batch.count++;
      batch.caption = feedback(result,before,false);
      if (result.pendingEvent) stop('等待选择',result.pendingEvent);
      else if (s.ended || result.reports.some(r=>r.type==='week')) stop(s.ended?'四年结束':'本周完成');
      else if (danger(s.attrs)) stop(danger(s.attrs));
      else {
        ui.save();
        batch.timer = setTimeout(()=>step(batch),skip?260:540);
      }
      ui.report(result);
    }
    function begin(mode) {
      if (run) return stop('已转手动');
      const s = ui.state();
      if (ui.blocked() || engine.isPaused() || s.pendingEvent || s.ended) return;
      resume = null;
      engine.setAutoEvents(false);
      const batch = run = {mode,goal,owner:s,week:weekOf(s),initial:{...s.attrs},count:0};
      paint();
      step(batch);
    }
    function interrupt() { if (run) stop('已转手动'); }
    function takeResume(event) {
      const saved = resume;
      resume = null;
      if (!saved || saved.event !== event) {
        if (status.textContent.endsWith('等待选择')) status.textContent = '本周已结算，请安排新一周';
        return null;
      }
      const warning = danger(ui.state().attrs);
      status.textContent = warning || '已暂停，可继续计划或手动安排';
      return warning ? null : saved.mode;
    }
    $('plan-goals').onclick = e=>{
      const id = e.target.dataset.goal;
      if (run || !goals[id]) return;
      goal = id;
      status.textContent = '空档优先'+goals[id][0]+' · 有课先上课';
      paint();
      ui.actions();
    };
    start.onclick = ()=>begin('week');
    fast.onclick = ()=>begin('fast');
    // 在其他交互（含手机、地图、键盘）之前撤销下一步，避免读档或弹窗之后多跑一格。
    for (const type of ['pointerdown','click','keydown']) document.addEventListener(type,e=>{
      if (e.target===start && (type!=='keydown' || ['Enter',' '].includes(e.key))) return;
      if (type==='keydown' && !['Escape','Enter',' ','Tab'].includes(e.key)) return;
      interrupt();
    },true);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt();});
    window.addEventListener('pagehide',interrupt);
    return {paint,recommend,feedback,reset,takeResume,begin};
  };
})(window.NLGG);
