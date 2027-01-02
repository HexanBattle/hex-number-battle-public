'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=ts=>ts&&!isNaN(new Date(ts))?new Date(ts).toLocaleString('zh-Hant'):'—';
const roleName={owner:'Owner（主管理員）',admin:'Admin',customer_service:'客戶服務'};
const offerTypeName={token_grant:'送金幣',energy_grant:'送可玩局數',discount_coupon:'折扣券',
  free_reveal:'免費公開手牌',special_unlock:'解鎖特別牌'};
let csrf=null,myRole=null,page=1,pages=1,currentPlayer=null,offers=[],currentOrder=null,products=[];

function msg(t){ $('msg').textContent=t||''; }
async function api(path,opts={}){
  const r=await fetch(path,{...opts,headers:{'Content-Type':'application/json',
    ...(csrf?{'x-csrf-token':csrf}:{}),...(opts.headers||{})}});
  const body=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(body.message||body.error||('HTTP '+r.status));
  return body;
}
const post=(p,b)=>api(p,{method:'POST',body:JSON.stringify(b||{})});
const patch=(p,b)=>api(p,{method:'PATCH',body:JSON.stringify(b||{})});

async function refreshStatus(){
  const st=await api('/api/admin/status');
  csrf=st.csrfToken; myRole=st.role;
  $('loginBox').classList.toggle('hidden',st.authenticated);
  $('adminBox').classList.toggle('hidden',!st.authenticated);
  if(!st.enabled){
    $('disabledMsg').textContent=st.message;
    $('disabledMsg').classList.remove('hidden');
    $('loginForm').classList.add('hidden');
  }
  $('allowlistBtn').classList.toggle('hidden',!(st.canUseAllowlist&&!st.authenticated));
  if(st.authenticated){
    $('adminName').textContent=st.staff.username;
    $('adminRole').textContent=roleName[st.role]||st.role;
    $('mustChange').classList.toggle('hidden',!st.staff.mustChangePassword);
    const manage=['owner','admin'].includes(st.role);
    $('staffTab').classList.toggle('hidden',!manage);
    $('auditTab').classList.toggle('hidden',!manage);
    $('offerCreateBox').classList.toggle('hidden',!manage);
    await Promise.all([loadPlayers(),loadOffers(),loadOrders(),loadProducts()]);
    if(manage) await Promise.all([loadStaff(),loadAudit()]);
  }
  return st;
}

$('loginForm').addEventListener('submit',async e=>{
  e.preventDefault(); msg('');
  try{
    await post('/api/admin/login',{username:$('adminUsername').value,
      password:$('adminPassword').value});
    $('adminPassword').value='';
    await refreshStatus(); msg('登入成功。');
  }catch(err){ msg(err.message); }
});
$('allowlistBtn').addEventListener('click',async()=>{
  try{ await post('/api/admin/login',{via:'allowlist'}); await refreshStatus(); }
  catch(err){ msg(err.message); }
});
$('logoutBtn').addEventListener('click',async()=>{
  try{ await post('/api/admin/logout'); csrf=null; await refreshStatus(); msg('已登出。'); }
  catch(err){ msg(err.message); }
});
$('adminTabs').addEventListener('click',e=>{
  const btn=e.target.closest('[data-tab]'); if(!btn) return;
  document.querySelectorAll('#adminTabs .tab').forEach(t=>t.classList.toggle('active',t===btn));
  for(const name of ['players','offers','orders','products','staff','audit','account'])
    $('tab-'+name).classList.toggle('hidden',name!==btn.dataset.tab);
});


