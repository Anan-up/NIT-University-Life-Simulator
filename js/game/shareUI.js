// 两张卡共用一张 3:4 画布，只绘制本地矢量图形和筛选后的游戏字段。
(function(N){
  'use strict';
  const model=N.systems.share;
  const ink='#123f43',teal='#097466',paper='#fffaf0',gold='#ffcf71',muted='#516e6d';
  function draw(canvas,data,scope){
    canvas.width=1080;canvas.height=1440;
    const c=canvas.getContext('2d');
    if(!c)throw Error('Canvas unavailable');
    const box=(x,y,w,h,color,r=0)=>{
      c.fillStyle=color;
      if(!r||!c.roundRect){c.fillRect(x,y,w,h);return;}
      c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
    };
    const disk=(x,y,r,color)=>{
      c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=color;c.fill();
    };
    const poly=(color,...p)=>{
      c.beginPath();c.moveTo(p[0],p[1]);
      for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
      c.closePath();c.fillStyle=color;c.fill();
    };
    const text=(value,x,y,size,color=ink,weight=600,max=940,align='left')=>{
      c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';
      c.font=weight+' '+size+'px "Segoe UI","Microsoft YaHei","PingFang SC",sans-serif';
      c.fillText(N.util.displayText(value??'—'),x,y,max);
    };
    function skyline(){
      const sky=c.createLinearGradient(0,0,1040,390);
      sky.addColorStop(0,'#0a363d');sky.addColorStop(.55,'#11615e');sky.addColorStop(1,'#62b9a4');
      box(0,0,1080,410,sky);
      disk(856,199,126,'#ffe18d');
      for(const [x,y,k] of [[946,144,1],[646,193,.65],[831,100,.42]]){
        disk(x,y,20*k,paper);disk(x+37*k,y-10*k,30*k,paper);disk(x+75*k,y,19*k,paper);
        box(x-34*k,y,146*k,17*k,paper,10);
      }
      poly('#4da18b',444,372,627,282,727,309,838,265,976,285,1080,210,1080,389);
      poly('#287c70',328,381,528,315,691,339,925,265,1080,318,1080,401);
      // 图书馆的玻璃窗、侧翼和台阶
      box(714,203,203,145,paper);box(917,203,35,145,'#b2ceb3');
      box(706,191,253,14,gold);box(762,172,109,19,paper);
      text('图 书 馆',816,224,21,ink,700);
      for(let i=0;i<9;i++){
        box(725+i*21,244,14,96,'#4d9290');
        for(let j=0;j<5;j++)box(725+i*21,247+j*18,14,4,'#b8dbc5');
      }
      for(const x of [625,909]){
        box(x,280,109,70,paper);box(x-5,271,119,10,gold);
        for(let i=0;i<5;i++)box(x+9+i*19,290,12,52,'#246264');
      }
      for(let i=0;i<3;i++)box(755-i*8,341+i*6,121+i*16,5,paper);
      for(const [x,y,h] of [[568,359,65],[1048,362,99],[618,371,76],[1000,375,63],[513,369,40],[667,365,51],[952,368,40]]){
        box(x-4,y-h,8,h,ink);disk(x,y-h*.8,h*.43,'#145951');disk(x-10,y-h*.95,h*.31,'#89bd83');
      }
      poly(ink,0,362,222,345,530,367,695,356,854,367,1080,352,1080,408,0,408);
      for(let i=0;i<6;i++)box(610+i*58,371+i%3*9,45+i*3,4,i%2?gold:'#70b8a7',2);
      c.strokeStyle='#a2d9c6';c.lineWidth=3;c.setLineDash([9,10]);c.beginPath();
      c.moveTo(522,167);c.bezierCurveTo(632,147,565,63,529,110);c.bezierCurveTo(505,145,597,151,645,78);c.stroke();c.setLineDash([]);
      poly(paper,617,57,708,37,668,108,653,76);poly(gold,653,76,708,37,644,89);
    }
    box(0,0,1080,1440,paper);skyline();
    const isOverview=!!scope;
    const brand=isOverview?'图鉴总览':'毕业纪念';
    text('NIT 四年   /   '+brand,64,65,30,gold,700,427);
    text(isOverview?data.percent+'%':data.ending,60,176,isOverview?112:92,paper,800,440);
    text(isOverview?scope+'   ·   '+data.count+' / '+data.total+' 项':'毕业去向   /   '+data.plan,66,281,33,'#c4ebdb',500,427);
    const label=(title,y)=>{
      box(64,y-17,9,36,'#e3a03b',4);text(title,92,y,35);
    };
    function medal(x,y,icon){
      poly('#d88c3c',x-23,y+8,x+23,y+8,x+30,y+46,x,y+35,x-30,y+46);
      disk(x,y,36,'#ca8830');disk(x,y,32,'#ffe8a9');disk(x,y,26,gold);
      text(icon,x,y+1,30,'#704211',800,50,'center');
    }
    if(!isOverview){
      text(data.college+'   /   '+data.gender,64,466,32,muted,500);
      text(data.major,62,534,51,ink,800,584);
      box(670,502,344,64,'#d6ede2',32);
      text(data.mode,842,534,29,teal,700,312,'center');
      text(data.home,64,608,32,teal,600);
      box(64,664,952,142,'#e4f1e8',22);
      data.metrics.forEach(([k,v],i)=>{
        const x=160+190*i;
        if(i)box(x-95,698,2,76,'#bedace');
        text(v,x,715,49,ink,800,166,'center');
        text(k,x,771,27,muted,500,155,'center');
      });
      label('本局徽章',873);
      data.badges.forEach(({icon,name},i)=>{
        const x=103+i*320;
        medal(x,960,icon);text(name,x+53,961,30,ink,700,211);
      });
      if(!data.badges.length)text('暂无徽章',64,955,32,muted);
      label('四年剪影',1063);
      box(91,1131,4,171,'#bddacf');
      data.years.forEach(({label,text:title},i)=>{
        const y=1131+i*57;
        disk(93,y,11,teal);disk(93,y,5,paper);
        text(label,129,y,30,teal);text(title,247,y,31,ink,500,758);
      });
    }else{
      label('收集进度',485);
      data.rows.forEach(({label,done,total},i)=>{
        const y=576+i*94;
        text(label,64,y,34);
        box(250,y-12,548,24,'#deebe4',12);
        if(done)box(250,y-12,548*done/total,24,teal,12);
        text(done+' / '+total,1012,y,37,teal,700,205,'right');
      });
      box(64,939,952,2,'#d7e6db');
      label('最近解锁',1011);text('稀有成就    '+data.rare.length+' / '+data.rareTotal,606,1011,35);
      for(const [list,x,w] of [[data.recent,64,493],[data.rare.slice(0,4),606,405]]){
        if(!list.length)text('暂无记录',x,1100,32,muted);
        list.forEach((entry,i)=>{
          const y=1096+i*68;
          if(x===64)text(entry.kind.replace('普通',''),x,y,28,teal);
          else {disk(x+24,y,25,gold);text(entry.icon,x+24,y,26,ink,700,44,'center');}
          text(entry.name,x+88,y,32,ink,600,w-88);
        });
      }
    }
    for(let i=64;i<1016;i+=26)box(i,1352,14,3,'#b1c9bc');
    text(isOverview?'成就与挑战分开计数':'种子   '+data.seed,64,1397,28,teal,600,654);
    text('校园生活模拟器',1016,1397,26,muted,500,250,'right');
  }

  function preview(build,scope,privateSeed){
    if(document.getElementById('share-card'))return;
    const dialog=document.createElement('dialog');
    dialog.id='share-card';dialog.setAttribute('aria-labelledby','card-title');
    dialog.innerHTML='<header><h2 id="card-title">'+(scope?'图鉴总览卡':'毕业分享卡')+'</h2>'+
      '<button type="button" id="card-close" aria-label="关闭预览" autofocus>×</button></header>'+
      '<div class="card-frame"><canvas role="img" aria-labelledby="card-title"></canvas></div>'+
      (privateSeed?'<label><input id="card-reveal" type="checkbox"> 显示自定义种子和文件名中的原文（请确认无隐私）</label>':'')+
      '<div id="card-status" role="status"></div>'+
      '<button id="card-save" type="button">保存 PNG · 1080 × 1440</button>';
    const canvas=dialog.querySelector('canvas'),frame=canvas.parentElement;
    const save=dialog.querySelector('#card-save'),reveal=dialog.querySelector('input');
    const status=dialog.querySelector('#card-status');
    let filename;
    function refresh(){
      frame.replaceChildren(canvas);
      status.textContent='';
      try{
        const data=build(!!reveal?.checked);
        draw(canvas,data,scope);
        filename=scope?'NIT 四年-图鉴总览-'+scope+'.png':data.filename;
        save.disabled=false;
      }catch{
        frame.replaceChildren();save.disabled=true;
        status.textContent='当前浏览器无法绘制卡片，请关闭预览后截取原页面。';
      }
    }
    if(reveal)reveal.onchange=refresh;
    save.onclick=async()=>{
      save.disabled=true;
      if(reveal)reveal.disabled=true;
      try{
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if(!blob?.size)throw Error('empty PNG');
        const link=document.createElement('a');
        const url=URL.createObjectURL(blob);
        try{
          link.download=filename;link.href=url;
          if(!('download' in HTMLAnchorElement.prototype))throw Error('no download');
          dialog.append(link);link.click();link.remove();
          status.textContent='若未开始下载，请长按或右键保存预览。';
        }finally{setTimeout(()=>URL.revokeObjectURL(url),30000);}
      }catch{
        try{
          const image=new Image();
          image.alt='分享卡预览';image.src=canvas.toDataURL('image/png');
          if(!image.src.startsWith('data:image/png'))throw Error('no image');
          frame.replaceChildren(image);
          status.textContent='下载失败，请长按或右键保存上方图片。';
        }catch{status.textContent='导出失败，请截屏保存预览。';}
      }finally{
        save.disabled=false;if(reveal)reveal.disabled=false;
      }
    };
    dialog.querySelector('#card-close').onclick=()=>dialog.close();
    dialog.onclick=e=>{
      if(e.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
    };
    dialog.onclose=()=>{dialog.remove();N.game.engine.resume('share');};
    document.body.append(dialog);dialog.showModal();N.game.engine.pause('share');refresh();
  }
  N.game.shareUI={
    open:(report,collection)=>preview(reveal=>model.graduation(report,collection,reveal),'',model.privateSeed(report.seed)),
    overview:(stats,scope)=>preview(()=>stats,scope,false)
  };
})(window.NLGG);
