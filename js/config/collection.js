// 图鉴只读取玩法数据。条件为纯判定，计数与首次时间由 collectionSystem 记录。
(function(N){
  'use strict';
  const data=N.data, achievements=[];
  function add(id,category,icon,name,description,condition,hidden=false){
    achievements.push({id,category,icon,name,description,condition,hidden});
  }
  const count=(id,n)=>(s,c)=>(c.actions[id]||0)>=n;
  const end=(...ids)=>s=>s.ended && ids.includes(s.ending?.id);
  add('first','学习','课','第一节课','按课表完成一次上课。',s=>s.academics.progress.attended>=1);
  add('early','学习','晨','早八战神','累计准时到达 10 节早八。',(s,c)=>c.early>=10);
  add('library','学习','书','图书馆钉子户','在图书馆自习 10 次。',count('act_library',10));
  add('practice','学习','研','实践能手','完成 8 次专业实践课。',s=>s.academics.progress.practice>=8);
  add('attendance','学习','勤','全勤','一个完整代表周内所有排课均到课。',(s,c)=>c.fullWeek);
  add('honors','学习','优','绩点尖子生','绩点达到 3.5。',s=>s.attrs.gpa>=3.5);
  add('clean','生活','扫','宿舍卫生标兵','完成一次宿舍卫生值日。',s=>s.flags.includes('duty_done'));
  add('plant','生活','叶','窗台有春天','在宿舍摆好一盆绿植。',s=>s.life.dorm.plant);
  add('food','生活','袋','外卖受害人','遇到外卖丢失事件或自己的外卖被偷。',s=>!!s.firedEvents.ev_g2_takeout ||
    s.phone.food.orders.some(o=>['stolen','refunded','lost'].includes(o.state)||o.handled==='appeal'),true);
  add('run','生活','跑','校园跑达人','手机校园跑累计打卡 10 次。',s=>s.phone.run.runs>=10);
  add('broke','生活','空','月光族','余额降到 10 元或以下，或经历月底吃土。',s=>s.attrs.money<=10||s.economy?.months.some(x=>x.low),true);
  add('frugal','生活','省','不花生活费','一个完整代表周内没有花钱。',(s,c)=>c.frugalWeek);
  add('social','社交','友','社牛','社交达到 85。',s=>s.attrs.social>=85);
  add('mate','社交','伴','隔壁床的知己','与任一室友好感达到 60。',s=>data.campusLife.mates.some(id=>s.npcFavor[id]>=60));
  add('club','社交','社','社团创办人','创办校园影像社。',s=>s.life.club.kind==='own');
  add('show','社交','展','校园策展人','办展至少两次，社团活跃度达到 75。',s=>s.life.club.hosted>=2 && s.life.club.activity>=75);
  add('map','交通','图','NIT 活地图','到过三校区，累计探访 12 处不同地点。',(s,c)=>c.places.length>=12 &&
    new Set(c.places.map(id=>N.systems.map.getNode(id)?.campus).filter(Boolean)).size>=3);
  add('cross','交通','行','跨校区特种兵','累计完成 10 次跨校区移动。',(s,c)=>c.cross>=10);
  add('bus','交通','车','校车乘客','实际乘坐一次校车。',(s,c)=>!!c.modes.bus);
  add('ride','交通','骑','风从耳边过','骑单车或电动车出行 5 次。',(s,c)=>(c.modes.bike||0)+(c.modes.ebike||0)>=5);
  add('sleep','摆烂','眠','再睡五分钟','睡懒觉 5 次。',count('act_sleep_in',5),true);
  add('drama','摆烂','剧','自动播放下一集','追剧或刷视频 6 次。',count('act_drama',6));
  add('idle','摆烂','闲','今天也不赶时间','累计跳过 32 个时段。',(s,c)=>c.skips>=32,true);
  add('offer','生涯','聘','秋招 Offer','在秋招终面获得意向书。',s=>s.flags.includes('job_offer'));
  add('grad','毕业','毕','四年一瞬','完成八学期，生成毕业报告。',s=>s.ended && s.termsFinished===8);
  add('clear','毕业','满','零挂科','完成八学期，未收到过学业预警。',s=>s.ended && s.termsFinished===8 && !s.flags.includes('学业预警'));
  add('kaoyan','毕业','硕','考研上岸','取得考研上岸或学术新星结局。',end('end_kaoyan','end_kaoyan_top'));
  add('civil','毕业','公','考公上岸','取得考公上岸结局。',end('end_civil'));
  add('teacher','毕业','师','教资上岸','取得教资上岸结局。',end('end_teacher'));
  add('job','毕业','职','入职第一天','取得就业 Offer 或大厂打工人结局。',end('end_job','end_bigtech'));
  add('startup','毕业','创','给自己发工牌','取得创业或自由人结局。',end('end_startup'));
  add('slacker','摆烂','懒','摆烂之王','取得摆烂之王结局。',end('end_slacker'),true);

  for(const q of data.challenges||[]){
    add('challenge_'+q.id,'挑战',q.icon,q.badge,'挑战「'+q.name+'」 · '+q.rule,
      s=>s.ended && s.challenge?.status==='passed' && s.challenge.id===q.id);
  }
  const events=data.events.list.map(e=>({
    id:e.id,name:e.title,description:e.desc,grade:e.grade,
    hint:data.timeline.terms[e.term-1].label+' · '+({key:'学期要事',random:'校园偶遇',chain:'故事后续'}[e.type]||'校园日常')
  }));
  for(const [key,[name,description]] of Object.entries(data.academics.stories)){
    events.push({id:'ev_p1_'+key,name,description,grade:0,hint:'专业故事 · 试试不同专业的实践课'});
  }
  if(data.economy)events.push(data.economy.monthEvent);
  const endings=data.timeline.endings.map(e=>({id:e.id,name:e.name,description:e.epilogue||e.desc}));
  const plans=data.timeline.plans.map(p=>({id:p.id,name:p.label}));
  data.collection={key:'nlgg_collection_v1',achievements,events,endings,plans};
})(window.NLGG);