// ---- orders / products ----
const money=(minor,cur)=>{const n=Number.isFinite(Number(minor))?Number(minor):0;return cur==='twd'?'NT$'+(n/100).toFixed(0):'HK$'+(n/100).toFixed(2);};
async function loadOrders(){
  const q=encodeURIComponent($('orderQ').value.trim());
  const status=encodeURIComponent($('orderStatus').value);
  const d=await api(`/api/admin/orders?q=${q}&status=${status}&pageSize=50`);
  $('orderList').innerHTML=d.orders.map(o=>`
    <button class="player-card" type="button" data-order="${esc(o.id)}">
      <b>${esc(o.productName||o.productId||'產品')}</b>　${esc(o.status)}　${money(o.amountTotal,o.currency)}
      <div class="meta">${esc(o.playerName||'')} ${esc(o.playerEmail||'')}｜${fmt(o.createdAt)}｜訂單 ${esc(o.id)}</div>
    </button>`).join('')||'<p>未有訂單。</p>';
}
$('orderSearchForm').addEventListener('submit',async e=>{e.preventDefault();
  try{await loadOrders();}catch(err){msg(err.message);}});
$('orderList').addEventListener('click',async e=>{
  const b=e.target.closest('[data-order]'); if(!b)return;
  try{ const d=await api('/api/admin/orders/'+b.dataset.order);
    currentOrder=d.order;
    $('orderDetail').innerHTML=`<div>訂單 ${esc(currentOrder.id)}｜狀態 ${esc(currentOrder.status)}</div>
      <div>玩家：${esc(currentOrder.playerName||'')}（${esc(currentOrder.playerEmail||'冇電郵')}）</div>
      <div>產品：${esc(currentOrder.productName||'')}｜金額：${money(currentOrder.amountTotal,currentOrder.currency)}
      ${currentOrder.couponCode?'｜折扣券 '+esc(currentOrder.couponCode):''}</div>
      <div>Stripe Session：${esc(currentOrder.stripeSessionId||'—')}</div>
      <div>Payment Intent：${esc(currentOrder.stripePaymentIntentId||'—')}</div>
      <div>建立：${fmt(currentOrder.createdAt)}｜付款：${fmt(currentOrder.paidAt)}｜退款：${fmt(currentOrder.refundedAt)}</div>`;
    $('orderDetailBox').classList.remove('hidden');
  }catch(err){msg(err.message);}
});
$('refundForm').addEventListener('submit',async e=>{e.preventDefault();
  if(!currentOrder)return;
  if(!confirm('確定退款呢張訂單？'))return;
  try{ await post('/api/admin/orders/'+currentOrder.id+'/refund',
      {reason:$('refundReason').value,confirm:true,manual:$('refundManual').checked});
    msg('退款已處理。'); await loadOrders();
  }catch(err){msg(err.message);}});
$('compensateForm').addEventListener('submit',async e=>{e.preventDefault();
  if(!currentOrder)return;
  try{ await post('/api/admin/orders/'+currentOrder.id+'/compensate',
      {tokens:parseInt($('c_tokens').value)||0,energy:parseInt($('c_energy').value)||0,
       reason:$('c_reason').value});
    msg('補償已派俾玩家。');
  }catch(err){msg(err.message);}});
