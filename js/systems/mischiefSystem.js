(function(N){
  'use strict';
  const S=N.systems,C=N.data.mischief,F=S.factions,teams=N.data.factions.teams;
  const cap=n=>Math.min(100,Math.max(0,n));
  const available=s=>F.live(s)&&!s.pendingEvent&&(!S.lenses||S.lenses.active(s)==='human');
  const data=s=>s?.cultivation?.mischief;
  const ensure=s=>s.cultivation.mischief??={version:1,form:'human',heat:0,at:s.timeIndex,pack:2,sites:{},ready:{},news:[],seq:0};
  const form=s=>F.enabled(s)&&data(s)?.form||'human';
  const held=(s,id)=>F.enabled(s)&&!!data(s)?.sites[id]?.mark;
  const heat=s=>cap((data(s)?.heat||0)-Math.max(0,s.timeIndex-(data(s)?.at||0))*8);
  const category=node=>['nw_admin','se_center','teach_13'].includes(node.id)?'admin':
    Object.hasOwn(C.targets,node.type)?node.type:'other';
  function site(s,id){
    const x=data(s)?.sites[id]||{},age=Math.max(0,s.timeIndex-(x.at||0));
    return {...x,hp:x.rebuild?(s.timeIndex>=x.rebuild?100:0):cap((x.hp??100)+age*4),chaos:cap((x.chaos||0)-age*3),
      status:x.until>s.timeIndex?x.status:'',at:s.timeIndex};
  }
  function setForm(s,id){
    if(!available(s)||!Object.hasOwn(C.forms,id)||form(s)===id)return false;
    ensure(s).form=id;
    return true;
  }
  function menu(s,live=false){
    if(!available(s))return null;
    const node=S.map.getNode(s.nodeId),type=category(node),role=form(s),m=data(s),w=s.cultivation.war;
    const x=site(s,node.id),pack=m?.pack??2,aid=x.aid&&x.aidUntil>s.timeIndex?x.aid:null;
    const guard=!!x.mark;
    const odds=Math.min(100,(guard?74:54)+pack*5+(aid?46:0)+(w.power?5:0));
    const options=[];
    function add(key,label= C.actions[key]?.[0],group=key){
      const until=Math.max(m?.ready[group]||0,key==='fight'?w.ready.capture||0:0);
      const timer=live&&m?.liveReady?.[group];
      const seconds=timer?Math.max(0,Math.min(9,Math.ceil((timer-Date.now())/1000))):0;
      const left=timer?seconds:Math.max(0,until-s.timeIndex);
      options.push({key,label,group,left,seconds});
    }
    if(role==='human'){
      add('blast','炸'+C.targets[type]);
      if(type==='field')add('build');
      add('brew');add('charm');add('cyber');
    }else if(role==='cat'){
      if(['canteen','dorm','gate'].includes(node.type))add('steal');
      if(node.type==='teach')add('meow');
      add('door');add('nap');add('scratch');
    }else{
      if(node.type==='field')add('patrol');
      if(node.id==='e_gate')add('block');
      if(['link','gate'].includes(node.type))add('bite');
      if(['canteen','dorm','gate'].includes(node.type)){add('escort');add('raid');add('bump');}
      add('howl');
    }
    if(!guard)add('fight',role==='cat'?'猫猫教抢点':role==='dog'?'狗派抢点':'抢地盘');
    else add('fight','带队守点');
    add('call',aid?C.allies[aid][0]+'已到':'摇人');
    return {node,type,role,x,options,guard,odds,aid,pack,heat:heat(s),dispute:w.dispute===node.id};
  }
  function perk(node){
    if(node.type==='teach')return '小弟占座，本楼早八免迟到';
    if(node.type==='canteen')return '打饭加鸡腿';
    if(node.type==='gate')return '周末收取 6 元过路费';
    if(node.type==='link')return '校车抢座减 1 元';
    return '周末提供增援';
  }
  function apply(s,d){
    const r=S.settlement.applyDeltas(s.attrs,d);
    s.attrs=r.attrs;
    return Object.entries(r.deltas).filter(([,n])=>n).map(([k,n])=>S.settlement.describe(k,n)).join(' · ');
  }
  function act(s,id,key,ally,live){
    const a=menu(s,!!live);
    if(live&&(!live.inRange||key==='fight'&&typeof live.won!=='boolean'))return null;
    if(!a||a.node.id!==id)return null;
    const {node,x,role,type,aid,odds,guard}=a;
    const opt=a.options.find(o=>o.key===key);
    if(!opt||opt.left||key==='call'&&(aid||!Object.hasOwn(C.allies,ally))||key==='fight'&&a.dispute)return null;
    const m=ensure(s),w=s.cultivation.war,t=s.timeIndex;
    const pick=tag=>N.util.mulberry32([s.seed,'mischief',m.seq,t,id,key,tag].join('|'))();
    const oldHeat=a.heat,oldPack=m.pack;
    let title=opt.label,text,chat,wall,status,delta={},gain=9,hit=5,noise=12,success=true;
    const battle=key==='fight',blast=key==='blast';
    if(blast){
      const pool=C.blasts[type];
      const index=x.index==null?Math.floor(pick('blast')*pool.length):(x.index+1)%pool.length;
      x.index=index;
      [status,text,chat,wall,delta]=pool[index];
      title=opt.label+' · '+status;
      gain=38;hit=55;noise=48;
      x.blastUntil=t+3;
      if(node.type==='field')m.pack+=2;
    }else if(key==='call'){
      const [friend,reply]=C.allies[ally];
      x.aid=ally;x.aidUntil=t+3;
      title=friend+'到场';text=reply+(live?' 下次涂印有人帮你挡住对手，保留 3 格。':' 本站下次争夺胜率 +46%，保留 3 格。');
      gain=3;hit=0;noise=3;
    }else if(battle){
      if(m.battleWeek!==w.schoolWeek){m.battleWeek=w.schoolWeek;m.fights=0;}
      m.fights++;
      success=live?live.won:pick('fight')*100<odds;
      const team=role==='human'?F.side(w):role;
      const opponent=guard?(x.mark==='dog'?'猫猫教':'狗派'):w.owners[id]===team?'不服气的前任头目':(teams[w.owners[id]]?.name||'地头蛇');
      const crew=(aid?C.allies[aid][0]+'和':'')+m.pack+' 个小弟';
      const fight='你带着'+crew+'冲进'+node.name+'，和'+opponent+'打了一场枕头群架。';
      if(success){
        if(!guard){
          if(w.lastFlag===id)delete w.lastFlag;
          x.before=w.owners[id]||null;x.team=team;x.mark=role;
          if(w.owners[id])w.owners[id]=team;
          w.captures++;
        }
        status=guard?'铜墙铁壁':'新头目上任';
        title=(guard?'守住了':'抢下了')+node.name;
        text=fight+(guard?'来抢地盘的全被你收编，影响力 +1。':'你在门口留下了'+C.marks[role]+'标记。')+perk(node)+'。';
        if(guard)w.power=Math.min(6,w.power+1);
        delta={mood:4,social:2};
      }else{
        title=guard?'地盘失守':'抢点翻车';
        if(guard){
          if(x.before)w.owners[id]=x.before;
          delete x.mark;delete x.team;delete x.before;
        }
        status='枕头满天飞';
        text=fight+'你被羽毛挠得直打喷嚏，队伍跟着纸巾跑了。下回先摇人，带上援军再来！';
        delta={mood:-2};
      }
      m.pack=Math.max(0,m.pack-1);
      delete x.aid;delete x.aidUntil;
      w.ready.capture=t+2;
      gain=18;hit=10;noise=21;
      chat='刚才路过'+node.name+'，'+(success?'被新头目要求先喊一声大王。':'捡到了一队迷路的小弟。');
      wall=(aid?C.allies[aid][0]+'也来了！':'')+'这波到底谁赢了？我只看见一地枕头。';
    }else{
      [,status,text,delta]=C.actions[key];
      if(['patrol','howl','build'].includes(key))m.pack+=2;
      else if(['steal','raid','meow','block','scratch','door'].includes(key))m.pack++;
      if(key==='charm')gain=-20;
      if(key==='escort'){m.escortUntil=t+4;gain=-12;}
      if(key==='nap')gain=-8;
      if(key==='block'||key==='bite')gain=21;
    }
    // 实时重复施法仍会制造混乱，但正向属性收益沿用原时段上限。
    delta={...delta};
    const replay=live&&m.ready[opt.group]>t;
    if(replay)for(const k of Object.keys(delta))if(delta[k]>0)delete delta[k];
    x.hp=cap(x.hp-hit);x.chaos=cap(x.chaos+noise);
    if(status&&!(x.rebuild>t)){x.status=status;x.until=t+3;}
    if(x.rebuild<=t)delete x.rebuild;
    if(hit&&x.hp===0&&!x.rebuild){
      text+=' 耐久归零！建筑变成充气模型，弹飞了围观群众，落地后多出两名小弟。';
      x.status='充气模型';x.until=t+3;m.pack+=2;x.rebuild=t+3;
    }
    m.heat=cap(oldHeat+gain);m.at=t;
    let chase='';
    if(live&&gain>0&&m.heat>=55){
      chase=m.heat>=85?'保安骑办公椅出动！跑开或反击，别被抓去领操。':'辅导员带着签到表冲过来了，快跑！';
    }else if(gain>0&&m.heat>=55){
      if(m.heat>=85){
        chase='保安骑着宿管的办公椅追上了你。你被罚穿吉祥物服领操，通缉降到 30。';
        delta.energy=(delta.energy||0)-6;m.heat=30;
      }else{
        chase='辅导员踩着签到表追到现场！你被拉进了「今天也要写检讨」群，小弟少了一个。';
        m.pack--;
      }
    }
    m.pack=Math.min(6,Math.max(0,m.pack));
    m.sites[id]=x;
    if(!replay)m.ready[opt.group]=t+(battle||blast?2:1);
    if(live){
      m.liveReady??={};
      m.liveReady[opt.group]=Date.now()+(battle?6500:blast?5200:3000);
    }
    if(battle)F.replan(s);
    const changes=[apply(s,delta),m.pack!==oldPack?'小弟 '+(m.pack>oldPack?'+':'')+(m.pack-oldPack):'','通缉 '+oldHeat+' → '+m.heat].filter(Boolean).join(' · ');
    const result={seq:++m.seq,at:t,role,id,key,success,title,text,chase,changes,chat:chat||'',wall:wall||'',
      stamp:s.termLabel+' 第'+s.weekIndex+'周 '+(s.dayLabel||'周末')};
    m.news.unshift(result);m.news.length=Math.min(22,m.news.length);
    if(blast||battle){
      result.radio='NIT 广播站 · '+node.name+'现场连线，'+title+'！'+(chase||'请各位同学先收起相机，给现场记者留个位置。');
      S.phone.postGroup(s,'dorm','一线吃瓜室友',chat,'war');
      if(blast)S.phone.postGroup(s,'class','班长',node.name+'出事了！'+wall,'war');
      S.phone.push(s,{app:'war',goto:'war',kind:'notice',title:'NIT 广播站 · '+title,text:result.radio});
    }
    if(chase)S.phone.postGroup(s,'counselor','辅导员','通缉播报 · '+chase,'war');
    return result;
  }
  function week(s,slot){
    const m=data(s);
    if(!m)return '';
    const heldIds=Object.keys(m.sites).filter(id=>held(s,id));
    const gates=heldIds.filter(id=>S.map.getNode(id)?.type==='gate').length;
    const fights=m.battleWeek===s.cultivation.war.schoolWeek?m.fights:0;
    let text='你亲自控制 '+heldIds.length+' 处，本周出战 '+fights+' 次。';
    if(gates){
      const r=S.settlement.applyDeltas(s.attrs,{money:gates*6});s.attrs=r.attrs;
      if(r.deltas.money)S.phone.cardLog(s,'地盘 · 校门过路费',r.deltas.money,slot);
      text+='过路费到账 ¥'+(r.deltas.money||0)+'。';
    }
    if(heldIds.length)m.pack=Math.min(6,m.pack+1);
    return text;
  }
  function caught(s,who){
    if(!available(s)||!data(s))return '';
    const m=data(s),high=heat(s)>=85;
    m.heat=high?30:cap(heat(s)+7);m.at=s.timeIndex;
    const text=who+'逮到你了！'+(high?'被罚穿吉祥物服领操，通缉降到 30。':'被贴上「重点观察」便利贴，通缉 +7。');
    if(high)apply(s,{energy:-6});
    if(m.news[0])m.news[0].chase=text;
    S.phone.postGroup(s,'counselor','辅导员',text,'war');
    return text;
  }
  S.mischief={caught,available,data,form,held,heat,site,menu,setForm,act,perk,week};
})(window.NLGG);

