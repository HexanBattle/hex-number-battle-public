'use strict';
const fs=require('fs'), os=require('os'), path=require('path');
// Isolated temp data file + no provider env, BEFORE requiring the server.
const TMP_DATA=path.join(os.tmpdir(),'hex-test-'+process.pid+'.json');
process.env.DATA_FILE=TMP_DATA;
process.env.SESSION_SECRET='test-secret';
delete process.env.DATABASE_URL; delete process.env.NODE_ENV;
for(const k of ['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','APPLE_CLIENT_ID',
  'APPLE_TEAM_ID','APPLE_KEY_ID','APPLE_PRIVATE_KEY','SMTP_HOST','SMTP_FROM'])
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
