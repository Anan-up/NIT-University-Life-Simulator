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
      this.scene=null;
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
    get title(){return this.current?.spec.title||'暂无曲目';}
    get state(){
      if(this.settings.muted)return '已静音';
      if(this.hidden)return '已暂停';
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
      if(!this.active||!this.voices.has(v))return;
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
        if(this.current===v)this.status='音频暂不可用';
        this.release(v);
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
      if(this.active&&this.current&&this.current.spec!==this.cfg.tracks[this.cfg.scenes[this.scene]]){
        this.release(this.current);
      }
      for(const v of this.voices){
        if(!v.loop||(v!==this.current&&v!==this.rain&&v!==this.room)){this.release(v);continue;}
        this.volume(v);
        if(!this.active){v.attempt++;v.el.pause();}
        else if(v.el.paused)this.start(v);
      }
      if(this.active){
        if(this.scene&&!this.current)this.fadeTo(this.scene);
        this.updateAmbience();
      }
      this.onChange();
    }
    playBGM(sceneKey){
      const song=this.cfg.tracks[this.cfg.scenes[sceneKey]];
      if(!song)return;
      this.scene=sceneKey;
      clearTimeout(this.pending);
      if(!this.active||this.current?.spec===song)return;
      const wait=this.cfg.holdMs-(performance.now()-this.lastSwitch);
      if(this.current&&wait>0){
        this.pending=setTimeout(()=>this.fadeTo(sceneKey),wait);
      }else this.fadeTo(sceneKey);
    }
    fadeTo(sceneKey,ms=this.cfg.fadeMs){
      const spec=this.cfg.tracks[this.cfg.scenes[sceneKey]];
      if(!spec)return;
      clearTimeout(this.pending);
      this.scene=sceneKey;
      if(!this.active||this.current?.spec===spec)return;
      const old=this.current;
      // 快速读档或进入结局时只保留一条淡出曲目。
      for(const v of this.voices)if(v.channel==='bgm'&&v!==old)this.release(v);
      if(old)this.ramp(old,0,ms,true);
      const v=this.current=this.create(spec,'bgm',true,0);
      this.status=v?'切换中':'音频暂不可用';
      if(v){
        this.lastSwitch=performance.now();
        v.duration=ms;
        this.start(v);
      }
      this.onChange();
    }
    stopBGM(ms=this.cfg.fadeMs){
      clearTimeout(this.pending);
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
