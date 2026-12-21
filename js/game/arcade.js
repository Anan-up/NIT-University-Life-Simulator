// 两个独立局共用的本地档案。观察对局事件，不参与游戏的随机数和胜负计算。
(function(N){
'use strict';
const key='nit_arcade_v1';
const modes={chaos:'校园物理胡闹',turf:'猫狗抢点乱斗'};
const roles={student:'邪修学生',cat:'校园猫',dog:'校园狗'};
const gangs=['猫猫教','狗派','食堂阿姨','校车帮','骑手团'];
const groups={
 endings:{caught:'当场逮住',timeout:'错过撤离',miss:'目标没赶上',win:'全身而退',lost:'痛失地盘',crown:'地盘到手'},
 tricks:{slip:'集体打滑',blast:'开锅连锁',smoke:'烟幕脱身',cover:'掩体脱身',roadblock:'此路不通',bike:'铃响人飞',feast:'猫狗开席',turf:'饭碗保卫战',defend:'护食挡追兵',
   boom:'丹炉开花',steal:'顺走外卖',tag:'抢占旗圈',escape:'成功甩脱',hit:'挠咬冲撞',call:'摇人助阵',spy:'潜入敌营',join:'投靠新帮',flip:'临阵反水',gate:'单车堵门'},
 skills:{pot:'延时丹炉',sigil:'画符弹射',rush:'单车冲撞',bait:'外卖诱饵',wall:'打灰筑墙',cats:'猫群召唤'},
 challenges:{ghost:'零通缉通关',takeaway:'只偷外卖不炸楼',all:'猫狗占全图',quick:'30 秒大爆炸',clean:'无伤甩脱'}
};
const rules={
 ghost:'成功撤离，全程不额外升星。每轮强制巡逻星不计。',
 takeaway:'完成整个偷外卖轮，达标且这一轮没有丹炉爆炸。',
 all:'抢点局亲占至少一处，己方同时控制全部七点。',
 quick:'胡闹局开场 30 秒内引发丹炉连锁，炸飞其他道具。',
 clean:'一次追击中没有被击倒、被抓或触发脱身保护，成功甩脱。'
};
const styles={
 basic:['本色',null,'默认可用'],ice:['薄荷汽水','#43e6cc','用此身份完成一局'],
 berry:['莓果奶霜','#ff80ad','用此身份赢下一局'],lilac:['星夜芋泥','#ae91ff','集齐 3 枚挑战章']
};
const titles={newbie:['校园新人',0],pro:['抢点队长',1],food:['外卖判官',2],wizard:['炼丹宗师',3],master:['全校通缉令',4]};
const titleHints=['默认可用','任意帮派声望达到 30','累计抢到 20 份外卖','使用过六种技能','完成全部挑战'];
const own=(a,k)=>Object.prototype.hasOwnProperty.call(a,k);
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
function blank(){return {book:{},rep:[0,0,0,0,0],best:{},skins:{},played:{},wins:{},title:'newbie',meals:0,matches:0}}
let profile=blank(),offline=false;
function read(){
 if(offline)return profile;
 try{
   const raw=obj(JSON.parse(localStorage.getItem(key)||'{}'));
   profile={...blank(),...raw};
   for(const id of ['book','best','skins','played','wins'])profile[id]=obj(profile[id]);
   profile.rep=gangs.map((_,i)=>+raw.rep?.[i]||0);
   if(!own(titles,profile.title))profile.title='newbie';
 }catch{offline=true}
 return profile;
}
function save(){
 try{localStorage.setItem(key,JSON.stringify(profile))}catch{offline=true}
}
function day(d=new Date()){
 return 'D-'+[d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('');
}
function random(){return 'NIT-'+Math.floor(Math.random()*36**7).toString(36).padStart(7,'0').toUpperCase()}
function normalize(s){return String(s).trim().toUpperCase().replace(/[^A-Z0-9_-]/g,'').slice(0,22)}
function unlocked(group,id){return !!profile.book[group+'.'+id]}
function total(group){return Object.keys(groups[group]).filter(id=>unlocked(group,id)).length}
function canUse(id,role){
 if(role)return id==='basic'||id==='ice'&&profile.played[role]>0||id==='berry'&&profile.wins[role]>0||id==='lilac'&&total('challenges')>=3;
 return own(titles,id)&&[true,Math.max(...profile.rep)>=30,profile.meals>=20,total('skills')===6,total('challenges')===5][titles[id][1]];
}
function skin(role){const id=profile.skins[role];return canUse(id,role)?id:'basic'}
function equip(id,role){
 read();if(!canUse(id,role))return;
 if(role)profile.skins[role]=id;else profile.title=id;
 save();
}
function compare(a,b){
 return (a.mode==='turf'?b.points-a.points||b.chaos-a.chaos:b.score-a.score)||Number(b.win)-Number(a.win)||a.seconds-b.seconds;
}
function records(mode){
 return Object.values(profile.best).filter(row=>row?.mode===mode&&own(roles,row.role)&&typeof row.seed==='string').sort(compare);
}
function begin(g,mode,seed){
 read();
 const turf=mode==='turf',role=turf?['cat','dog'][g.role]:g.role;
 const m=g.meta={seed:String(seed),mode,role,title:profile.title,skin:skin(role),fresh:[],badges:new Set(),counts:{},pending:new Set(),bonus:gangs.map(()=>0),
   pairs:{},last:null,eventTime:-1,peak:0,streak:0,extra:false,damaged:false,noBoom:true,task:g.run?.task,previous:0};
 g.coat=styles[m.skin][1];
 // 只记录真实触发，不从抽取到的牌或界面提示反推。
 function unlock(group,id){
   if(!own(groups[group],id))return;
   const k=group+'.'+id;
   if(!unlocked(group,id)&&!m.pending.has(k))m.pending.add(k);
 }
 function badge(id){if(!m.badges.has(id)){m.badges.add(id);unlock('challenges',id)}}
 g.report=(kind,id)=>{
   if(m.result)return;
   if(kind==='skill'){unlock('skills',id);return}
   if(kind==='mark'){m.bonus[id]+=3;id='tag'}
   if(!own(groups.tricks,id))return;
   unlock('tricks',id);
   m.counts[id]=(m.counts[id]||0)+1;
   // 相邻的不同动作在四秒内发生才算组合，单独的物理连锁另计。
   if(m.last&&m.last!==id&&g.clock-m.eventTime<=4){
     const pair=m.last+'+'+id;
     m.pairs[pair]=(m.pairs[pair]||0)+1;
   }
   m.last=id;
   if(turf){
     m.streak=g.clock-m.eventTime<=4?m.streak+1:1;
     m.peak=Math.max(m.streak,m.peak);
   }
   m.eventTime=g.clock;
   if(id==='blast'&&g.clock<=30)badge('quick');
   if(id==='boom'&&g.run?.task==='steal')m.noBoom=false;
 };
 m.unlock=unlock;m.badge=badge;
 return m;
}
function observe(g){
 const m=g.meta;if(!m||m.result)return;
 if(m.mode==='chaos'){
   const r=g.run;
   const base=g.clock<6?0:Math.min(3,r.wave+1);
   if(g.stars>base)m.extra=true;
   if(m.task!==r.task){
     if(m.task==='steal'&&m.noBoom)m.badge('takeaway');
     m.task=r.task;
   }
   if((g.hunt||g.escapes>m.previous)&&(g.p.down>0||g.touched||g.p.grip>0||r.safe>g.clock))m.damaged=true;
   if(g.escapes>m.previous){
     g.report('trick','escape');
     if(!m.damaged&&g.p.down<=0&&r.safe<=g.clock)m.badge('clean');
     m.previous=g.escapes;
   }
   if(!g.hunt)m.damaged=false;
 }else if(g.marks&&m.bonus[g.p.team]>0&&g.score[g.p.team].points===g.nodes.length)m.badge('all');
}
// 首次发现按类别和 ID 去重；换页或中途重开也保留已发现图鉴。
function flush(g){
 const m=g?.meta;if(!m||!m.pending.size)return;
 read();
 for(const k of m.pending){
   if(profile.book[k])continue;
   profile.book[k]={at:Date.now(),seed:m.seed};m.fresh.push(k);
 }
 m.pending.clear();save();
}
function finish(g){
 const m=g.meta;if(m.result)return m.result;
 const turf=m.mode==='turf',win=turf?g.win:g.ending==='win';
 if(turf?!g.ended:!g.ending)return;
 observe(g);
 const outcome=turf?(win?'crown':'lost'):g.ending;
 m.unlock('endings',outcome);
 if(!turf&&win&&!m.extra)m.badge('ghost');
 flush(g);read();
 const s=turf?g.score[g.p.team]:null,role=m.role;
 const chains={...m.pairs};
 for(const id of g.chains||[])chains[id]=m.counts[id]||1;
 const row={mode:m.mode,seed:m.seed,role,win,outcome,at:Date.now(),skin:m.skin,title:m.title,
   chaos:turf?s.chaos:g.chaos,points:turf?s.points:g.run.claims,meals:turf?g.stolen:g.run.stolen,
   seconds:Math.round(g.clock),score:turf?s.chaos:g.score,
   grade:turf?(win?(s.points>=5?'S':'A'):(s.points>=2?'B':'C')):g.run.grade,
   peak:turf?m.peak:g.run.best,extra:turf?g.marks:g.escapes,
   top:Object.entries(chains).sort((a,b)=>b[1]-a[1]).slice(0,3),
   badges:[...m.badges],team:turf?g.p.team:-1};
 const slot=m.mode+'|'+role+'|'+m.seed;
 const better=!profile.best[slot]||compare(row,profile.best[slot])<0;
 if(better)profile.best[slot]=row;
 profile.matches++;profile.meals+=row.meals;
 profile.played[role]=(profile.played[role]||0)+1;
 if(win)profile.wins[role]=(profile.wins[role]||0)+1;
 if(turf){
   m.bonus[g.p.team]+=win?10:2;
   profile.rep=profile.rep.map((r,i)=>r+m.bonus[i]);
 }
 const fresh=m.fresh.map(k=>{const [group,id]=k.split('.');return groups[group][id]});
 m.result={row,better,fresh,best:profile.best[slot],rep:m.bonus};
 save();return m.result;
}
N.arcade={key,read,day,random,normalize,modes,roles,gangs,groups,rules,titles,titleHints,styles,unlocked,total,canUse,skin,equip,records,begin,observe,flush,finish,
 get offline(){return offline},get data(){return profile}};
})(window.NLGG);
