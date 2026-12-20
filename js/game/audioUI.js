// 音频是独立的界面订阅者。切换存档时只建立基线，不补播已有消息。
(function(N){
  'use strict';
  const cfg=N.data.audio,open=document.getElementById('audio-open');
  if(!open||typeof Audio==='undefined')return;
  const channels={master:'总音量',bgm:'背景音乐',ambient:'环境音',sfx:'音效铃声',phone:'手机提示'};
  const dialog=document.createElement('dialog');
  dialog.id='audio-settings';
  dialog.setAttribute('aria-labelledby','audio-heading');
  const icons={
    prev:'M5 5h2v14H5zM19 5v14L8 12z',next:'M17 5h2v14h-2zM5 5l11 7-11 7z',
    play:'M6 4l14 8-14 8z',pause:'M6 4h4v16H6zM14 4h4v16h-4z'
  };
  const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>';
  dialog.innerHTML=`
    <header><h2 id="audio-heading">校园音乐</h2>
      <button id="audio-mute" type="button"></button>
      <button id="audio-close" type="button" aria-label="关闭播放器" autofocus>×</button>
    </header>
    <div class="au-player">
      <div class="au-track">
        <div class="au-disc" aria-hidden="true"></div>
        <div class="au-title" aria-live="polite"><small id="audio-status"></small><strong id="audio-song"></strong></div>
      </div>
      <div class="au-transport">
        <button type="button" id="music-prev" aria-label="上一首" title="上一首">${icon('prev')}</button>
        <button type="button" id="music-toggle"></button>
        <button type="button" id="music-next" aria-label="下一首" title="下一首">${icon('next')}</button>
      </div>
    </div>
    <div class="au-modes" role="group" aria-label="播放模式">
      ${Object.entries(cfg.modes).map(([k,name])=>'<button type="button" data-music-mode="'+k+'">'+name+'</button>').join('')}
    </div>
    <details id="music-catalog"><summary class="au-caption"><b>播放列表</b><span id="music-note"></span></summary>
    <div id="music-list" role="group" aria-label="曲目"></div></details>
    <details id="audio-mixer"><summary>音量与音效</summary>`+
    '<section>'+Object.entries(channels).map(([key,name])=>'<label><span>'+name+'</span>'+
      '<input id="vol-'+key+'" type="range" min="0" max="100" step="1" data-volume="'+key+'">'+
      '<output for="vol-'+key+'"></output></label>').join('')+'</section>'+
    '<div class="au-ambient"><span id="ambient-now"></span><button type="button" id="ambient-switch" role="switch" aria-label="环境音"></button></div>'+
    '<div class="au-preview"><span>试听</span><button type="button" data-listen="soft">消息</button>'+
    '<button type="button" data-listen="call">来电</button><button type="button" data-listen="dial">拨号</button>'+
    '<button type="button" data-listen="achievement_unlock">成就</button></div>'+
    '<p id="audio-hint"></p></details>';
  const mount=document.getElementById('phone-music');
  const bar=open.closest('.topbar');
  if(mount)mount.append(dialog);
  else bar.after(dialog);
  open.setAttribute('aria-controls',dialog.id);
  open.setAttribute('aria-expanded','false');
  const measure=()=>dialog.style.setProperty('--bar-h',Math.ceil(bar.getBoundingClientRect().height)+'px');
  if(bar&&window.ResizeObserver)new ResizeObserver(measure).observe(bar);
  else if(bar)window.addEventListener('resize',measure);
  const el=id=>document.getElementById(id);
  const player=N.systems.audio=new N.systems.AudioManager(cfg,render);
  const rows=player.trackIds.map((id,i)=>{
    const spec=cfg.tracks[id];
    const row=document.createElement('button');
    row.type='button';
    row.dataset.track=id;
    row.innerHTML='<span class="au-index"></span><span class="au-name"></span><small></small>';
    row.children[0].textContent=String(i+1).padStart(2,'0');
    row.children[1].textContent=spec.title;
    row.onclick=()=>player.selectTrack(id);
    el('music-list').append(row);
    return row;
  });
  const modes=dialog.querySelectorAll('[data-music-mode]');
  for(const b of modes)b.onclick=()=>player.setMode(b.dataset.musicMode);
  el('music-prev').onclick=()=>player.skip(-1);
  el('music-next').onclick=()=>player.skip();
  el('music-toggle').onclick=()=>player.toggleMusic();
  function render(){
    const s=player.settings;
    if(mount)open.querySelector('span').textContent=s.muted?'已静音':'音乐';
    else open.textContent=s.muted?'已静音':'声音';
    open.title='声音设置 · '+player.title;
    if(!dialog.open)return;
    const {mode,paused}=player.music;
    const playing=player.canPlayMusic&&!!player.current;
    const toggle=el('music-toggle');
    const missing=!player.available(player.trackId);
    const action=paused||missing?'播放':'暂停';
    toggle.title=action;
    toggle.setAttribute('aria-label',action);
    toggle.innerHTML=icon(action==='播放'?'play':'pause');
    for(const b of modes){
      b.setAttribute('aria-pressed',String(mode===b.dataset.musicMode));
      if(b.dataset.musicMode==='auto'){
        b.title=mode==='auto'?'场景自动':'恢复场景自动';
        b.setAttribute('aria-label',b.title);
      }
    }
    let count=0;
    for(const row of rows){
      const id=row.dataset.track;
      row.disabled=!player.available(id);
      row.setAttribute('aria-current',String(player.trackId===id&&!row.disabled));
      row.lastElementChild.textContent=row.disabled?'暂不可用':cfg.tracks[id].tag||'校园';
      if(!row.disabled)count++;
    }
    toggle.disabled=el('music-prev').disabled=el('music-next').disabled=!count;
    dialog.classList.toggle('au-playing',playing&&player.current.started);
    el('music-note').textContent=!count?'暂无可播放曲目':mode==='auto'?'点歌后锁定，不随场景切换':'点「场景自动」恢复跟随';
    el('audio-status').textContent=(mode==='auto'?'场景自动':'手动锁定')+' · '+player.state;
    el('audio-song').textContent=player.title;
    el('audio-mute').textContent=s.muted?'取消静音':'静音';
    el('audio-mute').setAttribute('aria-pressed',String(s.muted));
    const enabled=s.ambient>0;
    const places={canteen:'食堂',playground:'操场',library:'图书馆'};
    el('ambient-now').textContent=[player.wet?'雨声':'',places[player.locationSound]].filter(Boolean).join(' · ')||'随天气和地点变化';
    el('ambient-switch').setAttribute('aria-checked',String(enabled));
    el('ambient-switch').textContent=enabled?'环境音已开':'环境音已关';
    dialog.classList.toggle('au-muted',s.muted);
    for(const key of Object.keys(channels)){
      const input=el('vol-'+key);
      input.value=Math.round(100*s[key]);
      input.style.setProperty('--level',input.value+'%');
      input.nextElementSibling.value=input.value+'%';
    }
    for(const b of dialog.querySelectorAll('[data-listen]'))b.disabled=s.muted;
    el('audio-hint').textContent=player.persistent&&player.musicPersistent?'设置自动保存在此浏览器，所有存档共用。':'当前无法写入浏览器存储，设置仅本次有效。';
  }
  // 主游戏复用播放器节点，切换手机页面不重建音轨。报到页保留独立入口。
  function phonePage(visible){
    if(!mount||visible===dialog.open)return;
    dialog.open=visible;
    el('music-catalog').open=visible;
    el('audio-mixer').open=visible&&matchMedia('(min-width:1200px) and (min-height:860px)').matches;
    open.setAttribute('aria-expanded',String(visible));
    if(visible){
      dialog.scrollTop=0;
      render();
    }
  }
  if(mount){
    el('audio-heading').textContent='音乐与声音';
    el('audio-close').setAttribute('aria-label','返回校园桌面');
    el('audio-close').onclick=()=>document.querySelector('[data-hub=home]').click();
  }else{
    function closePanel(focus=false){
      dialog.close();
      el('music-catalog').open=false;
      el('audio-mixer').open=false;
      open.setAttribute('aria-expanded','false');
      if(focus)open.focus({preventScroll:true});
    }
    open.onclick=()=>{
      if(dialog.open){closePanel();return;}
      measure();
      el('music-catalog').open=true;
      el('audio-mixer').open=matchMedia('(min-width:1200px) and (min-height:860px)').matches;
      dialog.show();
      dialog.scrollTop=0;
      open.setAttribute('aria-expanded','true');
      render();
    };
    el('audio-close').onclick=()=>closePanel(true);
    document.addEventListener('keydown',e=>{
      if(dialog.open&&e.key==='Escape'){e.preventDefault();e.stopPropagation();closePanel(true);}
    },true);
    document.addEventListener('click',e=>{
      if(dialog.open&&!e.composedPath().includes(dialog)&&!e.composedPath().includes(open))closePanel();
    });
  }
  let previousVolume=cfg.defaults.ambient;
  el('ambient-switch').onclick=()=>{
    const volume=player.settings.ambient;
    if(volume)previousVolume=volume;
    player.set('ambient',volume?0:previousVolume);
  };
  el('audio-mute').onclick=()=>{
    cancelCues();
    player.set('muted',!player.settings.muted);
  };
  dialog.oninput=e=>{
    const input=e.target;
    if(input.dataset.volume)player.set(input.dataset.volume,Number(input.value)/100);
  };
  dialog.onclick=e=>{
    const name=e.target.dataset.listen;
    if(name==='achievement_unlock')player.playSFX(name);
    else if(name)player.playPhone(name);
  };
  for(const type of ['click','touchend','keydown']){
    document.addEventListener(type,e=>{if(e.isTrusted)player.unlock();},{capture:true,passive:true});
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)cancelCues();
    player.visibility(document.hidden);
  });
  window.addEventListener('pagehide',()=>{cancelCues();player.visibility(true);});
  window.addEventListener('pageshow',()=>player.visibility(document.hidden));

  let clickTimer,feedbackTimer,phoneTimer,cheerTimer,phonePriority=0,lastAward=-Infinity;
  function cancelCues(){
    clearTimeout(cheerTimer);clearTimeout(busTimer);
    clearTimeout(campusTimer);
    clearTimeout(clickTimer);clearTimeout(phoneTimer);clearTimeout(feedbackTimer);
    phonePriority=0;lastAward=-Infinity;
  }
  function feedback(type){
    if(!player.active||!['ok','err'].includes(type))return;
    clearTimeout(clickTimer);clearTimeout(feedbackTimer);
    if(type==='ok'&&performance.now()-lastAward<750)return;
    feedbackTimer=setTimeout(()=>player.playSFX(type==='ok'?'ui_confirm':'ui_error'),20);
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest?.('button,a.btn,summary');
    if(!button||button.disabled||button.matches('[data-listen],#audio-mute,[data-track],[data-music-mode],.au-transport button')||!player.active)return;
    clearTimeout(clickTimer);
    const confirm=button.matches('[data-choice],[data-do-restart],#btn-assign,#card-save,#save-report');
    clickTimer=setTimeout(()=>player.playSFX(confirm?'ui_confirm':'ui_click'),26);
  },true);

  function scene(s,hint){
    if(!s)return 'menu';
    const pending=s.pendingEvent?.eventId;
    if(s.ended)return s.ending?.id==='end_slacker'?'farewell':'ending';
    if(['ev_g4_farewell','ev_g4_move_out'].includes(pending))return 'farewell';
    if(pending==='ev_g4_photo')return 'memory';
    const kind=N.systems.map.getNode(s.nodeId)?.type;
    if(hint==='social')return 'social';
    if(cfg.actions[hint])return cfg.actions[hint];
    if(kind==='lib')return 'library';
    if(kind==='club'||s.pendingEvent?.eventId==='ev_g1_club_fair')return 'club';
    if(s.mobility?.weather?.rain)return 'rain';
    if(s.attrs?.mood<=20)return 'low';
    if(s.slotKey==='evening')return kind==='dorm'?'dorm':'night';
    if(kind==='dorm'&&!s.timeIndex)return 'menu';
    return kind==='teach'?'daily':'campus';
  }
  let live=null,phone=null,sequence=0,unread=0;
  const groupUnread=p=>Object.values(p?.groups||{}).reduce((sum,g)=>sum+(g.unread||0),0);
  function resetPhone(s){
    live=s;phone=s?.phone;sequence=phone?.seq||0;unread=groupUnread(phone);
    cancelCues();
    for(const v of player.voices)if(!v.loop)player.release(v);
  }
  // 连续推进只播放稳定场景。停下时提交最近一格，仍由播放器处理手动锁定和淡入淡出。
  let planning=false, staged=null, sceneTimer;
  function commitScene(entry){
    if(!entry || entry.owner!==live)return;
    player.setAmbience(...entry.ambience);
    if(entry.force)player.fadeTo(entry.key);
    else player.playBGM(entry.key);
  }
  function plan(active,owner){
    clearTimeout(sceneTimer);
    if(active){
      cancelCues();
      clearTimeout(player.pending);
    }else if(staged && owner===staged.owner)commitScene(staged);
    planning=active;
    staged=null;
  }
  function sync(s,hint){
    const changed=live!==s;
    if(changed)resetPhone(s);
    const key=scene(s,hint);
    const room=s&&!s.ended?cfg.rooms[N.systems.map.getNode(s.nodeId)?.type]:null;
    const entry={owner:s,key,ambience:[!s?.ended&&!!s?.mobility?.weather?.rain,room,s?.slotKey==='evening'],
      force:changed||s?.ended||key==='farewell'};
    if(s)campusTime(s,changed);
    if(!planning || entry.force || s?.pendingEvent){
      clearTimeout(sceneTimer);
      staged=null;
      commitScene(entry);
    }else{
      if(staged?.key!==key){
        clearTimeout(player.pending);
        clearTimeout(sceneTimer);
        sceneTimer=setTimeout(()=>commitScene(staged),1050);
      }
      staged=entry;
    }
  }
  function cue(name,rank){
    if(!player.active||rank<phonePriority)return;
    // 同次结算的多条提醒只播优先级最高的一条。
    clearTimeout(phoneTimer);phonePriority=rank;
    phoneTimer=setTimeout(()=>{
      phonePriority=0;
      if(player.active)player.playPhone(name);
    },70);
  }
  function onPhone(p){
    if(p!==phone)return;
    const prev=sequence,oldUnread=unread;
    sequence=p.seq;unread=groupUnread(p);
    if(!player.active)return;
    if(!planning&&unread>oldUnread)cue('soft',1);
    if(sequence<=prev)return;
    for(const m of p.msgs.slice(0,sequence-prev)){
      if(m.kind==='digest')continue;
      if(planning && !['achievement','alert','call'].includes(m.kind) && !cfg.important.includes(m.eventId))continue;
      if(m.kind==='achievement'){
        const now=performance.now();
        clearTimeout(clickTimer);clearTimeout(feedbackTimer);
        if(now-lastAward>=750)player.playSFX('achievement_unlock');
        lastAward=now;
      }else if(m.kind==='busy'||m.kind==='dial')cue('dial',4);
      else if(m.kind==='call'||m.group==='counselor'||m.kind==='alert'||cfg.important.includes(m.eventId)||
              (m.kind==='event' && N.systems.event.get(m.eventId)?.type==='key')||
              (m.app==='food'&&m.kind==='notice'&&m.title.includes('外卖已送达')))cue('call',3);
      else if(m.app==='wechat')cue('soft',1);
      else cue('message',2);
    }
  }
  let previous=null,campusTimer,busTimer,bellAt=-Infinity,bellSlot=-1,curfewSlot=-1;
  function sound(name,next,delay){
    clearTimeout(campusTimer);
    if(!player.active||!player.settings.sfx||!player.settings.master)return;
    if(name)player.playSFX(name);
    if(next)campusTimer=setTimeout(()=>player.playSFX(next),delay);
  }
  function depart(s,move){
    if(!move)return;
    // 一键上课可能在同一帧到达并推进时间。交通提示独立于上下课铃。
    clearTimeout(busTimer);
    if(move.mode==='bike')player.playSFX('bike_bell');
    if(move.mode==='ebike')player.playSFX('ebike_beep');
    if(move.mode==='bus'&&player.active&&player.settings.master&&player.settings.sfx){
      player.playSFX('bus_door_close');
      busTimer=setTimeout(()=>player.playSFX('bus_start'),1550);
    }
    const [hh,mm]=N.data.mobility.curfew.split(':').map(Number);
    const remaining=hh*60+mm-N.data.mapData.clock.slotStarts.evening-s.slotMinutes;
    if(s.slotKey==='evening'&&curfewSlot!==s.timeIndex&&remaining<=(move.to===s.dorm?30:15)){
      curfewSlot=s.timeIndex;sound('dorm_curfew');
    }
  }
  function campusTime(s,changed){
    const prev=previous,ev=s.pendingEvent?.eventId;
    previous={position:s.timeIndex,slot:s.slotKey,node:s.nodeId,pending:ev};
    if(changed||!prev){
      bellSlot=curfewSlot=-1;bellAt=-Infinity;
      return;
    }
    const advanced=prev.position!==s.timeIndex;
    if(!advanced&&prev.pending===ev)return;
    if(advanced)clearTimeout(campusTimer);
    if(s.ended)return;
    if(ev&&ev!==prev.pending&&cfg.reminders[ev]){
      if(cfg.reminders[ev]==='dorm_curfew')curfewSlot=prev.position;
      sound(cfg.reminders[ev]);return;
    }
    if(planning)return;
    const attended=advanced&&s.academics?.lastClass?.position===prev.position;
    const lesson=!ev&&N.game.engine.context().scheduledClass;
    if(attended){
      // 首次进入游戏即早八时，还没播过上课铃。用实际播放时间分开首尾两声。
      if(bellSlot!==prev.position)sound('class_bell_start','class_bell_end',3160);
      else sound(null,'class_bell_end',Math.max(0,3160-(performance.now()-bellAt)));
    }else if(advanced&&prev.slot==='evening'&&(prev.node===s.dorm||curfewSlot!==prev.position)){
      sound(prev.node===s.dorm?'dorm_lights_out':'dorm_curfew');
    }else if(lesson&&bellSlot!==s.timeIndex){
      bellAt=performance.now();bellSlot=s.timeIndex;
      sound('class_bell_start');
    }
  }
  N.systems.phone?.on(onPhone);
  function milestone(id){
    if(!player.active||!player.settings.master)return;
    if(id==='ev_g4_farewell')player.playDinner();
    if(id==='ev_g4_photo'&&player.settings.sfx){
      player.playSFX('camera_shutter');
      cheerTimer=setTimeout(()=>player.playSFX('graduation_cheer'),340);
    }
  }
  N.audioUI={phonePage,plan,sync,feedback,scene,depart,milestone,choice(id,index){
    if(cfg.dialChoices[id]===index)cue('dial',4);
  }};
  sync(null);
  render();
})(window.NLGG);