async function loadProducts(){
  const d=await api('/api/admin/products'); products=d.products;
  $('stripeStatus').textContent=d.stripe.configured
    ?('Stripe 已設定'+(d.stripe.testMode?'（測試模式，唔會真扣款）':'（正式模式）'))
    :'Stripe 未設定：商店會顯示「即將推出」，填好 Render Environment 嘅 Stripe keys 先開放付款。';
  $('productList').innerHTML=products.map(pr=>`
    <button class="player-card" type="button" data-product="${esc(pr.id)}">
      <b>${esc(pr.name)}</b>　${pr.active?'上架':'下架'}　HK$${(((pr.prices&&pr.prices.hkd)||0)/100).toFixed(2)} / NT$${(((pr.prices&&pr.prices.twd)||0)/100).toFixed(0)}
      <div class="meta">${esc(pr.id)}｜${esc(pr.description||'')}</div>
    </button>`).join('')||'<p>未有產品。</p>';
}
$('productList').addEventListener('click',e=>{
  const b=e.target.closest('[data-product]'); if(!b)return;
  const pr=products.find(x=>x.id===b.dataset.product); if(!pr)return;
  $('pr_id').value=pr.id; $('pr_name').value=pr.name;
  $('pr_description').value=pr.description||''; $('pr_kind').value=pr.kind;
  $('pr_tokens').value=pr.tokens||0; $('pr_energy').value=pr.energy||0;
  $('pr_reveal').value=pr.revealCredits||0; $('pr_passDays').value=pr.passDays||0;
  $('pr_hkd').value=pr.prices.hkd||0; $('pr_twd').value=pr.prices.twd||0;
  $('pr_sort').value=pr.sort||0; $('pr_active').value=String(pr.active);
});
$('productForm').addEventListener('submit',async e=>{e.preventDefault();
  const id=$('pr_id').value.trim();
  const body={name:$('pr_name').value,description:$('pr_description').value,
    kind:$('pr_kind').value,tokens:parseInt($('pr_tokens').value)||0,
    energy:parseInt($('pr_energy').value)||0,
    revealCredits:parseInt($('pr_reveal').value)||0,
    passDays:parseInt($('pr_passDays').value)||0,
    prices:{hkd:parseInt($('pr_hkd').value)||0,twd:parseInt($('pr_twd').value)||0},
    sort:parseInt($('pr_sort').value)||0,active:$('pr_active').value==='true',
    reason:$('pr_reason').value||undefined};
  try{
    if(id&&products.some(x=>x.id===id)) await patch('/api/admin/products/'+id,body);
    else await post('/api/admin/products',{...body,id});
    msg('產品已儲存。'); await loadProducts();
  }catch(err){msg(err.message);}});

