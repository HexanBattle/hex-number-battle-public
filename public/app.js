'use strict';
const $=id=>document.getElementById(id);
const t=(k,v)=>window.I18N.t(k,v);
try{window.I18N.init();}catch(e){try{localStorage.removeItem('hexLang');window.I18N.setLanguage('zh-HK');}catch(_){}}
// Single version source: <meta name="hex-version"> in index.html, kept in
// sync with the ?v= cache-busting refs by test.js. Shown in welcome/home footers.
const HEX_VERSION=document.querySelector('meta[name="hex-version"]')?.content||'';
document.querySelectorAll('[data-version]').forEach(el=>{el.textContent=HEX_VERSION;});
const ICONS=window.SpecialIcons; // detailed SVG icons, one colour/glow per card (special-icons.js)
let mode='ai', session=null, state=null, selected=null, poll=null, gameMenuOpen=false;
let tutorial=null; // client-only guided game: no server, no energy/record/XP/tokens
const sfx=(n,d)=>{try{window.HexSfx&&window.HexSfx.play(n,d);}catch(e){}};
// v138: in-game modal replaces native dialogs (no browser
// "disable dialogs" option). Cancel/backdrop/Esc resolves false/null.
const HEX_DIALOG_LABELS={cancel:['取消','取消','Cancel','キャンセル','취소','取消','Cancelar','Cancelar','Annuler','Abbrechen','ยกเลิก','Hủy','Batal'],
 ok:['確定','確定','Confirm','確定','확인','确定','Confirmar','Confirmar','Confirmer','Bestätigen','ยืนยัน','Xác nhận','Konfirmasi']};
const HEX_DIALOG_LANGS=['zh-HK','zh-TW','en','ja','ko','zh-CN','es','pt','fr','de','th','vi','id'];
function hexDialog(msg,{input=false,danger=false,okLabel=null,cancelLabel=null,hideCancel=false}={}){
  return new Promise(done=>{
    const d=$('hexDialog'),inp=$('hexDialogInput');
    const li=Math.max(0,HEX_DIALOG_LANGS.indexOf(window.I18N?.lang||'zh-HK'));
    $('hexDialogMsg').textContent=msg==null?'':String(msg).replace(/\bundefined\b|\bNaN\b/g,'').replace(/\{[A-Za-z0-9_]+\}/g,'');
    $('hexDialogCancel').hidden=hideCancel;
    $('hexDialogCancel').textContent=cancelLabel||HEX_DIALOG_LABELS.cancel[li];
    const ok=$('hexDialogOk');ok.textContent=okLabel||HEX_DIALOG_LABELS.ok[li];
    ok.className='hex-btn '+(danger?'danger':'primary');
    inp.hidden=!input;inp.value='';inp.type=input?'password':'text';
    let settled=false;
    const end=v=>{if(settled)return;settled=true;try{d.close();}catch(e){}done(v);};
    ok.onclick=()=>end(input?inp.value:true);
    $('hexDialogCancel').onclick=()=>end(input?null:false);
    d.oncancel=e=>{e.preventDefault();end(input?null:false);};
    d.onclick=e=>{if(e.target===d)end(input?null:false);};
    inp.onkeydown=e=>{if(e.key==='Enter')end(inp.value);};
    if(d.open)d.close();
    d.showModal();
    if(input)setTimeout(()=>inp.focus(),50);
  });
}
window.hexConfirm=(msg,opts)=>hexDialog(msg,opts);
// v168: new-version prompt. Poll /api/health silently; if the deployed
// version differs from this page's, never interrupt a game in progress —
// show the refresh popup only once the game has finished (or when not in
// a game at all), and not on top of another dialog.
let pendingNewVersion=null,versionPromptedFor=null,versionPromptShowing=false,versionCheckAt=0;
function inActiveGame(){ return !!(state&&!tutorial&&
  (state.gameStatus==='playing'||state.status==='waiting')); }
async function checkNewVersion(){
  if(Date.now()-versionCheckAt<10000){maybeShowNewVersion();return;}
  versionCheckAt=Date.now();
  try{
    const r=await fetch('/api/health',{cache:'no-store'});
    const j=await r.json();
    if(j&&j.version&&HEX_VERSION&&j.version!==HEX_VERSION)
      pendingNewVersion=j.version;
  }catch(e){}
  maybeShowNewVersion();
}
async function maybeShowNewVersion(){
  if(!pendingNewVersion||versionPromptShowing)return;
  if(versionPromptedFor===pendingNewVersion)return;
  if(inActiveGame())return; // 對局中唔打擾,完局先彈
  if(document.querySelector('dialog[open]'))return; // 等升級/解鎖彈窗完
  versionPromptShowing=true; versionPromptedFor=pendingNewVersion;
  try{
    const refresh=await hexDialog(
      t('newVersionTitle')+'\n'+t('newVersionBody'),
      {okLabel:t('newVersionRefresh'),cancelLabel:t('newVersionLater')});
    if(refresh)location.reload();
  }finally{ versionPromptShowing=false; }
}
if(typeof setInterval==='function')setInterval(checkNewVersion,45000);
if(typeof setTimeout==='function')setTimeout(checkNewVersion,8000);
// v150: level-up / compensation notices queued server-side; show one by
// one, ack after confirm so each is shown exactly once.
// v165: order is level-up popup first (levelup sfx), then one intro popup
// per newly unlocked special card (unlock sfx), ack only after all shown.
const UNLOCK_IDS=['lock','bomb','reverse','seal','boost','weaken','wild','extra','swap','copy','repair'];
function showUnlockPopup(u){
  return new Promise(done=>{
    const d=$('unlockDialog'); if(!d||!u||!UNLOCK_IDS.includes(u.id)||!Number.isFinite(Number(u.level))||Number(u.level)<=0){done();return;}
    const cap=u.id.replace(/^./,c=>c.toUpperCase());
    $('unlockDialogTitle').textContent=t('unlockTitle');
    $('unlockDialogSub').textContent=t('unlockSub',{level:u.level});
    const img=$('unlockDialogImg');
    img.src='/img/special/'+u.id+'.webp?v='+HEX_VERSION; img.alt=t('special'+cap);
    $('unlockDialogName').textContent=t('special'+cap);
    $('unlockDialogDesc').textContent=t('special'+cap+'Desc');
    const li=Math.max(0,HEX_DIALOG_LANGS.indexOf(window.I18N?.lang||'zh-HK'));
    $('unlockDialogOk').textContent=HEX_DIALOG_LABELS.ok[li];
    let settled=false;
    const end=()=>{if(settled)return;settled=true;try{d.close();}catch(e){}done();};
    $('unlockDialogOk').onclick=end;
    d.oncancel=e=>{e.preventDefault();end();};
    if(d.open)d.close();
    d.showModal(); sfx('unlock');
  });
}
let levelNoticeShowing=false;
async function showLevelNotices(user){
  const notices=(user&&user.pendingNotices)||[];
  if(levelNoticeShowing||!notices.length)return;
  levelNoticeShowing=true;
  try{
    for(const n of notices){
      // v202: room_refund is NOT a level-up. Both players leaving an
      // unfinished room queues it (energy refunded); routing it into
      // the level dialog showed "Lv.undefined / +0 coins". Show the
      // refund message instead. Unknown notice types are acked
      // silently below, never rendered as a level-up.
      if(n.type==='room_refund'){
        const msg=window.flowText?window.flowText('roomRefundNotice',{code:n.code||''})
          :'Room '+(n.code||'')+' closed — game count refunded.';
        await hexDialog(msg,{hideCancel:true});
      }else if((n.type==='level_up'||n.type==='level_comp')&&
               n.level!=null&&n.level!==''&&Number.isFinite(Number(n.level))&&Number(n.level)>0){
      await new Promise(done=>{
        const d=$('levelDialog');
        $('levelDialogTitle').textContent=n.type==='level_comp'?t('lvlCompTitle'):t('lvlUpTitle',{level:n.level});
        const sub=$('levelDialogSub');
        sub.hidden=n.type!=='level_comp'; sub.textContent=t('lvlCompSub');
        $('levelDialogNum').textContent=n.level;
        $('levelDialogCoins').textContent='+'+(Number.isFinite(Number(n.coins))?Number(n.coins):0).toLocaleString()+' '+t('tokens');
        const li=Math.max(0,HEX_DIALOG_LANGS.indexOf(window.I18N?.lang||'zh-HK'));
        $('levelDialogOk').textContent=HEX_DIALOG_LABELS.ok[li];
        let settled=false;
        const end=()=>{if(settled)return;settled=true;try{d.close();}catch(e){}done();};
        $('levelDialogOk').onclick=end;
        d.oncancel=e=>{e.preventDefault();end();};
        if(d.open)d.close();
        d.showModal(); sfx('levelup');
      });
      for(const u of (Array.isArray(n.unlocks)?n.unlocks:[]))
        await showUnlockPopup(u);
      }
      try{ const r=await api('/api/notices/ack',{ids:[n.id]});
        if(r.user)currentUser=r.user; }catch(e){}
    }
  }finally{ levelNoticeShowing=false; renderAuth(); }
}
window.hexPrompt=msg=>hexDialog(msg,{input:true});

// v201 private-room spectating: one password path for every entry
// (friend list, home friend rooms, online list, started-match prompt,
// room-code full room). Private rooms prompt before calling; a wrong or
// missing password re-prompts with the reason instead of dead-ending.
// Cancel returns null and never calls spectate. Server still enforces
// friend-only + password; no password is stored.
async function spectateWithPassword(code,roomPassword='',privateRoom=false){
  let pw=String(roomPassword||'').trim();
  while(true){
    if(privateRoom&&!pw){
      pw=await hexPrompt(t('roomPasswordPrompt'));
      if(pw===null)return null;
      pw=String(pw).trim();
      if(!pw)continue;
    }
    try{
      return await api(`/api/rooms/${code}/spectate`,{roomPassword:pw});
    }catch(e){
      if(e.message!=='room_password_required'&&e.message!=='room_password_wrong')
        throw e;
      pw=await hexPrompt(friendlyError(e.message)+'\n'+t('roomPasswordPrompt'));
      if(pw===null)return null;
      pw=String(pw).trim();
      privateRoom=true;
    }
  }
}
window.hexSpectateWithPassword=spectateWithPassword;
let sfxMoveSeen=null,sfxOwnMove=false,sfxEndSeen=null;
const hexReturningPlayer=!!(localStorage.getItem('hexDeviceId')||localStorage.getItem('hexName'));
let deviceId=localStorage.getItem('hexDeviceId');
if(!deviceId){deviceId=Math.random().toString(36).slice(2)+Date.now();localStorage.setItem('hexDeviceId',deviceId);}
const rememberName=v=>localStorage.setItem('hexName',v);
$('name').value=localStorage.getItem('hexName')||'';
// Collection hexes: distinct-colour SVG icon per card, no emoji.
document.querySelectorAll('[data-special-card]').forEach(el=>{
  el.insertAdjacentHTML('afterbegin',ICONS.svg(el.dataset.specialCard,{className:'special-icon'}));});
// Rules page demos: STEP1 big fast drop; STEP2 brisk but readable staging
// (drop 350ms, pulse 1100ms, flips 1900ms, keep 3600ms).
// STEP3 near-full board Blu 45 / Rex 25, 3 empties; every final move flips
// neighbours so BOTH scores change: red 10 flips 7 (38/42), blue 12 flips
// 10+3 (63/29), red 8 flips 4+3 (56/44). Place -> flip -> scores follow.
document.querySelectorAll('[data-racc]').forEach(h=>{
  h.onclick=()=>h.parentNode.classList.toggle('open');});
let rulesTimers=[];
function rulesDemo(){
  const atk=$('rAttack'),pulse=$('rPulse'),stage=$('rStage');
  if(!atk||!pulse)return;
  rulesTimers.forEach(id=>clearTimeout(id));rulesTimers=[];
  const flips=[...document.querySelectorAll('.rflip-tile')];
  const keeps=[...document.querySelectorAll('.rkeep-tile')];
  const fb=[...document.querySelectorAll('.rflip-badge')];
  const kb=[...document.querySelectorAll('.rkeep-badge')];
  atk.classList.remove('hex-drop-in');pulse.classList.remove('pulse-ring');
  atk.setAttribute('opacity','0');pulse.setAttribute('opacity','0');
  flips.forEach(g=>{g.classList.remove('flip-anim');
    g.querySelector('.rflip-img').setAttribute('href','/img/tile-red.webp?v=20270103v203');});
  keeps.forEach(g=>g.classList.remove('keep-pulse'));
  fb.concat(kb).forEach(g=>g.setAttribute('opacity','0'));
  if(stage){stage.textContent=t('rStagePlace');stage.setAttribute('fill','#bae6fd');}
  const cap=$('rStep1Cap');if(cap)cap.textContent=t('rStep1cap');
  const cells=[...document.querySelectorAll('.rscore-cell')];
  const scoreFlips=[...document.querySelectorAll('.rscore-flip')];
  scoreFlips.forEach(g=>{g.classList.remove('flip-anim');
    g.querySelector('.rscore-flip-img').setAttribute('href','/img/tile-'+g.dataset.start+'.webp?v=20270103v203');});
  const moves=[...document.querySelectorAll('.rmove-cell')].sort((a,b)=>a.dataset.move-b.dataset.move);
  const empties=[...document.querySelectorAll('.rscore-empty')];
  const rings=[...document.querySelectorAll('.rcount-ring')];
  const sb=$('rScoreBlue'),sr=$('rScoreRed'),win=$('rScoreWin'),scap=$('rScoreCap');
  let b=45,r=25;
  if(sb)sb.textContent='45';if(sr)sr.textContent='25';if(win)win.hidden=true;
  if(scap)scap.textContent=t('rScoreCap');
  rings.forEach(x=>x.classList.remove('on'));
  empties.forEach(x=>x.classList.remove('gone'));
  moves.forEach(cell=>{cell.classList.add('rfill-reset','rfill-pending');cell.classList.remove('rfill-in');});
  void document.body.offsetWidth;
  moves.forEach(cell=>cell.classList.remove('rfill-reset'));
  // STEP3: place -> flip neighbours -> both scores change.
  const scoreMoveTimes=[1100,3200,5300],flipDelay=480,scoreDelay=950;
  moves.forEach((cell,i)=>{
    rulesTimers.push(setTimeout(()=>{
      const empty=empties.find(x=>x.dataset.move===cell.dataset.move);
      if(empty)empty.classList.add('gone');
      cell.classList.remove('rfill-pending');cell.classList.add('rfill-in');
      const ring=rings[cells.indexOf(cell)];if(ring)ring.classList.add('on');
    },scoreMoveTimes[i]));
    rulesTimers.push(setTimeout(()=>{
      scoreFlips.filter(g=>g.dataset.flips.split(',').includes(String(i+1))).forEach(g=>{
        void g.getBBox;g.classList.add('flip-anim');
        const ring=rings[cells.indexOf(g)];if(ring)ring.classList.add('on');
        rulesTimers.push(setTimeout(()=>{g.querySelector('.rscore-flip-img')
          .setAttribute('href','/img/tile-'+cell.dataset.owner+'.webp?v=20270103v203');},325));
      });
      if(scap)scap.textContent=t('rScoreFlipCap',{name:cell.dataset.owner==='blue'?'Blu':'Rex',
        val:cell.dataset.val,flip:cell.dataset.flip,gain:cell.dataset.gain,
        opp:cell.dataset.owner==='blue'?'Rex':'Blu',loss:cell.dataset.loss});
    },scoreMoveTimes[i]+flipDelay));
    rulesTimers.push(setTimeout(()=>{
      if(cell.dataset.owner==='blue'){b+=+cell.dataset.gain;r-=+cell.dataset.loss;}
      else{r+=+cell.dataset.gain;b-=+cell.dataset.loss;}
      if(sb){sb.textContent=b;sb.classList.remove('score-pop');void sb.offsetWidth;sb.classList.add('score-pop');}
      if(sr){sr.textContent=r;sr.classList.remove('score-pop');void sr.offsetWidth;sr.classList.add('score-pop');}
    },scoreMoveTimes[i]+scoreDelay));
  });
  rulesTimers.push(setTimeout(()=>{
    if(scap)scap.textContent='Blu 56 · Rex 44';
    if(win)win.hidden=false;
  },7000));
  rulesTimers.push(setTimeout(()=>{void atk.getBBox;atk.classList.add('hex-drop-in');},350));
  rulesTimers.push(setTimeout(()=>{void pulse.getBBox;pulse.classList.add('pulse-ring');},1100));
  rulesTimers.push(setTimeout(()=>{
    if(stage){stage.textContent=t('rStageFlip');stage.setAttribute('fill','#7eeeff');}
    flips.forEach((g,i)=>rulesTimers.push(setTimeout(()=>{
      void g.getBBox;g.classList.add('flip-anim');
      setTimeout(()=>{g.querySelector('.rflip-img').setAttribute('href','/img/tile-blue.webp?v=20270103v203');
        if(fb[i])fb[i].setAttribute('opacity','1');},325);
    },i*220)));
  },1900));
  rulesTimers.push(setTimeout(()=>{
    if(stage){stage.textContent=t('rStageKeep');stage.setAttribute('fill','#fda4af');}
    keeps.forEach(g=>g.classList.add('keep-pulse'));
    kb.forEach(g=>g.setAttribute('opacity','1'));
  },3600));
  rulesTimers.push(setTimeout(rulesDemo,9200));
}
function rulesSyncText(){
  document.querySelectorAll('[data-reach]').forEach(el=>{
    el.textContent=t('rEach',{n:el.dataset.reach});});
  const cap=$('rStep1Cap');if(cap)cap.textContent=t('rStep1cap');
}
if($('rTutorialBtn'))$('rTutorialBtn').onclick=()=>startTutorial();
window.window.addEventListener&&window.addEventListener('hex-lang-change',()=>{rulesSyncText();if(typeof setTimeout==='function')rulesDemo();if(tutorial)renderTutorial();});
rulesSyncText();if(typeof setTimeout==='function')rulesDemo();

