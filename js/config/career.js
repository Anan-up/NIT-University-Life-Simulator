// 大三起使用代表学期和代表周。日期、门槛与证书仅用于游戏。
(function(N) {
  'use strict';
  const task = (id,name,place,term=5,week=1,also=[],flags=[],extra={}) =>
    ({id,name,place,term,week,also,flags,extra});
  const lib='se_lib', dorm='@dorm', center='se_center', hall='nw_club';
  const tracks = {
    kaoyan: {training:'复盘错题与复试练习', tasks:[
      task('study','图书馆自习',lib,5,1,['act_library','act_kaoyan']),
      task('papers','限时做一套真题',lib,5,1,['act_kaoyan']),
      task('politics','政治知识点梳理',dorm,5,1,['act_kaoyan']),
      task('english','英语阅读精练',lib,5,1,['act_kaoyan']),
      task('specialty','专业课复习',lib,6,1,['act_kaoyan']),
      task('apply','确认考研报名',dorm,7),
      task('exam','参加初试',hall,7,4)
    ]},
    civil: {training:'复盘模考与面试练习', tasks:[
      task('aptitude','行测限时练习',lib,5,1,['act_civil']),
      task('essay','申论材料写作',lib,5,1,['act_civil']),
      task('apply','选岗与报名',dorm,6),
      task('mock','全真模考',hall,6,2,['act_civil']),
      task('interview','模拟面试',center,7)
    ]},
    job: {training:'面试复盘与补投', tasks:[
      task('resume','完善简历',dorm,5,1,['act_job_fair']),
      task('intern','完成岗位实习',center,6,1,['act_intern'],['intern_big','intern_small'],{internship:6}),
      task('recruit','秋招 / 春招投递',center,7,2,['act_job_fair'],['autumn_hunt','spring_hunt']),
      task('interview','参加招聘面试',center,7,3,[],['job_offer'])
    ]},
    teacher: {training:'课堂试讲复盘', tasks:[
      task('one','科目一 · 综合素质',lib,5,1,['act_cert']),
      task('two','科目二 · 教育知识与能力',lib,5,1,['act_cert']),
      task('three','科目三 · 学科知识',lib,6,1,['act_cert']),
      task('mandarin','普通话测试',hall,6,1,[],[],{cert:4}),
      task('interview','教资面试与试讲',hall,7,1,[],[],{cert:5})
    ]},
    startup: {training:'迭代作品与客户回访', tasks:[
      task('work','整理个人作品集',dorm,5,1,['act_startup']),
      task('team','社团招募 / 竞赛组队','e_club',5,1,['act_club','act_contest']),
      task('project','制作项目原型','se_lab',6,1,['act_startup']),
      task('order','接单并交付首稿',dorm,6,2,['act_startup'],[],{money:80}),
      task('pitch','项目路演与验收',hall,7)
    ]}
  };
  N.data.career = {tracks,energy:10,base:10,practice:6,
    certificates:[{score:30,name:'技能基础证书'},{score:60,name:'专业技能证书'},{score:88,name:'综合实践证书'}]};
})(window.NLGG);