// ---- players ----
async function loadPlayers(){
  const q=encodeURIComponent($('q').value.trim());
  const provider=encodeURIComponent($('provider').value);
  const d=await api(`/api/admin/players?q=${q}&provider=${provider}&page=${page}&pageSize=20`);
  pages=d.pages;
  $('pageInfo').textContent=`第 ${d.page} / ${d.pages} 頁（共 ${d.total} 位玩家）`;
  $('playerList').innerHTML=d.players.map(p=>`
    <button class="player-card" type="button" data-player="${esc(p.id)}">
      <b>${esc(p.name)}</b>　Lv.${p.level}　XP ${p.xp}　金幣 ${p.tokens}　可玩局數 ${p.energy}/${p.energyCap}
      <div class="meta">${esc(p.email||'（冇電郵）')}｜${p.providers.map(x=>esc(x.provider)).join('、')||'訪客'}
      ｜勝 ${p.wins} 負 ${p.losses} 和 ${p.draws}｜${p.matchCount} 局
      <br>ID：${esc(p.id)}｜建立：${fmt(p.createdAt)}｜最後登入：${fmt(p.lastLoginAt)}</div>
    </button>`).join('')||'<p>搵唔到玩家。</p>';
}
$('searchForm').addEventListener('submit',async e=>{
  e.preventDefault(); page=1;
  try{ await loadPlayers(); }catch(err){ msg(err.message); }
});
$('prevPage').addEventListener('click',async()=>{ if(page>1){page--;await loadPlayers();} });
$('nextPage').addEventListener('click',async()=>{ if(page<pages){page++;await loadPlayers();} });
$('playerList').addEventListener('click',e=>{
  const btn=e.target.closest('[data-player]');
  if(btn) loadPlayer(btn.dataset.player).catch(err=>msg(err.message));
});
function auditLine(e){
  const changes=(e.changes||[]).map(c=>`${esc(c.field)}：${esc(c.old)} → ${esc(c.new)}`).join('；');
  return `<li>${fmt(e.at)}｜${esc(e.admin)}｜${esc(e.type||'player_edit')}｜${esc(e.reason||'')}${changes?'｜'+changes:''}</li>`;
}
async function loadPlayer(id){
  const d=await api('/api/admin/players/'+encodeURIComponent(id));
  const p=d.player; currentPlayer=p;
  $('detailBox').classList.remove('hidden');
  $('playerDetail').innerHTML=`<div class="detail-grid">
    <div><b>顯示名</b>${esc(p.name)}</div>
    <div><b>Account ID</b>${esc(p.id)}</div>
    <div><b>電郵</b>${esc(p.email||'—')}</div>
    <div><b>登入方式</b>${p.providers.map(x=>esc(x.provider)+(x.email?'（'+esc(x.email)+'）':'')).join('、')||'訪客'}</div>
    <div><b>等級／經驗</b>Lv.${p.level}／${p.xp} XP</div>
    <div><b>金幣／可玩局數</b>${p.tokens}／${p.energy}/${p.energyCap}</div>
    <div><b>勝／負／和</b>${p.wins}／${p.losses}／${p.draws}（${p.matchCount} 局）</div>
    <div><b>免費公開手牌</b>${p.revealCredits} 次</div>
    <div><b>已解鎖特別牌</b>${(p.unlockedSpecials||[]).join('、')||'—'}</div>
    <div><b>建立／最後登入</b>${fmt(p.createdAt)}<br>${fmt(p.lastLoginAt)}</div>
  </div>`;
  for(const k of ['name','level','xp','tokens','energy','wins','losses','draws'])
    $('f_'+k).value=p[k];
  $('f_reason').value='';
  $('assignOffer').innerHTML=offers.filter(o=>o.status==='active')
    .map(o=>`<option value="${esc(o.id)}">${esc(o.name)}（${esc(offerTypeName[o.type]||o.type)}）</option>`).join('');
  $('playerOfferList').innerHTML=[
    ...(p.offers||[]).filter(o=>o.assigned||o.claimed).map(o=>
      `<li>${esc(o.name)}｜${o.claimed?'已領取':'已派、未領取'}</li>`),
    ...(p.coupons||[]).map(c=>
      `<li>折扣券 ${esc(c.code)}｜${c.discountType==='percent'?c.discountValue+'%':'減 '+c.discountValue}｜${c.used?'已用':'未用'}｜到期：${fmt(c.expiresAt)}</li>`),
  ].join('')||'<li>冇優惠／折扣券。</li>';
  $('historyList').innerHTML=(p.history||[]).map(h=>
    `<li>${fmt(h.at)}｜${esc(h.mode)}｜對 ${esc(h.opponentName)}｜${esc(h.result)}｜${h.scoreFor}:${h.scoreAgainst}｜+${h.xpEarned} XP</li>`
  ).join('')||'<li>未有對局。</li>';
  $('ledgerList').innerHTML=(p.ledger||[]).map(l=>
    `<li>${fmt(l.at)}｜${esc(l.type)}｜${l.tokens>0?'+':''}${l.tokens}｜結餘 ${l.balance??'—'}${l.reason?'｜'+esc(l.reason):''}</li>`
  ).join('')||'<li>冇帳目。</li>';
  $('playerAuditList').innerHTML=(p.audit||[]).map(auditLine).join('')||'<li>冇後台更改。</li>';
  // Chat content is supervisor-only and loaded on demand (each view is
  // audit-logged server-side); CS never sees the section or the content.
  const canChats=['owner','admin'].includes(myRole)&&p.canViewChats!==false;
  $('chatBox').classList.toggle('hidden',!canChats);
  $('chatList').innerHTML='';
  $('viewChatsBtn').disabled=false;
  $('detailBox').scrollIntoView({behavior:'smooth'});
}
$('viewChatsBtn').addEventListener('click',async()=>{
  if(!currentPlayer||!['owner','admin'].includes(myRole)) return;
  $('viewChatsBtn').disabled=true;
  try{
    const d=await api('/api/admin/players/'+encodeURIComponent(currentPlayer.id)+'/chats');
    $('chatList').innerHTML=(d.chats||[]).map(c=>`
      <h4>同 ${esc(c.otherName)}（${esc(c.otherId||'—')}）嘅對話
        ${c.permanentSelf?'｜呢位玩家已永久保存':''}${c.permanentOther?'｜對方已永久保存':''}
        ${c.truncated?'｜只顯示最近 500 條（共 '+c.messageCount+' 條）':''}</h4>
      <ul class="history">${(c.messages||[]).map(m=>
        `<li>${fmt(m.at)}｜<b>${esc(m.name)}</b>：${esc(m.text)}</li>`).join('')}</ul>`
    ).join('')||'<p>呢位玩家未有保存嘅對話紀錄。</p>';
  }catch(err){ msg(err.message); }
  finally{ $('viewChatsBtn').disabled=false; }
});
$('grantForm').addEventListener('submit',async e=>{
  e.preventDefault(); if(!currentPlayer) return;
  try{
    const d=await post(`/api/admin/players/${currentPlayer.id}/grant`,{
      tokens:Number($('g_tokens').value)||0,
      energy:Number($('g_energy').value)||0,
      reason:$('g_reason').value});
    msg('派獎成功，已經留紀錄。');
    await loadPlayer(currentPlayer.id); await loadPlayers();
    if(['owner','admin'].includes(myRole)) await loadAudit();
    return d;
  }catch(err){ msg(err.message); }
});
$('assignForm').addEventListener('submit',async e=>{
  e.preventDefault(); if(!currentPlayer||!$('assignOffer').value) return;
  try{
    await post(`/api/admin/offers/${$('assignOffer').value}/assign`,
      {playerId:currentPlayer.id,reason:$('assignReason').value});
    msg('優惠已派俾玩家，佢喺大廳可以領取。');
    await loadPlayer(currentPlayer.id);
  }catch(err){ msg(err.message); }
});
$('editForm').addEventListener('submit',async e=>{
  e.preventDefault(); if(!currentPlayer) return;
  const body={reason:$('f_reason').value};
  for(const k of ['level','xp','tokens','energy','wins','losses','draws'])
    body[k]=Number($('f_'+k).value);
  body.name=$('f_name').value;
  try{
    await patch('/api/admin/players/'+currentPlayer.id,body);
    msg('更改成功，已經留紀錄。');
    await loadPlayer(currentPlayer.id); await loadPlayers();
    if(['owner','admin'].includes(myRole)) await loadAudit();
  }catch(err){ msg(err.message); }
});

