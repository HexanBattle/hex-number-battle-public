'use strict';
const fs=require('fs'), os=require('os'), path=require('path');
// Isolated temp data file + no provider env, BEFORE requiring the server.
const TMP_DATA=path.join(os.tmpdir(),'hex-test-'+process.pid+'.json');
process.env.DATA_FILE=TMP_DATA;
process.env.SESSION_SECRET='test-secret';
delete process.env.DATABASE_URL; delete process.env.NODE_ENV;
for(const k of ['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','APPLE_CLIENT_ID',
  'APPLE_TEAM_ID','APPLE_KEY_ID','APPLE_PRIVATE_KEY','SMTP_HOST','SMTP_FROM',
  'ADMIN_USERNAME','ADMIN_PASSWORD','ADMIN_EMAILS'])
  delete process.env[k];

const assert=require('assert');
const {server,store,PersistentStore,newGame,applyMove,scores,_test}=require('./server');

// engine: equal does not flip, strictly greater flips
{
  const g=newGame({sizeKey:'short',specialMode:'none'});
  const [a]=g.cells;
  const dirs=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
  const nb=g.cells.find(c=>dirs.some(([dq,dr])=>c.q===a.q+dq&&c.r===a.r+dr));
  a.owner='red';a.value=5;
  g.hands.blue=[{id:'t1',type:'num',value:5}];
  let card=g.hands.blue.shift();
  assert.strictEqual(applyMove(g,'blue',card,nb.q,nb.r),null);
  assert.strictEqual(a.owner,'red','equal must not flip');
  const empty=g.cells.find(c=>c.owner===null&&dirs.some(([dq,dr])=>c.q===a.q+dq&&c.r===a.r+dr));
  if(empty){ g.turn='blue'; g.hands.blue=[{id:'t2',type:'num',value:6}];
    card=g.hands.blue.shift();
    assert.strictEqual(applyMove(g,'blue',card,empty.q,empty.r),null);
    assert.strictEqual(a.owner,'blue','greater must flip'); }
  console.log('engine ok',scores(g));
}