async function api(path,body){
  const r=await fetch(path,{method:body?'POST':'GET',credentials:'same-origin',
    headers:{'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined});
  const d=await r.json().catch(()=>({}));
  if(!r.ok){const e=new Error(d.error||d.message||('HTTP '+r.status));e.data=d;throw e;}
  return d;
}
let histShown=3, histShownFor=null;
let currentUser=null, authProviders={}, profileRefreshedFor=null;
let leavePromptShown=false, suppressLeavePrompt=false, lastGuestLevel=null;
const providerLabel=p=>p==='email'?t('emailWord'):p==='guest'?t('guest'):p==='google'?'Google':'Apple';
function friendlyError(msg){
  const map={out_of_energy:t('outEnergy'),opponent_out_of_energy:t('outEnergyOpponent'),game_not_finished:t('draw'),tickets_full:t('outEnergy'),room_not_found:t('roomGone'),room_closed:(window.flowText?window.flowText('roomClosedMsg'):t('roomGone')),forfeit_not_available:t('oppTurn'),
    room_full:t('roomGone'),waiting_for_opponent:t('waitingJoin'),
    game_finished:t('draw'),not_your_turn:t('oppTurn'),
    card_not_in_hand:t('pickCard'),cell_occupied:t('coachSelected'),
    cell_not_found:t('coachSelected'),not_enough_tokens:t('errNotEnoughTokens'),
    shop_not_configured:t('shopSoon'),guest_must_bind:t('buyGuest'),
    player_not_found:t('friendNotFound'),multiple_matches:t('friendMultiple'),
    cannot_add_self:t('friendSelf'),not_friends:t('friendNotFound'),
    room_not_waiting:t('friendJoinDeclined'),room_started:t('friendRoomStartedSpectate'),room_not_in_game:t('spectateUnavailable'),
    cannot_spectate_own_game:t('spectateUnavailable'),spectators_full:t('spectateUnavailable'),
    login_required:t('buyLogin'),
    room_password_required:t('errRoomPasswordRequired'),room_password_wrong:t('errRoomPasswordWrong'),
    room_password_invalid:t('errRoomPasswordInvalid')};
  return map[msg]||t('serverFail');
}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

// v201: battle spectator line shows count only. Long-press (450ms,
// same as special-card info) opens the spectator name list; names are
// never printed inline, so a full 20-spectator room cannot overflow.
let spectatorListShownAt=0;
function closeSpectatorList(){
  const overlay=document.getElementById('spectatorListOverlay');
  if(overlay)overlay.hidden=true;
}
function showSpectatorList(){
  const names=(state&&state.spectators||[]).map(sp=>sp.name).filter(Boolean);
  if(!names.length){closeSpectatorList();return;}
  let overlay=document.getElementById('spectatorListOverlay');
  if(!overlay){
    overlay=document.createElement('div');
    overlay.id='spectatorListOverlay';
    overlay.className='special-info-overlay spectator-list-overlay';
    overlay.hidden=true;
    overlay.innerHTML='<div class="special-info-card spectator-list-card" role="dialog" aria-modal="true" aria-labelledby="spectatorListTitle"><button type="button" class="special-info-close spectator-list-close" aria-label="Close">×</button><h3 id="spectatorListTitle" class="spectator-list-title"></h3><ul class="spectator-list"></ul></div>';
    document.body.appendChild(overlay);
    overlay.addEventListener('click',e=>{
      if(Date.now()-spectatorListShownAt<800)return;
      if(e.target===overlay)closeSpectatorList();
    });
    overlay.querySelector('.spectator-list-close').addEventListener('click',()=>{
      if(Date.now()-spectatorListShownAt>=800)closeSpectatorList();
    });
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!overlay.hidden)closeSpectatorList();
    });
  }
  overlay.querySelector('.spectator-list-title').innerHTML=
    '<img class="btn-eye-icon spectator-list-eye" src="/img/icon-spectate.png" alt="" aria-hidden="true"><span>'+
    esc(t('spectatorsListTitle'))+' ('+names.length+')</span>';
  const list=overlay.querySelector('.spectator-list');
  list.textContent='';
  for(const name of names){
    const li=document.createElement('li');li.textContent=name;list.appendChild(li);
  }
  if(overlay.hidden)spectatorListShownAt=Date.now();
  overlay.hidden=false;
}
function attachSpectatorLongPress(el){
  if(!el||el.dataset.longPressBound)return;
  el.dataset.longPressBound='1';
  let timer=null,startX=0,startY=0;
  const clear=()=>{if(timer){clearTimeout(timer);timer=null;}};
  el.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button!==0)return;
    startX=e.clientX;startY=e.clientY;clear();
    timer=setTimeout(showSpectatorList,450);
  });
  el.addEventListener('pointermove',e=>{
    if(Math.hypot(e.clientX-startX,e.clientY-startY)>10)clear();
  });
  ['pointerup','pointercancel','pointerleave'].forEach(ev=>
    el.addEventListener(ev,clear));
  el.addEventListener('contextmenu',e=>e.preventDefault());
  el.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();showSpectatorList();}
  });
}
// Bottom-nav views: home is play-first; profile/shop/offers/help are
// separate screens so the lobby is never one long scroll.
function showView(name){
  document.body.dataset.view=name;
  for(const v of ['home','profile','shop','offers','help'])
    $('view-'+v).classList.toggle('hidden',v!==name);
  document.querySelectorAll('#bottomNav .navbtn').forEach(b=>{
    b.classList.toggle('active',b.dataset.view===name);
    if(b.dataset.view===name)b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');});
  window.scrollTo({top:0}); $('lobby').scrollTop=0; // unified frame: content scroll resets per view
  window.dispatchEvent(new CustomEvent('hex-view-change',{detail:name})); // flow syncs lobby art same frame, no flash
}
document.querySelectorAll('#bottomNav .navbtn').forEach(b=>
  b.onclick=()=>showView(b.dataset.view));
$('playerBar').onclick=()=>showView('profile');
// Player-facing login state: only configured methods get active buttons.
// Unconfigured methods never appear as grey disabled buttons (players read
// those as broken); they collapse into one small "即將推出" note.
function authUiState(providers,u){
  const bound=p=>!!(u&&u.providers.includes(p));
  const show={google:!!providers.google&&!bound('google'),
    apple:!!providers.apple&&!bound('apple'),
    email:!!providers.email&&!bound('email')};
  const anyFormal=show.google||show.apple||show.email;
  const anyConfigured=!!(providers.google||providers.apple||providers.email);
  const rewardClaimed=!!(u&&u.bindingRewardClaimed);
  // Unconfigured providers are not choices and are not named in player UI
  // (Apple/Google/email code stays server-side for later activation).
  return {show,anyFormal,anyConfigured,
    comingSoon:!anyConfigured&&!rewardClaimed?t('formalSoonReward'):'',
    guest:!u,rewardClaimed,rewardEligible:!rewardClaimed,rewardTokens:100,
    rewardText:rewardClaimed?t('rewardClaimed')
      :anyConfigured?t('reward'):t('formalSoonReward')};
}
// Guest progress worth protecting: any XP/level/match, or tokens/credits
// changed from the starter state. Bound accounts and fresh guests: no prompt.
function guestHasProgress(u){
  if(!u||!u.guestOnly) return false;
  if(typeof u.hasProgress==='boolean') return u.hasProgress;
  return (u.xp||0)>0||(u.level||1)>1||
    (u.wins||0)+(u.losses||0)+(u.draws||0)>0||(u.history||[]).length>0||
    (u.matchCount||0)>0||u.tokens!==300||(u.revealCredits||0)>0||
    (u.unlockedSpecials||[]).length>0;
}
function guestProgressText(u){
  const record=(u.wins||0)+(u.losses||0)+(u.draws||0)>0
    ?' · '+t('record',{w:u.wins||0,l:u.losses||0,d:u.draws||0}):'';
  return t('guestProgress',{level:u.level||1,xp:u.xp||0,record});
}
let guestPopKey=null,guestPopDismissed=false;
function updateGuestReminders(){
  const u=currentUser, show=guestHasProgress(u);
  const banner=$('guestBanner'), gameBox=$('guestGameReminder');
  if(banner){
    banner.classList.toggle('hidden',!show);
    if(show){
      $('guestBannerText').textContent=guestProgressText(u);
      const ui=authUiState(authProviders,u);
      const actions=[];
      if(ui.show.google)actions.push('<a class="authbtn" data-bind-link href="/auth/google?device='+encodeURIComponent(deviceId)+'">'+t('bindGoogleKeep')+'</a>');
      if(ui.show.apple)actions.push('<a class="authbtn" data-bind-link href="/auth/apple?device='+encodeURIComponent(deviceId)+'">'+t('bindAppleKeep')+'</a>');
      if(ui.show.email)actions.push('<button class="authbtn" type="button" data-bind-email>'+t('bindEmailKeep')+'</button>');
      if(!actions.length)actions.push('<span class="authnote">'+t('formalSoon')+'</span>');
      $('guestBannerActions').innerHTML=actions.join('');
    }
  }
  if(gameBox){
    const finished=!!(state&&state.gameStatus==='finished'&&!tutorial);
    const popKey=finished?(state.code||state.mode||'game')+':'+(state.finishedAt||state.moveCount||''):null;
    if(popKey!==guestPopKey){guestPopKey=popKey;guestPopDismissed=false;}
    gameBox.classList.toggle('hidden',!(show&&finished&&!guestPopDismissed));
    if(show&&finished)$('guestGameReminderText').textContent=
      t('gameFinishedGuest',{text:guestProgressText(u)});
  }
}
// Native leave confirmation for guests with progress. Browsers usually show
// their own generic wording and ignore custom text, but the prompt itself
// gives the player a chance to stay and bind. Shown at most once per page
// session (choosing "stay" must not nag on every later navigation attempt),
// and never for bound accounts or guests with no progress. Navigating to a
// login/bind provider is not "leaving", so those clicks suppress it.
window.addEventListener('beforeunload',e=>{
  if(suppressLeavePrompt||leavePromptShown||!guestHasProgress(currentUser))return;
  leavePromptShown=true;
  e.preventDefault();
  e.returnValue=t('leavePrompt');
  return e.returnValue;
});
document.addEventListener('click',e=>{
  if(e.target.closest('[data-bind-link],#googleBtn,#appleBtn'))suppressLeavePrompt=true;
  if(e.target.closest('[data-bind-email]')){
    showView('profile');
    const input=$('emailInput');
    if(input)setTimeout(()=>input.focus(),60);
  }
});
function renderAuth(){
  const u=currentUser;
  const ui=authUiState(authProviders,u);
  for(const [id,key,label] of [['googleBtn','google','Google'],['appleBtn','apple','Apple']]){
    const el=$(id);
    el.textContent=t(!u?(key==='google'?'googleNew':'appleNew'):(key==='google'?'googleBind':'appleBind'));
    el.classList.toggle('hidden',!ui.show[key]);
  }
  $('authButtons').classList.toggle('hidden',!(ui.show.google||ui.show.apple));
  $('emailBox').classList.toggle('hidden',!ui.show.email);
  $('emailLabel').textContent=t(!u?'emailNew':'emailBind');
  $('emailBtn').textContent=t(u?'sendBindLink':'sendLoginLink');
  $('emailBtn').disabled=false;
  $('newAccountTitle').textContent=t(!u?'newAccount':(u.guestOnly?'bindFormal':'bindOther'));
  $('newAccountTitle').classList.toggle('hidden',!ui.anyFormal);
  const rewardBox=$('bindingRewardBox');
  rewardBox.textContent=ui.rewardText;
  rewardBox.classList.toggle('claimed',ui.rewardClaimed);
  $('guestBtn').classList.toggle('hidden',!ui.guest);
  $('guestNote').classList.toggle('hidden',!ui.guest);
  $('guestChoice').classList.toggle('hidden',!ui.guest);
  // Home choices stay compact: guest vs new account before login,
  // bind-for-reward while guest, hidden once formally bound + claimed.
  const choices=$('accountChoices');
  const showChoices=!u||u.guestOnly||(ui.rewardEligible&&ui.anyFormal);
  choices.classList.toggle('hidden',!showChoices);
  $('homeGuestBtn').classList.toggle('hidden',!!(u&&!u.guestOnly));
  $('homeGuestBtn').textContent=t(u&&u.guestOnly?'guestTrying':'guestTry');
  // No configured provider -> no new-account button implying login is open.
  $('homeNewAccountBtn').classList.toggle('hidden',!ui.anyFormal);
  choices.style.gridTemplateColumns=ui.anyFormal?'': '1fr';
  $('homeNewAccountBtn').textContent=t(!u?'newAccountReward':'bindRewardBtn');
  $('comingSoon').textContent=ui.comingSoon;
  $('comingSoon').classList.toggle('hidden',!ui.comingSoon);
  $('logoutBtn').classList.toggle('hidden',!u);
  if(!u){
    $('authStatus').textContent=t(ui.anyFormal?'authChoose':'authGuestFirst');
    $('boundBox').innerHTML=''; $('profileBox').innerHTML='';
    updateGuestReminders();
    $('offersList').innerHTML='<div>'+t('offersEmptyLogin')+'</div>';
    loadShop();
    $('playerName').textContent=$('name').value||t('player');
    $('playerStatus').textContent=t('notLoggedIn');
    $('wallet').textContent=t('tapPlay');
    updateFriendsUi();
    return;
  }
  $('authStatus').textContent=t(u.guestOnly?'guestPlaying':'loggedIn')+'：'+(u.name||t('player'))+
    (u.email?'（'+u.email+'）':'')+
    (u.guestOnly?t(ui.anyFormal?'guestBindNote':'guestLaterNote'):'');
  $('boundBox').innerHTML=u.providers.filter(p=>p!=='guest').map(p=>
    `<span class="chip">${t('bound',{provider:providerLabel(p)})}</span>`).join('');
  const pct=u.xpForNextLevel?Math.min(100,Math.round(u.xpIntoLevel/u.xpForNextLevel*100)):100;
  const histAll=u.history||[];
  if(histShownFor!==u.id){histShownFor=u.id;histShown=3;}
  const hist=histAll.slice(0,histShown).map(h=>{
    const d=new Date(h.at), date=isNaN(d)?'':d.toLocaleDateString(window.I18N.lang);
    const res=h.result==='win'||h.result==='draw'||h.result==='loss'?t(h.result==='win'?'win':h.result==='draw'?'drawWord':'loss'):'';
    const opp=h.opponentType==='ai'?t('computer'):h.opponentType==='local'?t('localOpponent'):esc(h.opponentName||t('player'));
    return `<li>${date} · ${res} ${Number.isFinite(h.scoreFor)?h.scoreFor:0}:${Number.isFinite(h.scoreAgainst)?h.scoreAgainst:0} ${t('vs')} ${opp} (${t(h.boardSize===50?'long':h.boardSize===36?'medium':'short')}) · +${Number.isFinite(h.xpEarned)?h.xpEarned:0} XP${h.tokensEarned?' · +'+h.tokensEarned+' '+t('tokens'):''}</li>`;
  }).join('');
  $('profileBox').innerHTML=
    `<div>Lv ${Number.isFinite(u.level)?u.level:1} · ${Number.isFinite(u.xp)?u.xp:0} XP${u.xpForNextLevel?t('levelProgress',{n:u.xpForNextLevel-(u.xpIntoLevel||0)}):t('maxLevel')}</div>`+
    `<div class="xpbar"><i style="width:${pct}%"></i></div>`+
    `<div>${t('record',{w:u.wins||0,l:u.losses||0,d:u.draws||0})}</div>`+
    (hist?`<div class="historyhead"><span>${t('recent')}</span>${histAll.length>3?`<button type="button" id="histToggle" class="histbtn" aria-expanded="${histShown>3}" aria-label="${t(histShown>3?'collapseHistory':'expandHistory')}">${histShown>3?'▲':'▼'}</button>`:''}</div><ul class="history">${hist}</ul>${histShown>=10&&histShown<histAll.length?`<button type="button" id="histMore" class="histmore">${t('showMore')}</button>`:''}`:'<div>'+t('noHistory')+'</div>');
  const ht=$('histToggle'); if(ht)ht.onclick=()=>{histShown=histShown>3?3:10;renderAuth();};
  const hm=$('histMore'); if(hm)hm.onclick=()=>{histShown+=10;renderAuth();};
  $('playerName').textContent=u.name||t('player');
  $('playerStatus').textContent=t(u.guestOnly?'guest':'loggedIn');
  $('wallet').textContent=`Lv ${Number.isFinite(u.level)?u.level:1} · 🎟️${Number.isFinite(u.energy)?u.energy:0}/${Number.isFinite(u.energyCap)?u.energyCap:5} · 🪙${Number.isFinite(u.tokens)?u.tokens:0}`+
    (u.revealCredits?' · '+t('revealCredits',{n:u.revealCredits}):'');
  loadOffers(); loadShop();
  updateFriendsUi();
  updateGuestReminders();
  if(u.name&&u.name!=='玩家'&&!$('name').value)$('name').value=u.name;
}

const offerLabel=type=>t({token_grant:'offerToken',energy_grant:'offerEnergy',discount_coupon:'offerDiscount',free_reveal:'offerReveal',special_unlock:'offerSpecial'}[type]||'offerToken');

let shopCurrency='hkd', shopData=null;
const fmtPrice=(minor,cur)=>{const n=Number.isFinite(Number(minor))?Number(minor):0;return cur==='hkd'?'HK$'+(n/100).toFixed(2):'NT$'+(n/100).toFixed(0);};
const SHOP_OPEN=false; // Online build: shop page coming-soon only; bottom nav stays 商店.
window.HEX_SHOP_OPEN=SHOP_OPEN;
function applyShopLabels(){if(SHOP_OPEN)return;const soon=t('comingSoonBtn');document.querySelectorAll('[data-i18n="shopTitle"]').forEach(e=>e.textContent='🛒 '+soon);document.querySelectorAll('[data-i18n="shopHeading"]').forEach(e=>e.textContent=soon);}
window.addEventListener&&window.addEventListener('hex-lang-change',()=>{try{applyShopLabels();}catch(e){}});
async function loadShop(){
  applyShopLabels();
  if(!SHOP_OPEN){$('shopMode').classList.add('hidden');$('shopNote').textContent=t('shopSoon');$('shopCurrency').classList.add('hidden');$('couponRow').classList.add('hidden');$('shopList').innerHTML='';$('shopMsg').textContent='';$('myOrders').innerHTML='';return;}
  $('shopCurrency').classList.remove('hidden');$('couponRow').classList.remove('hidden');
  try{
    shopData=await api('/api/shop');
    const mode=$('shopMode');
    if(shopData.testMode){mode.textContent=t('testMode');mode.classList.remove('hidden');}
    else mode.classList.add('hidden');
    if(!shopData.configured){
      $('shopNote').textContent=t('shopSoon');
    } else if(!currentUser){
      $('shopNote').textContent=t('shopLogin');
    } else if(currentUser.guestOnly){
      $('shopNote').textContent=t('shopGuest');
    } else {
      $('shopNote').textContent=t('shopBuyNote')+
        (currentUser.passActive&&!isNaN(new Date(currentUser.passUntil))?t('passUntil',{date:new Date(currentUser.passUntil).toLocaleDateString(window.I18N.lang)}):'');
    }
    const productText=pr=>{
      const known={pack_small:['productPackSmall','productPackSmallDesc'],
        pack_large:['productPackLarge','productPackLargeDesc'],
        energy_refill:['productEnergy','productEnergyDesc'],
        reveal_pack:['productReveal','productRevealDesc'],
        pass_monthly:['productPass','productPassDesc']}[pr.id];
      return known?{name:t(known[0]),description:t(known[1])}
        :{name:pr.name,description:pr.description||''};};
    $('shopList').innerHTML=(shopData.products||[]).map(pr=>{
      const pt=productText(pr);
      const price=pr.prices&&pr.prices[shopCurrency];
      const grants=[pr.tokens?pr.tokens+' '+t('tokens'):'',pr.energy?'🎟️ +'+pr.energy:'',
        pr.revealCredits?t('revealCredits',{n:pr.revealCredits}):'',
        pr.passDays?'Pass '+pr.passDays+'d':''].filter(Boolean).join(' · ');
      const canBuy=shopData.configured&&price;
      return `<div class="wallet"><b>${esc(pt.name)}</b> — ${price?fmtPrice(price,shopCurrency):t('noPrice')}
        <div>${esc(pt.description)}</div><div>${esc(grants)}</div>
        <button class="authbtn" type="button" data-buy="${esc(pr.id)}" ${canBuy?'':'disabled'} style="margin-top:6px">
        ${shopData.configured?t('buy'):t('comingSoonBtn')}</button></div>`;
    }).join('')||'<div>'+t('noProducts')+'</div>';
    if(currentUser&&!currentUser.guestOnly){
      try{ const od=await api('/api/shop/orders');
        $('myOrders').innerHTML=(od.orders||[]).length
          ?'<div><b>'+t('myOrders')+'</b></div>'+od.orders.map(o=>
            `<div class="wallet">${isNaN(new Date(o.createdAt))?'':new Date(o.createdAt).toLocaleDateString(window.I18N.lang)} · ${esc(o.productName||o.productId)} · ${esc(t({pending:'orderPending',paid:'orderPaid',cancelled:'orderCancelled',refunded:'orderRefunded',checkout_failed:'orderFailed'}[o.status]||'orderPending'))} · ${fmtPrice(o.amountTotal||0,o.currency||'hkd')}</div>`).join('')
          :'';
      }catch(e){}
    } else $('myOrders').innerHTML='';
    const q=new URLSearchParams(location.search);
    if(q.get('shop')==='success')$('shopMsg').textContent=t('shopSuccess');
    if(q.get('shop')==='cancelled')$('shopMsg').textContent=t('shopCancelled');
  }catch(e){ $('shopNote').textContent=t('shopLoadFail'); }
}
$('shopCurrency').addEventListener('click',e=>{
  const b=e.target.closest('[data-cur]'); if(!b)return;
  shopCurrency=b.dataset.cur;
  document.querySelectorAll('#shopCurrency .tab').forEach(el=>el.classList.toggle('active',el===b));
  loadShop();
});
$('shopList').addEventListener('click',async e=>{
  if(!SHOP_OPEN)return;
  const btn=e.target.closest('[data-buy]'); if(!btn||btn.disabled)return;
  if(!currentUser){$('shopMsg').textContent=t('buyLogin');showView('profile');return;}
  if(currentUser.guestOnly){$('shopMsg').textContent=t('buyGuest');showView('profile');return;}
  btn.disabled=true; $('shopMsg').textContent=t('openingPay');
  try{
    const d=await api('/api/shop/checkout',{productId:btn.dataset.buy,
      currency:shopCurrency,couponCode:$('couponInput').value.trim()||undefined});
    location.href=d.url;
  }catch(err){ btn.disabled=false;
    $('shopMsg').textContent=t('buyFail',{msg:friendlyError(err.message)}); }
});

async function loadOffers(){
  if(!currentUser) return;
  try{
    const d=await api('/api/offers');
    const rows=(d.offers||[]).map(o=>{
      const detail=o.type==='discount_coupon'
        ?(o.discountType==='percent'?t('discountPercent',{n:o.discountValue||0}):t('discountOff',{n:o.discountValue||0}))
        :o.type==='special_unlock'?(UNLOCK_IDS.includes(o.specialId)?esc(t('special'+o.specialId.replace(/^./,c=>c.toUpperCase()))):''):(Number.isFinite(o.amount)?o.amount:'');
      const end=o.endsAt&&!isNaN(new Date(o.endsAt))?t('expires',{date:new Date(o.endsAt).toLocaleDateString(window.I18N.lang)}):'';
      if(o.claimed) return `<div class="wallet">${esc(o.name)} (${offerLabel(o.type)} ${detail}) — ${t('claimed')}${o.coupon?t('couponLabel',{code:esc(o.coupon.code)}):''}</div>`;
      return `<div class="wallet"><b>${esc(o.name)}</b> (${offerLabel(o.type)} ${detail})${end}
        ${o.hasPromoCode?`<input data-promo="${o.id}" placeholder="${t('promoPlaceholder')}" style="margin-top:6px">`:''}
        <button class="authbtn" type="button" data-claim="${o.id}" style="margin-top:6px">${t('claimOffer')}</button></div>`;
    }).join('');
    $('offersList').innerHTML=rows||'<div>'+t('noOffers')+'</div>';
  }catch(e){ /* offers are optional in lobby */ }
}
$('offersList').addEventListener('click',async e=>{
  const btn=e.target.closest('[data-claim]'); if(!btn) return;
  const input=document.querySelector(`[data-promo="${btn.dataset.claim}"]`);
  try{
    const d=await api(`/api/offers/${btn.dataset.claim}/claim`,
      {code:input?input.value:undefined});
    currentUser=d.user; renderAuth(); sfx('gift');
    $('offersMsg').textContent=t('offerClaimedMsg');
  }catch(err){ $('offersMsg').textContent=t('offerFail',{msg:friendlyError(err.message)}); }
});
async function refreshWallet(){
  try{ const d=await api('/api/auth/me');
    const prevLevel=lastGuestLevel;
    currentUser=d.user; authProviders=d.providers||{};
    if(currentUser&&currentUser.guestOnly){
      if(prevLevel!==null&&currentUser.level>prevLevel)
        $('authMsg').textContent=t('levelUpGuest',{level:currentUser.level});
      lastGuestLevel=currentUser.level;
    } else lastGuestLevel=null;
    renderAuth();
    showLevelNotices(currentUser);
  }catch(e){ $('wallet').textContent=t('serverFail'); }
}
$('guestBtn').onclick=async()=>{
  try{ const d=await api('/api/auth/guest',{name:$('name').value||undefined,deviceId});
    currentUser=d.user; renderAuth(); refreshWallet();
    $('authMsg').textContent=t('guestStarted');
  }catch(e){ $('authMsg').textContent=t('guestFail',{msg:e.message}); }
};
$('homeGuestBtn').onclick=()=>{
  if(currentUser&&currentUser.guestOnly){ showView('profile'); return; }
  if(!currentUser)$('guestBtn').click();
};
$('homeNewAccountBtn').onclick=()=>showView('profile');
$('name').addEventListener('change',async()=>{
  const name=$('name').value.trim(); rememberName(name);
  if(!currentUser){$('playerName').textContent=name||t('player');return;}
  try{const d=await api('/api/auth/name',{name});currentUser=d.user;renderAuth();
    $('authMsg').textContent=t('nameSaved');}catch(e){$('authMsg').textContent=t('serverFail');}
});
$('logoutBtn').onclick=async()=>{
  if(guestHasProgress(currentUser)&&
     !await hexConfirm(t('logoutConfirm'),{danger:true}))return;
  suppressLeavePrompt=true;
  await api('/api/auth/logout',{}); currentUser=null;
  if(isManx2Name($('name').value)){$('name').value='';localStorage.removeItem('hexName');
    try{const op=JSON.parse(localStorage.getItem('hexOfflineProfile')||'null');
      if(op&&isManx2Name(op.name))localStorage.removeItem('hexOfflineProfile');}catch(e){}}
  renderAuth();
  $('authMsg').textContent=t('loggedOut');
};
$('googleBtn').href='/auth/google?device='+encodeURIComponent(deviceId);
$('appleBtn').href='/auth/apple?device='+encodeURIComponent(deviceId);
$('emailBtn').onclick=async()=>{
  const email=$('emailInput').value.trim();
  if(!email){ $('authMsg').textContent=t('enterEmail'); return; }
  try{ const d=await api('/api/auth/email/request',{email,deviceId});
    if(d.devLink){ $('authMsg').innerHTML='<a href="'+esc(d.devLink)+'">'+t('devLink')+'</a>'; }
    else $('authMsg').textContent=t('linkSent',{email});
  }catch(e){ $('authMsg').textContent=
    e.message==='email_not_configured'?t('emailSoon'):
    e.message==='provider_already_bound'?t('alreadyBoundEmail'):
    e.message==='bad_email'?t('badEmail'):
    e.message==='too_many_requests'?t('tooMany'):
    t('emailFail'); }
};
// auth redirect results + merge confirmation
(function(){
  const q=new URLSearchParams(location.search);
  const err=q.get('auth_error'), ok=q.get('auth'), merge=q.get('merge');
  const msgs={provider_conflict:t('providerConflict'),
    provider_already_bound:t('providerAlready'),
    magic_link_expired:t('magicExpired'),
    google_cancelled_or_expired:t('googleCancelled'),
    apple_cancelled_or_expired:t('appleCancelled'),
    google_failed:t('googleFailed'), apple_failed:t('appleFailed')};
  if(err&&msgs[err])$('authMsg').textContent=msgs[err];
  if(ok)$('authMsg').textContent=t(q.get('binding_reward')?'bindSuccessReward':'loginSuccess');
  if(merge){
    $('mergeBox').classList.remove('hidden');
    $('mergeConfirmBtn').onclick=async()=>{
      try{ const d=await api('/api/auth/merge/confirm',{mergeId:merge});
        currentUser=d.user; $('mergeBox').classList.add('hidden'); renderAuth();
        $('authMsg').textContent=t(d.bindingReward?'mergeDoneReward':'mergeDone');
      }catch(e){ $('authMsg').textContent=t('mergeFail',{msg:e.message}); }
    };
    $('mergeCancelBtn').onclick=async()=>{
      await api('/api/auth/merge/cancel',{mergeId:merge}).catch(()=>{});
      $('mergeBox').classList.add('hidden');
      $('authMsg').textContent=t('mergeCancelled');
    };
  }
  if(err||ok||merge){ showView('profile');
    history.replaceState(null,'',location.pathname); }
})();
document.querySelectorAll('[data-mode]').forEach(el=>el.onclick=()=>{
  document.querySelectorAll('[data-mode]').forEach(x=>{x.classList.remove('active');
    x.setAttribute('aria-pressed','false');});
  el.classList.add('active'); el.setAttribute('aria-pressed','true'); mode=el.dataset.mode;
  $('joinBox').style.display=mode==='room'?'':'none';
  $('createBtn').textContent=t(mode==='room'?'startRoom':mode==='ai'?'startAI':'startLocal');
});

let recovering=false;
async function recoverRoom(){
  // Server restarted/deployed mid-game and lost the in-memory room:
  // exchange the signed resume token for a fresh identical ai/local
  // game instead of stranding the player on a dead board.
  if(recovering||!session||!session.resumeToken)return false;
  recovering=true;
  try{
    const d=await api('/api/rooms/resume',
      {resumeToken:session.resumeToken,name:$('name').value,deviceId});
    enterGame(d);
    $('gameMsg').textContent=t('roomGone');
    return true;
  }catch(e){ return false; }
  finally{ recovering=false; }
}
function enterGame(d){
  session=d; state=d.state; selected=null;
  $('lobby').classList.add('hidden'); $('game').classList.remove('hidden');
  document.body.classList.add('in-game');
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  window.scrollTo(0,0);
  render(); clearInterval(poll);
  if(d.offline)return;
  poll=setInterval(async()=>{ try{
    const token=currentToken();
    const r=await api(`/api/rooms/${session.code}?token=${token}`);
    state=r.state; render();
  }catch(e){ if(e.message==='room_not_found') recoverRoom();
    else if(e.message==='room_closed'){ clearInterval(poll);
      suppressRoomLeave=true; $('leaveBtn').click();
      $('lobbyMsg').textContent=friendlyError('room_closed'); } } },1500);
}
function currentToken(){
  if(state&&state.mode==='local'&&state.turn==='red'&&session.localRedToken) return session.localRedToken;
  return session.token;
}
function isSpectator(){ return !!(session&&session.spectator); }
function myColor(){
  if(isSpectator()) return null;
  if(state.mode==='local') return state.turn;
  return session.color;
}
// No battle counts left: offer 500 tokens to refill 1, then retry once.
async function offerTicketRefill(retry){
  if(!await hexConfirm(t('buyTicketPrompt')))return false;
  const d=await api('/api/tickets/buy',{});
  if(d.account)currentUser=d.account;
  refreshWallet();
  await retry();
  return true;
}
$('createBtn').onclick=async()=>{
  if($('createBtn').disabled)return; $('createBtn').disabled=true;
  const roomPassword=mode==='room'?($('createRoomPassword')?.value.trim()||''):'';
  if(roomPassword&&(roomPassword.length<4||roomPassword.length>20)){
    $('lobbyMsg').textContent=t('errRoomPasswordInvalid');
    if(window.hexOpenPwDialog)window.hexOpenPwDialog(); return; }
  try{ rememberName($('name').value);
    if(window.HexOffline&&HexOffline.isOffline()){ if(mode==='room')throw new Error('no_network'); enterGame(HexOffline.start(mode)); return; }
    const d=await api('/api/rooms',{name:$('name').value,deviceId,mode,roomPassword,
      sizeKey:$('size').value,specialMode:$('special').value,dealOrder:$('dealOrder')?.value||'random',aiDifficulty:$('aiDifficulty')?.value||'medium'});
    enterGame(d);
    if(mode==='room') $('gameMsg').textContent=t('waitingRoomMsg',{type:t(d.state&&d.state.privateRoom?'privateRoom':'publicRoom'),code:d.code});
  }catch(e){
    if(e.message==='out_of_energy'){
      $('createBtn').disabled=false;
      try{ if(await offerTicketRefill(()=>$('createBtn').onclick()))return; }
      catch(e2){ $('lobbyMsg').textContent=friendlyError(e2.message); return; }
      $('lobbyMsg').textContent=t('outEnergy');
    }else $('lobbyMsg').textContent=t('startFail',{msg:friendlyError(e.message)});
  }
  finally{ $('createBtn').disabled=false; }
};
$('joinBtn').onclick=async()=>{
  const code=($('fCode')?.value||$('joinCode').value).trim().toUpperCase(); $('joinCode').value=code;
  if(!/^[A-Z0-9]{6}$/.test(code)){
    const m=t('joinFail',{msg:t('joinPlaceholder')}); $('lobbyMsg').textContent=m; if($('joinMsg'))$('joinMsg').textContent=m;
    ($('fCode')||$('joinCode')).focus(); return; }
  if($('joinBtn').disabled)return; $('joinBtn').disabled=true;
  try{ rememberName($('name').value);
    const d=await api(`/api/rooms/${code}/join`,{name:$('name').value,deviceId,
      roomPassword:$('joinRoomPassword')?.value.trim()||''});
    $('joinDialog')?.close(); enterGame(d);
  }catch(e){
    if(e.message==='room_full'){
      // v156: third party can only spectate, never take a seat.
      try{ const d=await spectateWithPassword(code,
          $('joinRoomPassword')?.value.trim()||'',false);
        if(!d)return;
        $('joinDialog')?.close(); enterGame(d); return;
      }catch(e2){ const m=t('joinFail',{msg:friendlyError(e2.message)});
        $('lobbyMsg').textContent=m; if($('joinMsg'))$('joinMsg').textContent=m; return; }
    }
    if(e.message==='out_of_energy'){
      $('joinBtn').disabled=false;
      try{ if(await offerTicketRefill(()=>$('joinBtn').onclick()))return; }
      catch(e2){ $('lobbyMsg').textContent=friendlyError(e2.message); return; }
      $('lobbyMsg').textContent=t('outEnergy');
    }else{ const m=t('joinFail',{msg:friendlyError(e.message)}); $('lobbyMsg').textContent=m; if($('joinMsg'))$('joinMsg').textContent=m;
      if(e.message==='room_password_required'||e.message==='room_password_wrong')
        $('joinRoomPassword')?.focus(); }
  }
  finally{ $('joinBtn').disabled=false; }
};
window.window.addEventListener&&window.addEventListener('hex-lang-change',()=>{
  $('createBtn').textContent=t(mode==='room'?'startRoom':mode==='ai'?'startAI':'startLocal');
  renderAuth(); renderFriends(); if(state)render();
});
$('gameMenuBtn').onclick=()=>{gameMenuOpen=!gameMenuOpen;render();};
document.addEventListener('click',e=>{if(gameMenuOpen&&!e.target.closest('#gameActions')){gameMenuOpen=false;if(state)render();}});
let suppressRoomLeave=false;
$('leaveBtn').onclick=()=>{
  if(session&&isSpectator())api(`/api/rooms/${session.code}/spectate-leave`,
    {token:session.token}).catch(()=>{});
  else if(session&&!suppressRoomLeave&&state&&state.mode==='room')
    // v157 explicit leave: server closes the room only if host-alone
    // or both players have left; otherwise it stays for rejoin.
    api(`/api/rooms/${session.code}/leave`,{token:session.token,deviceId}).catch(()=>{});
  suppressRoomLeave=false;
  gameMenuOpen=false;clearInterval(poll);session=null;state=null;
  $('game').classList.add('hidden');$('lobby').classList.remove('hidden');
  document.body.classList.remove('in-game');showView('home');
refreshWallet();loadFriends(true);};
$('guestBindBtn').onclick=()=>{ suppressRoomLeave=true; $('leaveBtn').click(); showView('profile'); };
$('guestReminderClose').onclick=()=>{guestPopDismissed=true;$('guestGameReminder').classList.add('hidden');};
$('rematchBtn').onclick=async()=>{
  if(isSpectator()||$('rematchBtn').disabled)return;
  gameMenuOpen=false; $('rematchBtn').disabled=true;
  try{
    const d=session.offline?HexOffline.rematch():await api(`/api/rooms/${session.code}/rematch`,{token:session.token});
    state=d.state;selected=null;render();refreshWallet();
  }catch(e){
    if(e.message==='out_of_energy'){
      $('rematchBtn').disabled=false;
      try{ if(await offerTicketRefill(()=>$('rematchBtn').onclick()))return; }
      catch(e2){ $('gameMsg').textContent=friendlyError(e2.message); return; }
      $('gameMsg').textContent=t('outEnergy');
    }else $('gameMsg').textContent=friendlyError(e.message);
  }finally{ $('rematchBtn').disabled=false; }
};
async function sendReveal(op){
  try{
    const d=await api(`/api/rooms/${session.code}/reveal`,{token:currentToken(),op});
    state=d.state;render();
  }catch(e){$('gameMsg').textContent=t('revealFail',{msg:friendlyError(e.message)});}
}
$('revealBtn').onclick=()=>{
  if(isSpectator())return;
  gameMenuOpen=false;$('gameMenuPanel').classList.add('hidden');$('gameMenuBtn').setAttribute('aria-expanded','false');
  let op='request';
  if(state.reveal.status==='requested'&&state.reveal.requestedBy!==myColor()) op='accept';
  else if(state.reveal.status==='requested') op='cancel';
  if(op!=='request'){sendReveal(op);return;}
  // Explain first: opponent must consent, charge only after consent.
  $('revealBody').textContent=t((currentUser&&currentUser.revealCredits>0)?'revealConfirmBodyFree':'revealConfirmBody');
  const dlg=$('revealDialog');
  if(dlg&&dlg.showModal){if(!dlg.open)dlg.showModal();}
  else hexConfirm($('revealBody').textContent).then(ok=>{if(ok)sendReveal('request');});
};
$('revealCancel').onclick=()=>$('revealDialog').close();
$('revealConfirm').onclick=()=>{$('revealDialog').close();sendReveal('request');};

// Pointy-top hexes (2026-12-28, 2A soft-deep score tiles): vertical
// hexagons matching the special badges. Axial logic coordinates and the
// six neighbour directions are unchanged; only the pixel mapping is
// x=sqrt(3)*size*(q+r/2), y=1.5*size*r, vertices from -90 degrees.
function hexPoints(cx,cy,size){
  const pts=[];
  for(let i=0;i<6;i++){const a=Math.PI/180*(60*i-90);
    pts.push((cx+size*Math.cos(a)).toFixed(1)+','+(cy+size*Math.sin(a)).toFixed(1));}
  return pts.join(' ');
}
function cellCenter(c,size){
  return [Math.sqrt(3)*size*(c.q+c.r/2), 1.5*size*c.r];
}
const TILE_IMG={blue:'tile-blue',red:'tile-red',empty:'tile-empty',
  'bombed-blue':'tile-bombed-blue','bombed-red':'tile-bombed-red'};
// Fit the whole random-shaped board into the SVG viewport. Board coordinates
// grow asymmetrically from (0,0), so a fixed viewBox clips wide/tall boards
// on narrow screens. Compute the real bounding box of every hex (plus stroke
// and glow padding) and use it as the viewBox: the browser then scales the
// entire board to the container width, centred, with nothing cut off.
function boardViewBox(cells,size){
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const c of cells){
    const [x,y]=cellCenter(c,size);
    // Pointy-top hex extents: half-width sqrt(3)/2*size, half-height size.
    minX=Math.min(minX,x-Math.sqrt(3)/2*size); maxX=Math.max(maxX,x+Math.sqrt(3)/2*size);
    minY=Math.min(minY,y-size); maxY=Math.max(maxY,y+size);
  }
  if(!isFinite(minX)){minX=-size;minY=-size;maxX=size;maxY=size;}
  const pad=size*0.45; // room for thick stroke + neon glow
  return [minX-pad,minY-pad,(maxX-minX)+pad*2,(maxY-minY)+pad*2]
    .map(n=>n.toFixed(1)).join(' ');
}
function render(){
  if(!state)return;
  // Top label: name line 1, Level/difficulty line 2 (not blue/red side).
  // Name font never shrinks below 9px; long names truncate with ellipsis.
  const sideLabel=color=>{
    const pl=state.players[color];
    if(!pl)return [color==='red'?t('waitingJoin'):t('blue'),''];
    if(state.mode==='ai'&&color==='red'){
      const dk={easy:'aiEasy',medium:'aiMedium',hard:'aiHard'}[state.aiDifficulty]||'aiMedium';
      return [t('computer'),window.flowText?window.flowText(dk):dk];
    }
    return [pl.name||t(color),pl.level?'Lv'+pl.level:''];
  };
  for(const color of ['blue','red']){
    const el=$(color+'Name'),[nm,lv]=sideLabel(color);
    el.textContent='';
    const n=document.createElement('span');n.className='pname';n.textContent=nm;n.title=nm;
    const l=document.createElement('span');l.className='plevel';l.textContent=lv||'\u00a0';
    el.appendChild(n);el.appendChild(l);
  }
  $('blueScore').textContent=Number.isFinite(state.scores?.blue)?state.scores.blue:0;
  $('redScore').textContent=Number.isFinite(state.scores?.red)?state.scores.red:0;
  const spec=isSpectator();
  if(spec&&!tutorial)$('roomInfo').innerHTML='<img class="btn-eye-icon battle-eye-icon" src="/img/icon-spectate.png" alt="" aria-hidden="true"><span>'+esc(t('spectating'))+'</span>';
  else $('roomInfo').textContent=tutorial?t('tutTitle')
    :state.mode==='room'?t('room',{code:state.code})+' ⧉':t(state.mode==='ai'?'modeAI':'modeLocal');
  $('roomInfo').dataset.code=!spec&&state.mode==='room'?state.code:'';
  if($('roomInfo').parentElement)$('roomInfo').parentElement.classList.toggle('tut-hide',!!tutorial);
  const specCount=(state.spectators||[]).length;
  const specInfo=$('spectatorInfo');
  specInfo.classList.toggle('hidden',!specCount);
  attachSpectatorLongPress(specInfo);
  specInfo.title=t('spectatorsListHint');
  specInfo.setAttribute('aria-label',t('spectatorsWatching',{n:specCount})+' · '+t('spectatorsListHint'));
  if(specCount)specInfo.innerHTML='<img class="btn-eye-icon battle-eye-icon" src="/img/icon-spectate.png" alt="" aria-hidden="true"><span>'+esc(t('spectatorsWatching',{n:specCount}))+'</span>';
  const specOverlay=document.getElementById('spectatorListOverlay');
  if(specOverlay&&!specOverlay.hidden)showSpectatorList();
  const mine=myColor();
  const dc=c=>Number.isFinite(state.deckCounts?.[c])?state.deckCounts[c]:0, hc=c=>Array.isArray(state.hands?.[c])?state.hands[c].length:0;
  const deckText=t('deck',{blue:(dc('blue')+hc('blue'))+'('+dc('blue')+')',red:(dc('red')+hc('red'))+'('+dc('red')+')'});
  $('turnInfo').textContent=tutorial?t('tutFree'):state.gameStatus==='finished'
    ?t(state.winner==='blue'?'blueWins':state.winner==='red'?'redWins':'draw')
    :state.status==='waiting'?t('waitingJoin')
    :spec?t('spectatorTurn',{name:(state.players[state.turn]?.name||t(state.turn))})+' · '+deckText
    :t(state.turn===mine?'yourTurn':'oppTurn')+' · '+deckText;
  const finished=state.gameStatus==='finished';
  $('rematchBtn').classList.toggle('hidden',!!tutorial||spec||!finished);
  $('gameMenuBtn').classList.toggle('hidden',!!tutorial);
  $('gameMenuPanel').classList.toggle('hidden',!!tutorial||!gameMenuOpen);
  $('gameMenuBtn').setAttribute('aria-expanded',gameMenuOpen?'true':'false');
  $('gameMenuBtn').setAttribute('aria-label',t('menu'));
  $('gameMenuBtn').title=t('menu');
  $('leaveBtn').classList.toggle('hidden',!!tutorial||!gameMenuOpen);
  $('leaveBtn').textContent=t(spec?'leaveSpectating':finished?'leave':'leaveGame');
  const revealBtn=$('revealBtn');
  const revealAccept=state.reveal.status==='requested'&&state.reveal.requestedBy!==mine;
  const revealPending=state.reveal.status==='requested'&&state.reveal.requestedBy===mine;
  revealBtn.classList.toggle('hidden',!!tutorial||spec||finished||state.mode==='local'||state.reveal.status==='accepted');
  revealBtn.classList.toggle('is-accept',revealAccept);
  $('gameMenuBtn').classList.toggle('has-badge',revealAccept&&!gameMenuOpen);
  revealBtn.classList.toggle('is-pending',revealPending);
  revealBtn.innerHTML='<img class="btn-eye-icon reveal-eye-icon" src="/img/icon-reveal.png" alt="" aria-hidden="true"><span>'+esc(revealAccept?'✓ '+t('revealAccept'):revealPending?t('revealShort')+' …':t('revealShort')+' 🪙200 '+t('tokens'))+'</span>';
  revealBtn.setAttribute('aria-label',t(revealAccept?'revealAccept':'reveal'));
  revealBtn.title=t(revealAccept?'revealAccept':'reveal');
  if(state.gameStatus==='finished'&&!spec&&!tutorial){
    const key=state.code+':'+(state.gameId||'')+':'+state.moveNo;
    if(profileRefreshedFor!==key){ profileRefreshedFor=key; if(!(window.HexOffline&&HexOffline.isOffline()))refreshWallet(); }
  }
  if(state.gameStatus==='finished'&&!tutorial&&!(window.HexOffline&&HexOffline.isOffline()))checkNewVersion();
  // SFX: opponent/AI move heard via moveNo change (own move already sounded
  // in place()); first sight of a game only sets the baseline, no sound.
  if(!tutorial&&state.code){
    const mk=state.code+':'+(state.gameId||'')+':'+state.moveNo;
    if(sfxMoveSeen===null||sfxMoveSeen.split(':')[0]!==state.code)sfxMoveSeen=mk;
    else if(sfxMoveSeen!==mk){sfxMoveSeen=mk;
      if(sfxOwnMove)sfxOwnMove=false;
      else if(state.lastMove)sfx(typeof state.lastMove.card==='string'?state.lastMove.card:'place');}
    if(state.gameStatus==='finished'&&!spec&&sfxEndSeen!==mk){sfxEndSeen=mk;
      sfx(state.winner==='draw'?'draw':state.winner===mine?'win':'lose',250);}
  }
  updateGuestReminders();
  renderAbandonment(); renderIdle();
  renderJoinRequests(); renderChat();
  // first-time coach (interactive tutorial hint, dismissible by playing)
  const coach=$('coach');
  if(!tutorial&&!spec&&!localStorage.getItem('hexTutorialDone')&&state.gameStatus==='playing'){
    coach.classList.remove('hidden');
    coach.textContent=t(selected?'coachSelected':'coachFirst');
  } else coach.classList.add('hidden');

  const size=state.size>36?27:state.size>20?32:38;
  // Legal-cell glow: a selected hand card (number or special) lights
  // every empty cell it can be placed on, like 1.0. Special cards also
  // mark their effect-target cells (cyan dashed): e.g. Repair marks the
  // bombed neutral / sealed / locked cells it would fix, Bomb/Reverse/Wild the
  // numbered cells they would hit, Steal the two cells that swap.
  const selCard=(!spec&&state.gameStatus==='playing'&&state.turn===mine&&selected)
    ?(state.hands[mine]||[]).find(c=>c.id===selected):null;
  const opp=mine==='blue'?'red':'blue';
  const numbered=c=>c.owner==='blue'||c.owner==='red';
  const isTarget=c=>{
    if(!selCard||selCard.type!=='special')return false;
    switch(selCard.special){
      case 'lock': return numbered(c);
      case 'bomb': case 'reverse': return numbered(c)&&!c.locked;
      case 'boost': return c.owner===mine;
      case 'weaken': return c.owner===opp;
      case 'wild': return c.owner===opp&&!c.locked;
      case 'repair': return c.owner==='neutral'||c.owner==='sealed'||(numbered(c)&&c.locked);
      case 'copy': return c.owner==='blue'||c.owner==='red';
      case 'swap': {
        const own=state.cells.filter(n=>n.owner===mine),foe=state.cells.filter(n=>n.owner===opp);
        if(!own.length||!foe.length)return false;
        const a=own.reduce((m,n)=>n.value<m.value?n:m),b=foe.reduce((m,n)=>n.value>m.value?n:m);
        return c===a||c===b;
      }
      default: return false; // seal/extra: legal empties only
    }
  };
  const board=$('board');
  board.setAttribute('viewBox',boardViewBox(state.cells,size));
  board.setAttribute('preserveAspectRatio','xMidYMid meet');
  board.innerHTML=state.cells.map(c=>{
    const [x,y]=cellCenter(c,size);
    const cls=c.owner===null?'empty':c.owner+
      (c.owner==='special'&&c.specialOwner?' special-'+c.specialOwner:'')+
      (c.owner==='neutral'&&c.prevOwner?' neutral-'+c.prevOwner:'');
    const label=c.owner==='special'?null:(c.owner==='sealed'?'\u2715':(c.value!=null?c.value:''));
    // 2A soft-deep tile art (pointy-top, never stretched: image box is
    // exactly sqrt(3)*size x 2*size, the art's own 260x300 ratio).
    const tileKey=c.owner==='blue'||c.owner==='red'?c.owner
      :c.owner==='neutral'?'bombed-'+(c.prevOwner||'blue'):'empty';
    const tw=Math.sqrt(3)*size*0.98, th=size*2*0.98;
    const tile=c.owner==='special'?'':`<image class="tile-img" href="/img/${TILE_IMG[tileKey]}.webp?v=20270103v203" x="${(x-tw/2).toFixed(1)}" y="${(y-th/2).toFixed(1)}" width="${tw.toFixed(1)}" height="${th.toFixed(1)}" preserveAspectRatio="none"></image>`;
    const icon=c.owner==='special'
      ?ICONS.svg(c.copiedSpecial||c.special,{x:(x-tw/2).toFixed(1),y:(y-th/2).toFixed(1),
        width:tw.toFixed(1),height:th.toFixed(1),className:'board-special-icon',faction:c.specialOwner}):'';
    const legal=!tutorial&&selCard&&c.owner===null?' legal':'';
    const tutGlow=tutorial&&tutorial.targetCell&&tutorial.targetCell[0]===c.q&&tutorial.targetCell[1]===c.r?' tut-glow-cell':'';
    const tutOpp=tutorial&&tutorial.oppCell&&tutorial.oppCell[0]===c.q&&tutorial.oppCell[1]===c.r?' tut-opp-cell':'';
    const target=isTarget(c)?' effect-target':'';
    const last=state.lastMove&&state.lastMove.q===c.q&&state.lastMove.r===c.r;
    return `<g class="hex ${cls}${legal}${target}${tutGlow}${tutOpp}${last?' last':''}" data-q="${c.q}" data-r="${c.r}">
      <polygon class="cell-hit" points="${hexPoints(x,y,size-1)}"></polygon>${tile}
      ${c.owner==='sealed'?`<polygon class="sealed-veil" points="${hexPoints(x,y,size*0.97)}"></polygon>`:''}
      ${c.owner===null?`<polygon class="empty-ring" points="${hexPoints(x,y,size*0.94)}"></polygon>`:''}
      ${legal?`<polygon class="legal-ring" points="${hexPoints(x,y,size*0.94)}"></polygon><circle class="legal-dot" cx="${x}" cy="${y}" r="${(size*0.13).toFixed(1)}"></circle>`:''}
      ${tutGlow?`<polygon class="tut-ring" points="${hexPoints(x,y,size*0.92)}"></polygon><circle class="tut-dot" cx="${x}" cy="${y}" r="${(size*0.14).toFixed(1)}"></circle>`:''}
      ${tutOpp?`<polygon class="tut-ring opp" points="${hexPoints(x,y,size*0.92)}"></polygon><text class="tut-cell-label opp" x="${x}" y="${y}" dominant-baseline="central" text-anchor="middle" textLength="${(size*1.05).toFixed(1)}" lengthAdjust="spacingAndGlyphs">${t('tutOppCell')}</text>`:''}
      ${target?`<polygon class="target-ring" points="${hexPoints(x,y,size*0.88)}"></polygon>`:''}
      ${last?`<polygon class="last-ring" style="animation-delay:-${((Date.now()/1000)%2.8).toFixed(2)}s" points="${hexPoints(x,y,size*0.94)}"></polygon>`:''}
      ${icon}${label!==null&&label!==''?`<text x="${x}" y="${y}" style="font-size:${(size*0.66).toFixed(1)}px;stroke-width:${(size*0.048).toFixed(2)}px">${label}</text>`:''}
      ${c.locked?ICONS.svg('lock',{x:(x+size*0.34).toFixed(1),y:(y-size*0.86).toFixed(1),width:(size*0.44).toFixed(1),height:(size*0.5).toFixed(1),className:'board-lock-icon'}):''}
    </g>`;
  }).join('');
  document.querySelectorAll('.hex').forEach(el=>el.onclick=()=>place(+el.dataset.q,+el.dataset.r));

  if(spec){
    $('hand').innerHTML='<span class="hand-count blue">🔵 ×'+state.hands.blue.length+
      '</span><span class="hand-count red">🔴 ×'+state.hands.red.length+'</span>';
    return;
  }
  const hand=state.hands[mine]||[];
  $('hand').innerHTML='';
  hand.forEach(card=>{
    const b=document.createElement('button');
    b.className='card'+(mine==='red'?' redturn':'')+(card.type==='special'?' special-card':' number-card')+(selected===card.id?' selected':'')+(tutorial&&tutorial.targetCard===card.id?' tut-glow-card':'')+(tutorial&&(tutorial.targetCard||tutorial.targetCell||tutorial.oppCell)&&tutorial.targetCard!==card.id&&selected!==card.id?' tut-dim':'')+(tutorial&&selected===card.id?' tut-selected':'');
    b.dataset.cardId=card.id;
    if(card.type==='special')b.innerHTML=ICONS.svg(card.special,{className:'special-icon',faction:mine});
    else b.textContent=card.value;
    if(tutorial&&tutorial.targetCard===card.id){const lab=document.createElement('span');lab.className='tut-tap-label';lab.textContent=t('tutTapHere');b.appendChild(lab);}
    b.title=card.type==='special'
      ?t('special'+card.special.replace(/^./,c=>c.toUpperCase())):String(card.value);
    b.setAttribute('aria-label',b.title);
    const longPressed=card.type==='special'?attachSpecialLongPress(b,card,mine):null;
    // Special cards stay enabled so long-press info works even off-turn;
    // the click handler below still guards selection by turn/status.
    b.disabled=card.type!=='special'&&(state.turn!==mine||state.gameStatus!=='playing');
    if(card.type==='special'&&(state.turn!==mine||state.gameStatus!=='playing'))b.classList.add('off-turn');
    b.onclick=()=>{
      if(longPressed&&longPressed())return; // long-press info: do not select/play
      if(state.turn!==mine||state.gameStatus!=='playing')return;
      if(tutorial)return tutorialPick(card);selected=selected===card.id?null:card.id;if(selected)sfx('select');render();};
    $('hand').appendChild(b);
  });
  if(!tutorial)maybeShowFirstSpecial(hand,mine);
  if(state.reveal.status==='requested')
    $('gameMsg').textContent=t(state.reveal.requestedBy===mine?'revealWaiting':'revealOpponent');
}


// Long-press a special hand card: show name + skill, never select/play it.
let specialInfoSuppressUntil=0;
let specialFirstPending=null,specialFirstTimer=null;
function seenSpecials(){try{const a=JSON.parse(localStorage.getItem('hexSpecialSeen')||'[]');return Array.isArray(a)?a:[];}catch(e){return [];}}
function maybeShowFirstSpecial(hand,faction){
  if(specialFirstPending||!Array.isArray(hand))return;
  const overlay=document.getElementById('specialInfoOverlay');
  if(overlay&&!overlay.hidden)return;
  const seen=seenSpecials();
  const card=hand.find(c=>c.type==='special'&&!seen.includes(c.special));
  if(!card)return;
  specialFirstPending=card.special;
  specialFirstTimer=setTimeout(()=>{
    specialFirstTimer=null;
    const mineNow=typeof myColor==='function'?myColor():faction;
    const handNow=(state&&state.hands&&state.hands[mineNow])||[];
    const current=handNow.find(c=>c.type==='special'&&c.special===specialFirstPending);
    specialFirstPending=null;
    if(!current||tutorial||!document.body.classList.contains('in-game'))return;
    const nextSeen=seenSpecials();
    if(nextSeen.includes(current.special))return;
    nextSeen.push(current.special);
    try{localStorage.setItem('hexSpecialSeen',JSON.stringify(nextSeen));}catch(e){}
    showSpecialInfo(current,mineNow,true);
  },350);
}
function closeSpecialInfo(){
  const overlay=document.getElementById('specialInfoOverlay');
  if(overlay)overlay.hidden=true;
  if(!tutorial&&state&&state.hands&&document.body.classList.contains('in-game')){
    const mineNow=myColor();maybeShowFirstSpecial(state.hands[mineNow]||[],mineNow);
  }
}
function showSpecialInfo(card,faction,first=false){
  let overlay=document.getElementById('specialInfoOverlay');
  if(!overlay){
    overlay=document.createElement('div');
    overlay.id='specialInfoOverlay';overlay.className='special-info-overlay';overlay.hidden=true;
    overlay.innerHTML='<div class="special-info-card" role="dialog" aria-modal="true"><button type="button" class="special-info-close" aria-label="Close">×</button><div class="special-info-icon"></div><h3 class="special-info-name"></h3><p class="special-info-desc"></p><p class="special-info-first"></p></div>';
    document.body.appendChild(overlay);
    overlay.addEventListener('click',e=>{if(Date.now()<specialInfoSuppressUntil)return;if(e.target===overlay)closeSpecialInfo();});
    overlay.querySelector('.special-info-close').addEventListener('click',closeSpecialInfo);
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!overlay.hidden)closeSpecialInfo();});
  }
  const cap=card.special.replace(/^./,c=>c.toUpperCase());
  overlay.querySelector('.special-info-icon').innerHTML=ICONS.svg(card.special,{className:'special-icon',faction:faction||'blue'});
  overlay.querySelector('.special-info-name').textContent=t('special'+cap);
  overlay.querySelector('.special-info-desc').textContent=t('special'+cap+'Desc');
  const firstNote=overlay.querySelector('.special-info-first');
  firstNote.textContent=first?t('specialFirstHint'):'';
  firstNote.hidden=!first;
  overlay.dataset.first=first?'1':'0';
  overlay.dataset.shownAt=Date.now();overlay.hidden=false;
}
function attachSpecialLongPress(b,card,faction){
  let timer=null,startX=0,startY=0,fired=false;
  const clear=()=>{if(timer){clearTimeout(timer);timer=null;}};
  b.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button!==0)return;
    fired=false;startX=e.clientX;startY=e.clientY;clear();
    timer=setTimeout(()=>{fired=true;specialInfoSuppressUntil=Date.now()+800;showSpecialInfo(card,faction);},450);
  });
  b.addEventListener('pointermove',e=>{
    if(Math.hypot(e.clientX-startX,e.clientY-startY)>10)clear();
  });
  b.addEventListener('pointerup',()=>{if(fired)specialInfoSuppressUntil=Date.now()+800;clear();});
  ['pointercancel','pointerleave'].forEach(ev=>b.addEventListener(ev,clear));
  b.addEventListener('contextmenu',e=>e.preventDefault());
  return ()=>fired||Date.now()<specialInfoSuppressUntil;
}

