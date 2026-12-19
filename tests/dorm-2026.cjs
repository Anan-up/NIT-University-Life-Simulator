// 直接对照 2026 级新生住宿表，期望值独立于游戏配置。
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..');
global.window=global;
for(const [,file] of fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script src="([^"]+)"/g)){
 if(!file.endsWith('UI.js')) require(path.join(root,file));
}
const N=global.NLGG,S=N.systems,A=S.assign;
S.dorm.init(N.data.dorms);S.map.initData(N.data.mapData);S.move.init();A.init();
const rows={
 cs:[[11,12,17],[19]],ai:[[17],[19]],eea:[[3,4],[10]],biz:[[21],[16]],med:[[13],[18]],
 ime:[[6],[10]],ie:[[20],[10]],chem:[[13,14],[9]],arch:[[17],[8]],civil:[[1,21],[8]],
 dma:[[14],[7,10]],sci:[[22],[23,25]],lang:[[22],[23,25]],comm:[[22],[23,25]],edu:[[22],[23,25]]
};
assert.deepEqual(A.getColleges().map(c=>c.id),Object.keys(rows));
for(const [c,ids] of Object.entries({eea:['m_elec','m_auto'],ime:['m_mech','m_mold','m_sense','m_robot'],ai:['m_ai']})){
 assert.deepEqual(A.getMajors(c,false).map(m=>m.id).sort(),ids.sort());
}
const campus=n=>n<=10?'nw':n<=21?'se':'e';
for(let n=1;n<=25;n++){
 const id='d'+n;
 assert.equal(S.dorm.get(id).campus,campus(n));
 assert.equal(S.map.getNode(id).campus,campus(n));
 assert.equal(S.map.getNode('dorm_'+n).id,id);
}
let total=0;
for(const [collegeId,pools] of Object.entries(rows)){
 const majors=A.getMajors(collegeId,false);
 assert(majors.length>0);
 for(const [idx,gender] of ['男','女'].entries()){
   const ids=pools[idx].map(n=>'d'+n);
   const pool=A.poolOf({collegeId,gender});
   assert.deepEqual(pool.used,ids);
   if(['eea','ime','ai'].includes(collegeId))assert.deepEqual(A.poolOf({collegeId,gender,mode:'union'}).used,ids);
   for(const major of majors){
     const options={collegeId,majorId:major.id,gender};
     for(const fixedDormId of ids){
       const r=N.game.state.create({...options,fixedDormId,seed:'NIT-2026'});
       assert(r.ok,r.error);
       const s=r.state;
       assert.deepEqual([s.dorm,s.nodeId,s.spawnNode,s.dormHistory[0].dormId],[fixedDormId,fixedDormId,fixedDormId,fixedDormId]);
       assert.equal(s.campus,campus(s.dormNo));
       assert.equal(S.dorm.get(s.dorm).gender,gender);
     }
     const hits=new Set();
     for(let seed=1;seed<=40;seed++){
       const r=A.assign({...options,seed});
       assert.equal(r.college,collegeId);assert(ids.includes(r.dorm));
       assert.equal(A.assign({...options,seed}).dorm,r.dorm);
       hits.add(r.dorm);total++;
     }
     assert.deepEqual([...hits].sort(),ids.sort());
   }
 }
}
assert.deepEqual(A.poolOf({collegeId:'civil',gender:'男',mode:'union'}).used,['d1','d21','d5','d6']);
assert.deepEqual(A.poolOf({collegeId:'chem',gender:'女',mode:'union'}).used,['d9','d10']);
for(const [collegeId,majorId,bad] of [['ime','m_mech','d3'],['eea','m_auto','d6'],['eea','m_elec','d2']]){
 assert(!A.assign({collegeId,majorId,gender:'男',fixedDormId:bad,mode:'union'}).ok);
}
for(const [old,majorId,fixedDormId,college,possible] of [['ime','m_elec','d6','eea',['d3','d4']],['ime','m_auto','d6','eea',['d3','d4']],['cs','m_ai','d11','ai',['d17']]]){
 const r=A.assign({collegeId:old,majorId,gender:'男',fixedDormId});
 assert(r.ok && r.college===college && possible.includes(r.dorm));
 const oldSchedule=S.academics.generate({college:old,major:majorId,termIndex:3});
 assert.equal(oldSchedule.collegeId,old);
}
console.log('PASS 15 学院、25 栋楼、54 专业、男女固定出生点、'+total+' 次种子分配、兼容池和旧报到链接');