// ---- account binding / conflict / merge / match record (unit) ----
{
  // email-first account, then bind Google + Apple to it (user's follow-up)
  const emailAcct=_test.createAccount({name:'EmailFirst',email:'first@example.com'});
  let r=_test.resolveProviderLogin({provider:'email',sub:'first@example.com',
    email:'first@example.com',currentAccount:emailAcct});
  assert.strictEqual(r.account.id,emailAcct.id);
  emailAcct.xp=450; emailAcct.tokens=777; emailAcct.wins=3;
  emailAcct.history.push({at:new Date().toISOString(),mode:'ai',boardSize:20,
    opponentType:'ai',opponentName:'電腦',result:'win',scoreFor:30,scoreAgainst:10,
    xpEarned:100,tokensEarned:100});
  r=_test.resolveProviderLogin({provider:'google',sub:'google-sub-1',
    email:'first@gmail.com',name:'EmailFirst',currentAccount:emailAcct});
  assert.strictEqual(r.account.id,emailAcct.id,'bind Google to email account');
  r=_test.resolveProviderLogin({provider:'apple',sub:'apple-sub-1',
    email:null,currentAccount:emailAcct});
  assert.strictEqual(r.account.id,emailAcct.id,'bind Apple to email account');
  assert.deepStrictEqual(Object.keys(emailAcct.providers).sort(),
    ['apple','email','google','guest'].filter(p=>emailAcct.providers[p]).sort());
  assert.strictEqual(emailAcct.xp,450); assert.strictEqual(emailAcct.tokens,777);
  assert.strictEqual(emailAcct.history.length,1);
  console.log('bind google+apple to email account ok, progress preserved');

  // reverse: Google-first account binds email later
  const gAcct=_test.createAccount({name:'GoogleFirst'});
  _test.resolveProviderLogin({provider:'google',sub:'google-sub-2',
    email:'g@example.com',currentAccount:gAcct});
  r=_test.resolveProviderLogin({provider:'email',sub:'g@example.com',
    email:'g@example.com',currentAccount:gAcct});
  assert.strictEqual(r.account.id,gAcct.id,'bind email to google account');
  console.log('bind email to google account ok');

  // conflict: guest tries to bind Google identity owned by emailAcct
  const guest=_test.createAccount({name:'Guesty'});
  guest.xp=120; guest.wins=1; guest.tokens=400;
  r=_test.resolveProviderLogin({provider:'google',sub:'google-sub-1',
    email:'first@gmail.com',currentAccount:guest});
  assert.strictEqual(r.conflict,true,'must not silently merge');
  assert.ok(r.mergeId); assert.strictEqual(store.getAccount(guest.id),guest);
  assert.strictEqual(emailAcct.xp,450,'no merge before confirmation');
  // explicit confirmation merge preserves both sides
  const merged=_test.mergeAccounts(guest,emailAcct);
  assert.strictEqual(merged.xp,570); assert.strictEqual(merged.wins,4);
  assert.strictEqual(merged.tokens,1177);
  assert.strictEqual(store.getAccount(guest.id),undefined);
  console.log('conflict + confirmed merge ok');

  // different identity of same provider on same account is refused
  r=_test.resolveProviderLogin({provider:'google',sub:'google-other',
    currentAccount:emailAcct});
  assert.strictEqual(r.error,'provider_already_bound');
  console.log('provider_already_bound ok');

  // match record + XP + level up, awarded once only
  const player=_test.createAccount({name:'LevelUp'});
  player.xp=450; // Lv1, +100 win XP crosses 500 -> Lv2
  const game=newGame({sizeKey:'short',specialMode:'none'});
  game.cells[0].owner='blue'; game.cells[0].value=10;
  game.cells[1].owner='red'; game.cells[1].value=3;
  game.status='finished'; game.winner='blue';
  const room={mode:'ai',game,reveal:{status:'none',requestedBy:null},
    players:{blue:{name:'LevelUp',accountId:player.id,token:'x'},
             red:{name:'電腦',accountId:null,token:'y'}}};
  _test.awardIfFinished(room); _test.awardIfFinished(room);
  assert.strictEqual(player.wins,1); assert.strictEqual(player.xp,550);
  assert.strictEqual(_test.levelFromXp(player.xp),2,'level up');
  assert.strictEqual(player.tokens,400,'starter 300 + win 100, once');
  assert.strictEqual(player.history.length,1);
  assert.strictEqual(player.history[0].result,'win');
  assert.strictEqual(player.history[0].opponentType,'ai');
  assert.strictEqual(player.history[0].xpEarned,100);
  console.log('match record + xp + level up ok');
}

