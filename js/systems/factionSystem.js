// NIT · 演算只在行动、到达及周末发生，地图和路线预览只读。
(function(N){
  'use strict';
  const S=N.systems,{teams,posts,shops,events}=N.data.factions;
  const enabled=s=>!!(s?.cultivation?.enabled && s.cultivation.war);
  const data=s=>s.cultivation.war;
  const live=s=>enabled(s)&&!s.ended&&!s.pendingFinal;
  const side=w=>w.spy?w.home:w.allegiance;
  const friendly=(w,id)=>id===w.allegiance||id===side(w);
  const week=s=>s.termIndex+'-'+s.weekIndex;
  const place=id=>S.map.getNode(id)?.name||id;
  const roll=(s,key,at)=>N.util.mulberry32([s.seed,'war',key,at].join('|'))();
  const left=(s,key)=>Math.max(0,(data(s).ready[key]||0)-s.timeIndex);
  function cooldown(s,key,at=s.timeIndex){
    const w=data(s);
    if(at<(w.ready[key]||0))return false;
    w.ready[key]=at+events[key].gap;
    return true;
  }
  function note(s,key,text,at=s.timeIndex){
    const w=data(s);
    w.feed.unshift({key,text,at});
    w.feed.length=Math.min(18,w.feed.length);
  }
  function change(s,d,label){
    const out=S.settlement.applyDeltas(s.attrs,d);
    s.attrs=out.attrs;
    if(out.deltas.money)S.phone.cardLog(s,label,out.deltas.money);
    return out.deltas;
  }
  function ensure(s){
    if(!s.cultivation?.enabled||s.ended)return;
    const first=s.dormHistory?.[0];
    const home=S.dorm.get(first?.dormId||s.dorm)?.campus||first?.campus||s.campus;
    const w=s.cultivation.war??={version:1,home,allegiance:home,spy:false,route:'trade',power:3,
      owners:Object.fromEntries(Object.entries(posts).map(([id,p])=>[id,p.owner])),
      ready:{},feed:[],reports:[],lastWeek:'',captures:0};
    if(w.schoolWeek!==week(s)){
      // 关闭模式跨过了周末，不能把上周未结算的挑拨带到本周。
      delete w.dispute;
      delete w.shiftSettled;
      plan(s);
    }
    if(w.proxy!=null&&w.proxy!==s.timeIndex)delete w.proxy;
    return w;
  }
  // 只提前尚未开始的一天，原专业课表始终不动。当天已开始后不因换旗再次移动同一节课。
  function plan(s){
    const w=data(s),grid=s.academics?.grid;
    if(!grid)return;
    if(w.schoolWeek===week(s)&&w.shift!=null&&w.shift<=(s.dayIndex??5))return;
    w.schoolWeek=week(s);
    w.shift=null;
    if(s.dayIndex==null)return;
    const d=grid.findIndex(([morning,pm],i)=>i>s.dayIndex&&!morning&&pm&&w.owners[pm.nodeId]&&!friendly(w,w.owners[pm.nodeId]));
    if(d>=0)w.shift=d;
  }
  function grid(s,base){
    const w=s.cultivation?.war,d=w?.shift;
    if(!base||s.ended||d==null||w.schoolWeek!==week(s)||!base[d]?.[1]||base[d][0])return base;
    // 早八一旦结算，缺勤与到课都只点名一次。旧档用到课记录兜底。
    if(!enabled(s)&&!(d===s.dayIndex&&s.slotKey!=='morning'&&(w.shiftSettled||
        (s.academics.lastClass?.courseId===base[d][1].id&&s.timeIndex-s.academics.lastClass.position<=2))))return base;
    const rows=base.slice();
    rows[d]=[{...base[d][1],slot:'morning',type:'势力早八 · '+base[d][1].type},null,base[d][2]];
    return rows;
  }
  function switchMode(s,on){
    if(on){
      const w=ensure(s);
      if(live(s)){
        // 正常模式已经过了当天上午，不能再把未上的下午课挪进过去。
        if(!w.shiftSettled&&w.shift===s.dayIndex&&s.slotKey!=='morning'&&s.academics.lastClass?.position!==s.timeIndex-1)w.shift=null;
        plan(s);
      }
    }
    else if(s.cultivation?.war){
      const w=data(s);
      if(w.shift!=null&&w.shift===s.dayIndex&&s.slotKey!=='morning')w.shiftSettled=true;
      delete w.proxy;
      delete w.viaCampus;
    }
  }
  function canProxy(s){
    if(!live(s)||left(s,'proxy'))return false;
    const c=S.academics.current(s,S.time.now()),w=data(s);
    return !!c&&(w.allegiance==='cat'||w.owners[c.nodeId]==='cat');
  }
  function command(s,op,target){
    if(!live(s)||s.pendingEvent)return null;
    const w=data(s),id=s.nodeId,owner=w.owners[id],time=s.timeIndex;
    let msg;
    if(op==='detour'){
      w.detour=!w.detour;
      return w.detour?'大门限行时走免费绕行线':'大门限行时优先缴费通行';
    }
    if(op==='route'){
      if(!['trade','march'].includes(target)||w.route===target)return null;
      w.route=target;
      return '跨区行动已切换';
    }
    if(op==='proxy'){
      if(!canProxy(s))return null;
      if(w.proxy===time){delete w.proxy;return '已取消替课';}
      w.proxy=time;return '收起手机，点「猫学长替课」结算';
    }
    if(op==='capture'){
      if(!posts[id]||owner===side(w)||id===w.dispute||!w.power||!cooldown(s,'capture'))return null;
      w.power--;w.captures++;
      w.owners[id]=side(w);
      msg=place(id)+' 已归'+teams[side(w)].name+(w.spy?'，卧底成功送出情报。':'。');
      w.lastFlag=id;
    }else{
      if(left(s,'diplomacy'))return null;
      if(op==='join'||op==='spy'){
        if(!Object.hasOwn(teams,target)||['nw','se','e'].includes(target)||w.allegiance!==w.home)return null;
        delete w.lastFlag; // 反水只能带回本次投靠后亲自插过的旗。
        w.spy=op==='spy';w.allegiance=target;
        msg=(w.spy?'潜入':'投靠')+teams[target].name+'，插旗归'+teams[side(w)].name+'。';
      }else if(op==='defect'){
        if(w.allegiance===w.home)return null;
        const prev=w.allegiance;
        w.allegiance=w.home;
        const flip=!w.spy&&w.lastFlag&&w.owners[w.lastFlag]===prev;
        w.spy=false;
        if(flip)w.owners[w.lastFlag]=w.home;
        msg='反水回到'+teams[w.home].name+(flip?'，带回'+place(w.lastFlag):'')+'。';
      }else if(op==='provoke'){
        if(!owner||friendly(w,owner)||w.power<1||w.dispute)return null;
        w.power--;
        w.dispute=id;
        msg='挑拨成功！'+place(id)+'周末易主，远征可趁机接管。';
      }else return null;
      cooldown(s,'diplomacy');
    }
    plan(s);
    if(w.proxy!=null&&!canProxy(s)){delete w.proxy;msg+=' 替课条件已变化，预约取消。';}
    note(s,op,msg);
    return msg;
  }
  function claim(s,id){
    if(!enabled(s))return null;
    const w=data(s),team=w.owners[S.map.getNode(id)?.id];
    return team?{team,...teams[team],friendly:friendly(w,team)}:null;
  }
  // 由原移动报价器调用。额外费用与时间在正式移动时只结算一次。
  function quote(s,q){
    if(!live(s))return q;
    const w=data(s),allied=id=>friendly(w,w.owners[id]),notes=[];
    let minutes=0;
    if(q.mode==='bus'&&q.crossCampus){
      const station=[q.fromCampus,q.toCampus].includes('nw')?'link_nw_se':'link_se_e';
      if(allied(station)){q.fare=Math.max(0,q.fare-1);notes.push('抢座成功，票价减 ¥1');}
      else{minutes+=3;notes.push('抢座落败 +3 分');}
    }
    if(q.to==='e_gate'&&!allied('e_gate')){
      if(s.phone.card.lost||s.attrs.money<q.fare+2||s.challenge?.id==='frugal'||w.detour){
        minutes+=4;notes.push('大门限行，绕行 +4 分');
      }else{q.fare+=2;notes.push('大门过路费 ¥2');}
    }
    if(['bike','ebike'].includes(q.mode)&&(q.to==='se_gate'||q.from==='se_gate'||q.crossCampus&&[q.fromCampus,q.toCampus].includes('e'))){
      if(!allied('se_gate')){minutes+=5;notes.push('共享单车帮堵东门 +5 分');}
      else notes.push('东门放行');
    }
    if(notes.length){q.cost+=minutes;q.ride+=minutes;q.warNote=notes.join(' · ');q.label+=' · '+q.warNote;}
    return q;
  }
  function travel(s,move){
    if(!live(s))return;
    const w=data(s),road=move.lastMove.warNote;
    if(road&&cooldown(s,'road'))note(s,'road',road);
    // 换乘点没有校区。经一站或多站都只在落地后比较实际起止校区。
    if(!move.toCampus){
      if(move.fromCampus)w.viaCampus=move.fromCampus;
      return;
    }
    const origin=move.fromCampus||w.viaCampus;
    delete w.viaCampus;
    if(!origin||origin===move.toCampus||!cooldown(s,'trip'))return;
    const dst=teams[move.toCampus].name;
    let text;
    if(w.route==='trade'){
      const income=change(s,{money:w.allegiance==='rider'?16:10},'跨区跑商 · '+dst).money||0;
      text='跑商到'+dst+'，同学签收了你的跨区代购。到账 ¥'+income+'。';
    }else{
      const before=w.power;
      w.power=Math.min(6,w.power+2);
      text='远征'+dst+'，增援到场。影响力 +'+(w.power-before)+'。';
    }
    note(s,'trip',text);
    S.phone.push(s,{app:'war',goto:'war',kind:'notice',title:'跨区行动 · '+dst,text:road?road+'。'+text:text});
  }
  function meal(s,id,at){
    if(!live(s)||posts[id]?.kind!=='food'||!cooldown(s,'meal',at))return null;
    const w=data(s),bonus=friendly(w,w.owners[id])||w.allegiance==='aunt';
    const text=place(id)+(bonus?'认出自己人，多加一只鸡腿！':'阿姨手一抖，肉又回锅了。');
    note(s,'meal',text,at);
    return {text,delta:change(s,bonus?{energy:4,mood:1}:{mood:-2})};
  }
  function order(s,o,at){
    if(!live(s))return '';
    if(o.kind==='canteen')return meal(s,shops[o.shopId],at)?.text||'';
    const w=data(s);
    if(o.kind!=='delivery'||(w.allegiance!=='dog'&&!Object.values(w.owners).includes('dog'))||!cooldown(s,'escort',at))return '';
    const text='狗派护送外卖，小黄一路跟到宿舍门口，包裹完好。';
    note(s,'escort',text,at);
    return text;
  }
  const proxyRisk=s=>roll(s,'proxy',s.timeIndex)<events.proxy.fail;
  function proxy(s,slot){
    if(!live(s)||data(s).proxy!==slot.position||!canProxy(s)||!cooldown(s,'proxy'))return null;
    delete data(s).proxy;
    const caught=proxyRisk(s);
    const text=caught?'猫学长替课，老师一点名就喵了出来！本节缺勤。':'猫学长替课，爪印签到成功！本节记到课，不加绩点。';
    const delta=change(s,caught?{mood:-4}:{mood:2});
    note(s,'proxy',text);
    S.phone.push(s,{app:'war',goto:'war',title:'猫学长替课',kind:'notice',text});
    return {text,caught,delta};
  }
  function weekly(s,slot,rep){
    if(!live(s)||data(s).lastWeek===week(slot))return;
    const w=data(s),key=week(slot),south='se_canteen2';
    w.lastWeek=key;
    const oldSouth=w.owners[south];
    const battle=roll(s,'canteen',key)<.5?'aunt':'rider';
    const defended=friendly(w,w.owners[south])&&w.dispute!==south&&roll(s,'defend',key)<.55;
    if(!defended)w.owners[south]=battle;
    const sites=Object.keys(posts).filter(id=>id!==south);
    // 玩家挑拨优先。奇数周猫狗抢旗，偶数周允许所有阵营进攻。
    const duel=!w.dispute&&slot.weekIndex%2===1;
    const beasts=sites.filter(id=>['cat','dog'].includes(w.owners[id]));
    const pool=duel&&beasts.length?beasts:sites;
    const target=w.dispute||pool[Math.floor(roll(s,'site',key)*pool.length)];
    const previous=w.owners[target];
    if(w.dispute&&w.route==='march'&&w.owners[target]!==side(w))w.owners[target]=side(w);
    else if(duel){
      w.owners[target]=previous==='cat'?'dog':previous==='dog'?'cat':roll(s,'paw',key)<.5?'cat':'dog';
    }else if(target!==south){
      const choices=Object.keys(teams).filter(t=>t!==w.owners[target]);
      w.owners[target]=choices[Math.floor(roll(s,'attack',key)*choices.length)];
    }else if(w.dispute&&w.owners[south]===oldSouth)w.owners[south]=battle==='aunt'?'rider':'aunt';
    delete w.dispute;
    const ours=Object.values(w.owners).filter(v=>v===side(w)).length;
    w.power=Math.min(6,w.power+(ours>=4?3:2));
    const title=slot.termLabel+'第'+slot.weekIndex+'周';
    const text='骑手团与食堂联盟争抢南苑餐厅，'+teams[w.owners[south]].name+(defended?'守住了窗口。':'拿下窗口。')+
      (target===south?'':(duel?'猫狗争旗，':'')+teams[w.owners[target]].name+'从'+teams[previous].name+'手里抢下'+place(target)+'。')+
      teams[side(w)].name+'控制 '+ours+' 处，影响力 '+w.power+'/6。';
    w.reports.unshift({key,title,text,at:slot.position});
    w.reports.length=Math.min(w.reports.length,8);
    rep.lines.push('势力周报 · '+text);
    S.phone.postGroup(s,'dorm','势力战报',title+' · '+text,'war');
  }
  function perspective(s,kind){
    if(!enabled(s)||!['cat','dog'].includes(kind))return null;
    const w=data(s);
    return {version:1,kind,at:s.timeIndex,home:w.home,ally:friendly(w,kind),
      controlled:Object.keys(w.owners).filter(id=>w.owners[id]===kind),owners:{...w.owners}};
  }
  S.factions={enabled,live,ensure,grid,switchMode,claim,side,left,command,quote,travel,meal,order,proxy,proxyRisk,canProxy,weekly,perspective};
})(window.NLGG);
