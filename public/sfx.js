'use strict';
/* Hexa Clash sound effects: Man-approved synthesized WAVs in /sfx/.
   Basic: select/place/flip/win/lose/draw/tutorial-next. Generic buttons are silent (Man).
   Specials each own sound: lock bomb reverse seal boost weaken wild extra(combo) swap(steal) copy repair.
   WebAudio buffers, lazy-loaded after first user interaction (autoplay policy).
   Mute toggle visible in battle/spectate bottom row, persisted in localStorage hexSfxMuted.
   v170 fix (sound dying mid-game): iOS puts AudioContext into 'interrupted'
   (app switch / lock screen / call / Siri), not just 'suspended'; old code only
   resumed 'suspended' and unlocked once, so all sound died until reload.
   Now: resume on every gesture + visibility/pageshow/focus, resume before play,
   per-file load retry (a failed fetch used to lose that sound forever). */
(function(){
  var NAMES=['select','place','flip','win','lose','draw','tutorial-next',
    'lock','bomb','reverse','seal','boost','weaken','wild','extra','swap','copy','repair',
    'levelup','unlock','spell','gift'];
  var muted=false;
  try{muted=localStorage.getItem('hexSfxMuted')==='1';}catch(e){}
  var ctx=null,buffers={},loading={},retryAt={},pending={};
  function load(name){
    if(!ctx||buffers[name]||loading[name])return;
    if(Date.now()<(retryAt[name]||0))return;
    loading[name]=true;
    fetch('/sfx/'+name+'.wav').then(function(r){
      if(!r.ok)throw new Error('sfx '+r.status);
      return r.arrayBuffer();
    }).then(function(ab){
      return new Promise(function(res,rej){
        var p=ctx.decodeAudioData(ab,res,rej);
        if(p&&p.then)p.then(res,rej);
      });
    }).then(function(buf){
      buffers[name]=buf;loading[name]=false;
      var q=pending[name];delete pending[name];
      if(q&&Date.now()-q.at<2000)play(name,q.delayMs);
    }).catch(function(){
      loading[name]=false;retryAt[name]=Date.now()+3000; // retry on next play/gesture
    });
  }
  function loadAll(){NAMES.forEach(load);}
  function resume(){
    if(!ctx||ctx.state==='running')return;
    try{var p=ctx.resume();if(p&&p.catch)p.catch(function(){});}catch(e){}
  }
  function ensure(){
    if(ctx){resume();loadAll();return true;}
    var AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return false;
    try{ctx=new AC();}catch(e){return false;}
    if(ctx.addEventListener)ctx.addEventListener('statechange',function(){
      if(ctx.state!=='running'&&!muted&&document.visibilityState==='visible')resume();
    });
    resume();loadAll();
    return true;
  }
  function start(name,delayMs){
    var buf=buffers[name];if(!buf||!ctx)return;
    try{
      var src=ctx.createBufferSource();src.buffer=buf;
      var gain=ctx.createGain();gain.gain.value=0.9;
      src.connect(gain);gain.connect(ctx.destination);
      src.start(ctx.currentTime+((delayMs||0)/1000));
    }catch(e){}
  }
  function play(name,delayMs){
    if(muted||NAMES.indexOf(name)<0)return;
    if(!ensure())return;
    if(!buffers[name]){pending[name]={at:Date.now(),delayMs:delayMs||0};load(name);return;}
    if(ctx.state==='running'){start(name,delayMs);return;}
    // suspended/interrupted: resume first, then play (old code scheduled into a dead context)
    try{
      var p=ctx.resume();
      if(p&&p.then)p.then(function(){start(name,delayMs);}).catch(function(){});
      else start(name,delayMs);
    }catch(e){}
  }
  function setMuted(m,fromUser){
    muted=!!m;
    try{localStorage.setItem('hexSfxMuted',muted?'1':'0');}catch(e){}
    if(!muted&&(fromUser||ctx))ensure(); // unmute click is a gesture: unlock/resume; init/lang must not create ctx pre-gesture
    var b=document.getElementById('sfxBtn');
    if(b){var label=(window.I18N&&window.I18N.t)?window.I18N.t(muted?'soundOff':'soundOn'):(muted?'音效關':'音效開');
      b.textContent=muted?'🔇':'🔊';b.setAttribute('aria-checked',muted?'false':'true');
      b.title=label;b.setAttribute('aria-label',label);}
  }
  // Every gesture re-checks (not once): iOS can interrupt the context at any time.
  ['pointerdown','touchend','keydown'].forEach(function(ev){
    document.addEventListener(ev,function(){if(!muted)ensure();},{passive:true});
  });
  document.addEventListener('visibilitychange',function(){
    if(document.visibilityState==='visible'&&!muted)ensure();
  });
  window.addEventListener('pageshow',function(){if(!muted)ensure();});
  window.addEventListener('focus',function(){if(!muted&&ctx)resume();});
  function initBtn(){
    var b=document.getElementById('sfxBtn');
    if(b&&!b.dataset.sfxBound){b.dataset.sfxBound='1';
      b.addEventListener('click',function(){setMuted(!muted,true);});}
    setMuted(muted);
  }
  document.addEventListener('hex-lang-change',function(){setMuted(muted);});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initBtn);
  else initBtn();
  window.HexSfx={play:play,setMuted:setMuted,isMuted:function(){return muted;},
    state:function(){return ctx?ctx.state:'none';},names:NAMES.slice()};
})();