// ---- Interactive tutorial (client-only, 2026-12-28) ----
// Scripted 12-cell board reusing the real game screen; never calls the
// server, so no battle count / record / XP / tokens are touched.
// Approved standalone design: guided moves, player and opponent alternate.
// Start blue 7+6=13 vs red 3+9+5=17. Player 5 flips red 3 (red 9 bigger,
// red 5 ties: neither flips) 21/14; opponent 4 flips blue 3 -> 18/21;
// Bomb greys blue 6 + red 5 -> 12/16; opponent 7 -> 12/23; player 10
// flips red 4+3 -> 29/16; opponent 6 flips blue 4 -> 25/26; player 2
// fills the board -> 27/26 blue wins. Done text reads live state.scores.
const TUT_STAGES=[
 {key:'tutPick',card:'tut5'},
 {key:'tutPlace',cell:[2,0]},
 {key:'tutFlip',next:true},
 {key:'tutOpp4',auto:{cell:[0,1],value:4}},
 {key:'tutOpp4Done',next:true},
 {key:'tutBombPick',card:'tutBomb'},
 {key:'tutBombPlace',cell:[2,2]},
 {key:'tutBombDone',next:true},
 {key:'tutOpp7',auto:{cell:[3,2],value:7}},
 {key:'tutOpp7Done',next:true},
 {key:'tutFillPick',card:'tut10'},
 {key:'tutFillPlace',cell:[1,1]},
 {key:'tutFillFlip',next:true},
 {key:'tutOpp6',auto:{cell:[0,2],value:6}},
 {key:'tutOpp6Done',next:true},
 {key:'tutLastPick',card:'tut2'},
 {key:'tutLastPlace',cell:[3,1]},
 {key:'tutDone',done:true}];
