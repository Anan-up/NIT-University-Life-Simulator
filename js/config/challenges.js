// 挑战只旁观普通结算，定点跑者另限制可打卡操场。所有成功在毕业时确认。
(function(N){
  'use strict';
  const list=[];
  function add(id,name,icon,badge,rule,fail,pass,progress){
    list.push({id,name,icon,badge,rule,fail,pass,progress});
  }
  add('clean','零挂科','优','八学期无预警','四年都不触发学业预警，任一学期末收到预警即失败。',
    s=>s.flags.includes('学业预警')?'收到学业预警':'',
    s=>s.termsFinished===8,s=>s.termsFinished+' / 8 学期');
  add('attendance','全勤王','勤','节节到场','按课表参加全部课程，迟到算到课。漏掉一节即失败。',
    (s,c)=>c.missed?'缺席「'+c.missed+'」':'',
    (s,c)=>c.attended>0&&c.attended===c.due,(s,c)=>'到课 '+c.attended+' / '+c.due+' 节');
  add('frugal','不花生活费','省','分文未动','四年零支出。活动、事件、出行或手机发生扣款即失败，收入不能抵扣。',
    (s,c)=>c.spent>0?'发生支出 ¥'+c.spent:'',
    (s,c)=>c.spent===0,(s,c)=>'累计支出 ¥'+c.spent);
  add('postgrad','考研上岸','研','研途有约','大三选择考研，毕业取得考研上岸或学术新星。选其他路线或未上岸即失败。',
    s=>s.plan&&s.plan!=='kaoyan'?'分流未选择考研':'',
    s=>['end_kaoyan','end_kaoyan_top'].includes(s.ending?.id),s=>'考研进度 '+s.attrs.kaoyan+' / 100');
  add('slacker','摆烂到底','闲','松弛到底','以摆烂之王结局毕业，其他结局均失败。',
    ()=>'',s=>s.ending?.id==='end_slacker',s=>s.ending?.name||'毕业时判定');
  add('cross','跨校区无迟到','行','踏点穿梭','至少 5 节早八在当时段跨校区到课，四年任一早八迟到或毕业时次数不足即失败。',
    s=>s.lateCount?'早八迟到':'',
    (s,c)=>c.cross>=5,(s,c)=>'跨区准时 '+c.cross+' / 5 节 · 迟到 '+s.lateCount+' 次');
  add('runner','定点跑者','跑','三校区逐风','每天限当日指定操场打卡，累计 12 次。毕业时次数不足即失败。',
    ()=>'',s=>s.phone.run.runs>=12,s=>'定点打卡 '+(s.phone.run.runs||0)+' / 12 次');
  N.data.challenges=list;
})(window.NLGG);
