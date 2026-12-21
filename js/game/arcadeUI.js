(function(N){
'use strict';
const A=N.arcade,$=id=>document.getElementById(id);
function el(parent,tag,text,cls){
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(text!=null)node.textContent=text;
 parent.append(node);return node;
}
function button(parent,label,fn,id){
 const b=el(parent,'button',label);b.type='button';b.onclick=fn;if(id)b.id=id;return b;
}
function portrait(cv,role,skin){
 cv.getContext('2d').clearRect(0,0,cv.width,cv.height);
 const coat=A.styles[skin]?.[1];
 if(N.turf)N.turf.portrait(cv,role==='dog'?1:0,coat);
 else N.chaos.portrait(cv,role==='cat',coat);
}
const score=r=>r.mode==='turf'?r.points+' 点 · '+r.chaos+' 混乱':r.score+' 分';
const stamp=t=>new Date(t).toLocaleDateString('zh-CN');
const label={endings:'翻车与结局',tricks:'搞事现场',skills:'邪修技能',challenges:'挑战徽章'};
A.mount=function(mode){
 A.read();
 const turf=mode==='turf',ids=turf?{kitty:'cat',puppy:'dog'}:{student:'student',cat:'cat'};
 const pref='nit_arcade_seed_v1',tabs=['挑战','图鉴','装扮与声望','本地榜','战报'];
 let choice='',next=A.random(),last=null,tab=0,ranking=mode;
 try{choice=A.normalize(localStorage.getItem(pref)||'')}catch{}
 function current(){return choice==='DAILY'?A.day():choice||next}
 function seed(){const s=current();next=A.random();return s}
 const dock=el($('intro'),'section',null,'arc-dock');
 const start=button(dock,'',()=>open(0),'arcSeed');
 const book=button(dock,'',()=>open(1),'arcBook');
 const end=el($('end'),'section',null,'arc-result');
 const modal=el(document.body,'dialog');modal.id='archive';modal.setAttribute('aria-label','NIT 胡闹档案');
 const header=el(modal,'header');
 el(header,'strong','NIT  /  胡闹档案');
 button(header,'关闭 ×',()=>modal.close(),'arcClose');
 const bar=el(modal,'section',null,'arc-tabs'),page=el(modal,'section',null,'arc-page');
 tabs.forEach((t,i)=>button(bar,t,()=>show(i),'arcTab'+i));
 function refresh(){
   A.read();
   for(const [id,role] of Object.entries(ids))portrait($(id).querySelector('canvas'),role,A.skin(role));
   start.textContent=(choice==='DAILY'?'每日':choice?'指定':'随机')+' · '+current();
   book.textContent='图鉴与挑战 '+A.total('challenges')+'/5  ›';
   dock.dataset.title=A.titles[A.data.title][0];
 }
 function open(i){A.read();show(i);modal.showModal()}
 function show(i){
   tab=i;page.replaceChildren();
   for(const [k,b] of [...bar.children].entries()){
     b.hidden=k===4&&!last;b.setAttribute('aria-pressed',String(i===k));
   }
   if(A.offline)el(page,'p','浏览器未开放本地存储，本页进度仅临时保留。');
   [challenges,collection,closet,ranks,report][i]();
   page.scrollTop=0;
 }
 function setSeed(s){
   choice=s;if(!s)next=A.random();
   try{localStorage.setItem(pref,s)}catch{}
   refresh();show(0);
 }
 function challenges(){
   const group=el(page,'section',null,'arc-row');
   for(const [s,t,id] of [['DAILY','每日挑战','arcDaily'],['','随机换种','arcRandom']]){
     button(group,t,()=>setSeed(s),id).setAttribute('aria-pressed',String(choice===s));
   }
   const form=el(page,'form',null,'arc-row'),input=el(form,'input');
   input.id='arcCode';input.maxLength=22;input.value=current();input.setAttribute('aria-label','挑战种子');input.autocomplete='off';
   el(form,'button','锁定种子').id='arcApply';
   form.onsubmit=e=>{
     e.preventDefault();const s=A.normalize(input.value);
     if(!s||s!==input.value.trim().toUpperCase()||s==='DAILY'){
       input.setCustomValidity('请用英文字母、数字、短横线或下划线，DAILY 为保留字');input.reportValidity();return;
     }
     setSeed(s);
   };
   input.oninput=()=>input.setCustomValidity('');
   const best=A.records(mode).find(r=>r.seed===current());
   el(page,'p',(choice==='DAILY'?'每日零点换种':choice?'已锁定':'每局换种')+' · '+current()+' · '+(best?'最佳 '+score(best):'等待首战'));
   el(page,'small','关闭后选身份开局。同种子复现布局和抽牌，所有对局自动记录挑战。');
   for(const [id,t] of Object.entries(A.groups.challenges)){
     const done=A.unlocked('challenges',id);
     const row=el(page,'article',null,done?'arc-done':'');
     el(row,'b',(done?'★ ':'◇ ')+t);
     el(row,'small',A.rules[id]);
   }
 }
 function collection(){
   for(const k of ['endings','skills','tricks','challenges']){
     const entries=Object.entries(A.groups[k]);
     el(page,'h3',label[k]+'   '+A.total(k)+' / '+entries.length);
     const grid=el(page,'section',null,'arc-grid');
     for(const [id,t] of entries){
       const item=A.data.book[k+'.'+id],cell=el(grid,'article',null,item?'arc-done':'');
       el(cell,'b',(item?'★ ':'◇ ')+t);
       el(cell,'small',item?stamp(item.at)+' · '+item.seed:'尚未收集');
     }
   }
 }
 function closet(){
   el(page,'h3','帮派声望 · 亲占 +3，胜局 +10，败局 +2');
   const rep=el(page,'section',null,'arc-row');
   A.gangs.forEach((name,i)=>el(rep,'b',name+' '+A.data.rep[i]));
   for(const role of ['cat','dog',null]){
     el(page,'h3',role?A.roles[role]+' · 皮肤':'共享头衔 · 已抢 '+A.data.meals+' 份外卖');
     const group=el(page,'section',null,'arc-grid');
     for(const [id,[name,color,hint]] of Object.entries(role?A.styles:A.titles)){
       const active=(role?A.skin(role):A.data.title)===id;
       const b=button(group,'',()=>{
         const y=page.scrollTop;A.equip(id,role);refresh();show(tab);page.scrollTop=y;
       });
       b.disabled=!A.canUse(id,role);b.setAttribute('aria-pressed',String(active));
       if(role)el(b,'i').style.background=color||(role==='dog'?'#d18b51':'#ffa938');
       el(b,'b',name);el(b,'small',active?'已佩戴':b.disabled?hint||A.titleHints[color]:'点击佩戴');
     }
   }
 }
 function ranks(){
   const group=el(page,'section',null,'arc-row');
   for(const [id,t] of Object.entries(A.modes)){
     button(group,t,()=>{ranking=id;show(3)}).setAttribute('aria-pressed',String(id===ranking));
   }
   const records=A.records(ranking),today=records.find(r=>r.seed===A.day());
   el(page,'p','今日 '+A.day()+' · '+(today?A.roles[today.role]+' '+score(today):'暂无成绩'));
   el(page,'small','每个身份、种子仅保留最佳。'+(ranking==='turf'?'先比占点，再比混乱。':'按总分排名。')+' 同分优先胜局，再比用时。');
   if(!records.length)el(page,'article','打完一局，就能留下你的第一条记录。');
   records.slice(0,30).forEach((r,i)=>{
     const row=el(page,'article',null,'arc-rank');
     el(row,'b','#'+(i+1)+'   '+A.roles[r.role]+' · '+r.grade+'　'+score(r));
     el(row,'small',stamp(r.at)+'  /  '+r.seed+'  /  '+r.seconds+' 秒');
     if(mode===ranking)button(row,'用此种子',()=>{setSeed(r.seed);modal.close();if(document.body.dataset.stage==='end')$('choose').click()});
   });
 }
 function report(){
   const cv=el(page,'canvas');cv.id='arcCard';cv.width=960;cv.height=1280;
   draw(cv,last.row);
   const note=el(page,'small','仅含本局数据，无个人信息。');
   function fail(){note.textContent='导出失败，请长按或右键保存上方战报。'}
   button(page,'保存 PNG',()=>{
     try{cv.toBlob(blob=>{
       if(!blob)return fail();
       try{
         const url=URL.createObjectURL(blob),a=document.createElement('a');
         a.href=url;a.download='NIT胡闹战报-'+last.row.role+'-'+last.row.seed+'.png';a.click();
         setTimeout(()=>URL.revokeObjectURL(url),30000);
       }catch{fail()}
     },'image/png')}catch{fail()}
   },'arcExport');
 }
 function finish(g){
   last=A.finish(g);const {row,better,best,fresh}=last;
   end.replaceChildren();
   end.closest('#end').classList.toggle('victory',row.win);
   el(end,'b',row.seed+' · '+(better?'刷新最佳 ':'本种最佳 ')+score(best));
   if(row.badges.length)el(end,'small','★ '+row.badges.map(id=>A.groups.challenges[id]).join(' · '));
   const added=last.rep.map((n,i)=>n?A.gangs[i]+' +'+n:'').filter(Boolean);
   el(end,'small',A.offline?'仅临时记录，无法保存到本机':[fresh.length?'新图鉴 '+fresh.length+' 项':'挑战 '+A.total('challenges')+'/5',...added].join(' · '));
   const goal=(turf?['all']:['quick','clean','takeaway','ghost']).find(k=>!A.unlocked('challenges',k));
   if(goal)el(end,'small','下次试试 · '+A.groups.challenges[goal]);
   const acts=el(end,'section',null,'arc-row');
   button(acts,'战报 / PNG',()=>open(4),'arcShare');
   button(acts,'本地榜',()=>open(3),'arcRanks');
   button(acts,'同种重试',()=>{const old=choice;choice=row.seed;try{$('again').click()}finally{choice=old}},'arcRetry');
 }
 refresh();
 return {get open(){return modal.open},seed,finish,refresh};
};


function draw(cv,r){
 const c=cv.getContext('2d'),turf=r.mode==='turf',ink='#211a38',sun='#ffda40',paper='#fff9e8',aqua='#62f1cc';
 function box(x,y,w,h,color,rad=24){
   c.beginPath();c.roundRect(x,y,w,h,rad);c.fillStyle=color;c.fill();
 }
 function text(s,x,y,size,color=ink,align='left',width=840){
   c.fillStyle=color;c.textAlign=align;c.font='900 '+size+'px "Microsoft YaHei",sans-serif';
   c.fillText(s,x,y,width);
 }
 box(0,0,960,1280,ink,0);
 box(26,26,908,1228,paper,36);
 c.save();c.beginPath();c.roundRect(26,26,908,510,[36,36,0,0]);c.clip();
 box(26,26,908,510,sun,0);
 c.translate(665,349);c.fillStyle='#ffb32d';
 for(let i=0;i<23;i++){
   c.rotate(Math.PI*2/23);c.beginPath();c.moveTo(0,0);c.lineTo(1050,0);c.lineTo(1050,109);c.fill();
 }
 c.restore();
 box(68,70,145,82,ink,15);text('NIT',140,133,65,aqua,'center');
 text('胡闹战报',238,137,74);
 text(A.modes[r.mode],888,122,29,ink,'right');
 const art=document.createElement('canvas');art.width=turf?720:1120;art.height=turf?520:800;art.getContext('2d').scale(2,2);
 portrait(art,r.role,r.skin);c.drawImage(art,382,166,526,380);
 text(A.titles[r.title][0]+'  /  '+(turf?A.gangs[r.team]:'胡闹组'),76,244,31);
 text(A.roles[r.role],68,344,83);
 text(A.groups.endings[r.outcome]+'！',74,415,45);
 text(r.seconds+' 秒  ·  '+(turf?r.points+' 处地盘':score(r)),78,478,31,ink,'left',325);
 c.save();c.translate(821,446);c.rotate(.14);box(-76,-77,152,154,ink,76);box(-66,-67,132,134,'#fa4766',66);
 text(r.grade,0,41,110,paper,'center');c.restore();
 box(26,536,908,162,ink,0);
 const stats=[['混乱值',r.chaos],['截获外卖',r.meals],[turf?'亲自涂标':'成功甩脱',r.extra],['最高连击',r.peak]];
 stats.forEach(([k,v],i)=>{
   const x=140+i*226;text(v,x,618,66,i?paper:aqua,'center');text(k,x,665,29,paper,'center');
 });
 text('TOP  连锁',77,775,45);
 text(r.badges.length?'挑战达成 × '+r.badges.length:'本局实录',876,772,29,ink,'right');
 if(!r.top.length)text('这局没连上，下次试试四秒内接招。',80,917,40);
 r.top.forEach(([id,n],i)=>{
   const y=805+i*81;
   box(75,y,810,67,i?'#eee7df':aqua,15);
   text('0'+(i+1),100,y+46,34);text(id.split('+').map(k=>A.groups.tricks[k]).join(' → '),190,y+46,34,ink,'left',510);
   text('× '+n,850,y+46,35,ink,'right');
 });
 text(r.badges.map(id=>A.groups.challenges[id]).join(' · ')||(r.win?'战术可以复盘，运气建议保密。':'地盘没守住，节目效果拉满了。'),80,1100,33,ink,'left',800);
 box(76,1140,806,4,ink,0);
 text('SEED  '+r.seed,80,1211,31,ink,'left',590);text(stamp(r.at),882,1211,29,ink,'right');
}
})(window.NLGG);

