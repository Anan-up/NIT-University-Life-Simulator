// 播放器不读取引擎、游戏存档或随机数。使用 HTMLAudioElement 以支持 file://。
(function(N){
  'use strict';
  const clamp=x=>Math.max(0,Math.min(1,x));
  class AudioManager{
    constructor(config,onChange=()=>{}){
      this.cfg=config;
      this.onChange=onChange;
      this.settings={...config.defaults};
      this.voices=new Set();
      this.sources=new Map();
      this.unlocked=false;
      this.hidden=!!document.hidden;
      this.persistent=true;
      // scene 始终跟随游戏，手动模式只改变音乐来源。
      this.scene=null;
      this.trackIds=Object.keys(config.tracks);
      this.music={mode:'auto',track:null,paused:false};
      this.musicPersistent=true;
      try{
        const pref=JSON.parse(localStorage.getItem(config.playerKey)||'null');
        if(pref&&Object.hasOwn(config.modes,pref.mode)){
          if(pref.mode!=='auto'&&this.trackIds.includes(pref.track)){
            this.music.track=pref.track;
            this.music.mode=pref.mode;
          }
          this.music.paused=pref.paused===true;
        }
      }catch{this.musicPersistent=false;}
      this.current=null;
      this.rain=null;
      this.room=null;
      this.hits=new Map();
      this.lastSwitch=-Infinity;
      this.status='等待首次操作';
      try{
        const stored=JSON.parse(localStorage.getItem(config.key)||'{}');
        for(const k of Object.keys(this.settings)){
          if(k==='muted')this.settings.muted=stored?.muted===true;
          else if(Number.isFinite(stored?.[k]))this.settings[k]=clamp(stored[k]);
        }
      }catch{this.persistent=false;}
    }
    get active(){return this.unlocked&&!this.hidden&&!this.settings.muted;}
    get target(){return this.music.mode==='auto'?this.cfg.scenes[this.scene]:this.music.track;}
    get trackId(){return this.current?.trackId||this.target;}
    get title(){return this.cfg.tracks[this.trackId]?.title||'暂无曲目';}
    get canPlayMusic(){return this.active&&!this.music.paused&&!this.stopped;}
    available(id){
      return this.trackIds.includes(id)&&this.sources.get(this.cfg.tracks[id].src)!==false;
    }
    saveMusic(){
      try{
        localStorage.setItem(this.cfg.playerKey,JSON.stringify(this.music));
        this.musicPersistent=true;
      }catch{this.musicPersistent=false;}
    }
    get state(){
      if(this.settings.muted)return '已静音';
      if(this.hidden||this.music.paused)return '已暂停';
      if(!this.unlocked)return '等待首次操作';
      return this.status;
    }
    set(key,value){
      if(!Object.hasOwn(this.settings,key))return;
      if(key==='muted')this.settings.muted=!!value;
      else if(Number.isFinite(value))this.settings[key]=clamp(value);
      else return;
      try{localStorage.setItem(this.cfg.key,JSON.stringify(this.settings));this.persistent=true;}
      catch{this.persistent=false;}
      if(key==='muted')this.resumeOrPause();
      else if(key==='ambient')this.updateAmbience();
      else for(const v of this.voices)this.volume(v);
      this.onChange();
    }
    volume(v){
      const s=this.settings;
      v.el.volume=this.active?clamp(s.master*s[v.channel]*(v.spec.gain??1)*v.level*(v.mix??1)):0;
    }
    release(v){
      if(!v||!this.voices.delete(v))return;
      clearInterval(v.fade);clearTimeout(v.cut);
      v.el.onended=v.el.onerror=null;
      v.el.pause();
      v.el.removeAttribute('src');v.el.load();
      if(this.current===v)this.current=null;
      if(this.rain===v)this.rain=null;
      if(this.room===v)this.room=null;
    }
    ramp(v,level,ms,remove=false){
      clearInterval(v.fade);
      const from=v.level,begin=performance.now();
      const tick=()=>{
        const p=ms>0?clamp((performance.now()-begin)/ms):1;
        v.level=from+(level-from)*p;
        this.volume(v);
        if(p>=1){
          clearInterval(v.fade);
          if(remove)this.release(v);
        }
      };
      if(ms>0)v.fade=setInterval(tick,32);
      tick();
    }
    create(spec,channel,loop,level=1){
      if(!spec||this.sources.get(spec.src)===false)return null;
      const el=new Audio();
      const v={el,spec,channel,level,loop,started:false,attempt:0};
      el.loop=loop;
      el.preload='auto';
      el.onended=()=>this.release(v);
      this.voices.add(v);
      this.volume(v);
      return v;
    }
    start(v){
      if(!this.active||!this.voices.has(v)||(v.channel==='bgm'&&!this.canPlayMusic))return;
      const {el,spec}=v;
      const token=++v.attempt;
      const valid=()=>this.voices.has(v)&&token===v.attempt;
      const src=v.src||this.sources.get(spec.src)||spec.src;
      const failed=err=>{
        if(!valid())return;
        v.attempt++;
        if(err?.name==='NotAllowedError'){
          // 某些触屏浏览器在 touchend/click 才允许播放。
          if(!v.loop)this.release(v);
          this.unlocked=false;
          this.resumeOrPause();
          return;
        }
        if(err?.name==='AbortError'&&!this.active)return;
        const alt=spec.src.replace(/\.mp3$/i,'.m4a');
        if(src!==alt){
          v.src=alt;
          this.start(v);
          return;
        }
        if(this.sources.get(spec.src)!==false)console.warn('[音频] 无法播放，已跳过',spec.src,alt);
        this.sources.set(spec.src,false);
        const failedSong=this.current===v;
        if(failedSong)this.status='音频暂不可用';
        this.release(v);
        // 已失败的源在本页不会重试，包含整张歌单缺失的情况。
        if(failedSong&&this.music.mode!=='auto'){
          const next=this.adjacent(1);
          if(next){this.selectTrack(next);return;}
        }
        this.onChange();
      };
      const ready=()=>{
        if(!valid()||!this.active)return;
        this.sources.set(spec.src,src);
        if(v.started)return;
        v.started=true;
        if(v.loop){
          // 资源加载途中可能已切换场景，不能用迟到的 play() 回调覆盖旧轨淡出。
          if(v!==this.current&&v!==this.rain&&v!==this.room)return;
          this.ramp(v,1,v.duration);
          if(v===this.current){this.status='正在播放';this.onChange();}
        }else if(spec.limit){
          v.cut=setTimeout(()=>this.ramp(v,0,140,true),spec.limit-140);
        }
      };
      try{
        el.onerror=failed;
        if(el.getAttribute('src')!==src)el.src=src;
        Promise.resolve(el.play()).then(ready,failed);
      }catch(err){failed(err);}
    }
    unlock(){
      if(this.unlocked||this.hidden)return;
      this.unlocked=true;
      this.resumeOrPause();
    }
    visibility(hidden){
      if(this.hidden===hidden)return;
      this.hidden=hidden;
      this.resumeOrPause();
    }
    resumeOrPause(){
      if(this.active&&this.current&&this.current.trackId!==this.target){
        this.release(this.current);
      }
      for(const v of this.voices){
        if(!v.loop||(v!==this.current&&v!==this.rain&&v!==this.room)){this.release(v);continue;}
        this.volume(v);
        if(!this.active||(v===this.current&&!this.canPlayMusic)){v.attempt++;v.el.pause();}
        else if(v.el.paused)this.start(v);
      }
      if(this.active){
        if(this.scene&&!this.current)this.playTarget();
        this.updateAmbience();
      }
      this.onChange();
    }
    playBGM(sceneKey){
      if(!this.cfg.tracks[this.cfg.scenes[sceneKey]])return;
      this.scene=sceneKey;
      clearTimeout(this.pending);
      if(this.music.mode!=='auto')return;
      this.stopped=false;
      if(!this.canPlayMusic){this.onChange();return;}
      if(this.current?.trackId===this.target)return;
      const wait=this.cfg.holdMs-(performance.now()-this.lastSwitch);
      if(this.current&&wait>0){
        this.pending=setTimeout(()=>this.playTarget(),wait);
      }else this.playTarget();
    }
    // 读档、毕业等强制转场也必须遵循手动锁定。
    fadeTo(sceneKey,ms=this.cfg.fadeMs){
      if(!this.cfg.tracks[this.cfg.scenes[sceneKey]])return;
      this.scene=sceneKey;
      clearTimeout(this.pending);
      if(this.music.mode!=='auto')return;
      this.stopped=false;
      this.playTarget(ms);
    }
    setMode(mode){
      if(!Object.hasOwn(this.cfg.modes,mode))return;
      clearTimeout(this.pending);
      this.music.track=mode==='auto'?null:this.trackId||this.trackIds[0];
      this.music.mode=mode;
      this.stopped=false;
      if(mode!=='auto'&&!this.available(this.target)){
        this.music.track=this.adjacent(1)||this.music.track;
      }
      this.saveMusic();
      this.playTarget();
    }
    selectTrack(id){
      if(!this.available(id))return;
      clearTimeout(this.pending);
      if(this.music.mode==='auto')this.music.mode='single';
      this.music.track=id;
      this.music.paused=false;
      this.stopped=false;
      this.saveMusic();
      this.playTarget();
    }
    adjacent(step){
      const list=this.trackIds.filter(id=>this.available(id));
      if(!list.length)return null;
      if(this.music.mode==='shuffle'&&list.length>1){
        const other=list.filter(id=>id!==this.trackId);
        return other[Math.floor(Math.random()*other.length)];
      }
      const n=this.trackIds.length,from=this.trackIds.indexOf(this.trackId);
      for(let i=1;i<=n;i++){
        const id=this.trackIds[(from+i*step+n)%n];
        if(this.available(id))return id;
      }
      return null;
    }
    skip(step=1){
      const id=this.adjacent(step<0?-1:1);
      if(id)this.selectTrack(id);
    }
    toggleMusic(){
      clearTimeout(this.pending);
      if(!this.music.paused&&!this.current&&!this.available(this.target)){
        this.skip();return;
      }
      this.music.paused=!this.music.paused;
      this.saveMusic();
      if(!this.music.paused){
        this.stopped=false;
        this.playTarget();
        return;
      }
      // 暂停仅作用于背景音乐，保留当前播放位置。
      for(const v of this.voices){
        if(v.channel!=='bgm')continue;
        if(v!==this.current){this.release(v);continue;}
        v.attempt++;
        v.el.pause();
      }
      this.onChange();
    }
    playTarget(ms=this.cfg.fadeMs){
      const id=this.target,spec=this.cfg.tracks[id];
      const old=this.current;
      if(old&&old.trackId===id){
        this.setRepeat(old);
        if(this.canPlayMusic&&old.el.paused){
          if(old.el.ended)old.el.currentTime=0;
          this.start(old);
        }
        this.onChange();
        return;
      }
      if(old&&!this.canPlayMusic)this.release(old);
      if(!this.canPlayMusic||!spec){this.onChange();return;}
      // 一条新曲和最多一条淡出的旧曲，连续点击也不会叠加。
      for(const v of this.voices)if(v.channel==='bgm'&&v!==old)this.release(v);
      if(old)this.ramp(old,0,ms,true);
      const v=this.current=this.create(spec,'bgm',true,0);
      this.status=v?'切换中':'音频暂不可用';
      if(v){
        v.trackId=id;
        this.setRepeat(v);
        this.lastSwitch=performance.now();
        v.duration=ms;
        this.start(v);
      }
      this.onChange();
    }
    setRepeat(v){
      // v.loop 表示需要跨读档、后台切换保留的长音轨，媒体本身的循环由 el.loop 决定。
      v.el.loop=this.music.mode==='auto'||this.music.mode==='single';
      v.el.onended=()=>{
        if(this.current!==v||v.el.loop||!this.canPlayMusic)return;
        const next=this.adjacent(1);
        if(next===v.trackId){v.el.currentTime=0;this.start(v);}
        else if(next)this.selectTrack(next);
      };
    }
    stopBGM(ms=this.cfg.fadeMs){
      clearTimeout(this.pending);
      this.stopped=true;
      this.scene=null;this.current=null;
      for(const v of this.voices)if(v.channel==='bgm')this.ramp(v,0,ms,true);
      this.status='已停止';
      this.onChange();
    }
    setRain(wet){this.setAmbience(wet,this.locationSound,this.night);}
    setAmbience(wet,room,night){
      this.wet=!!wet;this.locationSound=room;this.night=night;
      this.updateAmbience();
    }
    updateAmbience(){
      const room=this.locationSound,wet=this.wet;
      for(const v of this.voices)if(v.group==='dinner')this.volume(v);
      if(!this.settings.ambient){
        for(const v of this.voices)if(v.channel==='ambient')this.release(v);
        return;
      }
      for(const [key,name,mix] of [
        ['rain',wet?'rain':null,room==='library' ? .24 : room ? .48 : 1],
        ['room',room,(this.night ? .62 : 1)*(wet ? .78 : 1)]
      ]){
        const spec=this.settings.ambient&&this.cfg.ambient[name];
        let v=this[key];
        if(v&&v.spec!==spec){
          // 同一层至多留一个正在淡出的旧声音，快速往返也不累加。
          for(const old of this.voices)if(old.layer===key&&old!==v)this.release(old);
          if(!this.active||!this.settings.ambient)this.release(v);
          else this.ramp(v,0,450,true);
          this[key]=v=null;
        }
        if(!spec)continue;
        if(!v&&this.active){
          // 离开后立刻返回时，同名旧层可能还在淡出，直接接续原播放位置。
          const fading=[...this.voices].find(old=>old.layer===key&&old.spec===spec);
          if(fading){
            this[key]=fading;
            fading.mix=mix;
            this.ramp(fading,1,450);
            continue;
          }
          v=this[key]=this.create(spec,'ambient',true,0);
          if(v){v.layer=key;v.duration=750;v.mix=mix;this.start(v);}
        }else if(v){v.mix=mix;this.volume(v);}
      }
    }
    playDinner(){
      if(!this.active||!this.settings.ambient||!this.settings.master)return;
      for(const v of this.voices)if(v.group==='dinner')return;
      const v=this.create(this.cfg.special.farewell,'ambient',false);
      if(v){v.group='dinner';this.start(v);}
    }
    effect(channel,name){
      if(!this.active||!this.settings[channel]||!this.settings.master)return;
      const spec=this.cfg[channel][name];
      if(!spec)return;
      const group=spec.group||(channel==='phone'?'phone':spec.campus?'campus':name==='achievement_unlock'?'award':'ui');
      const now=performance.now(),gap=spec.campus?400:80;
      if(now-(this.hits.get(name)??-Infinity)<gap)return;
      this.hits.set(name,now);
      for(const old of this.voices){
        if(old.group===group)this.release(old);
      }
      const v=this.create(spec,channel,false);
      if(v){v.group=group;v.mix=channel==='sfx' ? .70 : 1;this.volume(v);this.start(v);}
    }
    playSFX(name){this.effect('sfx',name);}
    playPhone(name){this.effect('phone',name);}
  }
  N.systems.AudioManager=AudioManager;
})(window.NLGG);