function tutCell(q,r,owner,value){return {q,r,owner:owner??null,value:value??null};}
function tutScores(){
  state.scores={blue:0,red:0};
  for(const c of state.cells)if(c.owner==='blue'||c.owner==='red')state.scores[c.owner]+=c.value||0;
}
function startTutorial(){
  clearInterval(poll);
  if(tutorial&&tutorial.timer)clearTimeout(tutorial.timer);
  if(tutorial&&tutorial.doneTimer)clearTimeout(tutorial.doneTimer);
  session={code:'TUTORIAL',color:'blue',token:null};
  state={mode:'tutorial',code:'TUTORIAL',size:12,status:'playing',gameStatus:'playing',
    turn:'blue',winner:null,lastMove:null,spectators:[],joinRequests:[],messages:[],
    players:{blue:{name:'Blu'},red:{name:'Rex'}},
    hands:{blue:[{id:'tut5',type:'number',value:5},
      {id:'tutBomb',type:'special',special:'bomb'},
      {id:'tut10',type:'number',value:10},
      {id:'tut2',type:'number',value:2}],red:[]},
    deckCounts:{blue:0,red:0},
    reveal:{status:'none',requestedBy:null},
    cells:[tutCell(0,0,'blue',7),tutCell(1,0,'red',3),tutCell(2,0),tutCell(3,0,'red',9),
      tutCell(0,1),tutCell(1,1),tutCell(2,1,'red',5),tutCell(3,1),
      tutCell(0,2),tutCell(1,2,'blue',6),tutCell(2,2),tutCell(3,2)],
    scores:{blue:13,red:17}};
  selected=null;gameMenuOpen=false;
  tutorial={stage:0,targetCard:'tut5',targetCell:null,oppCell:null,hint:null,timer:null,autoStage:-1};
  $('lobby').classList.add('hidden');$('game').classList.remove('hidden');
  document.body.classList.add('in-game','in-tutorial');
  $('gameMsg').textContent='';
  render();renderTutorial();
  window.scrollTo({top:0}); $('lobby').scrollTop=0; // unified frame: content scroll resets per view
  window.dispatchEvent(new CustomEvent('hex-view-change',{detail:name})); // flow syncs lobby art same frame, no flash
}
function exitTutorial(view){
  if(tutorial&&tutorial.timer)clearTimeout(tutorial.timer);
  if(tutorial&&tutorial.doneTimer)clearTimeout(tutorial.doneTimer);
  tutorial=null;session=null;state=null;selected=null;
  $('tutBanner').classList.add('hidden');
  $('game').classList.add('hidden');$('lobby').classList.remove('hidden');
  document.body.classList.remove('in-game','in-tutorial');
  showView(view||'help');
}
function tutStage(){return TUT_STAGES[tutorial.stage];}
function tutAdvance(){tutorial.hint=null;tutorial.stage++;render();renderTutorial();tutScheduleAuto();}
function renderTutorial(){
  if(!tutorial)return;
  const st=tutStage();
  tutorial.targetCard=st.card||null;
  tutorial.targetCell=st.cell||null;
  tutorial.oppCell=st.auto?st.auto.cell:null;
  const b=$('tutBanner');b.classList.remove('hidden');
  b.classList.toggle('tut-done',!!st.done);
  $('tutTitle').textContent='🎓 '+t('tutTitle');
  $('tutFree').textContent=t('tutFree');
  const prog=$('tutProgFill');
  if(prog)prog.style.width=Math.round(tutorial.stage/(TUT_STAGES.length-1)*100)+'%';
  const skip=$('tutSkip');
  skip.classList.toggle('hidden',!!st.done);
  skip.textContent=t('tutSkip');
  skip.onclick=()=>{localStorage.setItem('hexTutorialDone','1');exitTutorial('help');};
  $('tutText').textContent=tutorial.hint||(st.done?t(st.key,{blue:state.scores.blue,red:state.scores.red}):t(st.key));
  const act=$('tutActions');act.innerHTML='';
  act.className='tut-actions'+(st.next?' tut-okonly':'');
  const mk=(label,fn,cls)=>{const btn=document.createElement('button');btn.type='button';
    btn.className='tut-btn '+(cls||'');btn.textContent=label;btn.onclick=fn;act.appendChild(btn);};
  if(st.next)mk(t('tutNext'),()=>{sfx('tutorial-next');tutAdvance();},'primary tut-ok');
  if(st.done&&!tutorial.doneTimer){
    // v117 (Man): no choice page after the final step. Show the result
    // briefly, then go straight home so new players are not left stuck
    // wondering what to tap next.
    tutorial.doneTimer=setTimeout(()=>{if(tutorial)exitTutorial('home');},1600);
  }
  if(state)render(); // glow targets just set above
}
function tutWrong(key){tutorial.hint=t(key);renderTutorial();
  const b=$('tutBanner');b.classList.remove('tut-shake');void b.offsetWidth;b.classList.add('tut-shake');}
