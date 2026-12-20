// 使用全新的浏览器上下文验证两套光标与游戏状态隔离。
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const url=name=>pathToFileURL(path.resolve(__dirname,'..',name+'.html')).href;
const start=url('index')+'?college=cs&major=m_cs&seed=2026';
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 try{
  const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  p.setDefaultTimeout(5000);
  const errors=[];p.on('pageerror',err=>errors.push(err.message));
  const cursor=q=>p.locator(q).first().evaluate(e=>getComputedStyle(e).cursor);
  const click=q=>p.click(q);
  const screen=async()=>{await click('#btn-phone');await click('[data-view=cursor]');};
  const choose=async id=>{
    await click('[data-theme-choice='+id+']');
    assert.equal(await p.getAttribute('[data-theme-choice][aria-pressed=true]','data-theme-choice'),id);
  };
  const check=async theme=>{
    const prefix='/assets/cursors/'+(theme==='w11'?'w11/':'');
    assert.equal(await p.getAttribute('html','data-cursor-theme'),theme);
    const list=await p.evaluate(async()=>{
      const style=getComputedStyle(document.documentElement);
      const keys=Array.from(style).filter(k=>k.startsWith('--na-'));
      return Promise.all(keys.map(async k=>{
        const value=style.getPropertyValue(k),src=value.match(/url\("([^"]+)"\)/)[1];
        const img=new Image();img.src=new URL(src,document.querySelector('link[href="css/nit.css"]').href).href;await img.decode();return [src,img.naturalWidth,img.naturalHeight];
      }));
    });
    assert.equal(new Set(list.map(row=>row[0])).size,17);
    const size=theme==='w11'?32:96;
    assert(list.every(([src,w,h])=>src.includes(prefix)&&w===size&&h===size));
    assert((await cursor('body')).includes(prefix+'pointer.cur") '+(theme==='w11'?'3 9':'7 7')+', auto'));
    for(const [q,name] of [['#btn-phone','link_select'],['#game-seed','text_select'],['#map','move'],['#btn-npcs','person_select']]){
      assert((await cursor(q)).includes(prefix+name+'.cur'),q);
    }
  };
  await p.goto(start);await check('w11');
  await p.evaluate(()=>NLGG.game.engine.save('slot1'));
  const snapshot=()=>p.evaluate(()=>JSON.stringify(NLGG.game.engine.state()));
  await screen();
  const before=await snapshot();
  await choose('naiwa');await check('naiwa');
  assert.equal(await snapshot(),before);
  await click('[data-back]');assert.match(await p.innerText('[data-view=cursor]'),/奶蛙/);
  await click('#phone-close');await p.reload();await check('naiwa');
  await click('#btn-phone');await click('#btn-save');await click('[data-slot-op=load][data-slot=slot1]');await click('[data-slot-confirm]');await click('#phone-close');await check('naiwa');
  for(const page of ['assign','dev','map','test']){
    await p.goto(url(page));assert.match(await cursor('body'),/\/cursors\/pointer.cur/);
  }
  await p.goto(start);await p.setViewportSize({width:320,height:640});await screen();
  await choose('w11');await check('w11');
  assert(await p.evaluate(()=>document.querySelector('.ph-cursors').scrollWidth<=document.querySelector('.ph-cursors').clientWidth));
  await p.reload();await check('w11');
  await p.addInitScript(()=>{
    for(const name of ['getItem','setItem']){
      const original=Storage.prototype[name];
      Storage.prototype[name]=function(k,...args){
        if(k==='nit_cursor_v1')throw new Error('blocked');
        return original.call(this,k,...args);
      };
    }
  });
  await p.reload();await screen();await choose('naiwa');await check('naiwa');
  assert.match(await p.innerText('#cursor-status'),/无法保存/);
  await click('#phone-close');assert(!await p.evaluate(()=>NLGG.game.engine.isPaused()));
  assert.deepEqual(errors,[]);
  console.log('PASS 两套各 17 种指针、尺寸、五页联动、即时切换、刷新、读档、窄屏与拒绝存储');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});