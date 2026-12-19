// 注入原有三份配置表，仍由 NPC、事件与活动系统统一校验、展示和结算。
(function (N) {
  'use strict';
  const {npcs,events,activities}=N.data;
  const room='npc_roommate', chen='npc_chenchen', jie='npc_fangjie';
  const mates=[room,chen,jie];
  const home='@dorm';
  const rules={mates,close:40,plant:18,active:40,star:75,
    clubs:{union:'学生组织',photo:'摄影协会',own:'校园影像社'},
    roles:{none:'未加入',member:'成员',core:'骨干',leader:'负责人',founder:'创办人',left:'已退出'}};
  N.data.campusLife=rules;
  Object.assign(npcs.list.find(n=>n.id===room),{
    character:'热心游戏搭子',routine:'早八前才起，常在宿舍',homeNodeId:home
  });
  function roommate(id,name,glyph,color,character,routine,slots,lines,relatedEvents) {
    npcs.list.push({
      id,name,role:'室友',roleKey:'roommate',gender:'any',grade:1,permanent:true,unlockGrade:1,
      homeNodeId:home,avatar:{glyph,color},character,routine,intro:character+'。'+routine+'。',
      favor:{initial:20,max:100},schedule:slots.map(slot=>({days:'any',slot,nodeId:home})),
      dialogue:{low:[lines[0]],mid:[lines[1]],high:[lines[2]]},relatedEvents,tags:['室友','宿舍']
    });
  }
  roommate(chen,'陈晨','陈','#3766bd','自律的早起派','早上背单词，晚上和周末回寝',
    ['morning','evening','weekend'],['小点声，我的听力还差最后一道。','今天轮到我值日，你的垃圾我顺路带下去了。',
      '你那份复习提纲我也打好了，咱们互相抽背。'],['ev_life_duty','ev_life_order','ev_life_quiet']);
  roommate(jie,'方杰','方','#a24f30','随和的夜猫子','上午补觉，下午、晚上和周末在寝',
    ['afternoon','evening','weekend'],['有多的饭盒吗？我只找到了盖子。','这回真只打一局，闹钟你来定。',
      '给你留了靠窗的桌子，今晚保证不外放。'],['ev_life_meal','ev_life_snore','ev_life_appliance']);

  const get=id=>events.list.find(e=>e.id===id);
  const dormPhone={app:'wechat',group:'dorm'}, clubPhone={app:'wechat',group:'club'};
  for (const id of ['ev_g1_roommate_night','ev_g1_borrow_notes','ev_chain_roommate_tea',
    'ev_g1_inspection','ev_g2_dorm_team','ev_g2_move_campus']) get(id).phone=dormPhone;
  const fair=get('ev_g1_club_fair'), election=get('ev_g2_club_election');
  fair.phone=clubPhone; election.phone=clubPhone;
  fair.locationIds.push('e_club');
  election.locationIds.push('e_club');
  election.require={flags:['club_joined'],notFlags:['club_left']};
  fair.choices[1].text='加入摄影协会';
  fair.choices[1].result='何满把相机递给你，苏晴把你拉进了摄影协会。';
  // 原选择 0、1、2 保持索引，追加创办选项。
  fair.choices[2]={text:'暂不参加，或自己创办',options:[fair.choices[2],{
    text:'和室友创办校园影像社',effects:{energy:-8,social:3,mood:2},favor:{npc_su:3,npc_fangjie:4},
    flags:['club_joined','club_founded'],result:'第一场活动定在宿舍楼下。你们的第一部作品叫《谁又没带钥匙》。'
  }]};
  Object.assign(events.flagNames,{club_founded:'创办校园影像社',quiet_hours:'约好安静时段',
    safety_done:'安全用电',duty_done:'完成值日',meal_help:'顺路带饭',order_shared:'宿舍拼单',snore_agreed:'夜间约定'});
  function roomEvent(id,npc,title,term,weeks,slots,chance,desc,choices,require={}) {
    events.list.push({id,npc,title,type:'random',term,grade:Math.ceil(term/2),weekRange:weeks,
      slots,locationIds:[home],once:true,chance,weight:9,phone:dormPhone,desc,choices,require,tags:['宿舍','室友']});
  }
  function option(npc,text,effects,favor,flag,result) {
    return {text,effects,favor:{[npc]:favor},flags:flag?[flag]:[],result,
      ...(effects.money<0?{require:{minAttrs:{money:-effects.money}}}:{})};
  }
  roomEvent('ev_life_meal',jie,'带饭，备注比菜单还长',1,[2,4],['afternoon'],0.50,
    '方杰还在等作业上传，群里发来十行点菜要求。最后一行是“随便，能吃就行”。',[
    option(jie,'顺路带一份，饭钱各付各的',{energy:-2,social:1},6,'meal_help','方杰接过饭盒，郑重宣布你是全寝最懂“随便”的人。'),
    option(jie,'等上传完一起去吃',{mood:1},2,null,'最后两个人一起在食堂研究了十分钟菜单。')
  ],{minAttrs:{energy:2},preEvents:['ev_g1_military']});
  roomEvent('ev_life_duty',chen,'值日表上有四个“明天”',2,[1,4],['afternoon','weekend'],0.52,
    '陈晨把值日表发进群，上一任值日生的签名是“下次一定”。扫把已经被晾成了衣架。',[
    option(chen,'我扫地，你拖地',{energy:-4,mood:3},6,'duty_done','墙角那团灰下面，居然躺着开学时丢的校园卡套。'),
    option(chen,'先把分工写清楚',{social:1},2,'dorm_roster','你们在每个“明天”旁边补上了日期和名字。')
  ],{minAttrs:{energy:4}});
  roomEvent('ev_life_appliance',jie,'寝室不是第二食堂',2,[2,4],['evening'],0.46,
    '方杰拆开包裹，一口电煮锅占了半张桌子。宿管刚在楼群里提醒宿舍禁用违章电器。',[
    option(jie,'一起退货，改去食堂吃',{mood:2},5,'safety_done','锅没下过一次水，倒是你们一起吃遍了食堂的面。'),
    option(jie,'请宿管帮忙办理寄存',{social:1},1,'safety_done','方杰抱着寄存单回来，在群里问谁有食堂攻略。')
  ]);
  roomEvent('ev_life_snore',jie,'谁把低音炮带上了床',3,[1,3],['evening'],0.48,
    '熄灯后响起了有节奏的轰鸣。许嘉把电脑关了，声音还在。方杰第二天说自己昨晚睡得挺好。',[
    option(jie,'私下商量轻声提醒的暗号',{mood:3},6,'snore_agreed','你们约好轻敲两下床沿。晚上方杰先发消息问大家休息得怎么样。'),
    option(jie,'在群里发一串问号',{mood:-2},-4,null,'群里也回了一串问号，问题留到了明天。')
  ]);
  roomEvent('ev_life_order',chen,'还差一份就能拼单',4,[1,3],['afternoon','weekend'],0.5,
    '陈晨把拼单链接贴到群里。三个人点开购物车，发现第四个人也选了同一款鸡腿饭。',[
    option(chen,'付自己的 12 元，顺路取餐',{money:-12,energy:5,mood:2},5,'order_shared','四个饭盒一模一样，陈晨往每个盖子上写了座位号。'),
    option(chen,'今天不点，帮忙拿餐具',{social:1},2,null,'你把筷子分好，大家决定明天一起去食堂。')
  ]);
  roomEvent('ev_life_quiet',chen,'考研人的六点闹钟',5,[1,4],['evening'],0.58,
    '陈晨准备考研，早晨六点的闹钟叫醒了除本人外的所有人。方杰凌晨敲键盘的声音也不甘示弱。',[
    option(chen,'约定静音时段，早读去图书馆',{mood:3,kaoyan:1},8,'quiet_hours','陈晨换了振动闹钟，方杰戴上耳机。许嘉终于能靠自己的闹钟起床。'),
    option(chen,'先各管各的',{mood:-2,energy:-2},-5,null,'第二天六点，大家又在群里互道早安。')
  ],{preEvents:['ev_g3_branch']});

  const clubSites=['nw_club','e_club'];
  function action(id,name,desc,cost,effects,icon,plant=false) {
    return {id,name,desc,icon,category:plant?'life':'social',mark:plant?'life':'social',life:true,
      locationIds:plant?[home]:clubSites,slots:['afternoon','evening','weekend'],
      terms:[1,8],grades:[1,4],cost:{time:1,energy:cost,money:plant?rules.plant:0},effects,weight:4,
      repeatable:!plant,tags:[plant?'宿舍':'社团']};
  }
  rules.actions=[
    action('act_life_plant','摆一盆绿植','一次购入，随搬寝带走。此后宿舍复习心情额外 +1。',1,{mood:3},'植',true),
    action('act_life_join','加入摄影协会','错过招新也能补报，加入后可以策划活动。',4,{social:2},'入'),
    action('act_life_found','创办校园影像社','和室友成立一个小社团，记录校园生活。',8,{social:3},'创'),
    action('act_life_plan','策划校园影展','选片、借场地、约时间。每周最多策划一场。',6,{social:2},'策'),
    action('act_life_sponsor','拉物料赞助','联系打印店支持展板，每场一次，赞助只用于本场活动。',5,{social:2},'赞')
  ];
  activities.list.push(...rules.actions);
  N.meta.loaded.push('campusLife');
})(window.NLGG);

