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
const PROVIDER_LABEL={google:'Google',apple:'Apple',email:'電郵',guest:'訪客'};
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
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
  return {show,anyFormal,comingSoon:coming.length?coming.join('／')+' 登入即將推出':'',
    guest:!u};
}
function renderAuth(){
  const u=currentUser;
  const ui=authUiState(authProviders,u);
  for(const [id,key,label] of [['googleBtn','google','Google'],['appleBtn','apple','Apple']]){
    const el=$(id);
    el.textContent=u?'綁定 '+label+' 帳戶':'用 '+label+' 登入';
    el.classList.toggle('hidden',!ui.show[key]);
  }
  $('authButtons').classList.toggle('hidden',!(ui.show.google||ui.show.apple));
  $('emailBox').classList.toggle('hidden',!ui.show.email);
  $('emailBtn').textContent=u?'寄綁定連結俾我':'寄登入連結俾我';
  $('emailBtn').disabled=false;
  $('guestBtn').classList.toggle('hidden',!ui.guest);
  $('guestNote').classList.toggle('hidden',!ui.guest);
  $('comingSoon').textContent=ui.comingSoon;
  $('comingSoon').classList.toggle('hidden',!ui.comingSoon);
  $('logoutBtn').classList.toggle('hidden',!u);
  if(!u){
    $('authStatus').textContent=ui.anyFormal
      ?'登入後，紀錄會永久保存，用嚟升 level；唔想登入住都可以先訪客試玩，之後綁定返都得。'
      :'而家可以即刻訪客試玩，唔使登入。打過嘅紀錄會先幫你留住，之後正式登入推出嗰陣綁定返，等級同紀錄唔會唔見。';
    $('boundBox').innerHTML=''; $('profileBox').innerHTML='';
    $('offersBox').classList.add('hidden');
    $('wallet').textContent='開始玩之後，呢度會顯示等級、體力同代幣。';
    return;
  }
  $('authStatus').textContent=(u.guestOnly?'訪客試玩中':'已登入')+'：'+u.name+
    (u.email?'（'+u.email+'）':'')+
    (u.guestOnly?(ui.anyFormal?' — 綁定上面嘅帳戶之後，換機都搵得返紀錄。'
      :' — 紀錄會先幫你留住，正式登入推出後綁定返就得。'):'');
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
  $('wallet').textContent=`Lv ${u.level} · ⚡ ${u.energy}/${u.energyCap} · 🪙 ${u.tokens} 代幣（贏一局 +100）`+
    (u.revealCredits?` · 免費公開手牌 ${u.revealCredits} 次`:'');
  loadOffers();
  if(u.name&&u.name!=='玩家'&&!$('name').value)$('name').value=u.name;
}

const OFFER_LABEL={token_grant:'送代幣',energy_grant:'送體力',discount_coupon:'折扣券',
  free_reveal:'免費公開手牌',special_unlock:'解鎖特別牌'};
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
    $('offersBox').classList.remove('hidden');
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
    currentUser=d.user; authProviders=d.providers||{};
    renderAuth();
  }catch(e){ $('wallet').textContent='未能連接伺服器'; }
}
$('guestBtn').onclick=async()=>{
  try{ const d=await api('/api/auth/guest',{name:$('name').value||undefined,deviceId});
    currentUser=d.user; renderAuth();
    $('authMsg').textContent='訪客模式開始，紀錄會先幫你留住，之後綁定正式帳戶都唔會唔見。';
  }catch(e){ $('authMsg').textContent='訪客登入唔到：'+e.message; }
};
$('logoutBtn').onclick=async()=>{
  await api('/api/auth/logout',{}); currentUser=null; renderAuth();
  $('authMsg').textContent='已登出。';
};
$('emailBtn').onclick=async()=>{
  const email=$('emailInput').value.trim();
  if(!email){ $('authMsg').textContent='先填電郵地址。'; return; }
  try{ const d=await api('/api/auth/email/request',{email});
    if(d.devLink){ $('authMsg').innerHTML='開發模式登入連結：<a href="'+esc(d.devLink)+'">撳呢度登入</a>'; }
    else $('authMsg').textContent='登入連結已經寄去 '+email+'，30 分鐘內撳連結就登入到。';
  }catch(e){ $('authMsg').textContent='寄唔到：'+
    (e.message==='email_not_configured'?'電郵登入即將推出，而家可以先訪客試玩。':
     e.message==='provider_already_bound'?'呢個帳戶已經綁定咗另一個電郵。':e.message); }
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
  if(ok)$('authMsg').textContent='登入成功，紀錄已經連返你嘅帳戶。';
  if(merge){
    $('mergeBox').classList.remove('hidden');
    $('mergeConfirmBtn').onclick=async()=>{
      try{ const d=await api('/api/auth/merge/confirm',{mergeId:merge});
        currentUser=d.user; $('mergeBox').classList.add('hidden'); renderAuth();
        $('authMsg').textContent='合併完成，等級同紀錄已經併入。';
      }catch(e){ $('authMsg').textContent='合併唔到：'+e.message; }
    };
    $('mergeCancelBtn').onclick=async()=>{
      await api('/api/auth/merge/cancel',{mergeId:merge}).catch(()=>{});
      $('mergeBox').classList.add('hidden');
      $('authMsg').textContent='冇合併，兩個帳戶分開保留。你可以登出而家帳戶，再用嗰個登入方式入返另一個帳戶。';
    };
  }
  if(err||ok)history.replaceState(null,'',location.pathname);
})();
document.querySelectorAll('.tab').forEach(t=>t.onclick=()=>{
  document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active'));
  t.classList.add('active'); mode=t.dataset.mode;
  $('joinBox').style.display=mode==='room'?'':'none';
});
$('storyBtn').onclick=()=>$('story').showModal();

function enterGame(d){
  session=d; state=d.state; selected=null;
  $('lobby').classList.add('hidden'); $('game').classList.remove('hidden');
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
  $('game').classList.add('hidden');$('lobby').classList.remove('hidden');refreshWallet();};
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