// ---- offers ----
async function loadOffers(){
  const d=await api('/api/admin/offers');
  offers=d.offers;
  const manage=['owner','admin'].includes(myRole);
  $('offerList').innerHTML=offers.map(o=>`
    <div class="player-card">
      <b>${esc(o.name)}</b>　${esc(offerTypeName[o.type]||o.type)}
      ${o.amount?'｜數量 '+o.amount:''}
      ${o.type==='discount_coupon'?'｜'+(o.discountType==='percent'?o.discountValue+'%':'減 '+o.discountValue):''}
      ${o.specialId?'｜'+esc(o.specialId):''}
      <div class="meta">對象：${esc(o.target)}｜狀態：${esc(o.status)}｜已領 ${o.redemptionCount}${o.maxRedemptions?' / '+o.maxRedemptions:''}
      ｜${fmt(o.startsAt)} 至 ${fmt(o.endsAt)}${o.hasPromoCode?'｜要用優惠碼':''}｜開優惠：${esc(o.createdBy)}</div>
      ${manage?`<button class="authbtn" type="button" data-offer-toggle="${esc(o.id)}" data-status="${o.status==='active'?'disabled':'active'}">
        ${o.status==='active'?'停用優惠':'重新開放'}</button>`:''}
    </div>`).join('')||'<p>未有優惠。</p>';
}
$('offerList').addEventListener('click',async e=>{
  const btn=e.target.closest('[data-offer-toggle]'); if(!btn) return;
  try{
    await patch('/api/admin/offers/'+btn.dataset.offerToggle,{status:btn.dataset.status});
    await loadOffers(); msg('優惠狀態已更新。');
  }catch(err){ msg(err.message); }
});
$('offerForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const dt=v=>v?new Date(v).getTime():null;
  try{
    await post('/api/admin/offers',{
      name:$('o_name').value,type:$('o_type').value,
      amount:Number($('o_amount').value)||0,
      discountType:$('o_discountType').value,
      discountValue:Number($('o_discountValue').value)||0,
      specialId:$('o_specialId').value||null,
      target:$('o_target').value,
      targetPlayerId:$('o_targetPlayerId').value.trim()||null,
      startsAt:dt($('o_startsAt').value),endsAt:dt($('o_endsAt').value),
      maxRedemptions:Number($('o_maxRedemptions').value)||0,
      promoCode:$('o_promoCode').value.trim()||null});
    msg('優惠開好，玩家喺大廳會見到。');
    await loadOffers();
  }catch(err){ msg(err.message); }
});

