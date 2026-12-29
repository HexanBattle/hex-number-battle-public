'use strict';
/* Hexa Clash sound effects (v72): Man-approved synthesized WAVs in /sfx/.
   Basic: select/place/flip/win/lose/draw/tutorial-next. Generic buttons are silent (Man).
   Specials each own sound (lock = door-lock v2, boost = charge v2):
   lock bomb reverse seal boost weaken wild extra(combo) swap(steal) copy repair.
   WebAudio buffers, lazy-loaded after first user interaction (autoplay policy).
   Mute toggle visible in battle/spectate bottom row, persisted in localStorage hexSfxMuted, applies immediately. */
(function(){
  var NAMES=['select','place','flip','win','lose','draw','tutorial-next',
    'lock','bomb','reverse','seal','boost','weaken','wild','extra','swap','copy','repair'];
  var muted=false;
  try{muted=localStorage.getItem('hexSfxMuted')==='1';}catch(e){}
  var ctx=null,buffers={},loading=false;
  function ensure(){
    if(ctx){if(ctx.state==='suspended')ctx.resume();return true;}
    var AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return false;
    ctx=new AC();
    if(!loading){loading=true;
      NAMES.forEach(function(n){
        fetch('/sfx/'+n+'.wav').then(function(r){return r.arrayBuffer();})
          .then(function(ab){return ctx.decodeAudioData(ab);})
          .then(function(buf){buffers[n]=buf;}).catch(function(){});
      });
    }
    return true;
  }
  function play(name,delayMs){
    if(muted||NAMES.indexOf(name)<0)return;
    if(!ensure())return;
    var buf=buffers[name];
    if(!buf)return; // still loading: skip rather than queue stale sounds
    var src=ctx.createBufferSource();src.buffer=buf;
    var gain=ctx.createGain();gain.gain.value=0.9;
    src.connect(gain);gain.connect(ctx.destination);
    src.start(ctx.currentTime+((delayMs||0)/1000));
  }
  function setMuted(m){
    muted=!!m;
    try{localStorage.setItem('hexSfxMuted',muted?'1':'0');}catch(e){}
    var b=document.getElementById('sfxBtn');
    if(b){var label=(window.I18N&&window.I18N.t)?window.I18N.t(muted?'soundOff':'soundOn'):(muted?'音效關':'音效開');
      b.textContent=muted?'🔇':'🔊';b.setAttribute('aria-checked',muted?'false':'true');
      b.title=label;b.setAttribute('aria-label',label);}
  }
  // First interaction unlocks audio + starts lazy buffer loading.
  ['pointerdown','keydown'].forEach(function(ev){
    document.addEventListener(ev,function(){if(!muted)ensure();},{once:true,passive:true});
  });
  // Generic buttons intentionally silent; only game actions make sounds.
  function initBtn(){
    var b=document.getElementById('sfxBtn');
    if(b&&!b.dataset.sfxBound){b.dataset.sfxBound='1';
      b.addEventListener('click',function(){setMuted(!muted);});}
    setMuted(muted);
  }
  document.addEventListener('hex-lang-change',function(){setMuted(muted);});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initBtn);
  else initBtn();
  window.HexSfx={play:play,setMuted:setMuted,isMuted:function(){return muted;},names:NAMES.slice()};
})();