function tutorialPick(card){
  const st=tutStage();
  if(st.auto)return tutWrong('tutWaitOpp');
  if(st.card&&card.id!==st.card)return tutWrong('tutWrongCard');
  if(st.cell)return tutWrong('tutWrongCell');
  if(!st.card)return tutWrong('tutWrongCard');
  tutorial.hint=null;selected=card.id;sfx('select');
  tutorial.stage++;
  render();renderTutorial();
}
function tutNeighbours(q,r){
  return [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]]
    .map(([dq,dr])=>state.cells.find(c=>c.q===q+dq&&c.r===r+dr)).filter(Boolean);
}
function tutorialPlace(q,r){
  const st=tutStage();
  if(st.auto)return tutWrong('tutWaitOpp');
  if(!st.cell||st.cell[0]!==q||st.cell[1]!==r)return tutWrong('tutWrongCell');
  const card=state.hands.blue.find(c=>c.id===selected);
  if(!card)return tutWrong('tutWrongCard');
  const cell=state.cells.find(c=>c.q===q&&c.r===r);
  state.hands.blue=state.hands.blue.filter(c=>c.id!==card.id);
  selected=null;tutorial.hint=null;
  state.lastMove={q,r};
  if(card.type==='special'){ // Bomb: neighbours grey + unscored
    cell.owner='special';cell.special=card.special;cell.specialOwner='blue';cell.value=null;
    for(const n of tutNeighbours(q,r))
      if(n.owner==='blue'||n.owner==='red'){n.prevOwner=n.owner;n.owner='neutral';}
  }else{
    cell.owner='blue';cell.value=card.value;
    let flipped=0;
    for(const n of tutNeighbours(q,r))
      if(n.owner==='red'&&card.value>n.value){n.owner='blue';flipped++;} // strictly greater flips
    if(flipped)sfx('flip',140);
  }
  sfx(card.type==='special'?card.special:'place');if(card.type==='special')sfx('spell',60);
  tutScores();
  tutorial.stage++;
  if(tutStage().done){
    state.gameStatus='finished';state.winner=state.scores.blue===state.scores.red?'draw':state.scores.blue>state.scores.red?'blue':'red';
    localStorage.setItem('hexTutorialDone','1');
  }
  render();renderTutorial();tutScheduleAuto();
}
function tutScheduleAuto(){
  const st=tutStage();
  if(!st||!st.auto||tutorial.autoStage===tutorial.stage)return;
  tutorial.autoStage=tutorial.stage;
  const stageAt=tutorial.stage;
  tutorial.timer=setTimeout(()=>{
    if(!tutorial||tutorial.stage!==stageAt)return;
    const [q,r]=st.auto.cell;
    const c=state.cells.find(x=>x.q===q&&x.r===r);
    c.owner='red';c.value=st.auto.value;state.lastMove={q,r};
    let oflipped=0;
    for(const n of tutNeighbours(q,r))
      if(n.owner==='blue'&&st.auto.value>n.value){n.owner='red';oflipped++;} // opponent flips by same rule
    sfx('place');if(oflipped)sfx('flip',140);
    tutScores();tutorial.stage++;render();renderTutorial();
  },1600);
}

