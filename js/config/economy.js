(function(N){
  'use strict';
  // 第一阶段须本人当面交谈；后两段仅计入前一段完成后的新行动。
  const step=(title,grade,favor,actions,reply,reward)=>({title,grade,favor,actions,reply,reward});
  const meet=(title,favor,reply)=>step(title,1,favor,['talk'],reply,{favor:3,mood:1});
  N.data.economy={
    weeksPerMonth:4,low:50,scholarship:{gpa:3.5,classes:6,amount:180},
    short:'余额不足，试试步行、食堂简餐或去校门口兼职。',
    monthEvent:{id:'ev_wallet_low',name:'月底吃土',grade:0,hint:'月底 · 校园卡里的零钱',
      description:'刺耳的不是早八闹钟，是付款机那句「余额不足」。你把聚餐改成了操场散步，室友在群里回了个「走」。'},
    shop:{
      notes:{name:'复习资料',price:18,effects:{gpa:.01},hint:'绩点 +0.01'},
      exam:{name:'考证报名',price:60,effects:{cert:2},hint:'证书 +2'}
    },
    lines:{
      npc_roommate:{where:'自己的宿舍 · 全天',group:'dorm',comment:'四年前借的笔记还没还，搬寝时倒是帮我扛了三趟箱子。',steps:[
        meet('留一盏小灯',27,'你先睡，我把键盘换成静音的。'),
        step('寝室大扫除',1,30,['act_laundry'],'咱寝终于能拍出一张不用打码的照片了。',{favor:5,mood:3}),
        step('毕业前再组一局',3,35,['act_room_game','act_party'],'这次不催你上线，先把面试准备好。',{favor:6,social:2})]},
      npc_lin:{where:'图书馆 · 全天',group:'class',comment:'你留在错题本上的那条批注，后来成了我给新生讲的第一道题。',steps:[
        meet('借一页错题',17,'别急着抄答案，先把卡住的那一步圈出来。'),
        step('并排自习',1,20,['act_library'],'你这页思路比参考答案短了半页。',{favor:5,gpa:.02}),
        step('交换模拟卷',3,25,['act_cert','act_kaoyan','act_civil','act_library'],'模拟卷我改完了，你记得去吃早饭。',{favor:6,cert:2})]},
      npc_su:{where:'毕业大厅 · 工作日下午或晚上',group:'club',comment:'那张被风吹跑的海报找回来了，背后是你写的全组分工。',steps:[
        meet('接过招新传单',12,'别扔，背面是这学期的活动表。'),
        step('补上空缺的机位',1,15,['act_club','act_life_plan'],'散场的时候，大家都在问那张合照是谁拍的。',{favor:5,social:3}),
        step('把流程交给新生',3,20,['act_life_sponsor','act_club'],'明年我可以放心坐在台下看了。',{favor:6,mood:3})]},
      npc_chen:{where:'13教旁事务点 · 工作日上午或下午',group:'counselor',comment:'从第一次跑错办公室到替同学核对整张名单，你一直在进步。',steps:[
        meet('第一次敲门',12,'材料放这儿就行，下次不用在门口练三遍开场白。'),
        step('补齐出勤记录',1,15,['act_class'],'今天的签到表，我第一个看到你的名字。',{favor:5,mood:2}),
        step('交一页生涯计划',3,20,['act_errand','act_job_fair','act_cert'],'我把修改意见写在页边了，别忘了给自己留个备选。',{favor:6,cert:1})]},
      npc_boss:{where:'东门 · 工作日晚上',group:null,comment:'现在有人问我排班表怎么写，我还在拿你那一版当样本。',steps:[
        meet('试岗前对表',17,'先把班次和工钱写明白，再决定来不来。'),
        step('独立交班',1,20,['act_parttime'],'收银小票和库存都对上了，给你加个交班奖。',{favor:5,money:25}),
        step('带新人值班',3,25,['act_parttime','act_intern'],'新同事能独立上岗了，这笔带教补贴记得查收。',{favor:6,money:40})]}
    }
  };
})(window.NLGG);
