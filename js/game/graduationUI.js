// DOM 与离线 Canvas 共用毕业时冻结的报告，不依赖在线字体或跨域图片。
(function(N) {
  'use strict';
  const escape=v=>N.util.displayText(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const join=items=>items.filter(Boolean).join(' · ');
  const metrics=r=>N.ATTR_KEYS.map(k=>[N.ATTR_LABELS[k],k==='money'?'¥'+r.attrs[k]:k==='gpa'?r.attrs[k].toFixed(3):String(r.attrs[k])]);
  const intro=r=>join([r.college,r.major,r.gender]);
  const numbers=r=>join([r.terms+' 个学期',r.weeks+' 周',r.actions+' 次行动',r.late+' 次迟到']);
  const route=r=>join(['去向意向 '+r.planName,r.progress && '进度 '+r.progress.value+'/100',
    r.progress && '任务 '+r.progress.completed+'/'+r.progress.total,r.progress?.legacy && '旧档续玩']);
  const dorm=d=>join([d.term,d.campus,d.name,d.reason]);
  const date=e=>e.term+' · 第'+e.weekIndex+'周';
  const challenge=r=>r.challenge?join([r.challenge.name,r.challenge.status==='passed'?'挑战成功':'挑战失败',
    r.challenge.progress,r.challenge.reason||'徽章 '+r.challenge.badge,'种子 '+r.seed]):'';
  const certs=r=>r.certs.length?r.certs.join('、'):'暂无证书';
  const badges=r=>r.badges.length?r.badges.join(' · '):'校园留念';
  const sky='M0 176 L0 155 Q35 128 79 151 L79 87 L113 87 L113 47 L157 35 L201 47 L201 87 L237 87 L237 151 Q276 114 315 155 L315 176 Z';
  const windows=Array.from({length:4},(_,y)=>Array.from({length:5},(_,x)=>[122+15*x,60+y*17])).flat();
  const summary=c=>join([c.legacy?'留存记录':'校园卡','入账 ¥'+c.income,'支出 ¥'+c.spent,'余额 ¥'+c.balance,'奖学金与竞赛 ¥'+c.awards,'月底吃土 '+c.low+' 次']);
  function page(r) {
    const esc=escape;
    const art='<svg viewBox="0 0 315 176" aria-hidden="true"><circle cx="210" cy="60" r="47" fill="#f1bb68"/>'+
      '<path d="'+sky+'" fill="#34666d" stroke="#83b6ac" stroke-width="2"/>'+
      windows.map(([x,y])=>'<rect x="'+x+'" y="'+y+'" width="8" height="10" fill="#ffe1a5"/>').join('')+'</svg>';
    return '<article class="grad"><div class="grad-tools"><b>毕业报告</b><button class="btn primary" id="save-report" type="button">导出 PNG</button>'+
      '<button class="btn" type="button" id="open-share">分享卡</button>'+
      '<button class="btn" type="button" data-close>关闭</button></div><div id="grad-status" role="status"></div>'+
      '<header>'+art+'<div>NIT　/　四年纪念册</div><h2>'+esc(r.ending.name)+'</h2>'+
      '<p>'+esc(intro(r))+'</p><p>'+esc(numbers(r))+'</p></header>'+
      '<div class="grad-paper"><p class="grad-route">'+esc(route(r))+'</p>'+
      (r.challenge?'<p class="grad-route">'+esc(challenge(r))+'</p>':'')+
      '<blockquote>'+esc(r.ending.epilogue||r.ending.desc)+'</blockquote>'+
      '<h3>01　毕业档案</h3><dl>'+metrics(r).map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'+
      '<div class="grad-note"><b>毕业设计</b><span>'+esc(r.thesis)+'</span><b>模拟证书</b><span>'+esc(certs(r))+'</span><b>成就</b><span>'+esc(badges(r))+'</span></div>'+
      '<h3>02　宿舍与校区</h3>'+r.dorms.map(d=>'<p>'+esc(dorm(d))+'</p>').join('')+
      (r.campus?'<h3>校园卡与毕业寄语</h3><p>'+esc(summary(r.campus))+'</p>'+r.campus.comments.map(t=>'<p>'+esc(t)+'</p>').join(''):'')+
      '<h3>03　四年时间线</h3><ol>'+r.timeline.map(e=>'<li><time>'+esc(date(e))+'</time><div><b>'+esc(e.title)+'</b>'+
      '<span>'+esc(e.detail)+'</span></div></li>').join('')+'</ol><footer>NIT 四年 · 模拟毕业报告</footer></div></article>';
  }

  function canvas(r) {
    const el=document.createElement('canvas'), ctx=el.getContext('2d');
    const width=1080, pad=60, ink='#13354b', gray='#466574', teal='#126960', gold='#ffd68e';
    function font(size,bold=false) {
      ctx.font=(bold?'700 ':'400 ')+size+'px "Microsoft YaHei","PingFang SC",sans-serif';
      ctx.textBaseline='top';
    }
    // 测量和绘制使用同一套换行规则，避免跨校区经历或长选项被截掉。
    function layout(draw) {
      let y=0;
      function rect(x,y,w,h,color){if(draw){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}}
      function text(s,x,y,w,size,color,bold=false,paint=draw){
        font(size,bold);
        const lines=[];
        let buf='';
        for(const ch of N.util.displayText(s)){
          if(buf && ctx.measureText(buf+ch).width>w){lines.push(buf);buf='';}
          buf+=ch;
        }
        lines.push(buf);
        const h=Math.ceil(size*1.52);
        if(paint){
          ctx.fillStyle=color;
          lines.forEach((line,i)=>ctx.fillText(line,x,y+i*h));
        }
        return h*lines.length;
      }
      const line=(s,size=26,color=ink,bold=false)=>{y+=text(s,pad,y,width-2*pad,size,color,bold);};
      const section=label=>{
        y+=34;rect(pad,y,8,35,teal);
        y+=text(label,pad+24,y,900,32,teal,true)+16;
      };
      y=54;
      const introH=text(intro(r),pad,196,670,26,'#fff',false,false);
      const h=196+introH+100;
      if(draw){
        rect(0,0,width,h,ink);
        ctx.save();ctx.translate(width-315,h-176);
        ctx.fillStyle='#f1bb68';ctx.beginPath();ctx.arc(210,60,47,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#34666d';ctx.strokeStyle='#83b6ac';ctx.lineWidth=2;
        const path=new Path2D(sky);ctx.fill(path);ctx.stroke(path);
        windows.forEach(([x,y])=>rect(x,y,8,10,'#ffe1a5'));
        ctx.restore();
      }
      text('NIT    /    四年纪念册',pad,y,940,26,gold,true);
      text(r.ending.name,pad,108,940,58,'#fff',true);
      text(intro(r),pad,196,670,26,'#fff');
      text(numbers(r),pad,207+introH,680,24,'#cde1e6');
      y=h+38;
      line(route(r),28,teal,true); y+=10;
      if(r.challenge){line(challenge(r),26,teal,true);y+=10;}
      line(r.ending.epilogue||r.ending.desc,26,gray);
      section('01    毕业档案');
      const data=metrics(r);
      data.forEach(([name,value],i)=>{
        const x=pad+(i%7)*138,top=y+Math.floor(i/7)*114;
        rect(x,top,130,106,'#e9f1ed');
        text(name,x+10,top+14,115,22,gray);
        text(value,x+10,top+52,118,26,ink,true);
      });
      y+=Math.ceil(data.length/7)*114+18;
      line('毕业设计    '+r.thesis); y+=6;
      line('模拟证书    '+certs(r)); y+=6;
      line('成就    '+badges(r));
      section('02    宿舍与校区');
      r.dorms.forEach(d=>{line(dorm(d));y+=5;});
      if(r.campus){
        section('校园卡与毕业寄语');line(summary(r.campus));
        r.campus.comments.forEach(t=>{y+=8;line(t);});
      }
      section('03    四年时间线');
      r.timeline.forEach(e=>{
        const top=y;
        rect(pad,top+8,12,12,teal);
        const left=text(date(e),pad+26,top,218,23,teal,true);
        y+=text(e.title,320,y,700,26,ink,true);
        y+=text(e.detail,320,y,700,24,gray);
        y=Math.max(y,top+left)+12;
        rect(pad,y,960,1,'#d7e1db'); y+=17;
      });
      y+=20;line('NIT 四年    /    模拟毕业报告',23,teal,true);
      return y+45;
    }
    el.width=width;el.height=layout(false);
    ctx.fillStyle='#fffdf7';ctx.fillRect(0,0,width,el.height);
    layout(true);
    return el;
  }
  async function download(r) {
    await document.fonts?.ready;
    const blob=await new Promise(resolve=>canvas(r).toBlob(resolve,'image/png'));
    if (!blob) throw new Error('图片生成失败');
    const url=URL.createObjectURL(blob), a=document.createElement('a');
    a.href=url; a.download='NIT 四年-毕业报告-'+r.ending.name.replace(/[\\/:*?"<>|]/g,'-')+'.png';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  N.game.graduationUI={page,canvas,download};
})(window.NLGG);

