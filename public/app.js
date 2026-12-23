'use strict';
const $=id=>document.getElementById(id);
const ICONS={lock:'🔒',bomb:'💣',reverse:'⇄',seal:'⛔',boost:'⬆',weaken:'⬇',wild:'★',extra:'↺',swap:'⇋',copy:'⧉',repair:'✚'};
let mode='room', session=null, state=null, selected=null, poll=null;
let deviceId=localStorage.getItem('hexDeviceId');
if(!deviceId){deviceId=Math.random().toString(36).slice(2)+Date.now();localStorage.setItem('hexDeviceId',deviceId);}
$('name').value=localStorage.getItem('hexName')||'';

async function api(path,body){
  const r=await fetch(path,{method:body?'POST':'GET',credentials:'same-origin',
    headers:{'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined});
  const d=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(d.message||d.error||('HTTP '+r.status));
  return d;
}
let currentUser=null, authProviders={}, profileRefreshedFor=null;
let leavePromptShown=false, suppressLeavePrompt=false, lastGuestLevel=null;
const PROVIDER_LABEL={google:'Google',apple:'Apple',email:'電郵',guest:'訪客'};
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
// Bottom-nav views: home is play-first; profile/shop/offers/help are
// separate screens so the lobby is never one long scroll.
function showView(name){
  for(const v of ['home','profile','shop','offers','help'])
    $('view-'+v).classList.toggle('hidden',v!==name);
  document.querySelectorAll('#bottomNav .navbtn').forEach(b=>
    b.classList.toggle('active',b.dataset.view===name));
  window.scrollTo({top:0});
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
  const coming=[['google','Google'],['apple','Apple'],['email','電郵']]
    .filter(([p])=>!providers[p]&&!bound(p)).map(([,label])=>label);
  const rewardClaimed=!!(u&&u.bindingRewardClaimed);
  return {show,anyFormal,comingSoon:coming.length?coming.join('／')+' 登入即將推出':'',
    guest:!u,rewardClaimed,rewardEligible:!rewardClaimed,rewardTokens:100,
    rewardText:rewardClaimed?'🎁 綁定帳戶獎勵 100 代幣 · 已領取 ✓'
      :'🎁 綁定帳戶送 100 代幣（只送一次）'};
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
  return '你已經累積 Lv '+(u.level||1)+' · '+(u.xp||0)+' XP'+
    ((u.wins||0)+(u.losses||0)+(u.draws||0)>0
      ?' · 勝 '+(u.wins||0)+' 負 '+(u.losses||0)+' 和 '+(u.draws||0):'')+
    '。登入綁定帳戶，先可以永久保留等級、經驗同對戰紀錄；'+
    '離開或者清除瀏覽器資料之前唔綁定，有機會冇晒之前嘅紀錄同經驗值。';
}
function updateGuestReminders(){
  const u=currentUser, show=guestHasProgress(u);
  const banner=$('guestBanner'), gameBox=$('guestGameReminder');
  if(banner){
    banner.classList.toggle('hidden',!show);
    if(show){
      $('guestBannerText').textContent=guestProgressText(u);
      const ui=authUiState(authProviders,u);
      const actions=[];
      if(ui.show.google)actions.push('<a class="authbtn" data-bind-link href="/auth/google">綁定 Google 帳戶，保留紀錄 · 送 100 代幣</a>');
      if(ui.show.apple)actions.push('<a class="authbtn" data-bind-link href="/auth/apple">綁定 Apple 帳戶，保留紀錄 · 送 100 代幣</a>');
      if(ui.show.email)actions.push('<button class="authbtn" type="button" data-bind-email>用電郵綁定，保留紀錄 · 送 100 代幣</button>');
      if(!actions.length)actions.push('<span class="authnote">正式登入即將推出；推出後記得返嚟綁定，唔好清除呢部機嘅瀏覽器資料住。</span>');
      $('guestBannerActions').innerHTML=actions.join('');
    }
  }
  if(gameBox){
    const finished=!!(state&&state.gameStatus==='finished');
    gameBox.classList.toggle('hidden',!(show&&finished));
    if(show&&finished)$('guestGameReminderText').textContent=
      '呢局打完喇。'+guestProgressText(u);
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
  e.returnValue='你而家係訪客，未登入綁定帳戶。離開或者清除瀏覽器資料，有機會冇晒之前嘅等級、經驗同對戰紀錄。確定要離開？';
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
    el.textContent=!u?'用 '+label+' 開新帳戶登入':'綁定 '+label+' 帳戶';
    el.classList.toggle('hidden',!ui.show[key]);
  }
  $('authButtons').classList.toggle('hidden',!(ui.show.google||ui.show.apple));
  $('emailBox').classList.toggle('hidden',!ui.show.email);
  $('emailLabel').textContent=!u?'用電郵開新帳戶登入':'綁定電郵帳戶';
  $('emailBtn').textContent=u?'寄綁定連結俾我':'寄登入連結俾我';
  $('emailBtn').disabled=false;
  $('newAccountTitle').textContent=!u?'開新帳戶登入'
    :(u.guestOnly?'綁定正式帳戶':'綁定其他登入方式');
  const rewardBox=$('bindingRewardBox');
  rewardBox.textContent=ui.rewardText;
  rewardBox.classList.toggle('claimed',ui.rewardClaimed);
  $('guestBtn').classList.toggle('hidden',!ui.guest);
  $('guestNote').classList.toggle('hidden',!ui.guest);
  $('guestChoice').classList.toggle('hidden',!ui.guest);
  // Home choices stay compact: guest vs new account before login,
  // bind-for-reward while guest, hidden once formally bound + claimed.
  const choices=$('accountChoices');
  const showChoices=!u||u.guestOnly||ui.rewardEligible;
  choices.classList.toggle('hidden',!showChoices);
  $('homeGuestBtn').classList.toggle('hidden',!!(u&&!u.guestOnly));
  $('homeGuestBtn').textContent=u&&u.guestOnly?'訪客試玩中':'訪客試玩';
  $('homeNewAccountBtn').textContent=!u?'開新帳戶登入 · 送 100 代幣'
    :'綁定帳戶 · 送 100 代幣';
  $('comingSoon').textContent=ui.comingSoon;
  $('comingSoon').classList.toggle('hidden',!ui.comingSoon);
  $('logoutBtn').classList.toggle('hidden',!u);
  if(!u){
    $('authStatus').textContent=ui.anyFormal
      ?'揀一個方式開始：開新帳戶登入，紀錄永久保存，第一次綁定送 100 代幣；或者訪客試玩，之後綁定返都得，獎勵照送。'
      :'而家可以即刻訪客試玩，唔使登入。打過嘅紀錄會先幫你留住，之後開新帳戶綁定返，等級同紀錄唔會唔見，第一次綁定送 100 代幣。';
    $('boundBox').innerHTML=''; $('profileBox').innerHTML='';
    updateGuestReminders();
    $('offersList').innerHTML='<div>登入或者訪客試玩之後，優惠會喺呢度出現。</div>';
    loadShop();
    $('playerName').textContent=$('name').value||'玩家';
    $('playerStatus').textContent='未登入';
    $('wallet').textContent='撳開波即刻玩';
    return;
  }
  $('authStatus').textContent=(u.guestOnly?'訪客試玩中':'已登入')+'：'+u.name+
    (u.email?'（'+u.email+'）':'')+
    (u.guestOnly?(ui.anyFormal?' — 綁定上面嘅帳戶之後，換機都搵得返紀錄，第一次綁定送 100 代幣。'
      :' — 紀錄會先幫你留住，正式登入推出後綁定返就得，第一次綁定送 100 代幣。'):'');
  $('boundBox').innerHTML=u.providers.filter(p=>p!=='guest').map(p=>
    `<span class="chip">${PROVIDER_LABEL[p]} 已綁定 ✓</span>`).join('');
  const pct=u.xpForNextLevel?Math.min(100,Math.round(u.xpIntoLevel/u.xpForNextLevel*100)):100;
  const hist=(u.history||[]).map(h=>{
    const d=new Date(h.at), date=isNaN(d)?'':d.toLocaleDateString('zh-Hant');
    const res=h.result==='win'?'勝':h.result==='draw'?'和':'負';
    const opp=h.opponentType==='ai'?'電腦':h.opponentType==='local'?'同機對手':esc(h.opponentName);
    return `<li>${date} · ${res} ${h.scoreFor}:${h.scoreAgainst} 對 ${opp}（${h.boardSize} 格）· +${h.xpEarned} XP${h.tokensEarned?' · +'+h.tokensEarned+' 代幣':''}</li>`;
  }).join('');
  $('profileBox').innerHTML=
    `<div>Lv ${u.level} · ${u.xp} XP${u.xpForNextLevel?'（升下一級仲差 '+(u.xpForNextLevel-u.xpIntoLevel)+' XP）':'（已滿級）'}</div>`+
    `<div class="xpbar"><i style="width:${pct}%"></i></div>`+
    `<div>勝 ${u.wins} · 負 ${u.losses} · 和 ${u.draws}</div>`+
    (hist?`<div>最近對局</div><ul class="history">${hist}</ul>`:'<div>未有對局紀錄，打完一局就會記低。</div>');
  $('playerName').textContent=u.name||'玩家';
  $('playerStatus').textContent=u.guestOnly?'訪客':'已登入';
  $('wallet').textContent=`Lv ${u.level} · ⚡${u.energy}/${u.energyCap} · 🪙${u.tokens}`+
    (u.revealCredits?` · 公開手牌×${u.revealCredits}`:'');
  loadOffers(); loadShop();
  updateGuestReminders();
  if(u.name&&u.name!=='玩家'&&!$('name').value)$('name').value=u.name;
}

const OFFER_LABEL={token_grant:'送代幣',energy_grant:'送體力',discount_coupon:'折扣券',
  free_reveal:'免費公開手牌',special_unlock:'解鎖特別牌'};

let shopCurrency='hkd', shopData=null;
const fmtPrice=(minor,cur)=>cur==='hkd'?'HK$'+(minor/100).toFixed(2):'NT$'+(minor/100).toFixed(0);
async function loadShop(){
  try{
    shopData=await api('/api/shop');
    const mode=$('shopMode');
    if(shopData.testMode){mode.textContent='測試模式 · 唔會真扣款';mode.classList.remove('hidden');}
    else mode.classList.add('hidden');
    if(!shopData.configured){
      $('shopNote').textContent='商店即將推出，而家仲未開放付款，你可以先玩同累積紀錄。';
    } else if(!currentUser){
      $('shopNote').textContent='登入或者訪客試玩之後，綁定正式帳戶就可以買。';
    } else if(currentUser.guestOnly){
      $('shopNote').textContent='你而家係訪客：買之前請先喺上面綁定 Google／Apple／電郵，你嘅等級、經驗同紀錄會保留。';
    } else {
      $('shopNote').textContent='揀一件產品，撳購買會去 Stripe 安全付款頁。'+
        (currentUser.passActive?'你嘅月費 Pass 有效至 '+new Date(currentUser.passUntil).toLocaleDateString('zh-Hant')+'。':'');
    }
    $('shopList').innerHTML=(shopData.products||[]).map(pr=>{
      const price=pr.prices&&pr.prices[shopCurrency];
      const grants=[pr.tokens?pr.tokens+' 代幣':'',pr.energy?'體力 +'+pr.energy:'',
        pr.revealCredits?pr.revealCredits+' 次免費公開手牌':'',
        pr.passDays?'Pass '+pr.passDays+' 日':''].filter(Boolean).join(' · ');
      const canBuy=shopData.configured&&price;
      return `<div class="wallet"><b>${esc(pr.name)}</b> — ${price?fmtPrice(price,shopCurrency):'呢種貨幣未有價錢'}
        <div>${esc(pr.description||'')}</div><div>${esc(grants)}</div>
        <button class="authbtn" type="button" data-buy="${esc(pr.id)}" ${canBuy?'':'disabled'} style="margin-top:6px">
        ${shopData.configured?'購買':'即將推出'}</button></div>`;
    }).join('')||'<div>暫時未有產品。</div>';
    if(currentUser&&!currentUser.guestOnly){
      try{ const od=await api('/api/shop/orders');
        $('myOrders').innerHTML=(od.orders||[]).length
          ?'<div><b>我的訂單</b></div>'+od.orders.map(o=>
            `<div class="wallet">${new Date(o.createdAt).toLocaleDateString('zh-Hant')} · ${esc(o.productName||o.productId)} · ${esc(o.status)} · ${fmtPrice(o.amountTotal||0,o.currency||'hkd')}</div>`).join('')
          :'';
      }catch(e){}
    } else $('myOrders').innerHTML='';
    const q=new URLSearchParams(location.search);
    if(q.get('shop')==='success')$('shopMsg').textContent='付款完成，代幣／體力／Pass 入帳中，重新整理就會見到。';
    if(q.get('shop')==='cancelled')$('shopMsg').textContent='已取消付款，未扣款。';
  }catch(e){ $('shopNote').textContent='商店載入唔到，請稍後再試。'; }
}
$('shopCurrency').addEventListener('click',e=>{
  const b=e.target.closest('[data-cur]'); if(!b)return;
  shopCurrency=b.dataset.cur;
  document.querySelectorAll('#shopCurrency .tab').forEach(t=>t.classList.toggle('active',t===b));
  loadShop();
});
$('shopList').addEventListener('click',async e=>{
  const btn=e.target.closest('[data-buy]'); if(!btn||btn.disabled)return;
  if(!currentUser){$('shopMsg').textContent='請先登入或者訪客試玩，綁定正式帳戶先買到。';showView('profile');return;}
  if(currentUser.guestOnly){$('shopMsg').textContent='買之前請先綁定正式帳戶，你訪客嘅紀錄會保留。';showView('profile');return;}
  btn.disabled=true; $('shopMsg').textContent='開緊安全付款頁…';
  try{
    const d=await api('/api/shop/checkout',{productId:btn.dataset.buy,
      currency:shopCurrency,couponCode:$('couponInput').value.trim()||undefined});
    location.href=d.url;
  }catch(err){ btn.disabled=false;
    $('shopMsg').textContent='買唔到：'+err.message; }
});

async function loadOffers(){
  if(!currentUser) return;
  try{
    const d=await api('/api/offers');
    const rows=(d.offers||[]).map(o=>{
      const detail=o.type==='discount_coupon'
        ?(o.discountType==='percent'?o.discountValue+'% 折扣':'減 '+o.discountValue)
        :o.type==='special_unlock'?esc(o.specialId):o.amount;
      const end=o.endsAt?'｜到期：'+new Date(o.endsAt).toLocaleDateString('zh-Hant'):'';
      if(o.claimed) return `<div class="wallet">${esc(o.name)}（${OFFER_LABEL[o.type]} ${detail}）— 已領取${o.coupon?'｜折扣券：'+esc(o.coupon.code):''}</div>`;
      return `<div class="wallet"><b>${esc(o.name)}</b>（${OFFER_LABEL[o.type]} ${detail}）${end}
        ${o.hasPromoCode?`<input data-promo="${o.id}" placeholder="優惠碼" style="margin-top:6px">`:''}
        <button class="authbtn" type="button" data-claim="${o.id}" style="margin-top:6px">領取優惠</button></div>`;
    }).join('');
    $('offersList').innerHTML=rows||'<div>暫時未有優惠。</div>';
  }catch(e){ /* offers are optional in lobby */ }
}
$('offersList').addEventListener('click',async e=>{
  const btn=e.target.closest('[data-claim]'); if(!btn) return;
  const input=document.querySelector(`[data-promo="${btn.dataset.claim}"]`);
  try{
    const d=await api(`/api/offers/${btn.dataset.claim}/claim`,
      {code:input?input.value:undefined});
    currentUser=d.user; renderAuth();
    $('offersMsg').textContent='優惠領取成功！';
  }catch(err){ $('offersMsg').textContent='領取唔到：'+err.message; }
});
async function refreshWallet(){
  try{ const d=await api('/api/auth/me');
    const prevLevel=lastGuestLevel;
    currentUser=d.user; authProviders=d.providers||{};
    if(currentUser&&currentUser.guestOnly){
      if(prevLevel!==null&&currentUser.level>prevLevel)
        $('authMsg').textContent='🎉 升到 Lv '+currentUser.level+'！你而家係訪客，記得登入綁定帳戶，先可以永久保留等級同經驗。';
      lastGuestLevel=currentUser.level;
    } else lastGuestLevel=null;
    renderAuth();
  }catch(e){ $('wallet').textContent='未能連接伺服器'; }
}
$('guestBtn').onclick=async()=>{
  try{ const d=await api('/api/auth/guest',{name:$('name').value||undefined,deviceId});
    currentUser=d.user; renderAuth();
    $('authMsg').textContent='訪客模式開始，紀錄會先幫你留住，之後綁定正式帳戶都唔會唔見。';
  }catch(e){ $('authMsg').textContent='訪客登入唔到：'+e.message; }
};
$('homeGuestBtn').onclick=()=>{
  if(currentUser&&currentUser.guestOnly){ showView('profile'); return; }
  if(!currentUser)$('guestBtn').click();
};
$('homeNewAccountBtn').onclick=()=>showView('profile');
$('logoutBtn').onclick=async()=>{
  if(guestHasProgress(currentUser)&&
     !confirm('你而家係訪客，登出之後呢部機未必搵得返你嘅等級、經驗同對戰紀錄。建議先綁定帳戶。確定要登出？'))return;
  suppressLeavePrompt=true;
  await api('/api/auth/logout',{}); currentUser=null; renderAuth();
  $('authMsg').textContent='已登出。';
};
$('emailBtn').onclick=async()=>{
  const email=$('emailInput').value.trim();
  if(!email){ $('authMsg').textContent='先填電郵地址。'; return; }
  try{ const d=await api('/api/auth/email/request',{email});
    if(d.devLink){ $('authMsg').innerHTML='開發模式登入連結：<a href="'+esc(d.devLink)+'">撳呢度登入</a>'; }
    else $('authMsg').textContent='登入連結已經寄去 '+email+'，30 分鐘內撳連結就登入到。';
  }catch(e){ $('authMsg').textContent=
    e.message==='email_not_configured'?'電郵登入即將推出，而家可以先訪客試玩。':
    e.message==='provider_already_bound'?'呢個帳戶已經綁定咗另一個電郵。':
    e.message==='bad_email'?'電郵地址好似唔啱，檢查下再試。':
    e.message==='too_many_requests'?'寄得太密喇，等一陣再試。':
    /寄唔到|未設定/.test(e.message)?e.message:
    '暫時寄唔到登入連結，請等一陣再試，或者先用訪客模式玩。'; }
};
// auth redirect results + merge confirmation
(function(){
  const q=new URLSearchParams(location.search);
  const err=q.get('auth_error'), ok=q.get('auth'), merge=q.get('merge');
  const msgs={provider_conflict:'呢個登入方式已經綁定咗另一個帳戶，未有自動合併。',
    provider_already_bound:'呢個帳戶已經綁定咗另一個同類登入方式。',
    magic_link_expired:'登入連結過期或者已經用過，請再寄一次。',
    google_cancelled_or_expired:'Google 登入已取消或者過期。',
    apple_cancelled_or_expired:'Apple 登入已取消或者過期。',
    google_failed:'Google 登入失敗，請再試。', apple_failed:'Apple 登入失敗，請再試。'};
  if(err&&msgs[err])$('authMsg').textContent=msgs[err];
  if(ok)$('authMsg').textContent=q.get('binding_reward')
    ?'綁定成功，送你 100 代幣'
    :'登入成功，紀錄已經連返你嘅帳戶。';
  if(merge){
    $('mergeBox').classList.remove('hidden');
    $('mergeConfirmBtn').onclick=async()=>{
      try{ const d=await api('/api/auth/merge/confirm',{mergeId:merge});
        currentUser=d.user; $('mergeBox').classList.add('hidden'); renderAuth();
        $('authMsg').textContent=d.bindingReward
          ?'合併完成，綁定成功，送你 100 代幣'
          :'合併完成，等級同紀錄已經併入。';
      }catch(e){ $('authMsg').textContent='合併唔到：'+e.message; }
    };
    $('mergeCancelBtn').onclick=async()=>{
      await api('/api/auth/merge/cancel',{mergeId:merge}).catch(()=>{});
      $('mergeBox').classList.add('hidden');
      $('authMsg').textContent='冇合併，兩個帳戶分開保留。你可以登出而家帳戶，再用嗰個登入方式入返另一個帳戶。';
    };
  }
  if(err||ok||merge){ showView('profile');
    history.replaceState(null,'',location.pathname); }
})();
document.querySelectorAll('[data-mode]').forEach(t=>t.onclick=()=>{
  document.querySelectorAll('[data-mode]').forEach(x=>x.classList.remove('active'));
  t.classList.add('active'); mode=t.dataset.mode;
  $('joinBox').style.display=mode==='room'?'':'none';
  $('createBtn').textContent=mode==='room'?'▶ 開波 · 開房':mode==='ai'?'▶ 開波 · 對電腦':'▶ 開波 · 同機雙人';
});
function openStory(){ const body=$('storyDialogBody');
  if(body&&!body.hasChildNodes()){ const clone=$('storyArticle').cloneNode(true);
    clone.removeAttribute('id'); body.appendChild(clone); }
  $('story').showModal(); }
$('storyBtn').onclick=openStory;
$('storyBtn2').onclick=openStory;

function enterGame(d){
  session=d; state=d.state; selected=null;
  $('lobby').classList.add('hidden'); $('game').classList.remove('hidden');
  document.body.classList.add('in-game');
  render(); clearInterval(poll);
  poll=setInterval(async()=>{ try{
    const token=currentToken();
    const r=await api(`/api/rooms/${session.code}?token=${token}`);
    state=r.state; render();
  }catch(e){} },1500);
}
function currentToken(){
  if(state&&state.mode==='local'&&state.turn==='red'&&session.localRedToken) return session.localRedToken;
  return session.token;
}
function myColor(){
  if(state.mode==='local') return state.turn;
  return session.color;
}
$('createBtn').onclick=async()=>{
  try{ localStorage.setItem('hexName',$('name').value);
    const d=await api('/api/rooms',{name:$('name').value,deviceId,mode,
      sizeKey:$('size').value,specialMode:$('special').value});
    enterGame(d);
    if(mode==='room') $('gameMsg').textContent='房號：'+d.code+'，俾朋友入呢個房號加入。';
  }catch(e){ $('lobbyMsg').textContent=e.message==='out_of_energy'?'體力唔夠，12 分鐘回 1 點。':'開唔到：'+e.message; }
};
$('joinBtn').onclick=async()=>{
  try{ localStorage.setItem('hexName',$('name').value);
    const code=$('joinCode').value.trim().toUpperCase();
    const d=await api(`/api/rooms/${code}/join`,{name:$('name').value,deviceId});
    enterGame(d);
  }catch(e){ $('lobbyMsg').textContent='加入唔到：'+e.message; }
};
$('leaveBtn').onclick=()=>{clearInterval(poll);session=null;state=null;
  $('game').classList.add('hidden');$('lobby').classList.remove('hidden');
  document.body.classList.remove('in-game');showView('home');refreshWallet();};
$('guestBindBtn').onclick=()=>{ $('leaveBtn').click(); showView('profile'); };
$('rematchBtn').onclick=async()=>{
  const d=await api(`/api/rooms/${session.code}/rematch`,{token:session.token});
  state=d.state;selected=null;render();
};
$('revealBtn').onclick=async()=>{
  try{
    let op='request';
    if(state.reveal.status==='requested'&&state.reveal.requestedBy!==myColor()) op='accept';
    else if(state.reveal.status==='requested') op='cancel';
    const d=await api(`/api/rooms/${session.code}/reveal`,{token:currentToken(),op});
    state=d.state;render();
  }catch(e){$('gameMsg').textContent='公開手牌：'+e.message;}
};

function hexPoints(cx,cy,size){
  const pts=[];
  for(let i=0;i<6;i++){const a=Math.PI/180*(60*i-30);
    pts.push((cx+size*Math.cos(a)).toFixed(1)+','+(cy+size*Math.sin(a)).toFixed(1));}
  return pts.join(' ');
}
// Fit the whole random-shaped board into the SVG viewport. Board coordinates
// grow asymmetrically from (0,0), so a fixed viewBox clips wide/tall boards
// on narrow screens. Compute the real bounding box of every hex (plus stroke
// and glow padding) and use it as the viewBox: the browser then scales the
// entire board to the container width, centred, with nothing cut off.
function boardViewBox(cells,size){
  const w=Math.sqrt(3)*size;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const c of cells){
    const x=w*(c.q+c.r/2), y=1.5*size*c.r;
    // Pointy-top hex extents: half-width w/2, half-height size.
    minX=Math.min(minX,x-w/2); maxX=Math.max(maxX,x+w/2);
    minY=Math.min(minY,y-size); maxY=Math.max(maxY,y+size);
  }
  if(!isFinite(minX)){minX=-size;minY=-size;maxX=size;maxY=size;}
  const pad=size*0.45; // room for thick stroke + neon glow
  return [minX-pad,minY-pad,(maxX-minX)+pad*2,(maxY-minY)+pad*2]
    .map(n=>n.toFixed(1)).join(' ');
}
function render(){
  if(!state)return;
  $('blueName').textContent=(state.players.blue?.name||'藍方')+' · 藍';
  $('redName').textContent=(state.players.red?.name||'等待加入…')+' · 紅';
  $('blueScore').textContent=state.scores.blue;
  $('redScore').textContent=state.scores.red;
  $('roomInfo').textContent=state.mode==='room'?('房號 '+state.code):state.mode==='ai'?'對電腦':'同機雙人';
  const mine=myColor();
  $('turnInfo').textContent=state.gameStatus==='finished'
    ?(state.winner==='draw'?'打和':(state.winner==='blue'?'藍方勝':'紅方勝'))
    :state.status==='waiting'?'等朋友加入…'
    :(state.turn===mine?'輪到你':'輪到對方')+' · 牌堆 藍'+state.deckCounts.blue+'/紅'+state.deckCounts.red;
  $('rematchBtn').classList.toggle('hidden',state.gameStatus!=='finished');
  if(state.gameStatus==='finished'){
    const key=state.code+':'+state.moveNo;
    if(profileRefreshedFor!==key){ profileRefreshedFor=key; refreshWallet(); }
  }
  updateGuestReminders();
  // first-time coach (interactive tutorial hint, dismissible by playing)
  const coach=$('coach');
  if(!localStorage.getItem('hexTutorialDone')&&state.gameStatus==='playing'){
    coach.classList.remove('hidden');
    coach.textContent=selected?'好，而家撳棋盤上面一個空格放低佢。大過相鄰對手先會翻轉，同分唔翻。'
      :'第一次玩：先撳下面一張手牌。';
  } else coach.classList.add('hidden');

  const size=state.size>36?27:state.size>20?32:38;
  const w=Math.sqrt(3)*size;
  const board=$('board');
  board.setAttribute('viewBox',boardViewBox(state.cells,size));
  board.setAttribute('preserveAspectRatio','xMidYMid meet');
  board.innerHTML=state.cells.map(c=>{
    const x=w*(c.q+c.r/2), y=1.5*size*c.r;
    const cls=c.owner===null?'empty':c.owner;
    const label=c.owner==='special'?ICONS[c.special]||'★'
      :(c.value!=null?c.value:'');
    const legal=selected&&c.owner===null?' legal':'';
    return `<g class="hex ${cls}${legal}" data-q="${c.q}" data-r="${c.r}">
      <polygon points="${hexPoints(x,y,size-2)}"></polygon>
      ${label!==''?`<text x="${x}" y="${y}" style="font-size:${(size*0.62).toFixed(1)}px">${label}</text>`:''}
      ${c.locked?`<text x="${x+size*0.55}" y="${y-size*0.55}" style="font-size:${(size*0.42).toFixed(1)}px">🔒</text>`:''}
    </g>`;
  }).join('');
  document.querySelectorAll('.hex').forEach(el=>el.onclick=()=>place(+el.dataset.q,+el.dataset.r));

  const hand=state.hands[mine]||[];
  $('hand').innerHTML='';
  hand.forEach(card=>{
    const b=document.createElement('button');
    b.className='card'+(mine==='red'?' redturn':'')+(selected===card.id?' selected':'');
    b.textContent=card.type==='special'?ICONS[card.special]:card.value;
    b.title=card.type==='special'?card.special:'';
    b.disabled=state.turn!==mine||state.gameStatus!=='playing';
    b.onclick=()=>{selected=selected===card.id?null:card.id;render();};
    $('hand').appendChild(b);
  });
  if(state.reveal.status==='requested')
    $('gameMsg').textContent=state.reveal.requestedBy===mine
      ?'已提出公開手牌，等對方同意（同意後扣你 200 代幣）。'
      :'對方提出公開手牌，撳「公開手牌」同意，雙方手牌會公開。';
}
async function place(q,r){
  if(!selected){$('gameMsg').textContent='先揀一張手牌。';return;}
  const mine=myColor();
  const card=(state.hands[mine]||[]).find(c=>c.id===selected);
  let wildValue;
  if(card&&card.special==='wild'){
    wildValue=parseInt(prompt('萬能牌變幾多？（1–10）','10'))||10;
  }
  try{
    const d=await api(`/api/rooms/${session.code}/move`,
      {token:currentToken(),cardId:selected,q,r,wildValue});
    state=d.state;selected=null;
    localStorage.setItem('hexTutorialDone','1');
    $('gameMsg').textContent='';render();
  }catch(e){$('gameMsg').textContent='放唔到：'+e.message;}
}
refreshWallet();
