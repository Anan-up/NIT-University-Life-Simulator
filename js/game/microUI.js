// 短交互只上报一次结果。时间、存档及实际收益由事件或手机入口处理。
(function(N){
  'use strict';
  const games=N.data.theatre.games;
  const prompts={
    dash:[
      ['下坡的单车排成了队，左侧人行道畅通。',['走左边人行道','跟在单车后面'],0],
      ['正门在卸货，侧门刚刚打开。',['正门排队','从侧门进'],1]
    ],
    food:[
      ['小票尾号 317，多放香菜。取餐照里哪一袋值得核对？',['317 · 不要香菜','371 · 多放香菜','317 · 多放香菜'],2],
      ['你等的是 26 号土豆饭。哪一列刚好轮到你？',['左窗 · 26 号面','中窗 · 26 号饭','右窗 · 62 号饭'],1]
    ]
  };
  function mount(host,key,opts) {
    const game=opts.game||games[key],quiz=opts.quiz;
    const name=game?.name;
    if(!host||!game)return;
    let active=false,closed=false,frame,begin,round=0,hits=0,last=-1;
    const duration=game.seconds*1000,phone=!!opts.phone;
    const query=sel=>host.querySelector(sel);
    const button=(type,text)=>'<button type="button" data-mini="'+type+'">'+text+'</button>';
    const skip=button('skip','跳过');
    host.className='nit-mini';
    host.dataset.game=key;
    function dispose(){
      active=false;closed=true;
      cancelAnimationFrame(frame);
      host.onclick=null;
      document.removeEventListener('visibilitychange',blur);
      host.dispose=null;
    }
    host.dispose=dispose;
    function finish(result){
      if(closed)return;
      dispose();
      if(!host.isConnected)return;
      if(result!=='skip')N.audioUI?.feedback(result==='win'?'ok':'err');
      opts.done(result);
    }
    function blur(){
      if(!document.hidden)return;
      // 刷新也会发 visibilitychange。尚未完成时恢复入口，不能把中断写成玩家主动跳过。
      if(phone)return finish('skip');
      dispose();
      if(host.isConnected){
        opts.playing?.(false);
        mount(host,key,opts);
      }
    }
    function puzzle(){
      const [prompt,answers]=prompts[key][key==='dash'?round:Number(opts.canteen||false)];
      query('.mini-prompt').textContent=(key==='dash'?(round+1)+'/2 · ':'')+prompt;
      query('.mini-play').innerHTML=answers.map((a,i)=>button(i,a)).join('');
    }
    function timing(t){
      if(key==='pick')return t>=1450 && t<=2650;
      if(key==='call')return t>=1650 && t<=3000;
      const beat=Math.floor((t-450)/1100);
      return beat>=0 && beat<4 && t-450-1100*beat<720 && beat!==last;
    }
    function tick(){
      if(closed)return;
      if(!host.isConnected)return dispose();
      const t=performance.now()-begin;
      if(t>=duration)return finish('lose');
      query('time').textContent=((duration-t)/1000).toFixed(1)+' 秒';
      query('.mini-time i').style.transform='scaleX('+(1-t/duration)+')';
      if(key!=='dash' && key!=='food'){
        const on=timing(t);
        const hit=query('[data-mini="hit"]');
        hit.classList.toggle('lit',on);
        let cue;
        if(key==='pick'){
          query('.mini-slider i').style.left=(100*t/duration)+'%';
          cue=on?'现在提交！':t<1450?'等光标进入绿区':'错过了绿区';
        }else if(key==='call'){
          cue=quiz?(on?'老师说“开始答题”！':t<1650?'还在发卷，等开始信号…':'手慢了半拍…'):
            on?'老师念到你的名字了！':t<800?'老师在翻花名册…':t<1650?'“许嘉？”':'老师开始点下一位了…';
        }else{
          cue=hits+'/3 · '+(on?'亮了，踩一拍！':last>=0?'稳住，等下一拍':'等灯亮起');
        }
        if(query('.mini-prompt').textContent!==cue)query('.mini-prompt').textContent=cue;
      }
      frame=requestAnimationFrame(tick);
    }
    function start(){
      if(active||closed)return;
      active=true;
      opts.playing?.(true);
      const timed=['pick','call','beat'].includes(key);
      host.innerHTML='<div class="mini-head"><b>'+name+'</b><time></time>'+skip+'</div>'+
        '<div class="mini-time"><i></i></div><div class="mini-prompt" aria-live="polite"></div>'+
        (key==='pick'?'<div class="mini-slider"><i></i></div>':'')+
        '<div class="mini-play">'+(timed?button('hit',{pick:'提交选课',call:quiz?'拿起笔！':'答到！',beat:'踩拍'}[key]):'')+'</div>';
      if(!timed)puzzle();
      document.addEventListener('visibilitychange',blur);
      host.scrollIntoView({block:'nearest',behavior:'instant'});
      begin=performance.now();
      tick();
      query('.mini-play button')?.focus({preventScroll:true});
    }
    host.onclick=e=>{
      const b=e.target.closest('[data-mini]');
      if(!b||closed)return;
      const id=b.dataset.mini;
      if(id==='start')return start();
      if(id==='skip')return finish('skip');
      if(!active)return;
      const t=performance.now()-begin;
      if(t>=duration)return finish('lose');
      if(id==='hit'){
        if(!timing(t))return finish('lose');
        if(key==='beat'){
          last=Math.floor((t-450)/1100);
          if(++hits<3)return;
        }
        return finish('win');
      }
      const n=key==='dash'?round:Number(opts.canteen||false);
      if(Number(id)!==prompts[key][n][2])return finish('lose');
      if(key==='dash' && round===0){round++;puzzle();query('.mini-play button').focus({preventScroll:true});return;}
      finish('win');
    };
    if(phone)start();
    else host.innerHTML='<div class="mini-head"><b>'+name+' · '+game.seconds+' 秒</b>'+button('start','试一试')+skip+'</div>'+
      '<small>'+game.rule+' 成功心情 +2，失手 −1。直接选剧情也可跳过。</small>';
  }

  function eventGame(body,ev,pending,save){
    const key=ev.stage?.micro,host=body.querySelector('.mini-host'),choices=body.querySelector('.s4-ev-choices');
    const game=N.data.theatre.gameFor(ev);
    if(!host||!game)return;
    const ctx=pending.ctx,quiz=ev.id==='ev_g1_quiz';
    if(!ctx)return;
    function summary(result){
      const won=result==='win';
      host.className='mini-feedback '+result;
      host.setAttribute('role','status');
      host.textContent=result==='skip'?'已跳过，照常选择剧情。':
        (won?'成功 · 心情 +2':'失手 · 心情 −1')+'（随选项结算） '+game[result];
      choices.hidden=false;
      choices.inert=false;
    }
    if(['win','lose','skip'].includes(ctx.micro))return summary(ctx.micro);
    mount(host,key,{
      quiz,game,canteen:ev.id==='ev_g1_shaky_spoon',
      playing(active){choices.hidden=active;choices.inert=active;},
      done(result){
        if(N.game.engine.pendingEvent()!==pending)return;
        ctx.micro=result;
        summary(result);
        save();
      }
    });
  }
  N.game.micro={mount,eventGame};
})(window.NLGG);