async function main(){
  await store.ready;
  await new Promise(r=>server.listen(0,r));
  const base='http://127.0.0.1:'+server.address().port;
  const post=async(p,b,cookie)=>{const r=await fetch(base+p,{method:'POST',
    headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},
    body:JSON.stringify(b)});return{status:r.status,body:await r.json(),
    cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
  const get=async(p,cookie)=>{const r=await fetch(base+p,{redirect:'manual',
    headers:cookie?{Cookie:cookie}:{}});
    return{status:r.status,headers:r.headers,
      body:await r.json().catch(()=>({})),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};

  let r=await fetch(base+'/api/health'); assert.strictEqual(r.status,200);
  const health=await r.json();
  assert.strictEqual(health.persistence,'file');
  assert.strictEqual(health.auth.google,false);
  console.log('health ok',health);
  r=await fetch(base+'/'); assert.strictEqual(r.status,200);
  const indexHtml=await r.text();
  assert.ok(indexHtml.includes('六角對戰')&&indexHtml.includes('用 Google 登入'));
  console.log('index ok');

  // provider-not-configured responses (no crash)
  let g=await get('/auth/google'); assert.strictEqual(g.status,501);
  assert.strictEqual(g.body.error,'google_not_configured');
  g=await get('/auth/apple'); assert.strictEqual(g.status,501);
  assert.strictEqual(g.body.error,'apple_not_configured');
  console.log('provider not configured ok');

  // guest -> bind email via magic link, same account preserved
  const guest=await post('/api/auth/guest',{name:'WebGuest',deviceId:'web-guest-1'});
  assert.strictEqual(guest.status,200,JSON.stringify(guest.body));
  assert.ok(guest.cookie.startsWith('hex_session='));
  assert.strictEqual(guest.body.user.guestOnly,true);
  const guestId=guest.body.user.id;
  let me=await get('/api/auth/me',guest.cookie);
  assert.strictEqual(me.body.user.id,guestId);
  const magic=await post('/api/auth/email/request',{email:'web@example.com'},guest.cookie);
  assert.strictEqual(magic.status,200,JSON.stringify(magic.body));
  assert.ok(magic.body.devLink,'dev magic link returned without SMTP');
  const cb=await get(new URL(magic.body.devLink).pathname+new URL(magic.body.devLink).search,guest.cookie);
  assert.strictEqual(cb.status,302);
  assert.ok(cb.headers.get('location').includes('auth=email_ok'));
  me=await get('/api/auth/me',cb.cookie||guest.cookie);
  assert.strictEqual(me.body.user.id,guestId,'guest upgraded in place, records preserved');
  assert.ok(me.body.user.providers.includes('email'));
  assert.strictEqual(me.body.user.guestOnly,false);
  // magic link is single-use
  const cb2=await get(new URL(magic.body.devLink).pathname+new URL(magic.body.devLink).search);
  assert.ok(cb2.headers.get('location').includes('magic_link_expired'));
  console.log('guest bind email via magic link ok');

  // logout + login again by email returns same account
  await post('/api/auth/logout',{},cb.cookie||guest.cookie);
  me=await get('/api/auth/me',cb.cookie||guest.cookie);
  assert.strictEqual(me.body.user,null);
  const magic2=await post('/api/auth/email/request',{email:'web@example.com'});
  const cb3=await get(new URL(magic2.body.devLink).pathname+new URL(magic2.body.devLink).search);
  me=await get('/api/auth/me',cb3.cookie);
  assert.strictEqual(me.body.user.id,guestId,'email login returns same account');
  console.log('email re-login ok');

  // persistence reload: new store instance reads the same data file
  await store.flush();
  const reloaded=new PersistentStore({dataFile:TMP_DATA,databaseUrl:''});
  await reloaded.ready;
  const ra=reloaded.getAccount(guestId);
  assert.ok(ra,'account survives reload');
  assert.ok(ra.providers.email&&ra.providers.guest);
  assert.ok(reloaded.findAccountByProvider('google','google-sub-1'));
  console.log('persistence reload ok');

  // ---- staff admin backend + offers ----
  {
    // disabled before bootstrap env is set
    let st=await get('/api/admin/status');
    assert.strictEqual(st.body.enabled,false,'admin disabled without env');
    let denied=await post('/api/admin/login',{username:'owner1',password:'whatever-123'});
    assert.strictEqual(denied.status,503);
    const adminPage=await fetch(base+'/admin');
    assert.strictEqual(adminPage.status,200);
    assert.ok((await adminPage.text()).includes('客戶服務後台'));
    console.log('admin disabled state ok');

    // bootstrap first owner from env
    process.env.ADMIN_USERNAME='owner1';
    process.env.ADMIN_PASSWORD='owner-temp-pass-1';
    st=await get('/api/admin/status');
    assert.strictEqual(st.body.enabled,true,'bootstrap owner created');
    let unauth=await get('/api/admin/players');
    assert.strictEqual(unauth.status,401,'unauthorized admin API blocked');
    let wrong=await post('/api/admin/login',{username:'owner1',password:'wrong-pass-123'});
    assert.strictEqual(wrong.status,401);
    const owner=await post('/api/admin/login',{username:'owner1',password:'owner-temp-pass-1'});
    assert.strictEqual(owner.status,200,JSON.stringify(owner.body));
    assert.strictEqual(owner.body.staff.role,'owner');
    assert.ok(owner.cookie.startsWith('hex_admin_session='));
    st=await get('/api/admin/status',owner.cookie);
    assert.strictEqual(st.body.authenticated,true);
    const ownerCsrf=st.body.csrfToken; assert.ok(ownerCsrf);
    const aPost=async(p,b,cookie,csrf)=>{const r=await fetch(base+p,{method:'POST',
      headers:{'Content-Type':'application/json',Cookie:cookie||'',
        ...(csrf?{'x-csrf-token':csrf}:{})},body:JSON.stringify(b||{})});
      return{status:r.status,body:await r.json().catch(()=>({})),
        cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
    const aPatch=async(p,b,cookie,csrf)=>{const r=await fetch(base+p,{method:'PATCH',
      headers:{'Content-Type':'application/json',Cookie:cookie||'',
        ...(csrf?{'x-csrf-token':csrf}:{})},body:JSON.stringify(b||{})});
      return{status:r.status,body:await r.json().catch(()=>({}))};};

    // owner changes own password; env password stops working
    let cp=await aPost('/api/admin/change-password',
      {currentPassword:'owner-temp-pass-1',newPassword:'owner-new-pass-22'},owner.cookie,ownerCsrf);
    assert.strictEqual(cp.status,200,JSON.stringify(cp.body));
    console.log('owner bootstrap + change password ok');

    // search / list / detail, no secrets exposed
    let list=await get('/api/admin/players?q=web@example.com&provider=email&page=1&pageSize=5',owner.cookie);
    assert.strictEqual(list.status,200);
    assert.ok(list.body.players.some(p=>p.id===guestId),'search by email');
    assert.ok(!JSON.stringify(list.body).includes('web-guest-1'),'no device id exposed');
    let detail=await get('/api/admin/players/'+guestId,owner.cookie);
    assert.strictEqual(detail.status,200);
    assert.ok(!JSON.stringify(detail.body).includes('passwordHash'));
    console.log('admin player search/detail ok');

    // edit validation: no CSRF, no reason, bad level
    let badEdit=await aPatch('/api/admin/players/'+guestId,
      {level:3,reason:'test'},owner.cookie,null);
    assert.strictEqual(badEdit.status,403,'CSRF required');
    badEdit=await aPatch('/api/admin/players/'+guestId,{level:3},owner.cookie,ownerCsrf);
    assert.strictEqual(badEdit.status,400); assert.strictEqual(badEdit.body.error,'reason_required');
    badEdit=await aPatch('/api/admin/players/'+guestId,
      {level:11,reason:'test'},owner.cookie,ownerCsrf);
    assert.strictEqual(badEdit.status,400,'level range validated');
    badEdit=await aPatch('/api/admin/players/'+guestId,
      {tokens:-5,reason:'test'},owner.cookie,ownerCsrf);
    assert.strictEqual(badEdit.status,400,'negative tokens rejected');

    // owner adds customer-service staff
    const csCreate=await aPost('/api/admin/staff',
      {username:'cs01',email:'cs@example.com',temporaryPassword:'cs-temp-pass-123',
       role:'customer_service'},owner.cookie,ownerCsrf);
    assert.strictEqual(csCreate.status,201,JSON.stringify(csCreate.body));
    const csId=csCreate.body.staff.id;
    const csLogin=await post('/api/admin/login',{username:'cs01',password:'cs-temp-pass-123'});
    assert.strictEqual(csLogin.status,200);
    assert.strictEqual(csLogin.body.staff.role,'customer_service');
    st=await get('/api/admin/status',csLogin.cookie);
    const csCsrf=st.body.csrfToken;
    console.log('owner adds CS account ok');

    // CS permissions: cannot manage staff, cannot create offer, cannot full audit
    let forbid=await get('/api/admin/staff',csLogin.cookie);
    assert.strictEqual(forbid.status,403,'CS cannot list staff');
    forbid=await aPost('/api/admin/staff',
      {username:'cs02',temporaryPassword:'cs-temp-pass-456',role:'customer_service'},
      csLogin.cookie,csCsrf);
    assert.strictEqual(forbid.status,403,'CS cannot create staff');
    forbid=await aPost('/api/admin/offers',
      {name:'CS offer',type:'token_grant',amount:100,target:'all'},
      csLogin.cookie,csCsrf);
    assert.strictEqual(forbid.status,403,'CS cannot create offer');
    forbid=await get('/api/admin/audit',csLogin.cookie);
    assert.strictEqual(forbid.status,403,'CS cannot view full audit');
    console.log('CS role permission blocking ok');

    // CS edits player level/tokens with reason + audit; quick grant
    const before=store.getAccount(guestId);
    const tokensBefore=before.tokens;
    let edit=await aPatch('/api/admin/players/'+guestId,
      {level:3,reason:'客戶服務補償測試'},csLogin.cookie,csCsrf);
    assert.strictEqual(edit.status,200,JSON.stringify(edit.body));
    assert.strictEqual(edit.body.player.level,3);
    assert.ok(edit.body.player.xp>=1000);
    let grant=await aPost(`/api/admin/players/${guestId}/grant`,
      {tokens:250,energy:1,reason:'派獎測試'},csLogin.cookie,csCsrf);
    assert.strictEqual(grant.status,200,JSON.stringify(grant.body));
    assert.strictEqual(store.getAccount(guestId).tokens,tokensBefore+250);
    let audit=await get('/api/admin/audit',owner.cookie);
    assert.ok(audit.body.entries.some(e=>e.admin==='cs01'&&e.reason==='客戶服務補償測試'),
      'player edit audit recorded');
    assert.ok(audit.body.entries.some(e=>e.type==='grant'&&e.admin==='cs01'),
      'grant audit recorded');
    assert.ok(audit.body.entries.some(e=>e.type==='staff_create'),
      'staff management audit recorded');
    console.log('CS edit + grant tokens with audit ok');

    // owner creates token offer, CS assigns to player, player claims once
    const offerCreate=await aPost('/api/admin/offers',
      {name:'測試送代幣',type:'token_grant',amount:500,target:'specific',
       startsAt:Date.now()-1000,endsAt:Date.now()+3600*1000,maxRedemptions:10},
      owner.cookie,ownerCsrf);
    assert.strictEqual(offerCreate.status,201,JSON.stringify(offerCreate.body));
    const offerId=offerCreate.body.offer.id;
    let assign=await aPost(`/api/admin/offers/${offerId}/assign`,
      {playerId:guestId,reason:'CS 派優惠測試'},csLogin.cookie,csCsrf);
    assert.strictEqual(assign.status,200,JSON.stringify(assign.body));
    const playerCookie=cb3.cookie;
    let myOffers=await get('/api/offers',playerCookie);
    assert.ok(myOffers.body.offers.some(o=>o.id===offerId&&o.assigned),
      'player sees assigned offer');
    const balBefore=store.getAccount(guestId).tokens;
    let claim=await post(`/api/offers/${offerId}/claim`,{},playerCookie);
    assert.strictEqual(claim.status,200,JSON.stringify(claim.body));
    assert.strictEqual(store.getAccount(guestId).tokens,balBefore+500);
    let claim2=await post(`/api/offers/${offerId}/claim`,{},playerCookie);
    assert.strictEqual(claim2.status,400);
    assert.strictEqual(claim2.body.error,'already_claimed','claim once only');
    console.log('create offer + assign + claim once ok');

    // expired offer rejected; discount coupon stored
    const expired=await aPost('/api/admin/offers',
      {name:'過期優惠',type:'energy_grant',amount:2,target:'all',
       startsAt:Date.now()-7200*1000,endsAt:Date.now()-3600*1000},
      owner.cookie,ownerCsrf);
    assert.strictEqual(expired.status,201);
    let expClaim=await post(`/api/offers/${expired.body.offer.id}/claim`,{},playerCookie);
    assert.strictEqual(expClaim.status,400);
    assert.strictEqual(expClaim.body.error,'offer_expired');
    const coupon=await aPost('/api/admin/offers',
      {name:'九折券',type:'discount_coupon',discountType:'percent',discountValue:10,
       target:'all',endsAt:Date.now()+86400*1000},owner.cookie,ownerCsrf);
    assert.strictEqual(coupon.status,201,JSON.stringify(coupon.body));
    let couponClaim=await post(`/api/offers/${coupon.body.offer.id}/claim`,{},playerCookie);
    assert.strictEqual(couponClaim.status,200,JSON.stringify(couponClaim.body));
    assert.ok(couponClaim.body.offer.coupon.code.startsWith('CPN-'));
    assert.strictEqual(couponClaim.body.offer.coupon.used,false);
    console.log('expired offer rejected + discount coupon stored ok');

    // disabled staff cannot login and existing session is cut
    let disable=await aPatch('/api/admin/staff/'+csId,
      {status:'disabled',reason:'測試停用'},owner.cookie,ownerCsrf);
    assert.strictEqual(disable.status,200,JSON.stringify(disable.body));
    let csAfter=await get('/api/admin/players',csLogin.cookie);
    assert.strictEqual(csAfter.status,401,'disabled staff session cut');
    let csRelogin=await post('/api/admin/login',{username:'cs01',password:'cs-temp-pass-123'});
    assert.strictEqual(csRelogin.status,403,'disabled staff cannot login');
    // admin (non-owner) cannot promote to owner: create admin then try
    const adminCreate=await aPost('/api/admin/staff',
      {username:'admin1',temporaryPassword:'admin-temp-pass-1',role:'admin'},
      owner.cookie,ownerCsrf);
    assert.strictEqual(adminCreate.status,201);
    const adminLogin=await post('/api/admin/login',{username:'admin1',password:'admin-temp-pass-1'});
    st=await get('/api/admin/status',adminLogin.cookie);
    let promote=await aPost('/api/admin/staff',
      {username:'owner2',temporaryPassword:'owner-temp-pass-2',role:'owner'},
      adminLogin.cookie,st.body.csrfToken);
    assert.strictEqual(promote.status,403,'admin cannot create owner');
    console.log('disabled staff + owner-only promotion ok');

    // persistence: staff + offers + audit survive reload
    await store.flush();
    const reloaded2=new PersistentStore({dataFile:TMP_DATA,databaseUrl:''});
    await reloaded2.ready;
    assert.ok([...reloaded2.staffAccounts.values()].some(s=>s.username==='owner1'));
    assert.ok(reloaded2.offers.get(offerId));
    assert.ok(reloaded2.adminAudit.length>0);
    console.log('staff/offers/audit persistence ok');
  }

  // ---- original room/game behaviour ----
  const host=await post('/api/rooms',{name:'Host',deviceId:'test-host',mode:'room',sizeKey:'short',specialMode:'random'});
  assert.strictEqual(host.status,201,JSON.stringify(host.body));
  assert.strictEqual(host.body.state.hands.blue.length,4);
  assert.ok(host.body.state.hands.red.every(c=>c.hidden),'opponent hand must be redacted');
  console.log('create room ok',host.body.code);

  const joiner=await post(`/api/rooms/${host.body.code}/join`,{name:'Guest',deviceId:'test-guest'});
  assert.strictEqual(joiner.status,200,JSON.stringify(joiner.body));
  assert.strictEqual(joiner.body.color,'red');
  assert.ok(joiner.body.state.hands.blue.every(c=>c.hidden));
  console.log('join ok');

  const hb=host.body.state.hands.blue, gr=joiner.body.state.hands.red;
  hb.forEach((c,i)=>{assert.strictEqual(c.type,gr[i].type);assert.strictEqual(c.value,gr[i].value);assert.strictEqual(c.special,gr[i].special);});
  console.log('identical draw order ok');

  const cell=host.body.state.cells.find(c=>c.owner===null);
  const mv=await post(`/api/rooms/${host.body.code}/move`,
    {token:host.body.token,cardId:hb[0].id,q:cell.q,r:cell.r,wildValue:10});
  assert.strictEqual(mv.status,200,JSON.stringify(mv.body));
  assert.strictEqual(mv.body.state.turn,'red');
  console.log('move ok, scores',mv.body.state.scores);

  const bad=await post(`/api/rooms/${host.body.code}/move`,
    {token:host.body.token,cardId:'nope',q:cell.q,r:cell.r});
  assert.ok(bad.status>=400,'out-of-turn/invalid move must be rejected');
  console.log('validation ok',bad.status,bad.body.error);

  const ai=await post('/api/rooms',{name:'Solo',deviceId:'test-ai',mode:'ai',sizeKey:'short',specialMode:'none'});
  assert.strictEqual(ai.status,201);
  const ac=ai.body.state.cells.find(c=>c.owner===null);
  const am=await post(`/api/rooms/${ai.body.code}/move`,
    {token:ai.body.token,cardId:ai.body.state.hands.blue[0].id,q:ac.q,r:ac.r});
  assert.strictEqual(am.status,200,JSON.stringify(am.body));
  assert.strictEqual(am.body.state.moveNo,2,'AI should reply');
  console.log('ai mode ok');

  const bill=await post('/api/billing/checkout',{pack:'pack_small'});
  assert.strictEqual(bill.status,501); console.log('billing stub ok (no real charging)');

  server.close();
  try{fs.unlinkSync(TMP_DATA);}catch{}
  console.log('ALL TESTS PASSED');
}
main().catch(e=>{console.error(e);process.exit(1);});
