// NIT · 据点使用地图已有节点主 ID。阵营与交通工具互相独立。
(function(N){
  'use strict';
  const teams={
    nw:{name:'西北校区',mark:'北',color:'#2457a4'},
    se:{name:'东南校区',mark:'南',color:'#006e60'},
    e:{name:'东校区',mark:'东',color:'#ae4a16'},
    cat:{name:'猫猫教',mark:'猫',color:'#924691',kind:'cat',perk:'可约猫学长替课'},
    dog:{name:'狗派',mark:'犬',color:'#986115',kind:'dog',perk:'外卖护送'},
    aunt:{name:'食堂阿姨联盟',mark:'勺',color:'#af3151',perk:'三餐加鸡腿'},
    bus:{name:'校车帮',mark:'车',color:'#45527a',perk:'抢座与单车通行'},
    rider:{name:'外卖骑手团',mark:'骑',color:'#04768f',perk:'跑商收入增加'}
  };
  const posts={};
  for(const n of N.data.mapData.nodes){
    if(n.type==='teach')posts[n.id]={kind:'school',owner:['nw_teach1','se_teach14','teach_20'].includes(n.id)?'cat':n.campus};
  }
  Object.assign(posts,{
    nw_canteen1:{kind:'food',owner:'aunt'},se_canteen2:{kind:'food',owner:'rider'},e_canteen3:{kind:'food',owner:'dog'},
    link_nw_se:{kind:'bus',owner:'bus'},link_se_e:{kind:'bus',owner:'bus'},
    se_gate:{kind:'bike',owner:'bus'},e_gate:{kind:'gate',owner:'e'}
  });
  N.data.factions={teams,posts,shops:{c1:'se_canteen2',c2:'nw_canteen1',c3:'e_canteen3'},
    events:{
      capture:{title:'插旗',gap:3},diplomacy:{title:'阵营行动',gap:2},
      trip:{title:'跨区行动',gap:4},meal:{title:'打饭风云',gap:3},
      proxy:{title:'猫学长替课',gap:8,fail:.35},escort:{title:'狗派护送外卖',gap:4},
      road:{title:'通勤风波',gap:3},battle:{title:'南苑餐厅争夺战',gap:16}
    }};
})(window.NLGG);
