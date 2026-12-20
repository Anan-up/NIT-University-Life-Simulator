(function (N) {
  'use strict';
  const cfg = N.data.academics, sys = N.systems;
  const node = number => sys.map.getNode('teach_' + number);
  const campus = id => N.data.dorms.campuses[id].name;
  const version = 1;

  // 只生成一张代表周。全程按专业和学期确定，不消耗事件/天气随机数。
  function generate(s, term = s.termIndex) {
    const school = cfg.schools[s.college], subjects = cfg.subjects[s.major];
    const index = N.data.colleges.majors.findIndex(m => m.id === s.major && (m.collegeId === s.college || m.legacyCollegeId === s.college || m.previousCollegeId === s.college));
    if (!school || !subjects || index < 0) return null;
    const grid = cfg.days.map(() => [null, null, null]);
    const grade = Math.ceil(term / 2), home = node(school.building);
    const practice = subjects[3] || school.practice;
    const rotation = (index + term - 1) % 3;
    const day = i => 1 + (i + rotation) % 3;
    function add(d, si, kind, type, name, building = school.building) {
      const room = node(building);
      if (grid[d][si]) throw new Error('重复排课 ' + s.major + '/' + term);
      grid[d][si] = {
        id: [s.major,term,d,si].join('-'), dayIndex:d, dayLabel:cfg.days[d],
        slot:cfg.slots[si], kind, type, name, building, nodeId:room.id,
        campus:room.campus, place:campus(room.campus) + ' ' + room.name
      };
    }
    const main = term <= 2 ? subjects[0] : subjects[1];
    add(0,0,'major','专业课',grade === 4 ? '毕业专题 · ' + main : main);
    add(day(0),practice === '早读' ? 0 : 1,'practice',practice,subjects[2]);
    add(day(1),0,'public','公共课',cfg.common[school.publicBuilding],school.publicBuilding);
    if (grade <= 3) add(4,0,'major','专业课',term <= 2 ? subjects[1] : main + '研讨');
    if (grade <= 2) add(day(2),1,'public','公共课',term % 2 ? '职业发展' : '创新创业',1);
    if (grade === 1) add(0,1,'major','专业课',main + '习题课');
    return {version,majorId:s.major,collegeId:s.college,termIndex:term,homeNodeId:home.id,
      shared:school.shared,story:subjects[4] || school.story,grid};
  }

  function ensure(s) {
    const old = s.academics;
    const same = old && old.majorId === s.major && old.collegeId === s.college;
    if (same && old.version === version && old.termIndex === s.termIndex &&
        old.progress && old.grid?.length === 5) return old;
    const plan = generate(s);
    if (!plan) return null;
    plan.progress = (same && old.progress) || {attended:0,late:0,practice:0};
    plan.lastClass = (same && old.lastClass) || null;
    s.academics = plan;
    return plan;
  }

  function visibleGrid(s){
    const base=ensure(s)?.grid;
    return sys.factions?.grid(s,base) || base;
  }
  function current(s, slot) {
    if (s.ended || !slot || slot.kind !== 'action') return null;
    return visibleGrid(s)?.[slot.dayIndex][cfg.slots.indexOf(slot.slot)];
  }

  // 仅在原 act_class 结算成功后记账，不重复扣体力、时间或通勤费用。
  function attend(s, slot, late, proxy=false) {
    const c = current(s,slot), a = s.academics;
    if (!c || (!proxy && c.nodeId !== s.nodeId) || a.lastClass?.position === slot.position) return null;
    a.progress.attended++;
    if (late?.late) a.progress.late++;
    if (!proxy && c.kind === 'practice') a.progress.practice++;
    a.lastClass = {position:slot.position,courseId:c.id,kind:c.kind,nodeId:c.nodeId,late:!!late?.late};
    if(proxy){a.lastClass.proxy=true;return c;}
    sys.phone?.push(s,{app:'edu',kind:'notice',goto:'edu',title:c.name + ' · ' + (late?.late ? '迟到' : '已到课'),
      text:c.dayLabel + ' ' + (c.slot === 'morning' ? '上午' : '下午') + ' · ' + c.place + ' · ' + c.type +
        (late ? '，通勤 ' + late.minutes + ' 分钟，早八迟到概率 ' + Math.round(late.risk*100) + '%' : '')});
    return c;
  }

  // 可从存档中的事件 ID 还原选项。沿用主线的学期校验与触发记录。
  function eventById(id,college) {
    const m = /^ev_p1_([a-z]+)_t([1-8])$/.exec(id);
    if (!m || !Object.hasOwn(cfg.stories,m[1])) return null;
    const story = m[1], term = Number(m[2]);
    const [title,desc,a,ar,b,br] = N.data.theatre?.practice(story,college) || cfg.stories[story];
    return {id,story,title,desc,stage:{scene:'实践课现场'},type:'chain',grade:Math.ceil(term/2),term,
      slots:['morning','afternoon'],chance:1,once:true,phone:{app:'wechat',group:'class'},
      choices:[{text:a,effects:{social:2,energy:-2},result:ar},
        {text:b,effects:{mood:2,energy:-2},result:br}]};
  }

  function storyDone(s) {
    const story = s.academics?.story;
    return !!story && Object.keys(s.firedEvents || {}).some(id =>
      id.startsWith('ev_p1_' + story + '_t') && sys.event.hasFired(s,id));
  }

  function eligible(s,ctx,ev) {
    const a = s?.academics, last = a?.lastClass;
    if (!ctx || !last || last.proxy || a.majorId !== s.major || a.collegeId !== s.college ||
        a.story !== ev.story || last.position !== ctx.position || last.kind !== 'practice' ||
        last.nodeId !== a.homeNodeId || ctx.nodeId !== last.nodeId) return false;
    return !storyDone(s);
  }

  function eventFor(s,ctx) {
    const a = s.academics;
    if (a?.lastClass?.position !== ctx.position || a.lastClass.proxy || a.lastClass.kind !== 'practice') return null;
    return eventById('ev_p1_' + a.story + '_t' + ctx.termIndex,s.college);
  }
  sys.academics = {generate,ensure,visibleGrid,current,attend,eventById,eventFor,eligible,storyDone};
})(window.NLGG);