async function place(q,r){
  if(tutorial)return tutorialPlace(q,r);
  if(isSpectator())return;
  if(!selected){$('gameMsg').textContent=t('pickCard');return;}
  const mine=myColor();
  const card=(state.hands[mine]||[]).find(c=>c.id===selected);
  try{
    const d=session.offline?HexOffline.move(selected,q,r):await api(`/api/rooms/${session.code}/move`,
      {token:currentToken(),cardId:selected,q,r});
    const beforeOwners={};(state?state.cells:[]).forEach(c=>beforeOwners[c.q+','+c.r]=c.owner);
    state=d.state;selected=null;sfxOwnMove=true;
    sfx(card&&card.type==='special'?card.special:'place');if(card&&card.type==='special')sfx('spell',60);
    if(state.cells.some(c=>beforeOwners[c.q+','+c.r]&&beforeOwners[c.q+','+c.r]!==c.owner&&
      (beforeOwners[c.q+','+c.r]==='blue'||beforeOwners[c.q+','+c.r]==='red')&&
      (c.owner==='blue'||c.owner==='red')))sfx('flip',140);
    localStorage.setItem('hexTutorialDone','1');
    $('gameMsg').textContent='';render();
  }catch(e){
    if(e.message==='room_not_found'&&card&&await recoverRoom()){
      const mine2=myColor();
      const again=(state.hands[mine2]||[]).find(c=>c.type===card.type&&
        (card.type==='special'?c.special===card.special:c.value===card.value));
      if(again){ selected=again.id; render(); return place(q,r); }
      return;
    }
    $('gameMsg').textContent=t('placeFail',{msg:friendlyError(e.message)});
  }
}

