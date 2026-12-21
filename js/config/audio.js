(function(N){
  'use strict';
  const file=(folder,title,gain=1,limit=0)=>({
    title,src:'assets/audio/'+folder+'/'+title+'.mp3',gain,limit
  });
  const music=(title,gain,tag)=>({...file('bgm',title,gain),tag});
  const phone=(title,gain,limit)=>file('phone',title,gain,limit);
  const place=name=>file('ambient','ambient_'+name+'_loop');
  const campus=(name,gain,group='campus')=>({...file('sfx',name,gain),campus:true,group});
  N.data.audio={
    key:'nlgg_audio_v1',
    playerKey:'nit_music_v1',
    modes:{auto:'场景自动',list:'列表循环',single:'单曲循环',shuffle:'随机'},
    defaults:{master:.70,bgm:.44,ambient:.29,sfx:.61,phone:.53,muted:false},
    fadeMs:1250,holdMs:5500,
    tracks:{
      menu:music('The Happy Troll',.62,'日常'),
      campus:music('竹林溪涧',.95,'散步'),
      library:music('杯中明月',.90,'图书馆'),
      social:music('皎洁的笑颜',.78,'社交'),
      rain:music('若我不曾见过太阳',.48,'雨天'),
      dorm:music('屋顶上的东南山',1,'宿舍')
    },
    scenes:{menu:'menu',daily:'menu',campus:'campus',walk:'campus',library:'library',study:'library',
      social:'social',club:'social',rain:'rain',night:'rain',low:'rain',farewell:'rain',
      dorm:'dorm',memory:'dorm',ending:'dorm'},
    sfx:{
      seal_pop:campus('seal_pop',.83,'arena'),paw_swipe:campus('paw_swipe',.66,'arena'),
      flag_paint:campus('flag_paint',.85,'arena'),
      ui_click:file('sfx','ui_click',.70),ui_confirm:file('sfx','ui_confirm',.75),
      ui_error:file('sfx','ui_error',.58),achievement_unlock:file('sfx','achievement_unlock'),
      class_bell_start:campus('class_bell_start',.75,'bell'),class_bell_end:campus('class_bell_end',.74,'bell'),
      dorm_lights_out:campus('dorm_lights_out',.7,'bell'),dorm_curfew:campus('dorm_curfew',.62,'bell'),
      pe_whistle:campus('pe_whistle',.54,'bell'),bike_bell:campus('bike_bell',.84),
      ebike_beep:campus('ebike_beep',.68),bus_door_close:campus('bus_door_close',.91),
      bus_start:campus('bus_start',.52),
      camera_shutter:{...file('sfx','camera_shutter',.90),group:'photo'},
      graduation_cheer:{...file('sfx','graduation_cheer',.72),group:'cheer'}
    },
    phone:{
      message:phone('手机消息与应用提示音',.55,1450),
      call:phone('手机来电铃声',1,3400),
      dial:phone('手机打电话铃声嘟嘟嘟',.31,1650),
      soft:phone('phone_msg_soft',.86)
    },
    ambient:{rain:place('rain'),canteen:place('canteen'),playground:place('playground'),library:place('library')},
    special:{farewell:file('ambient','farewell_dinner_ambience',.86)},
    rooms:{canteen:'canteen',field:'playground',lib:'library'},
    reminders:{ev_g2_fitness_test:'pe_whistle',ev_g1_inspection:'dorm_curfew',
      ev_life_snore:'dorm_lights_out',ev_g1_roommate_night:'dorm_lights_out'},
    // 对应现有事件的选项下标，不依赖选项文案。
    dialChoices:{ev_g1_money_short:2,ev_g1_homesick:0,ev_g4_final_offer:0},
    important:['ev_g3_branch','ev_g4_defense','ev_g4_interview','ev_g4_final_offer'],
    actions:{
      act_library:'study',act_dorm_study:'study',act_kaoyan:'study',act_civil:'study',act_thesis:'study',
      act_club:'social',act_party:'social',act_date:'social',act_room_game:'social',
      act_life_found:'social',act_life_plan:'social',act_life_join:'social',
      act_drama:'low',act_sleep_in:'low',act_run:'campus',act_weekend_trip:'campus'
    }
  };
})(window.NLGG);