// ---- staff ----
async function loadStaff(){
  const d=await api('/api/admin/staff');
  $('staffList').innerHTML=d.staff.map(s=>`
    <div class="player-card">
      <b>${esc(s.username)}</b>　<span class="chip">${esc(roleName[s.role]||s.role)}</span>
      <span class="chip ${s.status==='active'?'':'unbound'}">${s.status==='active'?'使用中':'已停用'}</span>
      <div class="meta">${esc(s.email||'（冇電郵）')}｜由 ${esc(s.createdBy)} 建立｜${fmt(s.createdAt)}
      ｜最後登入：${fmt(s.lastLoginAt)}${s.mustChangePassword?'｜未改臨時密碼':''}</div>
      <div class="searchbar">
        <select data-staff-role="${esc(s.id)}">
          ${Object.keys(roleName).map(r=>`<option value="${r}" ${r===s.role?'selected':''}>${roleName[r]}</option>`).join('')}
        </select>
        <button class="authbtn" type="button" data-staff-save="${esc(s.id)}">改角色</button>
        <button class="authbtn" type="button" data-staff-toggle="${esc(s.id)}" data-status="${s.status==='active'?'disabled':'active'}">
          ${s.status==='active'?'停用':'啟用'}</button>
        <button class="authbtn" type="button" data-staff-reset="${esc(s.id)}">重設密碼</button>
      </div>
    </div>`).join('')||'<p>未有員工。</p>';
}
$('staffForm').addEventListener('submit',async e=>{
  e.preventDefault();
  try{
    await post('/api/admin/staff',{username:$('s_username').value,
      email:$('s_email').value||null,temporaryPassword:$('s_password').value,
      role:$('s_role').value});
    $('s_password').value='';
    msg('員工帳戶開好，請將臨時密碼安全咁俾佢，佢第一次登入要改密碼。');
    await loadStaff(); await loadAudit();
  }catch(err){ msg(err.message); }
});
$('staffList').addEventListener('click',async e=>{
  const save=e.target.closest('[data-staff-save]');
  const toggle=e.target.closest('[data-staff-toggle]');
  const reset=e.target.closest('[data-staff-reset]');
  try{
    if(save){
      const sel=document.querySelector(`[data-staff-role="${save.dataset.staffSave}"]`);
      await patch('/api/admin/staff/'+save.dataset.staffSave,{role:sel.value});
      msg('員工角色已更新。');
    }else if(toggle){
      await patch('/api/admin/staff/'+toggle.dataset.staffToggle,{status:toggle.dataset.status});
      msg('員工狀態已更新。');
    }else if(reset){
      const pw=prompt('輸入新臨時密碼（至少 10 字）：');
      if(!pw) return;
      await post(`/api/admin/staff/${reset.dataset.staffReset}/reset-password`,
        {temporaryPassword:pw});
      msg('密碼已重設，員工要用臨時密碼登入再改密碼。');
    }else return;
    await loadStaff(); await loadAudit();
  }catch(err){ msg(err.message); }
});

// ---- audit / account ----
async function loadAudit(){
  const d=await api('/api/admin/audit?page=1&pageSize=50');
  $('auditList').innerHTML=d.entries.map(auditLine).join('')||'<li>未有更改紀錄。</li>';
}
$('changePwForm').addEventListener('submit',async e=>{
  e.preventDefault();
  try{
    await post('/api/admin/change-password',{
      currentPassword:$('cp_current').value,newPassword:$('cp_new').value});
    $('cp_current').value=''; $('cp_new').value='';
    msg('密碼改好。'); await refreshStatus();
  }catch(err){ msg(err.message); }
});

refreshStatus().catch(err=>msg(err.message));