// ---- friends, presence, join approval, chat ----
let friendsData={friends:[],requestsIn:[],requestsOut:[],recentOpponents:[],joinStatus:null,onlineCount:0};
let lastFriendsAt=0, handledJoinAt=0;
const requestedFriendIds=new Set();
function updateFriendsUi(){
  const logged=friendsUsable();
  $('friendsGuestNote').classList.toggle('hidden',logged);
  $('friendsMain').classList.toggle('hidden',!logged);
  if(logged) loadFriends();
  else { friendsData={friends:[],requestsIn:[],requestsOut:[],recentOpponents:[],joinStatus:null,onlineCount:0}; renderFriends(); }
}
async function loadFriends(force){
  if(!friendsUsable())return;
  if(!force&&Date.now()-lastFriendsAt<5000)return;
  lastFriendsAt=Date.now();
  try{
    friendsData=await api('/api/friends');
    renderFriends(); handleJoinStatus(); maybeShowFriendRequests();
    if(state)renderChat();
  }catch(e){/* presence poll is best-effort */}
}
setInterval(()=>loadFriends(true),10000);
let friendsTab='friends';
let profileFriendsTab='friends';
const friendsShown={online:5,offline:5,reqIn:5,reqOut:5,recent:5};
let friendsSearch='';
function friendsMsgEl(){return $('friendsPage').classList.contains('hidden')?$('friendsMsg'):$('friendsPageMsg');}
function friendsUsable(){return !!(currentUser&&!currentUser.guestOnly);}
function friendStatusText(f){
  return t(f.status==='waiting'?'friendWaiting':f.status==='in_game'?'friendInGame':f.online?'friendOnline':'friendOffline');
}
function friendRowHtml(f,actions){
  return `<div class="friend-row"><span class="online-dot${f.online?' on':''}" aria-hidden="true"></span>
   <span class="friend-main"><span class="friend-name">${esc(f.name)}</span>
   <span class="friend-sub">Lv ${Number.isFinite(f.level)?f.level:1} · ${friendStatusText(f)}</span></span>${actions||''}</div>`;
}
function friendActionsHtml(f,includeRemove=true){
  const joinPending=f.waitingRoom&&friendsData.joinStatus&&friendsData.joinStatus.status==='pending'
    &&friendsData.joinStatus.code===f.waitingRoom;
  return `${f.waitingRoom?(joinPending
    ?`<button class="friend-btn danger" type="button" data-friend-join-cancel="${esc(f.waitingRoom)}">${t('friendJoinCancel')}</button>`
    :`<button class="friend-btn primary" type="button" data-friend-join="${esc(f.waitingRoom)}" data-private="${f.waitingRoomPrivate?'1':''}">${t('friendJoinRequest')}</button>`):''}
   ${f.spectateRoom?`<button class="friend-btn primary" type="button" ${f.viewerIsPlayer?`data-friend-rejoin="${esc(f.spectateRoom)}"`:''} data-friend-spectate="${f.viewerIsPlayer?'':esc(f.spectateRoom)}" data-private="${f.viewerIsPlayer?'':f.spectateRoomPrivate?'1':''}">${f.viewerIsPlayer&&typeof flowText==='function'?flowText('rejoinRoom'):'<img class="btn-eye-icon" src="/img/icon-spectate.png" alt="" aria-hidden="true"><span>'+esc(t('spectate'))+'</span>'}</button>`:''}
   ${includeRemove?`<button class="friend-btn" type="button" data-friend-remove="${esc(f.id)}">${t('friendRemove')}</button>`:''}`;
}
function friendsSectionHtml(key,title,rows){
  if(!rows.length)return '';
  const shown=Math.min(friendsShown[key]||5,rows.length);
  return `<div class="friends-section"><div class="friends-section-head"><b>${esc(title)}</b><span>${rows.length}</span></div>`
    +rows.slice(0,shown).join('')
    +(shown<rows.length?`<button class="friend-btn friends-loadmore" type="button" data-friends-more="${key}">${t('showMore')}（${shown}/${rows.length}）</button>`:'')
    +'</div>';
}
function friendsTabLabels(list,reqs,outReqs){
  return {friends:t('friendsTitle').replace(/^👥\s*/,'')+(list.length?` (${list.length})`:''),
    requests:t('friendsTabRequests')+((reqs.length+outReqs.length)?` (${reqs.length+outReqs.length})`:''),
    add:t('friendAdd')};
}
function friendsMoreLabel(list,reqs,outReqs,recent){
  if(profileFriendsTab==='requests')
    return `${t('showMore')} · ${t('friendReqReceivedShort')}${reqs.length} · ${t('friendReqSentShort')}${outReqs.length}`;
  if(profileFriendsTab==='add')
    return `${t('showMore')} · ${t('friendsRecentShort')}${recent.length}`;
  const online=list.filter(f=>f.online).length;
  return `${t('showMore')} · ${t('friendOnline')}${online} · ${t('friendOffline')}${list.length-online}`;
}
function renderFriends(){
  const list=[...(friendsData.friends||[])].sort((a,b)=>(b.online-a.online)||((b.lastPlayedAt||0)-(a.lastPlayedAt||0)));
  const reqs=friendsData.requestsIn||[], outReqs=friendsData.requestsOut||[];
  const recent=friendsData.recentOpponents||[];
  const onlineEl=$('friendsOnlineCount');
  const logged=friendsUsable();
  onlineEl.classList.toggle('hidden',!logged);
  if(logged)onlineEl.textContent=t('friendsOnline',
    {n:friendsData.onlineCount??list.filter(f=>f.online).length});
  // Profile friends box: three tabs by default (friends / requests /
  // add), each previewing 3 rows; "more" opens the full page on that tab.
  const tabLabels=friendsTabLabels(list,reqs,outReqs);
  document.querySelectorAll('[data-profile-friends-tab]').forEach(b=>{
    b.textContent=tabLabels[b.dataset.profileFriendsTab];
    b.classList.toggle('on',b.dataset.profileFriendsTab===profileFriendsTab);
    b.setAttribute('aria-selected',b.dataset.profileFriendsTab===profileFriendsTab?'true':'false');
  });
  const addRow=$('friendAddRow');
  if(addRow)addRow.classList.toggle('hidden',profileFriendsTab!=='add');
  const preview=$('friendsPreview');
  let previewTotal=0;
  if(preview){
    if(profileFriendsTab==='requests'){
      previewTotal=reqs.length+outReqs.length;
      // Received first; sent requests fill remaining preview slots up to 3.
      const rows=[
        ...reqs.map(r=>friendRowHtml(r,
          `<button class="friend-btn primary" type="button" data-friend-accept="${esc(r.id)}">${t('friendAccept')}</button>
           <button class="friend-btn danger" type="button" data-friend-decline="${esc(r.id)}">${t('friendDecline')}</button>`)),
        ...outReqs.map(r=>friendRowHtml(r,
          `<button class="friend-btn danger" type="button" data-friend-cancel="${esc(r.id)}">${t('friendCancelRequest')}</button>`))];
      preview.innerHTML=rows.length?rows.slice(0,3).join('')
        :'<p class="authnote">'+t('friendsEmpty')+'</p>';
    }else if(profileFriendsTab==='add'){
      previewTotal=recent.length;
      preview.innerHTML=recent.length?recent.slice(0,3).map(r=>{
        const act=r.relation==='friend'?`<span class="friend-tag">${t('friendAlready')}</span>`
          :r.relation==='requested_out'?`<span class="friend-tag">${t('friendPendingOut')}</span>`
          :r.relation==='requested_in'?`<button class="friend-btn primary" type="button" data-friend-accept="${esc(r.id)}">${t('friendAccept')}</button>`
          :`<button class="friend-btn primary" type="button" data-friend-add-id="${esc(r.id)}">${t('friendAdd')}</button>`;
        return friendRowHtml(r,act);
      }).join(''):'';
    }else{
      previewTotal=list.length;
      preview.innerHTML=list.length
        ?list.slice(0,3).map(f=>friendRowHtml(f,friendActionsHtml(f,false))).join('')
        :'<p class="authnote">'+t('friendsEmpty')+'</p>';
    }
  }
  const moreBtn=$('friendsMoreBtn');
  if(moreBtn){
    moreBtn.classList.toggle('hidden',!logged||previewTotal<=3);
    moreBtn.textContent=friendsMoreLabel(list,reqs,outReqs,recent);
  }
  renderFriendsPage(list,reqs,outReqs,recent);
}
function renderFriendsPage(list,reqs,outReqs,recent){
  const page=$('friendsPage'); if(!page||page.classList.contains('hidden'))return;
  list=list||friendsData.friends||[]; reqs=reqs||friendsData.requestsIn||[];
  outReqs=outReqs||friendsData.requestsOut||[]; recent=recent||friendsData.recentOpponents||[];
  $('friendsPageTitle').textContent=t('friendsTitle').replace(/^👥\s*/,'');
  $('friendsPageOnline').textContent=t('friendsOnline',
    {n:friendsData.onlineCount??list.filter(f=>f.online).length});
  const tabLabels=friendsTabLabels(list,reqs,outReqs);
  document.querySelectorAll('[data-friends-tab]').forEach(b=>{
    b.textContent=tabLabels[b.dataset.friendsTab];
    b.classList.toggle('on',b.dataset.friendsTab===friendsTab);
    b.setAttribute('aria-selected',b.dataset.friendsTab===friendsTab?'true':'false');
  });
  const q=friendsSearch.trim().toLowerCase();
  const match=f=>!q||String(f.name).toLowerCase().includes(q);
  let html='';
  if(friendsTab==='friends'){
    html+=`<input id="friendsSearch" class="friends-search" maxlength="40" placeholder="${esc(t('friendsSearchPlaceholder'))}" value="${esc(friendsSearch)}">`;
    const online=list.filter(f=>f.online&&match(f)), offline=list.filter(f=>!f.online&&match(f));
    html+=friendsSectionHtml('online',t('friendOnline'),online.map(f=>friendRowHtml(f,friendActionsHtml(f))));
    html+=friendsSectionHtml('offline',t('friendOffline'),offline.map(f=>friendRowHtml(f,friendActionsHtml(f))));
    if(!online.length&&!offline.length)html+='<p class="authnote">'+t('friendsEmpty')+'</p>';
  }else if(friendsTab==='requests'){
    html+=friendsSectionHtml('reqIn',t('friendRequests'),reqs.map(r=>friendRowHtml(r,
      `<button class="friend-btn primary" type="button" data-friend-accept="${esc(r.id)}">${t('friendAccept')}</button>
       <button class="friend-btn danger" type="button" data-friend-decline="${esc(r.id)}">${t('friendDecline')}</button>`)));
    html+=friendsSectionHtml('reqOut',t('friendRequestsOut'),outReqs.map(r=>friendRowHtml(r,
      `<button class="friend-btn danger" type="button" data-friend-cancel="${esc(r.id)}">${t('friendCancelRequest')}</button>`)));
    if(!reqs.length&&!outReqs.length)html+='<p class="authnote">'+t('friendsEmpty')+'</p>';
  }else{
    html+=`<div class="friend-addrow"><input id="friendQueryPage" maxlength="80" placeholder="${esc(t('friendAddPlaceholder'))}">
      <button id="friendAddBtnPage" class="joinbtn" type="button">${t('friendAdd')}</button></div>`;
    html+=friendsSectionHtml('recent',t('friendsRecentOpponents'),recent.map(r=>{
      const act=r.relation==='friend'?`<span class="friend-tag">${t('friendAlready')}</span>`
        :r.relation==='requested_out'?`<span class="friend-tag">${t('friendPendingOut')}</span>`
        :r.relation==='requested_in'?`<button class="friend-btn primary" type="button" data-friend-accept="${esc(r.id)}">${t('friendAccept')}</button>`
        :`<button class="friend-btn primary" type="button" data-friend-add-id="${esc(r.id)}">${t('friendAdd')}</button>`;
      return friendRowHtml(r,act);
    }));
    if(!recent.length)html+='<p class="authnote">'+t('friendsEmpty')+'</p>';
  }
  $('friendsPageBody').innerHTML=html;
  const search=$('friendsSearch');
  if(search)search.oninput=()=>{friendsSearch=search.value;
    const pos=search.selectionStart; renderFriends();
    const s2=$('friendsSearch'); if(s2){s2.focus(); s2.setSelectionRange(pos,pos);}};
  const addBtn=$('friendAddBtnPage');
  if(addBtn)addBtn.onclick=async()=>{
    const query=$('friendQueryPage').value.trim(); if(!query)return;
    addBtn.disabled=true;
    try{
      const d=await api('/api/friends/request',{query});
      friendsData=d; renderFriends();
      $('friendsPageMsg').textContent=t(d.friendsNow||d.alreadyFriends?'friendNowFriends':'friendRequestSent');
    }catch(e){$('friendsPageMsg').textContent=friendlyError(e.message);}
    finally{addBtn.disabled=false;}
  };
}
function openFriendsPage(tab){
  if(tab){friendsTab=tab;profileFriendsTab=tab;}
  $('friendsPage').classList.remove('hidden');
  document.body.classList.add('friends-open');
  renderFriends(); loadFriends(true);
}
function closeFriendsPage(){
  $('friendsPage').classList.add('hidden');
  document.body.classList.remove('friends-open');
}
// Friend-request popup on game open (and when one arrives while idle):
// one at a time, accept/decline; Esc/backdrop defers (stays in profile),
// never interrupts a game or stacks on another dialog. Seen ids are
// per-session so a deferred request does not nag every 10s poll.
const friendReqSeen=new Set(); let friendReqShowing=false;
async function maybeShowFriendRequests(){
  if(friendReqShowing||!friendsUsable())return;
  if(inActiveGame()||levelNoticeShowing||document.getElementById('splash')
     ||document.querySelector('dialog[open]')){
    if((friendsData.requestsIn||[]).some(r=>!friendReqSeen.has(r.id)))
      setTimeout(maybeShowFriendRequests,1000);
    return;
  }
  const req=(friendsData.requestsIn||[]).find(r=>!friendReqSeen.has(r.id));
  if(!req)return;
  friendReqSeen.add(req.id); friendReqShowing=true;
  try{
    const accept=await new Promise(done=>{
      const d=$('friendDialog'); if(!d){done(null);return;}
      $('friendDialogMsg').textContent=t('friendRequestPopup',{name:req.name||t('player'),level:Number.isFinite(req.level)?req.level:1});
      $('friendDialogAccept').textContent=t('friendAccept');
      $('friendDialogDecline').textContent=t('friendDecline');
      let settled=false;
      const end=v=>{if(settled)return;settled=true;try{d.close();}catch(e){}done(v);};
      $('friendDialogAccept').onclick=()=>end(true);
      $('friendDialogDecline').onclick=()=>end(false);
      d.oncancel=e=>{e.preventDefault();end(null);};
      d.onclick=e=>{if(e.target===d)end(null);};
      if(d.open)d.close();
      d.showModal();
    });
    if(accept!==null){
      friendsData=await api('/api/friends/respond',{fromId:req.id,accept});
      renderFriends();
      $('friendsMsg').textContent=t(friendsData.alreadyFriends?'friendRaceAccepted'
        :friendsData.alreadyHandled?'friendRequestAlreadyHandled'
        :accept?'friendNowFriends':'friendRequestDeclined');
    }
  }catch(e){/* request may have been handled in profile meanwhile */}
  finally{ friendReqShowing=false; maybeShowFriendRequests(); }
}
async function promptSpectateStarted(code,roomPassword,privateRoom){
  const ok=await hexConfirm(t('friendRoomStartedSpectate'),{okLabel:t('spectate')});
  if(!ok)return false;
  const d=await spectateWithPassword(code,roomPassword||'',!!privateRoom);
  if(!d)return false;
  enterGame(d);return true;
}
async function handleJoinStatus(){
  const js=friendsData.joinStatus;
  if(!js||js.at===handledJoinAt)return;
  if(js.status==='pending'){$('friendsMsg').textContent=t('friendJoinPending');return;}
  if(js.status==='declined'&&js.canSpectate&&
     (document.getElementById('splash')||document.querySelector('dialog[open]'))){
    setTimeout(handleJoinStatus,1000);return;}
  handledJoinAt=js.at;
  if(js.status==='cancelled'){$('friendsMsg').textContent=t('friendJoinCancelled');return;}
  if(js.status==='declined'){
    if(js.canSpectate&&js.code&&!inActiveGame()){
      try{ if(await promptSpectateStarted(js.code,'',js.privateRoom))return; }catch(e){}
    }
    $('friendsMsg').textContent=t('friendJoinDeclined');
    $('lobbyMsg').textContent=t('friendJoinDeclined'); return;
  }
  if(js.status==='approved'&&js.code&&js.token){
    if(session&&session.code===js.code)return;
    try{
      const r=await api(`/api/rooms/${js.code}?token=${js.token}`);
      enterGame({code:js.code,color:js.color||'red',token:js.token,state:r.state});
    }catch(e){$('lobbyMsg').textContent=t('friendJoinDeclined');}
  }
}
$('friendAddBtn').onclick=async()=>{
  const query=$('friendQuery').value.trim();
  if(!query)return;
  $('friendAddBtn').disabled=true;
  try{
    const d=await api('/api/friends/request',{query});
    friendsData=d; renderFriends(); $('friendQuery').value='';
    $('friendsMsg').textContent=t(d.friendsNow||d.alreadyFriends?'friendNowFriends':'friendRequestSent');
  }catch(e){$('friendsMsg').textContent=friendlyError(e.message);}
  finally{$('friendAddBtn').disabled=false;}
};
$('friendsMoreBtn').onclick=()=>openFriendsPage(profileFriendsTab);
document.querySelectorAll('[data-profile-friends-tab]').forEach(b=>b.onclick=()=>{profileFriendsTab=b.dataset.profileFriendsTab;renderFriends();});
$('friendsBackBtn').onclick=closeFriendsPage;
document.querySelectorAll('[data-friends-tab]').forEach(b=>b.onclick=()=>{friendsTab=b.dataset.friendsTab;profileFriendsTab=friendsTab;renderFriends();});
async function friendsClick(e){
  const more=e.target.closest('[data-friends-more]');
  if(more){friendsShown[more.dataset.friendsMore]=(friendsShown[more.dataset.friendsMore]||5)+10;renderFriends();return;}
  const addId=e.target.closest('[data-friend-add-id]');
  if(addId){addId.disabled=true;
    try{friendsData=await api('/api/friends/request',{accountId:addId.dataset.friendAddId});
      renderFriends();$('friendsPageMsg').textContent=t('friendRequestSent');}
    catch(err){$('friendsPageMsg').textContent=friendlyError(err.message);addId.disabled=false;}
    return;}
  const acc=e.target.closest('[data-friend-accept]');
  const dec=e.target.closest('[data-friend-decline]');
  const rem=e.target.closest('[data-friend-remove]');
  const cancelReq=e.target.closest('[data-friend-cancel]');
  const join=e.target.closest('[data-friend-join]');
  const joinCancel=e.target.closest('[data-friend-join-cancel]');
  const spectate=e.target.closest('[data-friend-spectate]');
  const rejoin=e.target.closest('[data-friend-rejoin]');
  try{
    if(acc||dec){
      (acc||dec).disabled=true;
      friendsData=await api('/api/friends/respond',
        {fromId:(acc||dec).dataset.friendAccept||(acc||dec).dataset.friendDecline,accept:!!acc});
      renderFriends();
      friendsMsgEl().textContent=t(friendsData.alreadyFriends?'friendRaceAccepted'
        :friendsData.alreadyHandled?'friendRequestAlreadyHandled'
        :acc?'friendNowFriends':'friendRequestDeclined');
    }else if(cancelReq){
      cancelReq.disabled=true;
      friendsData=await api('/api/friends/cancel',{toId:cancelReq.dataset.friendCancel});
      renderFriends();
      friendsMsgEl().textContent=t(friendsData.alreadyFriends?'friendRaceAccepted'
        :friendsData.alreadyHandled?'friendRequestAlreadyHandled':'friendRequestCancelled');
    }else if(rem){
      if(window.confirmFriendRemove&&!await confirmFriendRemove(rem.dataset.friendRemove))return;
      friendsData=await api('/api/friends/remove',{id:rem.dataset.friendRemove});
      renderFriends(); friendsMsgEl().textContent=t('friendRemoved');
    }else if(joinCancel){
      joinCancel.disabled=true;
      const d=await api(`/api/rooms/${joinCancel.dataset.friendJoinCancel}/join-request-cancel`,{});
      await loadFriends(true);
      friendsMsgEl().textContent=t(d.alreadyApproved?'friendJoinPending':'friendJoinCancelled');
    }else if(join){
      const roomPassword=join.dataset.private?await hexPrompt(t('roomPasswordPrompt')):null;
      if(join.dataset.private&&roomPassword===null)return;
      join.disabled=true;
      await api(`/api/rooms/${join.dataset.friendJoin}/join-request`,{roomPassword:roomPassword||''});
      await loadFriends(true);
      friendsMsgEl().textContent=t('friendJoinPending');
    }else if(rejoin){
      rejoin.disabled=true;
      const d=await api(`/api/rooms/${rejoin.dataset.friendRejoin}/join`,{deviceId});
      enterGame(d);
    }else if(spectate&&spectate.dataset.friendSpectate){
      spectate.disabled=true;
      const d=await spectateWithPassword(spectate.dataset.friendSpectate,'',
        !!spectate.dataset.private);
      if(!d){spectate.disabled=false;return;}
      enterGame(d);
    }
  }catch(err){
    if(err.message==='room_started'&&join&&err.data&&err.data.canSpectate){
      join.disabled=false;
      try{ await promptSpectateStarted(err.data.code||join.dataset.friendJoin,'',err.data.privateRoom); }
      catch(e2){ friendsMsgEl().textContent=friendlyError(e2.message); }
      loadFriends(true); return;
    }
    if(err.message==='out_of_energy'&&join){
      join.disabled=false;
      try{ if(await offerTicketRefill(async()=>{join.click();}))return; }
      catch(e2){ $('friendsMsg').textContent=friendlyError(e2.message); return; }
    }
    friendsMsgEl().textContent=friendlyError(err.message);
    if(join)join.disabled=false;
    if(spectate)spectate.disabled=false;}
}
$('friendsBox').addEventListener('click',friendsClick);
$('friendsPage').addEventListener('click',friendsClick);
// v158 abandonment banner: opponent left; after 10 minutes the
// remaining player chooses forfeit win or cancel+refund. The server
// never auto-judges, and the banner says so in plain words.
function renderAbandonment(){
  const box=$('abandonBanner'); if(!box)return;
  const ab=state&&state.abandonment;
  if(!ab||isSpectator()||tutorial){box.classList.add('hidden');box.dataset.sig='';return;}
  const ft=window.flowText||(k=>k);
  const mins=Math.max(0,Math.ceil((ab.forfeitAvailableAt-Date.now())/60000));
  const sig=[ab.opponentLeftAt,ab.forfeitAvailable,ab.pendingHostDecision,mins,window.I18N?.lang].join(':');
  if(box.dataset.sig===sig){box.classList.remove('hidden');return;}
  box.dataset.sig=sig; box.classList.remove('hidden');
  if(ab.pendingHostDecision){box.textContent=ft('hostAwayWait');return;}
  if(!ab.forfeitAvailable){box.textContent=ft('oppLeftWait');return;}
  box.innerHTML='';
  const msg=document.createElement('div');msg.textContent=ft('forfeitChoice');box.appendChild(msg);
  const row=document.createElement('div');row.className='abandon-actions';
  const mk=(label,choice)=>{const b=document.createElement('button');b.type='button';
    b.className='authbtn';b.textContent=label;
    b.onclick=async()=>{row.querySelectorAll('button').forEach(x=>x.disabled=true);
      try{const d=await api(`/api/rooms/${session.code}/forfeit`,{token:session.token,deviceId,choice});
        if(d.account)currentUser=d.account;
        if(d.closed){suppressRoomLeave=true;$('leaveBtn').click();refreshWallet();}
        else{state=d.state;box.dataset.sig='';render();refreshWallet();}
      }catch(e){$('gameMsg').textContent=friendlyError(e.message);
        row.querySelectorAll('button').forEach(x=>x.disabled=false);}};
    return b;};
  row.appendChild(mk(ft('forfeitWinBtn'),'win'));
  row.appendChild(mk(ft('forfeitCancelBtn'),'cancel'));
  box.appendChild(row);
}

