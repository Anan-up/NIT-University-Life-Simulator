// 使用独立浏览器上下文，播放项目文件，不读取用户的浏览器记录。
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..');
const url=pathToFileURL(path.join(root,'index.html')).href;
const start=url+'?college=cs&major=m_cs&seed=2026';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined,
   args:['--autoplay-policy=user-gesture-required']});
 try{
   const p=await browser.newPage({viewport:{width:1366,height:870},reducedMotion:'reduce'});
   p.setDefaultTimeout(6000);
   const errors=[],warnings=[],click=q=>p.locator(q).first().click();
   p.on('pageerror',e=>errors.push(String(e)));
   p.on('console',m=>{if(m.text().includes('[音频]'))warnings.push(m.text())});
   await p.addInitScript(()=>{
     window.heard=[];
     // HTMLAudioElement 不挂入 DOM，记录实际 playing 事件。
     const AudioBase=window.Audio;
     window.Audio=class extends AudioBase{
       constructor(...args){
         super(...args);
         this.addEventListener('playing',()=>heard.push(decodeURIComponent(this.src).split('/').pop()));
       }
     };
   });
   const heard=name=>p.waitForFunction(n=>window.heard.includes(n+'.mp3'),name);

   await p.goto(start);await click('#btn-phone');await click('#audio-open');await click('#audio-close');await click('#phone-close');
   const entries=await p.evaluate(()=>['tracks','sfx','phone','ambient','special'].flatMap(group=>
     Object.entries(NLGG.data.audio[group]).map(([name,spec])=>({group,name,src:spec.src}))));
   assert.equal(new Set(entries.map(e=>e.src)).size,33);
   for(const id of ['seal_pop','paw_swipe','flag_paint'])assert(entries.some(e=>e.group==='sfx'&&e.name===id));
   for(const {src} of entries)assert(fs.statSync(path.join(root,src)).size>0,src);
   const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'nlg-audio-matrix-'));
   const tmpFile=f=>path.join(tmp,f);
   const files=[];
   try{
     for(const ext of ['mp3','m4a']){
       const f=tmpFile('broken.'+ext);
       fs.writeFileSync(f,Buffer.from('not an audio stream'));files.push(f);
     }
     if(process.env.FFMPEG){
       const f=tmpFile('backup.m4a');
       require('node:child_process').execFileSync(process.env.FFMPEG,['-loglevel','error','-i',path.join(root,'assets/audio/sfx/ui_confirm.mp3'),'-c:a','aac',f]);
       files.push(f);
       const bad=tmpFile('backup.mp3');
       fs.writeFileSync(bad,Buffer.from('unrecognized codec'));files.push(bad);
     }
     const modes=['real','missing','broken'];
     if(process.env.FFMPEG)modes.push('backup');
     else console.log('SKIP 未设置 FFMPEG，跳过损坏 MP3 回退到可用 AAC 的分支');
     for(const mode of modes){
       const src=pathToFileURL(tmpFile(mode+'.mp3')).href;
       const result=await p.evaluate(async({mode,src,entries})=>{
         const check=async e=>{
           const cfg=structuredClone(NLGG.data.audio);
           const spec=cfg[e.group][e.name];
           if(mode!=='real')spec.src=src;
           const a=new NLGG.systems.AudioManager(cfg);
           a.settings={...cfg.defaults,muted:false};a.unlock();
           if(e.group==='tracks')a.fadeTo(e.name,0);
           if(e.group==='sfx')a.playSFX(e.name);
           if(e.group==='phone')a.playPhone(e.name);
           if(e.group==='ambient')a.setAmbience(e.name==='rain',e.name==='rain'?null:e.name,false);
           if(e.group==='special')a.playDinner();
           const v=[...a.voices][0],attempts=[];
           if(!v)throw Error('未创建音轨 '+e.name);
           v.el.addEventListener('loadstart',()=>attempts.push(v.el.getAttribute('src')));
           const start=performance.now();
           while(!a.sources.has(spec.src)&&performance.now()-start<3800)await new Promise(r=>setTimeout(r,12));
           const res=a.sources.get(spec.src);
           const valid=mode==='real'?res===spec.src:mode==='backup'?res===src.replace('.mp3','.m4a'):
              res===false&&!a.voices.size&&attempts.some(f=>f?.endsWith('.m4a'));
           for(const voice of a.voices)a.release(voice);
           return valid?null:[e.name,res,attempts];
         };
         const errors=[];
         for(let i=0;i<entries.length;i+=4)
           errors.push(...await Promise.all(entries.slice(i,i+4).map(check)));
         return errors.filter(Boolean);
       },{mode,src,entries});
       assert.deepEqual(result,[],mode+' '+JSON.stringify(result));
       console.log('PASS '+mode+' × '+entries.length);
     }
     await click('#btn-wait');
     assert.equal(await p.evaluate(()=>NLGG.game.engine.state().timeIndex),1);
     assert.deepEqual(errors,[]);
   }finally{
     for(const f of files)fs.unlinkSync(f);
     fs.rmdirSync(tmp);
   }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
