const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const assign=pathToFileURL(path.resolve(__dirname,'../assign.html')).href;
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.P0_BROWSER||undefined});
 try{
  const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  p.setDefaultTimeout(5000);
  const errors=[];p.on('pageerror',error=>errors.push(error.message));
  const choose=(college,major)=>p.selectOption('#sel-college',college).then(()=>p.selectOption('#sel-major',major));
  await p.goto(assign);
  assert.equal(await p.locator('#sel-college option').count(),15);
  const records=await p.evaluate(()=>{
   const out=[],el=id=>document.getElementById(id),select=(id,v)=>{el(id).value=v;el(id).dispatchEvent(new Event('change'));};
   for(const c of el('sel-college').options){
    select('sel-college',c.value);
    for(const m of el('sel-major').options){
     select('sel-major',m.value);
     const info=el('major-info').innerText;
     const major=NLGG.systems.assign.getMajor(m.value);
     if(!info.includes(major.code)||!info.includes(major.name)||!info.includes('教学楼')||info.includes('旧版'))throw Error(info);
     for(const gender of ['男','女']){
      const r=NLGG.systems.assign.assign({collegeId:c.value,majorId:m.value,gender,seed:'2026'});
      if(!r.ok||!r.dorm||r.spawnNode!==r.dorm)throw Error(m.value+gender);
     }
     out.push([c.value,m.value,major.code,major.durationYears]);
    }
   }
   return out;
  });
  assert.equal(records.length,54);assert.equal(new Set(records.map(r=>r[2])).size,54);
  assert.deepEqual(records.filter(r=>r[3]===5).map(r=>r[1]).sort(),['m_arch','m_heritage','m_plan','m_tcm']);
  for(const [id,school] of Object.entries({m_iot:'ie',m_ai:'ai',m_robot:'ime',m_elec:'eea',m_auto:'eea'})){
   assert.equal(records.find(r=>r[1]===id)[0],school);
  }
  assert.equal(await p.evaluate(()=>NLGG.dev.validator.run().errors.length),0);
  console.log('PASS 54 unique codes, 108 assignments, branches, degree length');
  await p.check('#show-legacy');
  assert.equal(await p.locator('#sel-college option').count(),15);
  await choose('ai','m_robot');assert.match(await p.innerText('#major-info'),/14#教学楼/);
  await p.click('#btn-assign');assert(await p.isVisible('.s1-enter'));
  await p.uncheck('#show-legacy');assert(await p.isHidden('.s1-enter'));
  const added=[['ime','m_sense',6],['arch','m_plan',7],['civil','m_project',5],['chem','m_appchem',9],
   ['chem','m_bio',9],['biz','m_ec',1],['edu','m_pre',22],['lang','m_beng',19]];
  for(const [college,id,no] of added){
   await p.goto(assign);await choose(college,id);
   if(process.env.CATALOG_SHOT&&id==='m_plan')await p.screenshot({path:process.env.CATALOG_SHOT});
   await p.click('#btn-assign');await p.click('.s1-enter');
   await p.waitForSelector('#course-strip');
   const values=await p.evaluate(()=>{const s=NLGG.game.engine.state();return [s.college,s.major,s.academics.grid[0][0].building];});
   assert.deepEqual(values,[college,id,no]);
  }
  await p.setViewportSize({width:320,height:640});await p.goto(assign);await choose('arch','m_heritage');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('PASS 8 new playable majors, schedule buildings, compatibility switch and 320px layout');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});