// v162 idle countdown: last 30s banner; turn player can Continue
// (+3 min, repeatable), opponent/spectator just sees the countdown.
let idleTick=null;
function renderIdle(){
  const box=$('idleBanner'); if(!box)return;
  const idle=state&&state.idle;
  const remain=idle?Math.ceil((idle.deadlineAt-Date.now())/1000):0;
  if(!idle||tutorial||state.gameStatus!=='playing'||remain>30||remain<=0){
    box.classList.add('hidden'); box.dataset.sig='';
    if(idleTick){clearInterval(idleTick);idleTick=null;} return;
  }
  if(!idleTick) idleTick=setInterval(()=>{renderIdle();},250);
  const F=window.flowText||(k=>k);
  const mine=!isSpectator()&&myColor()===idle.color;
  const sig=[idle.color,idle.deadlineAt,remain,mine,window.I18N?.lang].join(':');
  if(box.dataset.sig===sig){box.classList.remove('hidden');return;}
  box.dataset.sig=sig; box.classList.remove('hidden'); box.innerHTML='';
  const msg=document.createElement('div');
  msg.textContent=(F(mine?'idleWarn':'idleOppWarn')||'').replace('{s}',remain);
  box.appendChild(msg);
  const bar=document.createElement('div');bar.className='idle-bar';
  const fill=document.createElement('i');fill.style.width=Math.max(0,remain/30*100)+'%';
  bar.appendChild(fill);box.appendChild(bar);
  if(mine){
    const b=document.createElement('button');b.type='button';b.className='authbtn idle-continue';
    b.textContent=F('idleContinue');
    b.onclick=async()=>{b.disabled=true;
      try{const d=await api(`/api/rooms/${session.code}/idle-continue`,{token:session.token,deviceId});
        state=d.state;box.dataset.sig='';render();
      }catch(e){$('gameMsg').textContent=friendlyError(e.message);b.disabled=false;}};
    box.appendChild(b);
  }
}
function renderJoinRequests(){
  const banner=$('joinRequestBanner');
  const reqs=(state&&state.joinRequests)||[];
  banner.classList.toggle('hidden',!reqs.length);
  banner.innerHTML=reqs.map(r=>
    `<div class="friend-row"><span class="friend-main">${esc(t('joinRequestFrom',{name:r.name||t('player')}))}</span>
     <button class="friend-btn primary" type="button" data-join-approve="${esc(r.accountId)}">${t('joinApprove')}</button>
     <button class="friend-btn danger" type="button" data-join-decline="${esc(r.accountId)}">${t('joinDecline')}</button></div>`).join('');
}
$('joinRequestBanner').addEventListener('click',async e=>{
  const app=e.target.closest('[data-join-approve]');
  const dec=e.target.closest('[data-join-decline]');
  if(!app&&!dec)return;
  const btn=app||dec; btn.disabled=true;
  try{
    const d=await api(`/api/rooms/${session.code}/join-decision`,
      {token:session.token,
       accountId:btn.dataset.joinApprove||btn.dataset.joinDecline,accept:!!app});
    state=d.state; render();
  }catch(err){$('gameMsg').textContent=friendlyError(err.message);btn.disabled=false;}
});
let lastChatCount=-1, chatExpanded=false, chatUnreadCount=0, chatRoomKey='';
function renderChat(){
  const box=$('chatBox');
  const show=!!(state&&state.mode==='room'&&state.players.blue&&state.players.red&&!isSpectator());
  box.classList.toggle('hidden',!show);
  if(!show)return;
  const spec=isSpectator();
  $('chatRow').classList.remove('hidden');
  const opp=state.opponent;
  const isFriend=opp&&(friendsData.friends||[]).some(f=>f.id===opp.accountId);
  const canPermanent=!spec&&!!(opp&&opp.loggedIn&&currentUser&&!currentUser.guestOnly&&opp.accountId!==currentUser.id);
  $('chatPermanentBtn').classList.toggle('hidden',!(canPermanent&&!state.chatPermanent));
  $('chatPermanentDone').classList.toggle('hidden',!(canPermanent&&state.chatPermanent));
  const meFormal=!!(currentUser&&!currentUser.guestOnly);
  const canAdd=!!(opp&&opp.loggedIn&&meFormal&&
      opp.accountId!==currentUser.id&&!isFriend&&!requestedFriendIds.has(opp.accountId));
  $('addFriendBtn').classList.toggle('hidden',spec||!canAdd);
  const bindChip=$('friendBindChip');
  const showBind=!spec&&!!opp&&opp.accountId!==currentUser?.id&&!isFriend&&
    !requestedFriendIds.has(opp.accountId)&&(!meFormal||!opp.loggedIn);
  bindChip.classList.toggle('hidden',!showBind);
  if(showBind)bindChip.textContent=t(!meFormal?'friendBindMe':'friendBindOpp');
  const msgs=state.messages||[];
  const roomKey=state.code+':'+(state.opponent?.accountId||'');
  if(roomKey!==chatRoomKey){chatRoomKey=roomKey;lastChatCount=msgs.length;chatUnreadCount=0;chatExpanded=false;}
  if(msgs.length>lastChatCount&&!chatExpanded)
    chatUnreadCount+=msgs.slice(lastChatCount).filter(m=>m.color!==myColor()).length;
  if(chatExpanded)chatUnreadCount=0;
  lastChatCount=msgs.length;
  $('chatPanel').classList.toggle('hidden',!chatExpanded);
  box.classList.toggle('chat-open',chatExpanded);
  $('chatToggleBtn').setAttribute('aria-expanded',chatExpanded?'true':'false');
  $('chatChevron').textContent=chatExpanded?'▾':'▸';
  const unread=$('chatUnread');
  unread.classList.toggle('hidden',!chatUnreadCount);
  unread.textContent=chatUnreadCount>9?'9+':String(chatUnreadCount);
  $('chatSendBtn').setAttribute('aria-label',t('chatSend'));
  $('chatSendBtn').title=t('chatSend');
  $('chatMessages').innerHTML=msgs.length?msgs.map(m=>
    `<div class="chat-msg ${m.color}${m.color===myColor()?' mine':''}"><b>${esc(m.name)}</b> ${esc(m.text)}</div>`).join('')
    :'<div class="chat-empty">'+t('chatEmpty')+'</div>';
  if(chatExpanded){const el=$('chatMessages');el.scrollTop=el.scrollHeight;}
}
$('chatToggleBtn').onclick=()=>{chatExpanded=!chatExpanded;renderChat();};
async function sendChat(){
  if(isSpectator())return;
  const text=$('chatInput').value.trim().slice(0,200);
  if(!text||!session)return;
  $('chatSendBtn').disabled=true;
  try{
    const d=await api(`/api/rooms/${session.code}/chat`,{token:session.token,text});
    $('chatInput').value=''; state=d.state; chatExpanded=true; render();
  }catch(e){$('gameMsg').textContent=friendlyError(e.message);}
  finally{$('chatSendBtn').disabled=false;}
}
$('chatSendBtn').onclick=sendChat;
$('chatInput').addEventListener('keydown',e=>{if(e.key==='Enter')sendChat();});
$('chatPermanentBtn').onclick=async()=>{
  const opp=state&&state.opponent; if(!opp)return;
  if(!await hexConfirm(t('chatPermanentConfirm')))return;
  $('chatPermanentBtn').disabled=true;
  try{
    const d=await api('/api/chat/permanent',{accountId:opp.accountId});
    if(d.account){currentUser=d.account;refreshWallet();}
    if(state)state.chatPermanent=true;
    $('gameMsg').textContent=t('chatPermanentDone');
    renderChat();
  }catch(e){$('gameMsg').textContent=friendlyError(e.message);}
  finally{$('chatPermanentBtn').disabled=false;}
};
$('addFriendBtn').onclick=async()=>{
  const opp=state&&state.opponent; if(!opp)return;
  try{
    await api('/api/friends/request',{accountId:opp.accountId});
    requestedFriendIds.add(opp.accountId);
    $('gameMsg').textContent=t('friendRequestToOpponent');
    renderChat(); loadFriends(true);
  }catch(e){$('gameMsg').textContent=friendlyError(e.message);}
};
$('friendBindChip').onclick=()=>{
  if(currentUser&&currentUser.guestOnly){suppressRoomLeave=true;$('leaveBtn').click();showView('profile');}
  else $('gameMsg').textContent=t('friendBindOppMsg');
};

refreshWallet();

// v154 invite link: never blind auto-join as a fresh guest. In-app
// browsers (WhatsApp etc.) have separate cookies/localStorage, so a
// logged-in player opening the link there looked like a new guest and
// occupied the red seat, blocking the intended player (room_full).
// Wait for auth, join directly only as a formal account; otherwise ask:
// confirm = log in first (room kept), cancel = join as guest.
const INVITE_LABELS={msg:['你而家未登入（可能係用其他瀏覽器開連結）。先登入再入房，房主先會見到你原本帳戶。確定＝去登入，取消＝以訪客入房。','你目前未登入（可能用其他瀏覽器開啟連結）。先登入再進房，房主才會看到你原本帳戶。確定＝去登入，取消＝以訪客進房。','You are not logged in here (the link may have opened in another browser). Log in first so the host sees your real account. Confirm = log in, Cancel = join as guest.']};
window.hexInviteJoin=async code=>{
  localStorage.setItem('hexPendingRoom',code);
  await refreshWallet();
  if(currentUser&&!currentUser.guestOnly){localStorage.removeItem('hexPendingRoom');$('joinBtn').click();return;}
  const li=Math.min(2,Math.max(0,HEX_DIALOG_LANGS.indexOf(window.I18N?.lang||'zh-HK')));
  const loginFirst=await hexConfirm(INVITE_LABELS.msg[li]||INVITE_LABELS.msg[2]);
  if(loginFirst){showView('profile');return;}
  localStorage.removeItem('hexPendingRoom');$('joinBtn').click();
};
// After login redirect, resume a pending invite room.
(function(){const pending=localStorage.getItem('hexPendingRoom');
  if(pending&&/^[A-Z0-9]{6}$/.test(pending)&&!new URLSearchParams(location.search).get('room')){
    setTimeout(()=>{if(window.hexGoJoin)window.hexGoJoin(pending);window.hexInviteJoin(pending);},600);}})();

$('roomInfo').addEventListener('click',async()=>{
 const code=$('roomInfo').dataset.code; if(!code)return;
 const text=location.origin+'/?room='+code+'\n'+t('room',{code});
 try{await navigator.clipboard.writeText(text);$('gameMsg').textContent='✓ '+t('room',{code});}
 catch(e){const ta=document.createElement('textarea');ta.value=text;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();$('gameMsg').textContent='✓ '+t('room',{code});}
});
(function(){const q=new URLSearchParams(location.search).get('room');if(q&&$('joinCode'))$('joinCode').value=q.toUpperCase();})();

// First open: brand-new players get a welcome card into the tutorial;
// returning players (existing device/name) and anyone who finished or
// skipped it never see it again. Room-invite links skip it too.
(function(){
  const roomLink=new URLSearchParams(location.search).get('room');
  if(hexReturningPlayer||roomLink||localStorage.getItem('hexTutorialDone'))return;
  const w=$('tutWelcome');if(!w)return;
  const sync=()=>{$('tutWelcomeTitle').textContent=t('tutWelcomeTitle');
    $('tutWelcomeText').textContent=t('tutWelcomeText');
    $('tutWelcomeStart').textContent=t('tutWelcomeStart');
    $('tutWelcomeSkip').textContent=t('tutSkip');};
  sync();window.window.addEventListener&&window.addEventListener('hex-lang-change',sync);
  w.classList.remove('hidden');
  $('tutWelcomeStart').onclick=()=>{w.classList.add('hidden');startTutorial();};
  $('tutWelcomeSkip').onclick=()=>{localStorage.setItem('hexTutorialDone','1');w.classList.add('hidden');};
})();
