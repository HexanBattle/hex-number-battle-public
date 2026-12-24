'use strict';
const fs=require('fs'), os=require('os'), path=require('path');
// Isolated temp data file + no provider env, BEFORE requiring the server.
const TMP_DATA=path.join(os.tmpdir(),'hex-test-'+process.pid+'.json');
process.env.DATA_FILE=TMP_DATA;
process.env.SESSION_SECRET='test-secret';
delete process.env.DATABASE_URL; delete process.env.NODE_ENV;
for(const k of ['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','APPLE_CLIENT_ID',
  'APPLE_TEAM_ID','APPLE_KEY_ID','APPLE_PRIVATE_KEY','SMTP_HOST','SMTP_FROM',
  'BREVO_API_KEY','EMAIL_FROM',
  'ADMIN_USERNAME','ADMIN_PASSWORD','ADMIN_EMAILS','STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET','STRIPE_PUBLISHABLE_KEY','STRIPE_API_BASE'])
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
  assert.strictEqual(r.bindingReward,100,'first formal binding grants 100');
  assert.strictEqual(emailAcct.tokens,400,'starter 300 + binding reward 100');
  assert.strictEqual(emailAcct.bindingRewardClaimed,true);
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
  assert.strictEqual(emailAcct.xp,450);
  assert.strictEqual(emailAcct.tokens,777,'2nd/3rd provider: no repeat reward');
  assert.strictEqual(emailAcct.history.length,1);
  console.log('bind google+apple to email account ok, progress preserved');

  // reverse: Google-first account binds email later
  const gAcct=_test.createAccount({name:'GoogleFirst'});
  _test.resolveProviderLogin({provider:'google',sub:'google-sub-2',
    email:'g@example.com',currentAccount:gAcct});
  r=_test.resolveProviderLogin({provider:'email',sub:'g@example.com',
    email:'g@example.com',currentAccount:gAcct});
  assert.strictEqual(r.account.id,gAcct.id,'bind email to google account');
  assert.strictEqual(r.bindingReward,0,'second provider: no repeat');
  assert.strictEqual(gAcct.tokens,400,'only first binding rewarded');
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

  // guest accumulates progress, then binds Google: same account, all kept
  const gp=_test.createAccount({name:'GuestProgress',deviceId:'guest-progress-1'});
  gp.xp=620; gp.wins=4; gp.losses=1; gp.tokens=650; gp.energy=3;
  gp.history.push({at:new Date().toISOString(),mode:'ai',boardSize:20,
    opponentType:'ai',opponentName:'電腦',result:'win',scoreFor:40,scoreAgainst:12,
    xpEarned:100,tokensEarned:100});
  assert.strictEqual(_test.accountHasProgress(gp),true,'guest progress detected');
  assert.strictEqual(_test.publicAccount(gp,true).hasProgress,true);
  assert.strictEqual(_test.publicAccount(gp,true).matchCount,1);
  r=_test.resolveProviderLogin({provider:'google',sub:'google-guest-progress',
    email:'gp@gmail.com',currentAccount:gp});
  assert.strictEqual(r.account.id,gp.id,'guest binds Google in place');
  assert.strictEqual(r.bindingReward,100,'guest bind grants 100 once');
  assert.strictEqual(gp.xp,620); assert.strictEqual(gp.tokens,750,'650 + 100 reward');
  assert.strictEqual(gp.energy,3); assert.strictEqual(gp.wins,4);
  assert.strictEqual(gp.history.length,1);
  assert.strictEqual(_test.publicAccount(gp).guestOnly,false);
  const fresh=_test.createAccount({name:'FreshGuest'});
  assert.strictEqual(_test.accountHasProgress(fresh),false,'fresh guest: no leave prompt');
  console.log('guest progress -> bind Google preserved ok');

  // ---- binding reward: exactly once, every path ----
  // brand-new formal account (no current account) gets it on first login
  let nr=_test.resolveProviderLogin({provider:'email',sub:'brandnew@example.com',
    email:'brandnew@example.com',name:'BrandNew'});
  assert.strictEqual(nr.bindingReward,100,'new formal account: +100');
  assert.strictEqual(nr.account.tokens,400);
  assert.strictEqual(nr.account.bindingRewardClaimed,true);
  assert.ok(nr.account.ledger.some(e=>e.type==='binding_reward'&&
    e.tokens===100&&e.reason==='綁定帳戶獎勵'&&e.balance===400),'ledger entry');
  assert.ok(store.adminAudit.some(e=>e.type==='binding_reward'&&
    e.playerId===nr.account.id&&e.reason==='綁定帳戶獎勵'),'audit entry');
  // relogin same identity: no repeat
  nr=_test.resolveProviderLogin({provider:'email',sub:'brandnew@example.com',
    email:'brandnew@example.com'});
  assert.strictEqual(nr.bindingReward,0,'relogin: no repeat');
  assert.strictEqual(nr.account.tokens,400);
  // bind second + third provider: no repeat
  nr=_test.resolveProviderLogin({provider:'google',sub:'brandnew-google',
    currentAccount:nr.account});
  assert.strictEqual(nr.bindingReward,0,'second provider: no repeat');
  nr=_test.resolveProviderLogin({provider:'apple',sub:'brandnew-apple',
    currentAccount:nr.account});
  assert.strictEqual(nr.bindingReward,0,'third provider: no repeat');
  assert.strictEqual(nr.account.tokens,400);
  assert.strictEqual(nr.account.ledger.filter(e=>e.type==='binding_reward').length,1);
  // admin cannot reset the flag or retrigger via edits
  const adm=_test.adminEditPlayer(nr.account,
    {bindingRewardClaimed:false,reason:'try reset'},'owner1');
  assert.strictEqual(adm.error,'field_not_editable','admin cannot edit reward flag');
  const adm2=_test.adminEditPlayer(nr.account,{tokens:900,reason:'cs adjust'},'owner1');
  assert.ok(!adm2.error,JSON.stringify(adm2));
  assert.strictEqual(nr.account.bindingRewardClaimed,true);
  assert.strictEqual(_test.grantBindingReward(nr.account,'email'),0,
    'admin edit does not retrigger');
  assert.strictEqual(nr.account.tokens,900);
  console.log('binding reward new account / relogin / 2nd provider / admin ok');

  // merge: neither claimed -> grant once on merge
  const mFrom=_test.createAccount({name:'MergeFrom'}); // guest, 300, unclaimed
  const mTo=_test.createAccount({name:'MergeTo'});
  mTo.providers.google={sub:'merge-to-google',email:null,linkedAt:Date.now()};
  mTo.bindingRewardClaimed=false; // formal identity, reward not yet claimed
  _test.mergeAccounts(mFrom,mTo);
  assert.strictEqual(mTo.tokens,700,'300 + 300 + 100 merge reward');
  assert.strictEqual(mTo.bindingRewardClaimed,true);
  assert.strictEqual(mTo.ledger.filter(e=>e.type==='binding_reward').length,1);
  // merge: either side already claimed -> no second reward
  const cFrom=_test.createAccount({name:'ClaimedFrom'}); // guest unclaimed 300
  const cTo=_test.createAccount({name:'ClaimedTo'});
  _test.resolveProviderLogin({provider:'email',sub:'claimedto@example.com',
    email:'claimedto@example.com',currentAccount:cTo}); // 400, claimed
  _test.mergeAccounts(cFrom,cTo);
  assert.strictEqual(cTo.tokens,700,'400 claimed + 300 guest, no second reward');
  assert.strictEqual(cTo.ledger.filter(e=>e.type==='binding_reward').length,1);
  // merge: both claimed -> no extra
  const bFrom=_test.createAccount({name:'BothFrom'});
  _test.resolveProviderLogin({provider:'google',sub:'both-from-google',
    currentAccount:bFrom}); // 400 claimed
  const bTo=_test.createAccount({name:'BothTo'});
  _test.resolveProviderLogin({provider:'apple',sub:'both-to-apple',
    currentAccount:bTo}); // 400 claimed
  _test.mergeAccounts(bFrom,bTo);
  assert.strictEqual(bTo.tokens,800,'400 + 400, no merge reward');
  console.log('binding reward merge paths ok');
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
  assert.ok(indexHtml.includes('六角對戰')&&indexHtml.includes('用 Google 開新帳戶登入'));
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
  assert.ok(cb.headers.get('location').includes('binding_reward=100'),
    'guest bind redirect carries reward for player message');
  assert.strictEqual(me.body.user.tokens,400,'guest bind: 300 + 100 reward');
  assert.strictEqual(me.body.user.bindingRewardClaimed,true);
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
  assert.ok(!cb3.headers.get('location').includes('binding_reward'),
    'relogin: no reward again');
  assert.strictEqual(me.body.user.tokens,400,'relogin: tokens unchanged');
  console.log('email re-login ok');

  // guest with progress binds email: XP/history/tokens/energy preserved;
  // persistent session cookie (30 days) so close/reopen keeps the guest
  const rawGuest=await fetch(base+'/api/auth/guest',{method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({name:'ProgressGuest',deviceId:'progress-guest-1'})});
  assert.strictEqual(rawGuest.status,200);
  assert.ok((rawGuest.headers.get('set-cookie')||'').includes('Max-Age=2592000'),
    'guest session cookie is persistent (30 days)');
  const pg=await rawGuest.json();
  const pgCookie=(rawGuest.headers.get('set-cookie')||'').split(';')[0];
  const pgAcct=store.getAccount(pg.user.id);
  pgAcct.xp=350; pgAcct.wins=2; pgAcct.tokens=500; pgAcct.energy=2;
  pgAcct.history.push({at:new Date().toISOString(),mode:'ai',boardSize:20,
    opponentType:'ai',opponentName:'電腦',result:'win',scoreFor:25,scoreAgainst:9,
    xpEarned:100,tokensEarned:100});
  store.save();
  me=await get('/api/auth/me',pgCookie);
  assert.strictEqual(me.body.user.id,pg.user.id,'reopen with cookie: same guest');
  assert.strictEqual(me.body.user.hasProgress,true,'progress flag for banner/leave prompt');
  const pgMagic=await post('/api/auth/email/request',{email:'progress@example.com'},pgCookie);
  const pgCb=await get(new URL(pgMagic.body.devLink).pathname+new URL(pgMagic.body.devLink).search,pgCookie);
  me=await get('/api/auth/me',pgCb.cookie||pgCookie);
  assert.strictEqual(me.body.user.id,pg.user.id,'bind email keeps guest account');
  assert.strictEqual(me.body.user.xp,350);
  assert.strictEqual(me.body.user.tokens,600,'500 kept + 100 binding reward');
  assert.strictEqual(me.body.user.wins,2); assert.strictEqual(me.body.user.history.length,1);
  assert.strictEqual(me.body.user.guestOnly,false);
  console.log('guest progress -> bind email preserved ok');

  // open new account from start by email: +100 once, relogin no repeat
  const newMagic=await post('/api/auth/email/request',{email:'newacct@example.com'});
  assert.strictEqual(newMagic.status,200,JSON.stringify(newMagic.body));
  const newCb=await get(new URL(newMagic.body.devLink).pathname+
    new URL(newMagic.body.devLink).search);
  assert.ok(newCb.headers.get('location').includes('binding_reward=100'),
    'new account first login carries reward');
  me=await get('/api/auth/me',newCb.cookie);
  assert.strictEqual(me.body.user.guestOnly,false);
  assert.strictEqual(me.body.user.tokens,400,'new account: starter 300 + 100');
  assert.strictEqual(me.body.user.bindingRewardClaimed,true);
  const newId=me.body.user.id;
  await post('/api/auth/logout',{},newCb.cookie);
  const newMagic2=await post('/api/auth/email/request',{email:'newacct@example.com'});
  const newCb2=await get(new URL(newMagic2.body.devLink).pathname+
    new URL(newMagic2.body.devLink).search);
  assert.ok(!newCb2.headers.get('location').includes('binding_reward'));
  me=await get('/api/auth/me',newCb2.cookie);
  assert.strictEqual(me.body.user.id,newId);
  assert.strictEqual(me.body.user.tokens,400,'new account relogin: no repeat');
  console.log('new email account binding reward ok');

  // Brevo HTTPS email (Render free blocks outbound SMTP ports)
  {
    assert.deepStrictEqual(_test.parseEmailAddress('Hexa Clash <happygingerland@gmail.com>'),
      {name:'Hexa Clash',email:'happygingerland@gmail.com'});
    assert.deepStrictEqual(_test.parseEmailAddress('a@example.com'),
      {name:null,email:'a@example.com'});
    assert.strictEqual(_test.parseEmailAddress('not-an-email'),null);
    const realFetch=global.fetch; let captured=null; _test.magicRate.clear();
    process.env.BREVO_API_KEY='test-brevo-key';
    process.env.EMAIL_FROM='Hexa Clash <happygingerland@gmail.com>';
    assert.strictEqual(_test.providerConfig().email,true,'Brevo key+from = email configured');
    assert.strictEqual(_test.providerConfig().emailBrevo,true);
    assert.strictEqual(_test.providerConfig().emailSmtp,false);
    global.fetch=async(url,opts)=>{ if(!String(url).includes('api.brevo.com'))
        return realFetch(url,opts); captured={url,opts};
      return { ok:true, status:201, json:async()=>({messageId:'<test@brevo>'}) }; };
    try{
      // route-level: magic link email goes via Brevo, no devLink leaked
      const br=await post('/api/auth/email/request',{email:'brevo@example.com'});
      assert.strictEqual(br.status,200,JSON.stringify(br.body));
      assert.strictEqual(br.body.sent,true);
      assert.ok(!br.body.devLink,'Brevo mode must not leak dev link');
      assert.strictEqual(captured.url,'https://api.brevo.com/v3/smtp/email');
      assert.strictEqual(captured.opts.method,'POST');
      assert.strictEqual(captured.opts.headers['api-key'],'test-brevo-key');
      const payload=JSON.parse(captured.opts.body);
      assert.deepStrictEqual(payload.sender,{email:'happygingerland@gmail.com',name:'Hexa Clash'});
      assert.deepStrictEqual(payload.to,[{email:'brevo@example.com'}]);
      assert.ok(payload.subject.includes('Hexa Clash'));
      assert.ok(payload.textContent.includes('/auth/email/callback?token='));
      assert.ok(payload.htmlContent.includes('/auth/email/callback?token='));
      // failure: friendly 502, token invalidated, no server_error
      global.fetch=async(url,opts)=>{ if(!String(url).includes('api.brevo.com'))
          return realFetch(url,opts);
        return { ok:false, status:401,
          json:async()=>({code:'unauthorized',message:'bad key'}) }; };
      const bad=await post('/api/auth/email/request',{email:'brevo2@example.com'});
      assert.strictEqual(bad.status,502,JSON.stringify(bad.body));
      assert.strictEqual(bad.body.error,'email_send_failed');
      assert.ok(bad.body.message.includes('寄唔到'));
      // direct sendEmail failure throws mapped error
      await assert.rejects(
        _test.sendEmail({to:'x@example.com',subject:'s',text:'t'}),
        /brevo_http_401/);
    }finally{
      global.fetch=realFetch; _test.magicRate.clear();
      delete process.env.BREVO_API_KEY; delete process.env.EMAIL_FROM;
    }
    assert.strictEqual(_test.providerConfig().emailBrevo,false);
    // SMTP-only in production must not present broken email UI (Render free)
    const serverSrc=fs.readFileSync('./server.js','utf8');
    assert.ok(serverSrc.includes("EMAIL_ALLOW_SMTP==='true'"),
      'prod SMTP gated behind EMAIL_ALLOW_SMTP');
    assert.ok(indexHtml.includes('/i18n.js?v=')&&indexHtml.includes('/app.js?v=')&&
      indexHtml.includes('/style.css?v='),'cache-busting asset versions');
    console.log('brevo https email ok');
  }

  // starting a game without pressing guest button still sets session cookie
  const direct=await post('/api/rooms',{name:'DirectGuest',deviceId:'direct-guest-1',
    mode:'ai',sizeKey:'short',specialMode:'none'});
  assert.strictEqual(direct.status,201,JSON.stringify(direct.body));
  assert.ok(direct.cookie.startsWith('hex_session='),'room create sets guest session');
  me=await get('/api/auth/me',direct.cookie);
  assert.strictEqual(me.body.user.id,direct.body.account.id);
  assert.strictEqual(me.body.user.guestOnly,true);
  console.log('direct-play guest session cookie ok');

  // player UI: guest banner + beforeunload leave prompt wired up
  const appJs=await (await fetch(base+'/app.js')).text();
  const i18nJs=await (await fetch(base+'/i18n.js')).text();
  assert.ok(appJs.includes('beforeunload')&&appJs.includes('guestHasProgress'));
  assert.ok(i18nJs.includes('離開或者清除瀏覽器資料'));
  assert.ok(indexHtml.includes('guestBanner')&&indexHtml.includes('guestGameReminder'));
  assert.ok(indexHtml.includes('訪客紀錄未永久保存'));
  // lobby layout: play-first home + bottom-nav views, no long scroll
  for(const id of ['view-home','view-profile','view-shop','view-offers','view-help','bottomNav','playerBar'])
    assert.ok(indexHtml.includes(id),'missing layout id '+id);
  assert.ok(indexHtml.indexOf('id="createBtn"')<indexHtml.indexOf('id="view-profile"'),
    'play button is on home view before secondary views');
  assert.ok(appJs.includes('function showView'));
  // account choices + binding reward copy, home and profile
  for(const id of ['accountChoices','homeGuestBtn','homeNewAccountBtn',
      'bindingRewardBox','newAccountTitle','guestChoice'])
    assert.ok(indexHtml.includes(id),'missing account-choice id '+id);
  assert.ok(indexHtml.includes('訪客試玩')&&
    indexHtml.includes('開新帳戶登入 · 送 100 代幣'));
  assert.ok(indexHtml.includes('綁定帳戶送 100 代幣'));
  assert.ok(i18nJs.includes('綁定成功，送你 100 代幣'));
  assert.ok(i18nJs.includes('已領取'));
  assert.ok(appJs.includes('binding_reward'));
  console.log('guest banner + leave prompt UI ok');
  // story 《Hexa Clash：紅藍之境》: script chapters, adjusted to game settings
  for(const txt of ['Hexa Clash：紅藍之境','Rex（赤克斯）','Blu（布魯）','數域大陸','Numeria',
      '第一章：紅藍之戰','第二章：失去與奪回','第三章：友情的約定','第四章：共同升級',
      '最終章：永遠的對手，永遠的朋友','大過先翻，同分唔翻','9 大過藍色 7','7 對 7',
      '贏 +100 XP','和局 +50 XP','輸都有 +30 XP','最高 Lv 10','較低等級',
      'Compete. Grow. Level Up Together.','互相較量，共同成長，一起升級'])
    assert.ok(indexHtml.includes(txt),'story missing: '+txt);
  for(let i=1;i<=5;i++)
    assert.ok(indexHtml.includes('data-story-diagram="'+i+'"'),'story diagram '+i+' missing');
  assert.ok(!indexHtml.includes('/story/image'),'unrealistic story PNGs removed from player UI');
  assert.ok(!indexHtml.includes('師兄')&&!indexHtml.includes('夜街')&&
    !indexHtml.includes('藍紅霓虹'),'old story removed');
  assert.ok(appJs.includes('openStory')&&appJs.includes('storyArticle'));
  {
    const I18N=require('./public/i18n.js');
    for(let i=1;i<=5;i++){
      const svg=I18N.storyDiagram(i);
      assert.ok(svg.includes('<svg'),'story diagram '+i+' inline svg');
      assert.ok(!/>1[1-9]</.test(svg)&&!/>2\d</.test(svg),
        'story diagram '+i+' numbers only 1-10');
    }
    const board=I18N.storyDiagram(2);
    for(const cls of ['red','blue','empty','special','neutral','sealed'])
      assert.ok(board.includes('story-cell '+cls),'diagram board has '+cls);
    assert.ok(I18N.storyDiagram(3).includes('9 &gt; 7')&&
      I18N.storyDiagram(3).includes('7 = 7'),'flip/equal diagram');
    assert.ok(I18N.storyDiagram(5).includes('Lv 10'),'level diagram');
  }
  console.log('story 紅藍之境 ok');

  // i18n: 13 languages, selector, persistence, detection, complete core keys
  {
    const I18N=require('./public/i18n.js');
    const codes=['zh-HK','zh-TW','en','ja','ko','zh-CN','es','pt','fr','de','th','vi','id'];
    assert.deepStrictEqual(I18N.langs.map(l=>l.code),codes,'13 languages in order');
    assert.deepStrictEqual(I18N.langs.map(l=>l.name),
      ['廣東話','繁體中文（台灣）','English','日本語','한국어','简体中文','Español',
       'Português','Français','Deutsch','ไทย','Tiếng Việt','Bahasa Indonesia'],
      'native language names');
    assert.ok(!indexHtml.includes('lang-select'),
      'no visible language dropdown taking header space');
    assert.strictEqual((indexHtml.match(/data-lang-open/g)||[]).length,2,
      'globe language button in header and profile settings');
    assert.ok(indexHtml.includes('class="globe-btn"')&&indexHtml.includes('🌐'),
      'globe icon button present');
    assert.ok(indexHtml.includes('id="langDialog"')&&indexHtml.includes('id="langList"'),
      'language picker modal present');
    assert.ok(i18nJs.includes('buildLangPicker')&&i18nJs.includes('lang-option'),
      'picker builds 13 language options');
    assert.ok(indexHtml.indexOf('/i18n.js')<indexHtml.indexOf('/app.js'),
      'i18n loads before app');
    assert.ok(i18nJs.includes("localStorage.setItem('hexLang'"),'language persists');
    assert.ok(i18nJs.includes("localStorage.getItem('hexLang')"),'saved language restored');
    assert.strictEqual(I18N.detect(['zh-Hant-HK']),'zh-HK');
    assert.strictEqual(I18N.detect(['zh-TW']),'zh-TW');
    assert.strictEqual(I18N.detect(['zh-Hans-CN']),'zh-CN');
    assert.strictEqual(I18N.detect(['ja-JP']),'ja');
    assert.strictEqual(I18N.detect(['in-ID']),'id');
    assert.strictEqual(I18N.detect(['xx-YY']),'zh-HK','unknown falls back to Cantonese');
    const coreKeys=Object.keys(I18N.dict['zh-HK']);
    assert.ok(coreKeys.length>=150,'core dictionary size '+coreKeys.length);
    for(const code of codes){
      assert.deepStrictEqual(Object.keys(I18N.dict[code]).sort(),coreKeys.slice().sort(),
        code+' has every core key');
      for(const k of coreKeys)
        assert.ok(typeof I18N.dict[code][k]==='string'&&I18N.dict[code][k].length>0,
          code+' missing/empty '+k);
    }
    // every data-i18n / t() key used by the UI exists in all languages
    const used=new Set([...indexHtml.matchAll(/data-i18n(?:-placeholder|-aria|-html)?="([^"]+)"/g)]
      .map(m=>m[1]));
    for(const m of appJs.matchAll(/\bt\('([A-Za-z]+)'/g))used.add(m[1]);
    for(const m of appJs.matchAll(/t\([^)]*\?'([A-Za-z]+)':'([A-Za-z]+)'\)/g)){
      used.add(m[1]); used.add(m[2]); }
    for(const k of used)for(const code of codes)
      assert.ok(I18N.dict[code][k],code+' missing used key '+k);
    // story: full zh-TW + en chapters, fallback note for other languages
    for(const code of ['zh-TW','en']){
      assert.ok(I18N.story[code].includes('data-story-diagram="5"'),code+' story diagrams');
      assert.ok(!I18N.story[code].includes('/story/image'),code+' no story PNGs');
      assert.ok(I18N.story[code].length>1500,code+' full story');
    }
    assert.ok(I18N.story['zh-TW'].includes('最終章：永遠的對手，永遠的朋友'));
    assert.ok(I18N.story.en.includes('Final Chapter: Forever Rivals, Forever Friends'));
    for(const code of codes)assert.ok(I18N.dict[code].storyFallback,code+' story fallback note');
    for(const code of codes){
      const d=I18N.dict[code];
      assert.ok(d.short.includes('20')&&d.medium.includes('36')&&d.long.includes('50'),code+' board sizes');
      assert.ok(d.howPlay.includes('1–10'),code+' number cards 1-10');
      assert.ok(d.handHelp.includes('4')&&d.handHelp.includes('11'),code+' hand/special pool');
      assert.ok(d.specialHelp.includes('Lv1')&&d.specialHelp.includes('Lv10'),code+' special unlocks');
      assert.ok(d.levelHelp.includes('300')&&d.levelHelp.includes('200'),code+' starter/reveal tokens');
      assert.ok(d.energyHelp.includes('5')&&d.energyHelp.includes('12'),code+' energy rules');
      assert.ok(!/Stripe|Apple|Google/.test(d.shopFooter+d.shopGuest+d.shopBuyNote),
        code+' no unconfigured provider/payment named in shop copy');
      assert.ok(d.formalSoonReward.length>0,code+' formal login coming-soon reward copy');
    }
    console.log('i18n 13 languages ok');
  }

  // REGRESSION (2026-12-24): i18n.js + app.js executed together in one
  // browser-like global scope. A global t() in i18n collided with app.js
  // const t -> SyntaxError killed the whole app (language switch dead,
  // player bar stuck loading, cannot play). Also covers: language switch
  // updates DOM + persists, mode tab click, start vs AI flow, join guard.
  {
    const vm=require('vm');
    class El{
      constructor(tag){this.tagName=tag||'div';this.children=[];this.dataset={};
        this.style={};this.value='';this.textContent='';this.innerHTML='';
        this.disabled=false;this._cls=new Set();this._listeners={};
        const self=this;
        this.classList={add:c=>self._cls.add(c),remove:c=>self._cls.delete(c),
          contains:c=>self._cls.has(c),
          toggle:(c,f)=>{if(f===undefined)f=!self._cls.has(c);
            f?self._cls.add(c):self._cls.delete(c);return f;}};}
      setAttribute(k,v){this['attr_'+k]=v;} removeAttribute(k){delete this['attr_'+k];}
      addEventListener(ev,fn){(this._listeners[ev]=this._listeners[ev]||[]).push(fn);}
      appendChild(c){this.children.push(c);return c;}
      hasChildNodes(){return this.children.length>0;}
      cloneNode(){return new El(this.tagName);}
      focus(){this.focused=true;}
      click(){const r=this.onclick?this.onclick():undefined;
        (this._listeners.click||[]).forEach(fn=>fn({target:this}));return r;}
      showModal(){this.open=true;} close(){this.open=false;}
    }
    const byId={};
    const getEl=id=>byId[id]||(byId[id]=new El('div'));
    getEl('size').value='short'; getEl('special').value='random';
    const langOpenBtns=[new El('button'),new El('button')];
    const langCurrent=[new El('span')];
    const langCloseBtns=[new El('button')];
    const navBtns=['home','profile','shop','offers','help'].map(v=>{
      const b=new El('button');b.dataset.view=v;return b;});
    const modeBtns=['room','ai','local'].map(m=>{
      const b=new El('button');b.dataset.mode=m;return b;});
    const i18nEls=['title','navHome','navProfile','modeAI'].map(k=>{
      const e=new El('span');e.dataset.i18n=k;return e;});
    const story=getEl('storyArticle'); story.innerHTML='<h3>story</h3>';
    const listeners={};
    const storage={};
    const calls=[];
    const aiState={mode:'ai',code:'TESTAI',status:'playing',gameStatus:'playing',
      players:{blue:{name:'Man'},red:{name:'電腦'}},scores:{blue:0,red:0},
      deckCounts:{blue:10,red:10},turn:'blue',size:20,moveNo:0,winner:null,
      cells:[{q:0,r:0,owner:null,value:null},{q:1,r:0,owner:null,value:null}],
      hands:{blue:[{id:'c1',type:'num',value:5}],red:[]},
      reveal:{status:'none',requestedBy:null}};
    const documentStub={
      title:'',documentElement:{},body:new El('body'),
      getElementById:getEl,
      createElement:t=>new El(t),
      addEventListener:(ev,fn)=>{(listeners['doc:'+ev]=listeners['doc:'+ev]||[]).push(fn);},
      querySelector:sel=>sel.includes('.active')?modeBtns[0]:null,
      querySelectorAll:sel=>{
        if(sel==='[data-i18n]')return i18nEls;
        if(sel==='[data-lang-open]')return langOpenBtns;
        if(sel==='[data-lang-current]')return langCurrent;
        if(sel==='[data-lang-close]')return langCloseBtns;
        if(sel==='.lang-option')return getEl('langList').children;
        if(sel==='#bottomNav .navbtn')return navBtns;
        if(sel==='[data-mode]')return modeBtns;
        return [];},
    };
    const windowStub={
      addEventListener:(ev,fn)=>{(listeners[ev]=listeners[ev]||[]).push(fn);},
      dispatchEvent:ev=>{(listeners[ev.type]||[]).forEach(fn=>fn(ev));return true;},
      scrollTo:()=>{},
    };
    class CustomEventStub{constructor(type,opts){this.type=type;this.detail=opts&&opts.detail;}}
    const ctx=vm.createContext({
      console,document:documentStub,window:windowStub,
      navigator:{languages:['zh-HK'],language:'zh-HK'},
      localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>{storage[k]=String(v);}},
      location:{search:'',pathname:'/'},history:{replaceState:()=>{}},
      CustomEvent:CustomEventStub,URLSearchParams,
      setInterval:()=>1,clearInterval:()=>{},
      prompt:()=>'10',confirm:()=>true,
      fetch:async(path,opts)=>{
        calls.push({path,body:opts&&opts.body?JSON.parse(opts.body):null});
        const json=path==='/api/auth/me'?{user:null,providers:{google:false,apple:false,email:false}}
          :path==='/api/shop'?{configured:false,products:[]}
          :path==='/api/rooms'?{code:'TESTAI',token:'tok',color:'blue',state:aiState}
          :{ok:true};
        return {ok:true,status:200,json:async()=>json};},
    });
    ctx.window=windowStub; windowStub.window=windowStub;
    // Sequential load in ONE global scope: redeclaration throws here.
    vm.runInContext(i18nJs,ctx,{filename:'i18n.js'});
    vm.runInContext(appJs,ctx,{filename:'app.js'});
    assert.ok(windowStub.I18N,'window.I18N exposed');
    await new Promise(r=>setTimeout(r,20));
    assert.strictEqual(getEl('wallet').textContent,
      windowStub.I18N.t('tapPlay'),'player bar finishes loading (not stuck)');
    assert.ok(getEl('homeNewAccountBtn')._cls.has('hidden'),
      'no provider configured -> new-account button hidden');
    assert.ok(!getEl('homeGuestBtn')._cls.has('hidden'),
      'guest play remains primary when no provider configured');
    assert.ok(getEl('newAccountTitle')._cls.has('hidden'),
      'no new-account title when no provider configured');
    assert.ok(!/Apple|Google/.test(getEl('comingSoon').textContent+
      getEl('authStatus').textContent+getEl('bindingRewardBox').textContent),
      'unconfigured Apple/Google not named in player UI');
    // Globe picker: opens modal with 13 native-name options, current checked
    const langOptions=getEl('langList').children;
    assert.strictEqual(langOptions.length,13,'picker lists 13 languages');
    assert.deepStrictEqual(langOptions.map(b=>b.dataset.lang),
      ['zh-HK','zh-TW','en','ja','ko','zh-CN','es','pt','fr','de','th','vi','id'],
      'picker language order');
    assert.strictEqual(langOptions[0].children[0].textContent,'廣東話','native name shown');
    assert.strictEqual(langOptions[0].children[1].textContent,'✓','current language checked');
    assert.ok(langOptions[0]._cls.has('active'),'current language highlighted');
    langOpenBtns[0].click();
    assert.strictEqual(getEl('langDialog').open,true,'globe opens language picker');
    // Selecting English updates DOM, persists, closes picker
    langOptions[2].click();
    assert.strictEqual(storage.hexLang,'en','language persists');
    assert.strictEqual(i18nEls[1].textContent,'Home','nav switches to English');
    assert.strictEqual(getEl('langDialog').open,false,'picker closes after selection');
    assert.strictEqual(langCurrent[0].textContent,'English','settings row shows current language');
    assert.strictEqual(langOptions[2].children[1].textContent,'✓','English now checked');
    assert.strictEqual(langOptions[0].children[1].textContent,'','previous check cleared');
    // Settings globe reopens; German + Taiwan Traditional apply
    langOpenBtns[1].click();
    assert.strictEqual(getEl('langDialog').open,true,'settings row opens same picker');
    langOptions[9].click();
    assert.strictEqual(i18nEls[1].textContent,windowStub.I18N.dict.de.navHome,
      'German nav text applied');
    langOpenBtns[0].click(); langOptions[1].click();
    assert.strictEqual(i18nEls[1].textContent,'首頁','Taiwan Traditional applied');
    assert.strictEqual(storage.hexLang,'zh-TW','Taiwan Traditional persists');
    // Mode tab click (t-shadowing regression) + start vs AI
    await modeBtns[1].click();
    assert.strictEqual(getEl('createBtn').textContent,
      windowStub.I18N.t('startAI'),'AI mode sets start label');
    await getEl('createBtn').click();
    const create=calls.find(c=>c.path==='/api/rooms');
    assert.ok(create&&create.body.mode==='ai','start vs AI calls API with mode ai');
    assert.ok(getEl('game')._cls.has('hidden')===false,'game view shown');
    assert.strictEqual(getEl('hand').children.length,1,'hand rendered');
    // Join validation: bad code rejected client-side, no API call
    const before=calls.length;
    getEl('joinCode').value='x';
    await getEl('joinBtn').click();
    assert.strictEqual(calls.length,before,'invalid room code does not call API');
    assert.ok(getEl('lobbyMsg').textContent.length>0,'join validation message shown');
    console.log('browser-scope i18n+app regression ok');
  }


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


  // ---- Stripe shop (test-mode ready; mock Stripe API, no real charging) ----
  {
    const crypto=require('crypto'), http=require('http');
    let shop=await get('/api/shop');
    assert.strictEqual(shop.status,200);
    assert.strictEqual(shop.body.configured,false,'shop not configured without keys');
    assert.ok(shop.body.products.some(x=>x.id==='pack_small'&&x.prices.hkd===1800&&x.prices.twd===7500),'catalog HKD/TWD');
    assert.ok(shop.body.products.some(x=>x.id==='pass_monthly'&&x.passDays===30),'monthly pass product');
    console.log('shop catalog ok');

    // guest blocked before purchase (must bind formal account)
    const guestBuy=await post('/api/shop/checkout',
      {productId:'pack_small',currency:'hkd'},direct.cookie);
    assert.strictEqual(guestBuy.status,403);
    assert.strictEqual(guestBuy.body.error,'guest_must_bind');
    // bound player, Stripe not configured -> friendly 501, no charge
    const notCfg=await post('/api/shop/checkout',
      {productId:'pack_small',currency:'hkd'},cb3.cookie);
    assert.strictEqual(notCfg.status,501);
    assert.strictEqual(notCfg.body.error,'shop_not_configured');
    console.log('guest blocked + checkout not-configured ok');

    // coupon for bound player (10% off), stored via offers claim shape
    store.offerClaims.push({id:'test-coupon-claim',offerId:'test-coupon-offer',
      playerId:guestId,status:'claimed',claimedAt:Date.now(),
      coupon:{code:'CPN-TEST10',discountType:'percent',discountValue:10,
        expiresAt:Date.now()+86400*1000,used:false,usedAt:null}});
    store.save();

    // mock Stripe API
    let stripeReq=null;
    const mock=http.createServer((req,res)=>{
      let d='';req.on('data',c=>d+=c);req.on('end',()=>{
        stripeReq={url:req.url,body:d,auth:req.headers.authorization};
        res.writeHead(200,{'Content-Type':'application/json'});
        if(req.url.includes('/refunds'))
          return res.end(JSON.stringify({id:'re_test_1',status:'succeeded'}));
        res.end(JSON.stringify({id:'cs_test_123',url:'https://checkout.stripe.com/test-session'}));
      });});
    await new Promise(r=>mock.listen(0,r));
    process.env.STRIPE_SECRET_KEY='sk_test_mock';
    process.env.STRIPE_WEBHOOK_SECRET='whsec_test_mock';
    process.env.STRIPE_PUBLISHABLE_KEY='pk_test_mock';
    process.env.STRIPE_API_BASE='http://127.0.0.1:'+mock.address().port;
    shop=await get('/api/shop');
    assert.strictEqual(shop.body.configured,true);
    assert.strictEqual(shop.body.testMode,true,'test mode detected');

    const bal0=store.getAccount(guestId).tokens;
    const co=await post('/api/shop/checkout',
      {productId:'pack_small',currency:'hkd',couponCode:'CPN-TEST10'},cb3.cookie);
    assert.strictEqual(co.status,200,JSON.stringify(co.body));
    assert.strictEqual(co.body.url,'https://checkout.stripe.com/test-session');
    assert.ok(stripeReq.body.includes('unit_amount%5D=1620'),'10% coupon: 1800 -> 1620');
    assert.ok(decodeURIComponent(stripeReq.body).includes('metadata[order_id]'),'order metadata');
    assert.strictEqual(store.getAccount(guestId).tokens,bal0,'no credit before webhook');
    const order=store.orders.find(o=>o.id===co.body.orderId);
    assert.ok(order&&order.status==='pending'&&order.stripeSessionId==='cs_test_123','order recorded pending');
    console.log('checkout session + coupon pricing + order pending ok');

    const event=JSON.stringify({type:'checkout.session.completed',data:{object:{
      id:'cs_test_123',payment_status:'paid',payment_intent:'pi_test_1',
      amount_total:1620,currency:'hkd',
      metadata:{order_id:order.id,player_id:guestId,product_id:'pack_small'}}}});
    const sign=(payload,secret)=>{
      const t=Math.floor(Date.now()/1000);
      const v1=crypto.createHmac('sha256',secret).update(t+'.'+payload).digest('hex');
      return `t=${t},v1=${v1}`;};
    const hook=async(payload,sig)=>{
      const r=await fetch(base+'/api/stripe/webhook',{method:'POST',
        headers:{'Content-Type':'application/json','stripe-signature':sig},body:payload});
      return{status:r.status,body:await r.json().catch(()=>({}))};};
    let wh=await hook(event,sign(event,'whsec_wrong'));
    assert.strictEqual(wh.status,400,'invalid webhook signature rejected');
    assert.strictEqual(store.getAccount(guestId).tokens,bal0);
    wh=await hook(event,sign(event,'whsec_test_mock'));
    assert.strictEqual(wh.status,200,JSON.stringify(wh.body));
    assert.strictEqual(store.getAccount(guestId).tokens,bal0+500,'webhook credits tokens');
    assert.strictEqual(order.status,'paid');
    const claim=store.offerClaims.find(c=>c.id==='test-coupon-claim');
    assert.strictEqual(claim.coupon.used,true,'coupon marked used after payment');
    wh=await hook(event,sign(event,'whsec_test_mock'));
    assert.strictEqual(wh.body.idempotent,true,'webhook retry idempotent');
    assert.strictEqual(store.getAccount(guestId).tokens,bal0+500,'credit once only');
    console.log('webhook signature + idempotent credit + coupon used once ok');

    // admin orders: CS can view, cannot refund; owner can refund via Stripe mock
    const owner2=await post('/api/admin/login',{username:'owner1',password:'owner-new-pass-22'});
    assert.strictEqual(owner2.status,200,JSON.stringify(owner2.body));
    let ost=await get('/api/admin/status',owner2.cookie);
    const oCsrf=ost.body.csrfToken;
    const aPost2=async(p,b,cookie,csrf)=>{const r=await fetch(base+p,{method:'POST',
      headers:{'Content-Type':'application/json',Cookie:cookie||'',
        ...(csrf?{'x-csrf-token':csrf}:{})},body:JSON.stringify(b||{})});
      return{status:r.status,body:await r.json().catch(()=>({}))};};
    const cs2Create=await aPost2('/api/admin/staff',
      {username:'cs02',temporaryPassword:'cs-temp-pass-456',role:'customer_service'},
      owner2.cookie,oCsrf);
    assert.strictEqual(cs2Create.status,201,JSON.stringify(cs2Create.body));
    const cs2=await post('/api/admin/login',{username:'cs02',password:'cs-temp-pass-456'});
    ost=await get('/api/admin/status',cs2.cookie);
    let orders=await get('/api/admin/orders?q='+order.id,cs2.cookie);
    assert.strictEqual(orders.status,200,'CS can view orders');
    assert.ok(orders.body.orders.some(o=>o.id===order.id&&o.status==='paid'));
    let csRefund=await aPost2('/api/admin/orders/'+order.id+'/refund',
      {reason:'CS 試退款',confirm:true},cs2.cookie,ost.body.csrfToken);
    assert.strictEqual(csRefund.status,403,'CS cannot refund');
    let refund=await aPost2('/api/admin/orders/'+order.id+'/refund',
      {reason:'測試退款',confirm:true},owner2.cookie,oCsrf);
    assert.strictEqual(refund.status,200,JSON.stringify(refund.body));
    assert.strictEqual(order.status,'refunded');
    assert.strictEqual(order.refund.stripeRefundId,'re_test_1');
    // catalog edit permission: CS cannot, owner can
    let csProd=await aPost2('/api/admin/products',
      {id:'cs_product',name:'CS 產品',prices:{hkd:1000}},cs2.cookie,ost.body.csrfToken);
    assert.strictEqual(csProd.status,403,'CS cannot edit catalog');
    let prod=await aPost2('/api/admin/products',
      {id:'test_pack',name:'測試包',kind:'tokens',tokens:100,prices:{hkd:1000,twd:4000},
       reason:'測試新增產品'},owner2.cookie,oCsrf);
    assert.strictEqual(prod.status,201,JSON.stringify(prod.body));
    console.log('admin orders permission + refund + catalog edit ok');

    // legal pages
    for(const path of ['/terms','/privacy','/refund']){
      const r=await fetch(base+path);
      assert.strictEqual(r.status,200,path);
      assert.ok((await r.text()).includes('草稿'),path+' marked draft');
    }
    console.log('terms/privacy/refund draft pages ok');
    mock.close();
    delete process.env.STRIPE_SECRET_KEY; delete process.env.STRIPE_WEBHOOK_SECRET;
    delete process.env.STRIPE_PUBLISHABLE_KEY; delete process.env.STRIPE_API_BASE;
  }

  // ---- original room/game behaviour ----
  const host=await post('/api/rooms',{name:'Host',deviceId:'test-host',mode:'room',sizeKey:'short',specialMode:'random',level:10});
  assert.strictEqual(host.body.state.level,1,'client cannot spoof level for special pool');
  assert.strictEqual(host.status,201,JSON.stringify(host.body));
  assert.strictEqual(host.body.state.hands.blue.length,4);
  assert.ok(host.body.state.hands.red.every(c=>c.hidden),'opponent hand must be redacted');
  console.log('create room ok',host.body.code);

  const joiner=await post(`/api/rooms/${host.body.code}/join`,{name:'Guest',deviceId:'test-guest'});
  assert.strictEqual(joiner.status,200,JSON.stringify(joiner.body));
  assert.strictEqual(joiner.body.color,'red');
  assert.ok(joiner.body.state.hands.blue.every(c=>c.hidden));
  console.log('join ok');

  const hostAfter=await get(`/api/rooms/${host.body.code}?token=${host.body.token}`);
  assert.strictEqual(hostAfter.body.state.level,1,'room pool uses lower player level');
  const hb=hostAfter.body.state.hands.blue, gr=joiner.body.state.hands.red;
  hb.forEach((c,i)=>{assert.strictEqual(c.type,gr[i].type);assert.strictEqual(c.value,gr[i].value);assert.strictEqual(c.special,gr[i].special);});
  console.log('identical draw order ok');

  const cell=hostAfter.body.state.cells.find(c=>c.owner===null);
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
  const reveal=await post(`/api/rooms/${ai.body.code}/reveal`,
    {token:ai.body.token,op:'request'});
  assert.strictEqual(reveal.status,200,JSON.stringify(reveal.body));
  assert.strictEqual(reveal.body.state.reveal.status,'accepted',
    'AI reveal consents immediately instead of hanging');
  const renamed=await post('/api/auth/name',{name:'Solo Renamed'},ai.cookie);
  assert.strictEqual(renamed.status,200,JSON.stringify(renamed.body));
  assert.strictEqual(renamed.body.user.name,'Solo Renamed','profile name saves');

  const bill=await post('/api/billing/checkout',{pack:'pack_small'});
  assert.strictEqual(bill.status,501); console.log('legacy billing path points to shop ok');

  server.close();
  try{fs.unlinkSync(TMP_DATA);}catch{}
  console.log('ALL TESTS PASSED');
}
main().catch(e=>{console.error(e);process.exit(1);});
