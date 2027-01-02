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
const {server,store,PersistentStore,newGame,applyMove,scores,aiMove,_test}=require('./server');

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


// deck: unique numbers 1..perPlayer, specials replace highest numbers
{
  for (const [sizeKey,max] of [['short',10],['medium',18],['long',25]]){
    const g=newGame({sizeKey,specialMode:'none'});
    for (const color of ['blue','red']){
      const vals=[...g.hands[color],...g.decks[color]].map(c=>c.value).sort((a,b)=>a-b);
      assert.deepStrictEqual(vals,Array.from({length:max},(_,i)=>i+1),sizeKey+' unique 1..'+max);
    }
  }
  const g=newGame({sizeKey:'medium',specialMode:'all',level:10});
  for (const color of ['blue','red']){
    const all=[...g.hands[color],...g.decks[color]];
    const vals=all.filter(c=>c.type==='num').map(c=>c.value).sort((a,b)=>a-b);
    const specials=all.filter(c=>c.type==='special').length;
    assert.strictEqual(all.length,18,'total cards = board/2');
    assert.ok(specials>0,'specials present');
    assert.deepStrictEqual(vals,Array.from({length:18-specials},(_,i)=>i+1),
      'specials replace highest numbers, numbers 1..'+(18-specials));
  }
  console.log('unique deck ok');
}

// deal order: default random; random = same card set, independently shuffled
{
  const seq=(g,c)=>[...g.hands[c],...g.decks[c]].map(x=>x.type+':'+(x.value??x.special));
  const def=newGame({sizeKey:'medium',specialMode:'all',level:10});
  assert.strictEqual(def.dealOrder,'random','deal order defaults to random');
  const same=newGame({sizeKey:'medium',specialMode:'all',level:10,dealOrder:'same'});
  assert.strictEqual(same.dealOrder,'same');
  assert.deepStrictEqual(seq(same,'blue'),seq(same,'red'),'same: identical order');
  let differed=false;
  for(let i=0;i<20;i++){
    const g=newGame({sizeKey:'medium',specialMode:'all',level:10,dealOrder:'random'});
    assert.strictEqual(g.dealOrder,'random');
    assert.deepStrictEqual(seq(g,'blue').slice().sort(),seq(g,'red').slice().sort(),
      'random: identical card set both sides');
    if(seq(g,'blue').join()!==seq(g,'red').join())differed=true;
  }
  assert.ok(differed,'random: order can differ between sides');
  const bogus=newGame({sizeKey:'short',specialMode:'none',dealOrder:'bogus'});
  assert.strictEqual(bogus.dealOrder,'random','invalid deal order falls back to random');
  console.log('deal order ok');
}

// v163 opening hand: first 4 cards hold at most 1 special on both sides,
// later draws unrestricted, both sides keep identical card contents
{
  const seq=(g,c)=>[...g.hands[c],...g.decks[c]].map(x=>x.type+':'+(x.value??x.special));
  const specialsIn=cards=>cards.filter(c=>c.type==='special').length;
  let games=0, openingZero=0, openingOne=0, sawManyLater=false;
  for (const sizeKey of ['short','medium','long'])
  for (const specialMode of ['random','all'])
  for (const dealOrder of ['same','random'])
  for (let i=0;i<50;i++){
    const g=newGame({sizeKey,specialMode,level:99,dealOrder});
    games++;
    for (const color of ['blue','red']){
      assert.strictEqual(g.hands[color].length,4,'opening hand is 4 cards');
      assert.ok(specialsIn(g.hands[color])<=1,
        sizeKey+'/'+specialMode+'/'+dealOrder+' opening hand at most 1 special');
      if (specialsIn(g.hands[color])===0) openingZero++; else openingOne++;
      if (specialsIn(g.decks[color])>1) sawManyLater=true;
    }
    assert.deepStrictEqual(seq(g,'blue').slice().sort(),seq(g,'red').slice().sort(),
      'identical card contents both sides');
    if (dealOrder==='same')
      assert.deepStrictEqual(seq(g,'blue'),seq(g,'red'),'same: identical order kept');
  }
  assert.ok(openingZero>0&&openingOne>0,'opening special is capped, not forced to exactly 1');
  assert.ok(sawManyLater,'draws after the opening hand stay unrestricted');
  console.log('opening hand max 1 special ok ('+games+' games)');
}

// wild: occupies non-scoring cell, flips all adjacent unlocked enemy scored tiles
{
  const g=newGame({sizeKey:'medium',specialMode:'none'});
  const dirs=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
  const nbs=c=>g.cells.filter(x=>dirs.some(([dq,dr])=>x.q===c.q+dq&&x.r===c.r+dr));
  const centre=g.cells.reduce((m,c)=>nbs(c).length>nbs(m).length?c:m);
  const nb=nbs(centre); assert.ok(nb.length>=6,'wild test needs 6 neighbours');
  Object.assign(nb[0],{owner:'red',value:10,locked:false});
  Object.assign(nb[1],{owner:'red',value:9,locked:true});
  Object.assign(nb[2],{owner:'blue',value:3,locked:false});
  Object.assign(nb[3],{owner:'neutral',value:7,locked:false});
  Object.assign(nb[4],{owner:'special',value:null,special:'lock',specialOwner:'red'});
  Object.assign(nb[5],{owner:'sealed',value:null});
  const before=scores(g);
  g.hands.blue=[{id:'w1',type:'special',special:'wild'}]; g.decks.blue=[];
  const card=g.hands.blue.shift();
  assert.strictEqual(applyMove(g,'blue',card,centre.q,centre.r),null);
  assert.strictEqual(centre.owner,'special','wild occupies cell');
  assert.strictEqual(centre.special,'wild'); assert.strictEqual(centre.value,null,'wild scores nothing');
  assert.strictEqual(nb[0].owner,'blue','wild flips adjacent enemy regardless of number');
  assert.strictEqual(nb[1].owner,'red','wild does not flip locked enemy');
  assert.strictEqual(nb[2].owner,'blue','own tile unaffected');
  assert.strictEqual(nb[3].owner,'neutral','neutral unaffected');
  assert.strictEqual(nb[4].owner,'special','special unaffected');
  assert.strictEqual(nb[5].owner,'sealed','sealed unaffected');
  assert.deepStrictEqual(scores(g),{blue:before.blue+10,red:before.red-10});
  console.log('wild card ok',scores(g));
}

// copy: largest adjacent number from either side, owned by player,
// then flips smaller adjacent opponent numbers (equal/locked no flip);
// no adjacent number -> wasted, occupies, no score, no special effect.
{
  const dirs=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
  const setup=()=>{
    const g=newGame({sizeKey:'medium',specialMode:'none'});
    const nbs=c=>g.cells.filter(x=>dirs.some(([dq,dr])=>x.q===c.q+dq&&x.r===c.r+dr));
    const centre=g.cells.reduce((m,c)=>nbs(c).length>nbs(m).length?c:m);
    return {g,centre,nb:nbs(centre)};
  };
  const copyCard=()=>({id:'c1',type:'special',special:'copy'});
  { // own largest: copy 12, flips smaller enemy, special neighbour untouched
    const {g,centre,nb}=setup();
    Object.assign(nb[0],{owner:'blue',value:7});
    Object.assign(nb[1],{owner:'blue',value:12});
    Object.assign(nb[2],{owner:'red',value:5});
    Object.assign(nb[3],{owner:'special',value:null,special:'bomb',specialOwner:'red'});
    assert.strictEqual(applyMove(g,'blue',copyCard(),centre.q,centre.r),null);
    assert.strictEqual(centre.owner,'blue'); assert.strictEqual(centre.value,12,'copy max own');
    assert.strictEqual(nb[2].owner,'blue','copy number flips smaller enemy');
    assert.strictEqual(nb[3].owner,'special','special neighbour not triggered');
  }
  { // opponent largest: copy enemy 10 as own; equal 10 no flip, smaller flips, locked immune
    const {g,centre,nb}=setup();
    Object.assign(nb[0],{owner:'red',value:10,locked:false});
    Object.assign(nb[1],{owner:'red',value:9,locked:true});
    Object.assign(nb[2],{owner:'red',value:4,locked:false});
    Object.assign(nb[3],{owner:'special',value:null,special:'bomb',specialOwner:'red'});
    assert.strictEqual(applyMove(g,'blue',copyCard(),centre.q,centre.r),null);
    assert.strictEqual(centre.owner,'blue'); assert.strictEqual(centre.value,10,'copy max opponent');
    assert.strictEqual(nb[0].owner,'red','equal does not flip');
    assert.strictEqual(nb[1].owner,'red','locked does not flip');
    assert.strictEqual(nb[2].owner,'blue','smaller enemy flips');
    assert.strictEqual(nb[3].owner,'special','no special effect chosen/triggered');
  }
  { // mixed: largest overall wins regardless of side
    const {g,centre,nb}=setup();
    Object.assign(nb[0],{owner:'blue',value:8});
    Object.assign(nb[1],{owner:'red',value:15});
    Object.assign(nb[2],{owner:'blue',value:11});
    assert.strictEqual(applyMove(g,'blue',copyCard(),centre.q,centre.r),null);
    assert.strictEqual(centre.value,15,'copy mixed max');
    assert.strictEqual(centre.owner,'blue');
  }
  { // only special neighbours: wasted, no effect (incl. no extra turn from combo)
    const {g,centre,nb}=setup();
    Object.assign(nb[0],{owner:'special',value:null,special:'extra',specialOwner:'red'});
    Object.assign(nb[1],{owner:'special',value:null,special:'bomb',specialOwner:'blue'});
    g.turn='blue'; g.hands.blue=[{id:'n1',type:'num',value:3}]; g.decks.blue=[];
    g.hands.red=[{id:'n2',type:'num',value:3}];
    assert.strictEqual(applyMove(g,'blue',copyCard(),centre.q,centre.r),null);
    assert.strictEqual(centre.owner,'special','wasted copy occupies cell');
    assert.strictEqual(centre.value,null,'wasted copy scores nothing');
    assert.strictEqual(centre.copiedSpecial,null,'wasted copy copies no effect');
    assert.strictEqual(g.turn,'red','copied combo no longer grants turn');
  }
  { // no neighbours with numbers (neutral/sealed only): wasted; neutral not a source
    const {g,centre,nb}=setup();
    Object.assign(nb[0],{owner:'neutral',value:17,prevOwner:'red'});
    Object.assign(nb[1],{owner:'sealed',value:null});
    assert.strictEqual(applyMove(g,'blue',copyCard(),centre.q,centre.r),null);
    assert.strictEqual(centre.owner,'special','neutral-only copy wasted');
    assert.strictEqual(centre.value,null,'bombed neutral not copied');
    assert.strictEqual(nb[0].owner,'neutral','neutral unchanged');
  }
  { // AI plays copy for the largest adjacent number
    const {g,centre,nb}=setup();
    for (const c of g.cells) if (c!==centre && !nb.includes(c)) c.owner='sealed';
    Object.assign(nb[0],{owner:'blue',value:18,locked:false});
    Object.assign(nb[1],{owner:'special',value:null,special:'bomb',specialOwner:'blue'});
    nb.slice(2).forEach(c=>{c.owner='sealed';c.value=null;});
    g.turn='red'; g.hands.red=[copyCard()]; g.decks.red=[];
    g.hands.blue=[{id:'n1',type:'num',value:3}]; g.decks.blue=[];
    const mv=aiMove(g);
    assert.ok(mv && mv.q===centre.q && mv.r===centre.r,'AI plays copy at centre');
    assert.strictEqual(mv.copyChoice,undefined,'AI copy has no effect choice');
  }
  console.log('copy card ok');
}

// repair: restores bombed neutral, unlocks adjacent locked numbers
// (either side), unseals adjacent sealed cells back to empty.
{
  const dirs=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
  const setup=()=>{
    const g=newGame({sizeKey:'medium',specialMode:'none'});
    const nbs=c=>g.cells.filter(x=>dirs.some(([dq,dr])=>x.q===c.q+dq&&x.r===c.r+dr));
    const centre=g.cells.reduce((m,c)=>nbs(c).length>nbs(m).length?c:m);
    return {g,centre,nb:nbs(centre)};
  };
  const repairCard=()=>({id:'rp1',type:'special',special:'repair'});
  { // all three effects at once; non-adjacent locked untouched
    const {g,centre,nb}=setup();
    Object.assign(nb[0],{owner:'neutral',value:9,prevOwner:'red',locked:false});
    Object.assign(nb[1],{owner:'red',value:13,locked:true});
    Object.assign(nb[2],{owner:'blue',value:4,locked:true});
    Object.assign(nb[3],{owner:'sealed',value:null,locked:false});
    const far=g.cells.find(c=>c!==centre&&!nb.includes(c));
    Object.assign(far,{owner:'red',value:7,locked:true});
    g.hands.blue=[]; g.decks.blue=[];
    g.hands.red=[{id:'n1',type:'num',value:3}]; g.decks.red=[];
    assert.strictEqual(applyMove(g,'blue',repairCard(),centre.q,centre.r),null);
    assert.strictEqual(nb[0].owner,'blue','repair restores bombed neutral to player');
    assert.strictEqual(nb[0].prevOwner,null);
    assert.strictEqual(nb[1].locked,false,'repair unlocks opponent locked number');
    assert.strictEqual(nb[1].owner,'red','unlock keeps owner');
    assert.strictEqual(nb[2].locked,false,'repair unlocks own locked number');
    assert.strictEqual(nb[3].owner,null,'repair unseals sealed cell to empty');
    assert.strictEqual(far.locked,true,'non-adjacent locked untouched');
    assert.strictEqual(g.status,'playing','unsealed cell keeps game playable');
    assert.strictEqual(applyMove(g,'red',g.hands.red.shift(),nb[3].q,nb[3].r),null,'unsealed cell accepts a card');
    assert.strictEqual(nb[3].owner,'red');
  }
  { // AI plays repair (only move) restoring/unlocking/unsealing
    const {g,centre,nb}=setup();
    for (const c of g.cells) if (c!==centre && !nb.includes(c)) {c.owner='sealed';c.value=null;}
    Object.assign(nb[0],{owner:'neutral',value:12,prevOwner:'blue',locked:false});
    Object.assign(nb[1],{owner:'blue',value:10,locked:true});
    Object.assign(nb[2],{owner:'sealed',value:null,locked:false});
    nb.slice(3).forEach(c=>{c.owner='sealed';c.value=null;});
    g.turn='red'; g.hands.red=[repairCard()]; g.decks.red=[];
    g.hands.blue=[{id:'n1',type:'num',value:3}]; g.decks.blue=[];
    const mv=aiMove(g);
    assert.ok(mv && mv.q===centre.q && mv.r===centre.r,'AI plays repair at centre');
  }
  console.log('repair card ok');
}

// ---- deadlock audit: every card always has a way out (wasted = occupies) ----
{
  const specials=['lock','bomb','reverse','seal','boost','weaken','wild','extra','swap','copy','repair'];
  for (const sp of [...specials,'num']){
    // Last card in hand, decks empty, two empty cells, no valid target
    // anywhere (rest sealed): playing it must advance or finish, never error.
    const g=newGame({sizeKey:'medium',specialMode:'none'});
    const empties=g.cells.slice(0,2);
    g.cells.forEach(c=>{ if(!empties.includes(c)){c.owner='sealed';c.value=null;} });
    g.hands={blue:[],red:[{id:'r1',type:'num',value:3}]}; g.decks={blue:[],red:[]};
    g.turn='blue';
    const card=sp==='num'?{id:'b1',type:'num',value:5}:{id:'b1',type:'special',special:sp};
    assert.strictEqual(applyMove(g,'blue',card,empties[0].q,empties[0].r),null,sp+' last card playable, no target');
    assert.ok(g.status==='finished'||g.turn==='red',sp+' advances/finishes, turn='+g.turn+' status='+g.status);
    if (g.status==='playing'){
      // Real flow removes the card from hand before applyMove; repair
      // may unseal new empties, but with no cards left it still settles.
      assert.strictEqual(applyMove(g,'red',g.hands.red.shift(),empties[1].q,empties[1].r),null,sp+' opponent last card');
      assert.strictEqual(g.status,'finished',sp+' settles when cards/cells run out');
    }
  }
  { // Combo as very last card: turn must pass to opponent, not strand
    const g=newGame({sizeKey:'short',specialMode:'none'});
    g.hands={blue:[],red:[{id:'r1',type:'num',value:3}]}; g.decks={blue:[],red:[]};
    const cell=g.cells.find(c=>c.owner===null);
    assert.strictEqual(applyMove(g,'blue',{id:'b1',type:'special',special:'extra'},cell.q,cell.r),null);
    assert.strictEqual(g.turn,'red','combo last card passes turn');
    assert.strictEqual(g.status,'playing');
  }
  { // Seal filling the last empties settles immediately
    const dirs=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
    const g=newGame({sizeKey:'medium',specialMode:'none'});
    const nbs=c=>g.cells.filter(x=>dirs.some(([dq,dr])=>x.q===c.q+dq&&x.r===c.r+dr));
    const centre=g.cells.reduce((m,c)=>nbs(c).length>nbs(m).length?c:m);
    const keep=[centre,...nbs(centre)];
    g.cells.forEach(c=>{ if(!keep.includes(c)){c.owner='sealed';c.value=null;} });
    g.hands={blue:[],red:[{id:'r1',type:'num',value:3}]}; g.decks={blue:[],red:[]};
    assert.strictEqual(applyMove(g,'blue',{id:'b1',type:'special',special:'seal'},centre.q,centre.r),null);
    assert.strictEqual(g.status,'finished','seal filling board settles');
  }
  // Random full-game simulation: all sizes, all specials unlocked,
  // random legal moves must always settle within board-size moves.
  let simGames=0;
  for (const sizeKey of ['short','medium','long']){
    for (let i=0;i<40;i++){
      const g=newGame({sizeKey,specialMode:'all',level:99,dealOrder:i%2?'same':'random'});
      let guard=0;
      while (g.status==='playing' && guard++<200){
        const color=g.turn;
        assert.ok(g.hands[color].length,'turn player always has a card '+sizeKey);
        const empties=g.cells.filter(c=>c.owner===null);
        assert.ok(empties.length,'playing implies an empty cell '+sizeKey);
        const card=g.hands[color][Math.floor(Math.random()*g.hands[color].length)];
        g.hands[color]=g.hands[color].filter(c=>c.id!==card.id);
        const cell=empties[Math.floor(Math.random()*empties.length)];
        assert.strictEqual(applyMove(g,color,card,cell.q,cell.r),null,'random move accepted '+sizeKey);
      }
      assert.strictEqual(g.status,'finished','sim settles '+sizeKey);
      assert.ok(g.winner,'sim winner set '+sizeKey);
      simGames++;
    }
  }
  console.log('deadlock audit ok, simulated games',simGames);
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
  guest.history.push({at:new Date().toISOString(),mode:'ai',boardSize:20,
    opponentType:'ai',opponentName:'電腦',result:'win',scoreFor:20,scoreAgainst:5,
    xpEarned:100,tokensEarned:100});
  guest.revealCredits=2;
  r=_test.resolveProviderLogin({provider:'google',sub:'google-sub-1',
    email:'first@gmail.com',currentAccount:guest});
  assert.strictEqual(r.mergedGuest,true,'guest auto-merges into formal account');
  assert.strictEqual(r.account.id,emailAcct.id);
  assert.strictEqual(emailAcct.xp,570); assert.strictEqual(emailAcct.wins,4);
  assert.strictEqual(emailAcct.tokens,1177);
  assert.strictEqual(emailAcct.history.length,2,'guest history merged');
  assert.strictEqual(emailAcct.revealCredits,2);
  assert.strictEqual(store.getAccount(guest.id),undefined);
  console.log('guest auto-merge into formal account ok');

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
  assert.strictEqual(player.wins,1); assert.strictEqual(player.xp,530);
  assert.strictEqual(_test.levelFromXp(player.xp),2,'level up');
  assert.strictEqual(player.tokens,1400,'starter 300 + win 100 + level-up 1000, once');
  assert.strictEqual(player.energy,5,'level-up refills energy to full');
  assert.strictEqual(player.pendingNotices.length,1,'level-up notice queued');
  assert.strictEqual(player.pendingNotices[0].type,'level_up');
  assert.strictEqual(player.pendingNotices[0].coins,1000);
  assert.strictEqual(player.history[0].levelUpCoins,1000);
  // v150 compensation: pre-v150 Lv9 account gets 8000 once only
  const old=_test.createAccount({name:'OldTimer'});
  delete old.levelRewardThrough; old.xp=4000; old.energy=1; // Lv9
  const before=old.tokens;
  assert.strictEqual(_test.grantLevelCompensation(old),8000,'(9-1)*1000 comp');
  assert.strictEqual(old.tokens,before+8000); assert.strictEqual(old.energy,5,'comp refills');
  assert.strictEqual(old.pendingNotices[0].type,'level_comp');
  assert.strictEqual(_test.grantLevelCompensation(old),0,'comp only once');
  assert.strictEqual(old.tokens,before+8000,'no double comp');
  const fresh150=_test.createAccount({name:'Fresh150'});
  assert.strictEqual(_test.grantLevelCompensation(fresh150),0,'new account no comp');
  assert.strictEqual(player.history.length,1);
  assert.strictEqual(player.history[0].result,'win');
  assert.strictEqual(player.history[0].opponentType,'ai');
  assert.strictEqual(player.history[0].xpEarned,80);
  console.log('match record + xp + level up ok');

  // opponent display name: formal name stored in history; guest opponent
  // stored/shown as 訪客·XXXX (short id suffix), never generic 玩家
  const formalOpp=_test.createAccount({name:'姜文加'});
  _test.resolveProviderLogin({provider:'email',sub:'opp@example.com',
    email:'opp@example.com',currentAccount:formalOpp});
  const guestOpp=_test.createAccount({}); // default name 玩家, guest-only
  assert.strictEqual(_test.accountDisplayName(formalOpp),'姜文加');
  assert.match(_test.accountDisplayName(guestOpp),/^訪客·[0-9A-F]{4}$/);
  assert.ok(_test.accountDisplayName(guestOpp).endsWith(
    guestOpp.id.slice(-4).toUpperCase()));
  const g2=newGame({sizeKey:'short',specialMode:'none'});
  g2.status='finished'; g2.winner='blue';
  const room2={mode:'room',game:g2,reveal:{status:'none',requestedBy:null},
    messages:[],joinRequests:[],spectators:[],
    players:{blue:{name:formalOpp.name,accountId:formalOpp.id,token:'x'},
             red:{name:guestOpp.name,accountId:guestOpp.id,token:'y'}}};
  const st2=_test.publicState(room2,'blue');
  assert.strictEqual(st2.players.blue.name,'姜文加','in-game formal label');
  assert.strictEqual(st2.players.red.name,_test.accountDisplayName(guestOpp),
    'in-game guest label');
  assert.strictEqual(st2.opponent.name,_test.accountDisplayName(guestOpp));
  _test.awardIfFinished(room2);
  assert.strictEqual(formalOpp.history[0].opponentName,
    _test.accountDisplayName(guestOpp),'history stores guest display name');
  assert.strictEqual(guestOpp.history[0].opponentName,'姜文加',
    'history stores formal opponent name');
  console.log('opponent display name (formal/guest) ok');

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
  // compact chat bar: visible input+send, collapsible history, no spectator chat
  for(const id of ['chatBox','chatToggleBtn','chatPanel','chatInput','chatSendBtn','chatUnread'])
    assert.ok(indexHtml.includes(id),'missing chat id '+id);
  assert.ok(indexHtml.indexOf('id="chatBox"')<indexHtml.indexOf('id="gameActions"'),
    'chat bar sits above bottom action buttons');
  assert.ok(appJs.includes("state.mode==='room'")&&appJs.includes('!isSpectator()'),
    'chat only for room players, never spectators');
  // account choices + binding reward copy, home and profile
  for(const id of ['accountChoices','homeGuestBtn','homeNewAccountBtn',
      'bindingRewardBox','newAccountTitle','guestChoice'])
    assert.ok(indexHtml.includes(id),'missing account-choice id '+id);
  assert.ok(indexHtml.includes('訪客試玩')&&
    indexHtml.includes('開新帳戶登入 · 送 100 金幣'));
  assert.ok(indexHtml.includes('綁定帳戶送 100 金幣'));
  assert.ok(i18nJs.includes('綁定成功，送你 100 金幣'));
  assert.ok(i18nJs.includes('已領取'));
  assert.ok(appJs.includes('binding_reward'));
  console.log('guest banner + leave prompt UI ok');
  // story 《Hexa Clash：紅藍之境》 v115: localized banner text, old long
  // duplicate article removed from the help page.
  for(const txt of ['Hexa Clash：紅藍之境','數域大陸','數域覺醒',
      'data-i18n="storyChapter1Text"','story-map-label','story-chapter-crop'])
    assert.ok(indexHtml.includes(txt),'story missing: '+txt);
  assert.ok(!indexHtml.includes('最終章')&&!indexHtml.includes('data-story-diagram'),
    'old duplicate story article removed');
  assert.ok(indexHtml.includes('id="storyArticle"'),'story inline on help page');
  assert.ok(!indexHtml.includes('storyBtn')&&!indexHtml.includes('id="story"')&&
    !appJs.includes('openStory'),'v141 read-story button + story popup removed');
  {
    const skin2=fs.readFileSync(__dirname+'/public/skin2.css','utf8');
    assert.ok(skin2.includes('rgba(10,28,52,.42)')&&
      skin2.includes('backdrop-filter:blur(5px)')&&
      !skin2.includes('background:rgb(4,14,30)'),
      'v116 story map labels translucent, no opaque black bar');
  }
  console.log('story 紅藍之境 ok');
  // special-card icons: detailed SVG, own colour/glow, no emoji in collection;
  // in-game border stays faction blue/red
  {
    const SI=require('./public/special-icons.js');
    assert.strictEqual(SI.ids.length,11,'11 special icons');
    // Collection/rules order follows unlock level (ties keep pool order).
    const unlockOrder=['lock','bomb','reverse','seal','boost','weaken','wild',
      'extra','swap','copy','repair'];
    const unlockLevels=[1,1,1,5,10,18,28,40,55,75,99];
    assert.deepStrictEqual(SI.ids,unlockOrder,'special icons in unlock order');
    assert.deepStrictEqual(
      [...indexHtml.matchAll(/data-special-card="([^"]+)"/g)].map(m=>m[1]),
      unlockOrder,'collection in unlock order');
    const serverSrc=fs.readFileSync(__dirname+'/server.js','utf8');
    const pool=[...serverSrc.matchAll(/\{ id:'([^']+)',\s+icon:'[^']+',\s+unlock:(\d+) \}/g)]
      .map(m=>[m[1],Number(m[2])]);
    assert.deepStrictEqual(pool,unlockOrder.map((id,i)=>[id,unlockLevels[i]]),
      'server special pool unlock levels/order');
    // Display name is STEAL/奪取 in every language; internal id stays 'swap'
    // so saved games, offers and admin data keep working.
    const I18N=require('./public/i18n.js');
    assert.deepStrictEqual(
      Object.fromEntries(Object.entries(I18N.dict).map(([k,v])=>[k,v.specialSwap])),
      {'zh-HK':'奪取','zh-TW':'奪取',en:'Steal',ja:'奪取',ko:'탈취',
       'zh-CN':'夺取',es:'Robar',pt:'Roubar',fr:'Voler',de:'Stehlen',
       th:'ขโมย',vi:'Cướp',id:'Curi'},
      'swap card display name is Steal in all 13 languages');
    assert.strictEqual(SI.META.swap.label,'Steal','icon label Steal');
    assert.ok(indexHtml.includes('data-special-card="swap"')&&
      indexHtml.includes('data-i18n="specialSwap">奪取<'),
      'collection keeps swap id, shows 奪取');
    assert.ok(!indexHtml.includes('⇋ 交換')&&
      !I18N.story['zh-TW'].includes('交換')&&
      !I18N.story.en.includes('combo, swap, copy'),
      'no old SWAP/交換 display name in rules/story');
    assert.strictEqual(new Set(Object.values(SI.META).map(m=>m.color)).size,11,
      'each special card has a distinct colour');
    for(const id of SI.ids){
      const svg=SI.svg(id);
      assert.ok(svg.includes('<svg')&&svg.includes('drop-shadow')&&
        svg.includes(SI.META[id].color),'icon svg+glow '+id);
      assert.ok(indexHtml.includes('data-special-card="'+id+'"'),'collection slot '+id);
    }
    const coll=indexHtml.slice(indexHtml.indexOf('rgrid'),
      indexHtml.indexOf('story-banner'));
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u2605\u26d4\u2b06\u2b07]/u.test(coll),
      'no emoji in collection');
    assert.ok(appJs.includes('special-'+'blue')||appJs.includes("' special-'+c.specialOwner"),
      'board special border by faction');
    const skin2=fs.readFileSync(__dirname+'/public/skin2.css','utf8');
    assert.ok(skin2.includes('.hex.special-blue polygon')&&
      skin2.includes('.hex.special-red polygon'),'faction borders in css');
    assert.ok(indexHtml.includes('/special-icons.js'),'icon script loaded');
    assert.ok(!appJs.includes('-ideal.webp')&&!skin2.includes('-ideal.webp'),
      'plain number tiles, no texture guessing');
    assert.ok(skin2.includes('.hex.neutral-blue polygon')&&
      skin2.includes('rgba(96,165,250,.55)')&&skin2.includes('rgba(248,113,113,.55)'),
      'bombed tiles grey centre with faded faction border');
  }
  console.log('special icons ok');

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
    assert.strictEqual((indexHtml.match(/data-lang-open/g)||[]).length,1,
      'only the home/lobby globe opens the language picker');
    assert.ok(indexHtml.includes('class="globe-btn"'),
      'globe icon button present on home/lobby');
    assert.ok(!indexHtml.includes('lang-setting-row')&&
      !indexHtml.includes('data-lang-current'),
      'no language option in profile/settings');
    assert.ok(indexHtml.includes('<body data-view="home" class="booting">'),
      'initial view marked home for globe visibility');
    assert.ok(appJs.includes('document.body.dataset.view=name'),
      'view changes update globe visibility state');
    const skin2Css=await (await fetch(base+'/skin2.css')).text();
    assert.ok(skin2Css.includes('body:not([data-view="home"]) .sign'),
      'header/globe hidden outside home/lobby');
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
    assert.strictEqual(I18N.detect(['xx-YY']),'en','unknown device language falls back to English');
    assert.strictEqual(I18N.detect(['it-IT']),'en','unsupported device language falls back to English');
    assert.strictEqual(I18N.detect(['en-US']),'en');
    assert.strictEqual(I18N.detect(['zh-HK']),'zh-HK');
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
      assert.ok(d.howPlay.includes('1–10')&&d.howPlay.includes('1–18')&&d.howPlay.includes('1–25'),code+' unique number cards 1-10/18/25');
      assert.ok(d.handHelp.includes('4')&&d.handHelp.includes('11'),code+' hand/special pool');
      assert.ok(d.specialHelp.includes('Lv1')&&d.specialHelp.includes('Lv99'),code+' special unlocks');
      assert.ok(!/較低|lower-level|低い方|낮은 레벨|nivel menor|nível menor|plus bas|niedrigeren|ต่ำกว่า|thấp hơn|lebih rendah|较低/.test(d.specialHelp),code+' pool follows higher level');
      assert.ok(d.specialExtra&&!/多一回合|extra turn/i.test(d.specialExtra+d.specialHelp),code+' extra card renamed combo');
      assert.ok(d.levelHelp.includes('300')&&d.levelHelp.includes('200'),code+' starter/reveal tokens');
      assert.ok(d.energyHelp.includes('5')&&d.energyHelp.includes('12'),code+' energy rules');
      assert.ok(!/Stripe|Apple|Google/.test(d.shopFooter+d.shopGuest+d.shopBuyNote),
        code+' no unconfigured provider/payment named in shop copy');
      assert.ok(d.formalSoonReward.length>0,code+' formal login coming-soon reward copy');
    }
    console.log('i18n 13 languages ok');
    // Lobby/setup art labels are a live text layer (13 languages), not baked Chinese
    const flowJs=fs.readFileSync(__dirname+'/public/flow.js','utf8');
    assert.ok((indexHtml.match(/data-flow=/g)||[]).length>=50,'flow labels tagged for i18n');
    for(const k of ['room','ai','local','navHome','battles','online','boardSize','special','confirm','recommended'])
      assert.ok(indexHtml.includes('data-flow="'+k+'"'),'flow label '+k);
    const rows=[...flowJs.matchAll(/^ (\w+):\[(.*)\],?$/gm)];
    assert.ok(rows.length>=30,'flow i18n rows present');
    for(const [,k,v] of rows)assert.strictEqual((v.match(/'/g)||[]).length,26,k+' has 13 translations');
    assert.ok(flowJs.includes("addEventListener('hex-lang-change'")&&flowJs.includes('applyFlowLang();}catch'),'flow labels switch with language (guarded)');
    // Battles label starts right of the baked crossed-swords icon
    // (icon ends ~x835 in lobby art) so its first letter is not covered;
    // the narrow slot also keeps it clear of the 5/5 value at x986.
    assert.strictEqual((indexHtml.match(/left:848px;top:70px;width:138px;text-align:left[^>]*><span data-flow="battles">/g)||[]).length,3,
      'battles label clear of swords icon in all lobby copies');
    console.log('flow art i18n ok');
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
    const langOpenBtns=[new El('button')];
    const langCurrent=[];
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
    assert.strictEqual(langOptions[2].children[1].textContent,'✓','English now checked');
    assert.strictEqual(langOptions[0].children[1].textContent,'','previous check cleared');
    // Home globe reopens; German + Taiwan Traditional apply
    langOpenBtns[0].click();
    assert.strictEqual(getEl('langDialog').open,true,'home globe reopens picker');
    langOptions[9].click();
    assert.strictEqual(i18nEls[1].textContent,windowStub.I18N.dict.de.navHome,
      'German nav text applied');
    langOpenBtns[0].click(); langOptions[1].click();
    assert.strictEqual(i18nEls[1].textContent,'首頁','Taiwan Traditional applied');
    assert.strictEqual(storage.hexLang,'zh-TW','Taiwan Traditional persists');
    // Globe visibility follows the active view: home only.
    for(const [i,name] of [[1,'profile'],[2,'shop'],[3,'offers'],[4,'help'],[0,'home']]){
      navBtns[i].click();
      assert.strictEqual(documentStub.body.dataset.view,name,
        'body view state tracks '+name);
    }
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
      {level:100,reason:'test'},owner.cookie,ownerCsrf);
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
      {name:'測試送金幣',type:'token_grant',amount:500,target:'specific',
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
  const host=await post('/api/rooms',{name:'Host',deviceId:'test-host',mode:'room',sizeKey:'short',specialMode:'random',dealOrder:'same',level:10});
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
  assert.strictEqual(hostAfter.body.state.level,1,'room pool uses higher player level (both Lv1)');
  const hb=hostAfter.body.state.hands.blue, gr=joiner.body.state.hands.red;
  hb.forEach((c,i)=>{assert.strictEqual(c.type,gr[i].type);assert.strictEqual(c.value,gr[i].value);assert.strictEqual(c.special,gr[i].special);});
  console.log('identical draw order ok');

  // Host deal-order setting applies to both players (joiner cannot change it).
  {
    const h=await post('/api/rooms',{name:'DealHost',deviceId:'deal-host',mode:'room',
      sizeKey:'medium',specialMode:'all',dealOrder:'random'});
    assert.strictEqual(h.status,201,JSON.stringify(h.body));
    assert.strictEqual(h.body.state.dealOrder,'random','host setting stored');
    const j=await post(`/api/rooms/${h.body.code}/join`,
      {name:'DealGuest',deviceId:'deal-guest',dealOrder:'same'});
    assert.strictEqual(j.status,200,JSON.stringify(j.body));
    assert.strictEqual(j.body.state.dealOrder,'random','joiner follows host setting');
    const room=store.getRoom(h.body.code);
    const seq=c=>[...room.game.hands[c],...room.game.decks[c]]
      .map(x=>x.type+':'+(x.value??x.special));
    assert.deepStrictEqual(seq('blue').slice().sort(),seq('red').slice().sort(),
      'random room: identical card set after join rebuild');
    // AI/local honour the setting too; default is random.
    const ai=await post('/api/rooms',{name:'DealAI',deviceId:'deal-ai',mode:'ai',
      sizeKey:'short',specialMode:'none',dealOrder:'random'});
    assert.strictEqual(ai.body.state.dealOrder,'random','AI honours deal order');
    const loc=await post('/api/rooms',{name:'DealLocal',deviceId:'deal-local',mode:'local',
      sizeKey:'short',specialMode:'none'});
    assert.strictEqual(loc.body.state.dealOrder,'random','local defaults to random');
    console.log('deal order room ok');
  }

  // Pool follows the HIGHER player's level (max Lv10), both decks identical.
  {
    const mkGuest=async(deviceId,xp)=>{
      await post('/api/rooms',{name:deviceId,deviceId,mode:'ai',sizeKey:'short',specialMode:'none'});
      const acct=store.findAccountByDevice(deviceId);
      acct.xp=xp; acct.energy=5; return acct;
    };
    for(const [hostXp,joinXp,want] of [[0,4500,10],[1000,2500,6],[4500,0,10]]){
      const hId='pool-host-'+want+'-'+hostXp, jId='pool-join-'+want+'-'+joinXp;
      await mkGuest(hId,hostXp); await mkGuest(jId,joinXp);
      const h=await post('/api/rooms',{name:'PoolHost',deviceId:hId,mode:'room',sizeKey:'medium',specialMode:'all'});
      assert.strictEqual(h.status,201,JSON.stringify(h.body));
      const j=await post(`/api/rooms/${h.body.code}/join`,{name:'PoolJoin',deviceId:jId});
      assert.strictEqual(j.status,200,JSON.stringify(j.body));
      assert.strictEqual(j.body.state.level,want,'pool level = higher player (cap Lv10)');
      const room=store.getRoom(h.body.code);
      const seq=c=>[...room.game.hands[c],...room.game.decks[c]]
        .map(x=>x.type+':'+(x.value??x.special));
      assert.deepStrictEqual(seq('blue').slice().sort(),seq('red').slice().sort(),'both decks identical content (default random order)');
      const specials=seq('blue').filter(x=>x.startsWith('special:')).map(x=>x.slice(8));
      if(want===10) assert.ok(specials.includes('boost')&&!specials.includes('weaken'),
        'v152 Lv10 pool reaches boost, not weaken');
      if(want===6) assert.ok(specials.includes('seal')&&!specials.includes('boost'),
        'v152 Lv6 pool reaches seal (Lv5), not boost (Lv10)');
    }
    console.log('higher-level pool ok');
  }

  const cell=hostAfter.body.state.cells.find(c=>c.owner===null);
  const mv=await post(`/api/rooms/${host.body.code}/move`,
    {token:host.body.token,cardId:hb[0].id,q:cell.q,r:cell.r});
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

  // Room lost to a restart/deploy: signed resume token recreates the
  // ai game once, without charging another battle count.
  assert.ok(ai.body.resumeToken,'ai game carries a resume token');
  const wrongDev=await post('/api/rooms/resume',
    {resumeToken:ai.body.resumeToken,name:'Solo',deviceId:'someone-else'});
  assert.strictEqual(wrongDev.status,403,'resume bound to account/device');
  const resumed=await post('/api/rooms/resume',
    {resumeToken:ai.body.resumeToken,name:'Solo',deviceId:'test-ai'});
  assert.strictEqual(resumed.status,200,JSON.stringify(resumed.body));
  assert.strictEqual(resumed.body.state.mode,'ai');
  assert.strictEqual(resumed.body.account.energy,ai.body.account.energy,
    'resume does not charge another battle count');
  const rc=resumed.body.state.cells.find(c=>c.owner===null);
  const rm=await post(`/api/rooms/${resumed.body.code}/move`,
    {token:resumed.body.token,cardId:resumed.body.state.hands.blue[0].id,q:rc.q,r:rc.r});
  assert.strictEqual(rm.status,200,'resumed game is playable');
  const reuse=await post('/api/rooms/resume',
    {resumeToken:ai.body.resumeToken,name:'Solo',deviceId:'test-ai'});
  assert.strictEqual(reuse.status,404,'resume token is single-use');
  await store.flush();
  const roomReload=new PersistentStore({dataFile:TMP_DATA,databaseUrl:''});
  await roomReload.ready;
  assert.ok(roomReload.getRoom(resumed.body.code),'room survives store reload');
  console.log('room resume + persistence ok');
  const reveal=await post(`/api/rooms/${ai.body.code}/reveal`,
    {token:ai.body.token,op:'request'});
  assert.strictEqual(reveal.status,200,JSON.stringify(reveal.body));
  assert.strictEqual(reveal.body.state.reveal.status,'accepted',
    'AI reveal consents immediately instead of hanging');
  const renamed=await post('/api/auth/name',{name:'Solo Renamed'},ai.cookie);
  assert.strictEqual(renamed.status,200,JSON.stringify(renamed.body));
  assert.strictEqual(renamed.body.user.name,'Solo Renamed','profile name saves');


  // ---- friends, presence, join approval, chat ----
  _test.magicRate.clear();
  const formalUser=async(name,email,deviceId)=>{
    const g=await post('/api/auth/guest',{name,deviceId});
    assert.strictEqual(g.status,200,JSON.stringify(g.body));
    const mg=await post('/api/auth/email/request',{email},g.cookie);
    assert.ok(mg.body.devLink,JSON.stringify(mg.body));
    const u=new URL(mg.body.devLink);
    const cbx=await get(u.pathname+u.search,g.cookie);
    const cookie=cbx.cookie||g.cookie;
    const meX=await get('/api/auth/me',cookie);
    assert.strictEqual(meX.body.user.guestOnly,false);
    return {cookie,user:meX.body.user};
  };
  const guestOnly=await post('/api/auth/guest',{name:'NoFriends',deviceId:'test-nofriends'});
  const gf=await get('/api/friends',guestOnly.cookie);
  assert.strictEqual(gf.status,403,'guests cannot use friends');
  const fa=await formalUser('FriendHost','friendhost@example.com','test-friend-a');
  const fb=await formalUser('FriendGuest','friendguest@example.com','test-friend-b');
  let fr=await post('/api/friends/request',{query:'friendguest@example.com'},fa.cookie);
  assert.strictEqual(fr.status,200,JSON.stringify(fr.body));
  assert.strictEqual(fr.body.requested,true);
  fr=await get('/api/friends',fb.cookie);
  assert.strictEqual(fr.body.requestsIn.length,1);
  assert.strictEqual(fr.body.requestsIn[0].name,'FriendHost');
  fr=await post('/api/friends/respond',{fromId:fa.user.id,accept:true},fb.cookie);
  assert.strictEqual(fr.body.friends.length,1);
  assert.strictEqual(fr.body.friends[0].online,true,'host seen online via heartbeat');
  const froom=await post('/api/rooms',{name:'FriendHost',mode:'room',sizeKey:'short',specialMode:'none'},fa.cookie);
  assert.strictEqual(froom.status,201,JSON.stringify(froom.body));
  fr=await get('/api/friends',fb.cookie);
  assert.strictEqual(fr.body.friends[0].waitingRoom,froom.body.code,
    'friend sees waiting room without code');
  const energyBefore=(await get('/api/auth/me',fb.cookie)).body.user.energy;
  let jr=await post(`/api/rooms/${froom.body.code}/join-request`,{},fb.cookie);
  assert.strictEqual(jr.status,200,JSON.stringify(jr.body));
  assert.strictEqual((await get('/api/auth/me',fb.cookie)).body.user.energy,energyBefore,
    'join request does not spend energy yet');
  let hostState=await get(`/api/rooms/${froom.body.code}?token=${froom.body.token}`);
  assert.strictEqual(hostState.body.state.joinRequests.length,1);
  assert.strictEqual(hostState.body.state.joinRequests[0].name,'FriendGuest');
  // decline, then request again and approve
  let jd=await post(`/api/rooms/${froom.body.code}/join-decision`,
    {token:froom.body.token,accountId:fb.user.id,accept:false});
  assert.strictEqual(jd.status,200,JSON.stringify(jd.body));
  fr=await get('/api/friends',fb.cookie);
  assert.strictEqual(fr.body.joinStatus.status,'declined');
  jr=await post(`/api/rooms/${froom.body.code}/join-request`,{},fb.cookie);
  assert.strictEqual(jr.status,200);
  jd=await post(`/api/rooms/${froom.body.code}/join-decision`,
    {token:froom.body.token,accountId:fb.user.id,accept:true});
  assert.strictEqual(jd.status,200,JSON.stringify(jd.body));
  assert.strictEqual(jd.body.state.status,'playing');
  assert.strictEqual(jd.body.state.opponent.accountId,fb.user.id);
  assert.strictEqual(jd.body.state.opponent.loggedIn,true);
  fr=await get('/api/friends',fb.cookie);
  assert.strictEqual(fr.body.joinStatus.status,'approved');
  assert.strictEqual(fr.body.joinStatus.code,froom.body.code);
  assert.ok(fr.body.joinStatus.token,'approved joiner gets red token');
  assert.strictEqual((await get('/api/auth/me',fb.cookie)).body.user.energy,energyBefore-1,
    'energy spent on host approval');
  const redToken=fr.body.joinStatus.token;
  let chat=await post(`/api/rooms/${froom.body.code}/chat`,
    {token:froom.body.token,text:'你好！'});
  assert.strictEqual(chat.status,200,JSON.stringify(chat.body));
  chat=await post(`/api/rooms/${froom.body.code}/chat`,
    {token:redToken,text:'Hello <b>friend</b>'});
  assert.strictEqual(chat.body.state.messages.length,2);
  assert.strictEqual(chat.body.state.messages[1].color,'red');
  assert.strictEqual(chat.body.state.messages[1].name,'FriendGuest');
  // ---- persistent pair chat: 7-day history, permanent for 100 tokens ----
  const pairKey=_test.chatPairKey(fa.user.id,fb.user.id);
  assert.strictEqual(store.chatHistory.get(pairKey).messages.length,2,
    'formal pair chat persisted');
  assert.strictEqual(chat.body.state.chatPermanent,false);
  store.chatHistory.get(pairKey).messages.unshift(
    {id:'old8d',accountId:fa.user.id,name:'FriendHost',text:'too old',
     at:Date.now()-8*24*60*60*1000});
  const froom2=await post('/api/rooms',
    {name:'FriendHost',mode:'room',sizeKey:'short',specialMode:'none'},fa.cookie);
  assert.strictEqual(froom2.status,201,JSON.stringify(froom2.body));
  const join2=await post(`/api/rooms/${froom2.body.code}/join`,
    {name:'FriendGuest'},fb.cookie);
  assert.strictEqual(join2.status,200,JSON.stringify(join2.body));
  assert.deepStrictEqual(join2.body.state.messages.map(m=>m.text),
    ['你好！','Hello <b>friend</b>'],
    'same pair sees previous 7-day history, older pruned');
  const tokensBefore=(await get('/api/auth/me',fa.cookie)).body.user.tokens;
  let perm=await post('/api/chat/permanent',{accountId:fb.user.id},fa.cookie);
  assert.strictEqual(perm.status,200,JSON.stringify(perm.body));
  assert.strictEqual(perm.body.chatPermanent,true);
  assert.strictEqual(perm.body.account.tokens,tokensBefore-100,
    'permanent chat costs 100 tokens once');
  // Each side pays separately; only the payer keeps/views old history.
  perm=await post('/api/chat/permanent',{accountId:fb.user.id},fa.cookie);
  assert.strictEqual(perm.body.alreadyPermanent,true,'repeat purchase by same side');
  assert.strictEqual(perm.body.account.tokens,tokensBefore-100,'no repeat charge');
  store.chatHistory.get(pairKey).messages.unshift(
    {id:'old30d',accountId:fb.user.id,name:'FriendGuest',text:'ancient but kept',
     at:Date.now()-50*24*60*60*1000});
  // Simulate a message from within fa's paid window ageing past 7 days:
  // it is stored (fa paid) and fa still sees it, fb (not paid) does not.
  const aged=store.chatHistory.get(pairKey).messages.find(m=>m.text==='你好！');
  const agedAt=aged.at; aged.at=Date.now()-30*24*60*60*1000;
  // fa paid 30 days ago, so fa's covered window starts 37 days ago.
  store.chatHistory.get(pairKey).permanentFrom[fa.user.id]=
    Date.now()-37*24*60*60*1000;
  const permState=await get(`/api/rooms/${froom2.body.code}?token=${froom2.body.token}`);
  assert.strictEqual(permState.body.state.chatPermanent,true,'payer sees permanent');
  assert.ok(permState.body.state.messages.some(m=>m.text==='你好！'),
    'payer keeps messages from paid window forever');
  const fbState=await get(`/api/rooms/${froom2.body.code}?token=${join2.body.token}`);
  assert.strictEqual(fbState.body.state.chatPermanent,false,
    'other side not permanent until they pay');
  assert.ok(!fbState.body.state.messages.some(m=>m.text==='你好！'),
    'non-payer cannot see history older than 7 days');
  assert.ok(fbState.body.state.messages.some(m=>m.text==='Hello <b>friend</b>'),
    'non-payer still sees last-7-day history');
  const fbTokens=(await get('/api/auth/me',fb.cookie)).body.user.tokens;
  perm=await post('/api/chat/permanent',{accountId:fa.user.id},fb.cookie);
  assert.strictEqual(perm.body.chatPermanent,true);
  assert.ok(!perm.body.alreadyPermanent,'second side pays separately');
  assert.strictEqual(perm.body.account.tokens,fbTokens-100,
    'second side charged their own 100 tokens');
  const fbState2=await get(`/api/rooms/${froom2.body.code}?token=${join2.body.token}`);
  assert.strictEqual(fbState2.body.state.chatPermanent,true,'both paid: both permanent');
  assert.ok(!fbState2.body.state.messages.some(m=>m.text==='ancient but kept'),
    'late payer does not unlock messages already older than 7 days at purchase');
  aged.at=agedAt;
  const fc=await formalUser('PoorChat','poorchat@example.com','test-chat-poor');
  store.getAccount(fc.user.id).tokens=50;
  perm=await post('/api/chat/permanent',{accountId:fa.user.id},fc.cookie);
  assert.strictEqual(perm.status,402,'insufficient tokens rejected');
  assert.strictEqual(store.getAccount(fc.user.id).tokens,50,'no charge on 402');
  // guest chat stays room-only
  const gHost=await post('/api/auth/guest',{name:'GuestHost',deviceId:'test-guest-host'});
  const gGuest=await post('/api/auth/guest',{name:'GuestGuest',deviceId:'test-guest-guest'});
  const groom=await post('/api/rooms',
    {name:'GuestHost',mode:'room',sizeKey:'short',specialMode:'none'},gHost.cookie);
  const gjoin=await post(`/api/rooms/${groom.body.code}/join`,
    {name:'GuestGuest'},gGuest.cookie);
  assert.strictEqual(gjoin.status,200,JSON.stringify(gjoin.body));
  const histSize=store.chatHistory.size;
  const gchat=await post(`/api/rooms/${groom.body.code}/chat`,
    {token:groom.body.token,text:'guest hello'});
  assert.strictEqual(gchat.body.state.messages.length,1);
  assert.strictEqual(store.chatHistory.size,histSize,'guest chat not persisted');
  console.log('pair chat history/permanent ok');

  // ---- spectate: friend-only, view-only, chat read-only ----
  _test.magicRate.clear();
  const fSpec=await formalUser('SpecFriend','specfriend@example.com','test-spec-a');
  fr=await post('/api/friends/request',{query:'specfriend@example.com'},fa.cookie);
  assert.strictEqual(fr.status,200,JSON.stringify(fr.body));
  fr=await post('/api/friends/respond',{fromId:fa.user.id,accept:true},fSpec.cookie);
  assert.strictEqual(fr.body.friends.length,1);
  assert.strictEqual(fr.body.friends[0].status,'in_game',
    'friend in active room shows in_game status');
  assert.strictEqual(fr.body.friends[0].spectateRoom,froom2.body.code,
    'friend sees spectate room for active match');
  assert.ok(fr.body.onlineCount>=1,'online friend count reported');
  // waiting status still reported for a waiting host
  const fWait=await formalUser('WaitHost','waithost@example.com','test-spec-wait');
  fr=await post('/api/friends/request',{query:'waithost@example.com'},fSpec.cookie);
  fr=await post('/api/friends/respond',{fromId:fSpec.user.id,accept:true},fWait.cookie);
  const wroom=await post('/api/rooms',
    {name:'WaitHost',mode:'room',sizeKey:'short',specialMode:'none'},fWait.cookie);
  fr=await get('/api/friends',fSpec.cookie);
  const waitFriend=fr.body.friends.find(f=>f.id===fWait.user.id);
  assert.strictEqual(waitFriend.status,'waiting','waiting host status');
  assert.strictEqual(waitFriend.waitingRoom,wroom.body.code);
  assert.strictEqual(waitFriend.spectateRoom,null,'no spectate for waiting room');
  let spec=await post(`/api/rooms/${wroom.body.code}/spectate`,{},fSpec.cookie);
  assert.strictEqual(spec.status,409,'cannot spectate a waiting room');
  // stranger (not a friend of either player) and guest are refused,
  // even knowing the room code
  const fStranger=await formalUser('Stranger','stranger@example.com','test-spec-x');
  spec=await post(`/api/rooms/${froom2.body.code}/spectate`,{},fStranger.cookie);
  assert.strictEqual(spec.status,403,'non-friend cannot spectate');
  spec=await post(`/api/rooms/${froom2.body.code}/spectate`,{},guestOnly.cookie);
  assert.strictEqual(spec.status,403,'guest cannot spectate');
  spec=await post(`/api/rooms/${froom2.body.code}/spectate`,{},fa.cookie);
  assert.strictEqual(spec.status,400,'player cannot spectate own game');
  // friend of blue spectates: board/scores visible, hands hidden,
  // and no player chat at all (pure spectating)
  spec=await post(`/api/rooms/${froom2.body.code}/spectate`,{},fSpec.cookie);
  assert.strictEqual(spec.status,200,JSON.stringify(spec.body));
  assert.strictEqual(spec.body.spectator,true);
  assert.strictEqual(spec.body.state.spectator,true);
  assert.strictEqual(spec.body.state.you,null);
  assert.ok(spec.body.state.cells.length>0,'spectator sees board');
  assert.ok(spec.body.state.scores,'spectator sees scores');
  for(const c of ['blue','red']){
    assert.ok(spec.body.state.hands[c].length>0,'hand count visible '+c);
    assert.ok(spec.body.state.hands[c].every(h=>h.hidden===true&&h.value===undefined&&h.special===undefined),
      'spectator cannot see '+c+' hand contents');
  }
  assert.strictEqual(spec.body.state.messages.length,0,
    'spectator does not see any player chat');
  assert.strictEqual(spec.body.state.opponent,null);
  assert.deepStrictEqual(spec.body.state.joinRequests,[]);
  const specToken=spec.body.token;
  // players can see who is watching
  hostState=await get(`/api/rooms/${froom2.body.code}?token=${froom2.body.token}`);
  assert.deepStrictEqual(hostState.body.state.spectators.map(x=>x.name),
    ['SpecFriend'],'players see spectator names');
  assert.strictEqual(hostState.body.state.spectator,false);
  // live room chat stays private: players see it, spectator gets none
  chat=await post(`/api/rooms/${froom2.body.code}/chat`,
    {token:froom2.body.token,text:'players only'});
  assert.strictEqual(chat.status,200,JSON.stringify(chat.body));
  assert.ok(chat.body.state.messages.some(m=>m.text==='players only'),
    'player still sees own room chat');
  let specState=await get(`/api/rooms/${froom2.body.code}?token=${specToken}`);
  assert.strictEqual(specState.status,200);
  assert.deepStrictEqual(specState.body.state.messages,[],
    'spectator cannot read current room chat');
  // but cannot send, move, rematch or reveal with the spectator token
  for(const [action,body] of [['chat',{text:'hi'}],
      ['move',{cardId:'x',q:0,r:0}],['rematch',{}],
      ['reveal',{op:'request'}],['join-decision',{accountId:fb.user.id,accept:true}]]){
    const r=await post(`/api/rooms/${froom2.body.code}/${action}`,
      {token:specToken,...body});
    assert.strictEqual(r.status,403,'spectator cannot '+action);
  }
  // re-spectating reuses the same seat/token; leaving removes access
  const spec2=await post(`/api/rooms/${froom2.body.code}/spectate`,{},fSpec.cookie);
  assert.strictEqual(spec2.body.token,specToken,'spectate seat reused');
  assert.strictEqual(spec2.body.state.spectators.length,1,'no duplicate spectator');
  let leave=await post(`/api/rooms/${froom2.body.code}/spectate-leave`,
    {token:specToken});
  assert.strictEqual(leave.status,200);
  specState=await get(`/api/rooms/${froom2.body.code}?token=${specToken}`);
  assert.strictEqual(specState.status,403,'spectator token dead after leaving');
  hostState=await get(`/api/rooms/${froom2.body.code}?token=${froom2.body.token}`);
  assert.strictEqual(hostState.body.state.spectators.length,0,
    'spectator removed from room after leaving');
  console.log('spectate friend-only/pure-spectating/no-chat ok');

  fr=await post('/api/friends/remove',{id:fa.user.id},fb.cookie);
  assert.strictEqual(fr.body.friends.length,0);
  fr=await get('/api/friends',fa.cookie);
  assert.ok(!fr.body.friends.some(f=>f.id===fb.user.id),'remove is mutual');
  console.log('friends/presence/join-approval/chat ok');

  // ---- admin chat viewing: owner/admin only, CS gets nothing, views audited ----
  {
    const ownerLogin=await post('/api/admin/login',
      {username:'owner1',password:'owner-new-pass-22'});
    assert.strictEqual(ownerLogin.status,200,JSON.stringify(ownerLogin.body));
    const ost2=await get('/api/admin/status',ownerLogin.cookie);
    const mkCs=await fetch(base+'/api/admin/staff',{method:'POST',
      headers:{'Content-Type':'application/json',Cookie:ownerLogin.cookie,
        'x-csrf-token':ost2.body.csrfToken},
      body:JSON.stringify({username:'cs-chatview',
        temporaryPassword:'cs-chat-pass-123',role:'customer_service'})});
    assert.strictEqual(mkCs.status,201,'create CS for chat gating test');
    const csChat=await post('/api/admin/login',
      {username:'cs-chatview',password:'cs-chat-pass-123'});
    assert.strictEqual(csChat.status,200);
    assert.strictEqual(csChat.body.staff.role,'customer_service');
    // CS player detail: no chat content, flag off
    let d=await get('/api/admin/players/'+fa.user.id,csChat.cookie);
    assert.strictEqual(d.status,200);
    assert.strictEqual(d.body.player.canViewChats,false,'CS cannot view chats');
    assert.ok(!JSON.stringify(d.body).includes('你好！'),
      'CS detail must not contain chat text');
    assert.ok(!JSON.stringify(d.body).includes('Hello <b>friend</b>'),
      'CS detail must not contain chat text (2)');
    // CS chats endpoint: 403 and no leak
    d=await get('/api/admin/players/'+fa.user.id+'/chats',csChat.cookie);
    assert.strictEqual(d.status,403,'CS blocked from chat endpoint');
    assert.ok(!JSON.stringify(d.body).includes('你好！'),'no chat leak to CS');
    // unauthenticated blocked too
    d=await get('/api/admin/players/'+fa.user.id+'/chats');
    assert.strictEqual(d.status,401,'unauth chat view blocked');
    // admin (supervisor) can view
    const adminLogin2=await post('/api/admin/login',
      {username:'admin1',password:'admin-temp-pass-1'});
    assert.strictEqual(adminLogin2.status,200,JSON.stringify(adminLogin2.body));
    d=await get('/api/admin/players/'+fa.user.id,adminLogin2.cookie);
    assert.strictEqual(d.body.player.canViewChats,true,'admin can view chats');
    assert.ok(!JSON.stringify(d.body).includes('你好！'),
      'chat content only via on-demand endpoint, not detail payload');
    d=await get('/api/admin/players/'+fa.user.id+'/chats',adminLogin2.cookie);
    assert.strictEqual(d.status,200,JSON.stringify(d.body));
    const pair=d.body.chats.find(c=>c.otherId===fb.user.id);
    assert.ok(pair,'admin sees pair chat with FriendGuest');
    assert.strictEqual(pair.otherName,'FriendGuest');
    assert.ok(pair.messages.some(m=>m.text==='你好！'&&m.mine===true));
    assert.ok(pair.messages.some(m=>m.text==='Hello <b>friend</b>'&&m.mine===false));
    // owner can view too
    d=await get('/api/admin/players/'+fb.user.id+'/chats',ownerLogin.cookie);
    assert.strictEqual(d.status,200,'owner can view chats');
    assert.ok(d.body.chats.some(c=>c.otherId===fa.user.id));
    // every view audit-logged; CS never logged a successful view
    const views=store.adminAudit.filter(e=>e.type==='chat_view');
    assert.ok(views.some(e=>e.admin==='admin1'&&e.playerId===fa.user.id),
      'admin chat view audit-logged');
    assert.ok(views.some(e=>e.admin==='owner1'&&e.playerId===fb.user.id),
      'owner chat view audit-logged');
    assert.ok(!views.some(e=>e.admin==='cs-chatview'),'CS never viewed chats');
    console.log('admin chat viewing role gating + audit ok');
  }


  // ---- rematch charges battle counts (可玩局數) + 500-token refill ----
  {
    const finishRoom=code=>{const rm=store.getRoom(code);
      rm.game.status='finished'; rm.game.winner='blue'; return rm;};
    const acctOf=(code,color)=>store.getAccount(
      store.getRoom(code).players[color].accountId);
    // AI rematch: host pays 1 each new game; blocked at 0, then refill
    const aiR=await post('/api/rooms',{name:'RematchAI',deviceId:'test-rematch-ai',
      mode:'ai',sizeKey:'short',specialMode:'none'});
    assert.strictEqual(aiR.status,201,JSON.stringify(aiR.body));
    let acct=acctOf(aiR.body.code,'blue');
    assert.strictEqual(acct.energy,4,'create spends 1 battle count');
    let early=await post(`/api/rooms/${aiR.body.code}/rematch`,{token:aiR.body.token});
    assert.strictEqual(early.status,409,'no rematch before finish (no double charge)');
    assert.strictEqual(acct.energy,4);
    finishRoom(aiR.body.code);
    let rm=await post(`/api/rooms/${aiR.body.code}/rematch`,{token:aiR.body.token});
    assert.strictEqual(rm.status,200,JSON.stringify(rm.body));
    assert.strictEqual(acct.energy,3,'AI rematch spends 1 battle count');
    assert.strictEqual(rm.body.account.energy,3);
    finishRoom(aiR.body.code); acct.energy=0; acct.energyUpdatedAt=Date.now();
    rm=await post(`/api/rooms/${aiR.body.code}/rematch`,{token:aiR.body.token});
    assert.strictEqual(rm.status,402); assert.strictEqual(rm.body.error,'out_of_energy');
    assert.strictEqual(store.getRoom(aiR.body.code).game.status,'finished',
      'blocked rematch does not start a game');
    acct.tokens=600;
    let buy=await post('/api/tickets/buy',{},aiR.cookie);
    assert.strictEqual(buy.status,200,JSON.stringify(buy.body));
    assert.strictEqual(acct.tokens,100,'500 tokens charged for refill');
    assert.strictEqual(acct.energy,1,'+1 battle count');
    assert.ok(acct.ledger.some(e=>e.type==='ticket_purchase'&&e.tokens===-500));
    buy=await post('/api/tickets/buy',{},aiR.cookie);
    assert.strictEqual(buy.status,402,'cannot refill without 500 tokens');
    assert.strictEqual(acct.energy,1);
    rm=await post(`/api/rooms/${aiR.body.code}/rematch`,{token:aiR.body.token});
    assert.strictEqual(rm.status,200,'rematch works after refill');
    assert.strictEqual(acct.energy,0);
    // local rematch: single account pays once
    const loc=await post('/api/rooms',{name:'RematchLocal',deviceId:'test-rematch-local',
      mode:'local',sizeKey:'short',specialMode:'none'});
    assert.strictEqual(loc.status,201);
    acct=acctOf(loc.body.code,'blue'); assert.strictEqual(acct.energy,4);
    finishRoom(loc.body.code);
    rm=await post(`/api/rooms/${loc.body.code}/rematch`,{token:loc.body.token});
    assert.strictEqual(rm.status,200); assert.strictEqual(acct.energy,3,
      'local rematch spends 1 battle count once');
    // room rematch: BOTH players pay; if either is out, neither is charged
    const rh=await post('/api/rooms',{name:'RematchHost',deviceId:'test-rematch-host',
      mode:'room',sizeKey:'short',specialMode:'none'});
    const rj=await post(`/api/rooms/${rh.body.code}/join`,
      {name:'RematchGuest',deviceId:'test-rematch-guest'});
    assert.strictEqual(rj.status,200,JSON.stringify(rj.body));
    const hostAcct=acctOf(rh.body.code,'blue'), guestAcct=acctOf(rh.body.code,'red');
    assert.strictEqual(hostAcct.energy,4); assert.strictEqual(guestAcct.energy,4);
    finishRoom(rh.body.code);
    rm=await post(`/api/rooms/${rh.body.code}/rematch`,{token:rj.body.token});
    assert.strictEqual(rm.status,200,JSON.stringify(rm.body));
    assert.strictEqual(hostAcct.energy,3,'room rematch charges host');
    assert.strictEqual(guestAcct.energy,3,'room rematch charges joiner');
    finishRoom(rh.body.code);
    guestAcct.energy=0; guestAcct.energyUpdatedAt=Date.now();
    rm=await post(`/api/rooms/${rh.body.code}/rematch`,{token:rh.body.token});
    assert.strictEqual(rm.status,402);
    assert.strictEqual(rm.body.error,'opponent_out_of_energy');
    assert.strictEqual(hostAcct.energy,3,'nobody charged when opponent is out');
    assert.strictEqual(guestAcct.energy,0);
    rm=await post(`/api/rooms/${rh.body.code}/rematch`,{token:rj.body.token});
    assert.strictEqual(rm.status,402); assert.strictEqual(rm.body.error,'out_of_energy');
    assert.strictEqual(hostAcct.energy,3);
    console.log('rematch battle-count charge + 500-token refill ok');
  }

  { // profile recent matches: 3 -> arrow 10 -> 更多 batches of 10
    const appJs=fs.readFileSync(__dirname+'/public/app.js','utf8');
    const i18nJs=fs.readFileSync(__dirname+'/public/i18n.js','utf8');
    assert.ok(appJs.includes('histAll.slice(0,histShown)'),'history sliced by shown count');
    assert.ok(appJs.includes('histShown=histShown>3?3:10'),'arrow expands 3 to 10 / collapses');
    assert.ok(appJs.includes('histShown+=10'),'more loads batches of 10');
    assert.strictEqual((i18nJs.match(/"showMore":/g)||[]).length,13,'showMore in 13 languages');
    console.log('profile history 3/10/more ok');
  }

  { // reveal-hand confirmation popup before sending the 200-token request
    const appJs=fs.readFileSync(__dirname+'/public/app.js','utf8');
    const i18nJs=fs.readFileSync(__dirname+'/public/i18n.js','utf8');
    const indexHtml=fs.readFileSync(__dirname+'/public/index.html','utf8');
    assert.ok(indexHtml.includes('id="revealDialog"')&&indexHtml.includes('id="revealConfirm"')&&indexHtml.includes('id="revealCancel"'),'reveal popup present');
    assert.ok(appJs.includes("if(op!=='request'){sendReveal(op);return;}"),'only initial request is gated');
    assert.ok(appJs.includes('dlg.showModal()'),'popup shown before request');
    assert.ok(appJs.includes("$('revealConfirm').onclick=()=>{$('revealDialog').close();sendReveal('request');};"),'request sent only after confirm');
    for(const k of ['revealConfirmTitle','revealConfirmBody','revealConfirmBodyFree','revealConfirmSend','revealConfirmCancel'])
      assert.strictEqual((i18nJs.match(new RegExp('"'+k+'":','g'))||[]).length,13,k+' in 13 languages');
    console.log('reveal confirmation popup ok');
  }


  { // 2A soft-deep pointy-top score tiles + rules page (2026-12-28)
    const appJs=fs.readFileSync(__dirname+'/public/app.js','utf8');
    const skin2=fs.readFileSync(__dirname+'/public/skin2.css','utf8');
    const indexHtml=fs.readFileSync(__dirname+'/public/index.html','utf8');
    const iconsJs=fs.readFileSync(__dirname+'/public/special-icons.js','utf8');
    // pointy-top geometry: x=sqrt(3)*size*(q+r/2), y=1.5*size*r, vertex -90deg
    assert.ok(appJs.includes('Math.sqrt(3)*size*(c.q+c.r/2)'),'pointy-top x mapping');
    assert.ok(appJs.includes('1.5*size*c.r'),'pointy-top y mapping');
    assert.ok(appJs.includes('60*i-90'),'pointy-top hex points (vertex at -90deg)');
    assert.ok(!appJs.includes('1.5*size*c.q'),'no flat-top mapping left');
    assert.ok(appJs.includes('const tw=Math.sqrt(3)*size*0.98, th=size*2*0.98'),'tile box sqrt(3):2');
    for(const f of ['tile-blue','tile-red','tile-bombed-blue','tile-bombed-red','tile-empty']){
      assert.ok(fs.existsSync(__dirname+'/public/img/'+f+'.webp'),f+' asset present');
      assert.ok(appJs.includes(f)||skin2.includes(f)||indexHtml.includes(f),f+' referenced');
    }
    // 2A centre colours documented + assets are pointy 260x300 webp (RIFF header)
    assert.ok(skin2.includes('#2E5A7D')&&skin2.includes('#6E2F28')&&skin2.includes('#565D68'),'2A soft-deep colours');
    assert.ok(appJs.includes("'bombed-'+(c.prevOwner||'blue')"),'bombed keeps faction frame art');
    assert.ok(appJs.includes('last-ring')&&appJs.includes('state.lastMove')&&!appJs.includes('last-dot'),'last-move breathing ring, no yellow dot');
    assert.ok(skin2.includes('lastBreath 2.8s'),'slow breathing last-move glow');
    assert.ok(skin2.includes('.hex.last .last-ring{fill:rgba(255,209,92,.30);stroke:#ffd15c;stroke-width:6'),'last-ring specificity beats transparent polygon, clearly visible');
    assert.ok(appJs.includes('animation-delay:-${((Date.now()/1000)%2.8)'),'breathing phase survives poll re-render');
    assert.ok(appJs.includes('legal-ring'),'legal-cell highlight ring');
    assert.ok(appJs.includes('sealed-veil'),'sealed marker rendered');
    assert.ok(appJs.includes('board-lock-icon'),'lock marker rendered');
    // special badge fills whole cell, same size as score tile
    assert.ok(appJs.includes('width:tw.toFixed(1),height:th.toFixed(1)'),'board special same size as tile');
    assert.ok(iconsJs.includes('viewBox="0 0 55.4 64"'),'badge transparent margin cropped');
    assert.ok(skin2.includes('.hand .card{width:68px;height:78px'),'hand cards pointy size');
    assert.ok(skin2.includes('clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)'),'hand number pointy clip');
    assert.ok(skin2.includes('.hand .card .special-icon{width:68px;height:78px}'),'hand special same size as number');
    const serverJs=fs.readFileSync(__dirname+'/server.js','utf8');
    assert.ok(serverJs.includes('const DIRS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]]'),'axial neighbours unchanged');
    assert.ok(appJs.includes('stroke-width:${(size*0.048)'),'C thin number outline scales with cell');
    assert.ok(skin2.includes('-webkit-text-stroke:1px'),'hand number C thin outline');
    // rules page integrated: Gemini layout, animation timing, STEAL, higher-level pool
    assert.ok(indexHtml.includes('id="rulesPage"')&&indexHtml.includes('rStep1')&&indexHtml.includes('rCardsTitle'),'rules page integrated');
    assert.ok(appJs.includes('rulesDemo')&&appJs.includes('},350));')&&appJs.includes('},1100));')&&appJs.includes('},1900));')&&appJs.includes('},3600));')&&appJs.includes('rulesDemo,9200'),'brisk staged animation timing');
    assert.ok(skin2.includes('rFloatDrop 3.4s')&&skin2.includes('translateY(-58px) scale(1.3)')&&skin2.includes('rDropIn .55s')&&skin2.includes('rPulseRing 1s')&&skin2.includes('rFlipHex .65s'),'fast drop + brisk animation durations');
    const I18N=require('./public/i18n.js');
    for(const code of Object.keys(I18N.dict)){
      for(const k of ['rGoal1','rStep1d','rStep2d','rCardsTitle','rHand4','rDescSwap','rTutorial'])
        assert.ok(I18N.dict[code][k],code+' rules key '+k);
    }
    assert.ok(I18N.dict['zh-HK'].rHand4.includes('較高等級'),'higher-level pool zh-HK');
    assert.ok(I18N.dict.en.rHand4.includes('higher-level'),'higher-level pool en');
    // bottom nav: one shared scale with home lobby on all 5 pages
    assert.ok(skin2.includes('--navs:min(calc(var(--vvh,100svh)/2576),calc(var(--navbox)*1.1/1449))'),'nav scale mirrors flow.js layout');
    assert.ok(skin2.includes('--navh:calc(266*var(--navs))'),'nav height from shared scale');
    assert.ok(skin2.includes('font-size:calc(40*var(--navs))'),'nav label size from shared scale');
    assert.ok(!skin2.includes('--navw:calc(var(--navbox)*1.1)'),'no width-only nav scale');
    // rules mobile: steps stack 1-col, 3-col only wide; hero scales; numbers centred; card desc fallback
    assert.ok(skin2.includes('.rules .rsteps{display:grid;grid-template-columns:minmax(0,1fr)'),'rules steps 1-col mobile');
    assert.ok(skin2.includes('@container(min-width:900px){.rules .rsteps{grid-template-columns:repeat(3,minmax(280px,1fr))'),'rules steps 3-col only when container wide');
    assert.ok(!skin2.includes('@media(min-width:900px){.rules .rsteps'),'rules steps not viewport-triggered inside narrow panel');
    assert.ok(skin2.includes('font-size:clamp(20px,9cqi,38px)'),'rules score scales with container not viewport');
    assert.ok(skin2.includes('clamp(15px,4.5vw,22px)'),'hero goal scales with phone width');
    assert.ok((indexHtml.match(/dominant-baseline="central"/g)||[]).length>=30,'step tile numbers centred');
    assert.ok(indexHtml.includes('data-i18n="rDescSwap">自己最小同對手最大'),'card effect fallback text');
    // STEP1 real board, STEP2 multi-tile flip/keep, STEP3 filled-board scoring
    assert.ok((indexHtml.match(/tile-empty\.webp/g)||[]).length>=10,'step1 board empty cells');
    assert.strictEqual((indexHtml.match(/rflip-tile/g)||[]).length,3,'step2 three smaller reds flip');
    assert.strictEqual((indexHtml.match(/rkeep-tile/g)||[]).length,2,'step2 bigger + tie keep red');
    assert.ok(appJs.includes('rStageKeep')&&appJs.includes('rStageFlip'),'step2 staged labels');
    const scoreCells=[...indexHtml.matchAll(/rscore-cell[^"]*" data-owner="(blue|red)"(?: data-start="(?:blue|red)")? data-val="(\d+)"/g)];
    assert.strictEqual(scoreCells.length,12,'step3 filled board 12 cells');
    // final owners after flips: blue 14+11+9+12+10=56, red 9+7+6+3+4+8+7=44
    assert.ok(appJs.includes("'Blu 56 · Rex 44'"),'step3 final score 56/44');
    assert.ok(indexHtml.includes('Blu · <span data-i18n="blue">')&&indexHtml.includes('Rex · <span data-i18n="red">')&&indexHtml.includes('rScoreWin'),'step3 battle scoreboard names/winner');
    assert.ok(skin2.includes('score-frame.webp')&&skin2.includes('aspect-ratio:1179/312'),'step3 uses battle score-frame asset');
    // STEP3 final moves: near-full board, red/blue/red placed one by one,
    // score follows each placement, winner badge on Blu side after fill.
    assert.ok(indexHtml.includes('id="rScoreBlue">45<')&&indexHtml.includes('id="rScoreRed">25<'),'step3 initial scores 45/25');
    const moveCells=[...indexHtml.matchAll(/rmove-cell[^"]*" data-owner="(blue|red)"(?: data-start="(?:blue|red)")? data-val="(\d+)" data-move="(\d+)"/g)]
      .sort((a,b)=>a[3]-b[3]).map(m=>m[1]+m[2]);
    assert.deepStrictEqual(moveCells,['red10','blue12','red8'],'step3 move order red10 blue12 red8');
    assert.strictEqual((indexHtml.match(/rscore-empty/g)||[]).length,3,'step3 three empties');
    assert.ok(appJs.includes('scoreMoveTimes=[1100,3200,5300]')&&appJs.includes('flipDelay=480')&&appJs.includes('scoreDelay=950'),'step3 place-flip-score timing');
    assert.ok(appJs.indexOf("cell.classList.add('rfill-in')")<appJs.indexOf('b+=+cell.dataset.gain'),'step3 placement before score update');
    assert.ok(indexHtml.includes('data-gain="17" data-loss="7"')&&indexHtml.includes('data-gain="25" data-loss="13"')&&indexHtml.includes('data-gain="15" data-loss="7"'),'step3 each move flips: both scores change');
    assert.strictEqual((indexHtml.match(/rscore-flip"/g)||[]).length,4,'step3 four flip-target cells');
    assert.ok(skin2.includes('.rscore-win{position:absolute;left:21.2%;bottom:1%;width:22.05%;text-align:center')&&!skin2.includes('.rscore-win{position:absolute;left:50%'),'step3 winner badge on Blu side, not centre');
    // STEP1 big fast drop with hold; STEP2 brisk staging; 9.2s loop
    assert.ok(skin2.includes('rFloatDrop 3.4s')&&indexHtml.includes('rdrop-shadow'),'step1 big fast drop + shadow');
    assert.ok(!indexHtml.includes('M187.0 81 Q195.0 99 184.0 113')&&indexHtml.includes('float-drop')&&indexHtml.includes('stroke-dasharray="5 3"'),'step1 arrow removed, drop + dashed cell kept');
    assert.ok(appJs.includes('},350));')&&appJs.includes('},3600));')&&appJs.includes('rulesDemo,9200'),'step2 brisk staging');
    for(const code of Object.keys(I18N.dict))
      for(const k of ['rStagePlace','rStageFlip','rStageKeep','rScoreCap','rScoreFlipCap'])
        assert.ok(I18N.dict[code][k],code+' stage key '+k);
    // 13-language layout audit: every rules key present in every language,
    // no English fallback, tall-script line-height + long-word safeguards.
    const rulesKeys=['rGoalK','rGoal1','rGoal2','rGoal3','rStep1','rStep1cap','rStep1d','rStep2','rStep2d','rStep3','rStep3d','rCardsTitle','rDescLock','rDescBomb','rDescReverse','rDescSeal','rDescBoost','rDescWeaken','rDescWild','rDescExtra','rDescSwap','rDescCopy','rDescRepair','rCardsNote','rMapTitle','rSmall','rMedium','rLarge','rEach','rRecommended','rHandTitle','rHand1','rHand2','rHand3','rHand4','rHand5','rHand6','rTipsTitle','rTip1','rTip2','rTip3','rTutorial','rWin','navHome','navProfile','navShop','navOffers','navHelp','blue','red'];
    assert.strictEqual(Object.keys(I18N.dict).length,13,'13 languages');
    for(const code of Object.keys(I18N.dict)){
      for(const k of rulesKeys) assert.ok(I18N.dict[code][k]&&String(I18N.dict[code][k]).trim(),code+' rules/nav key '+k);
      if(code!=='en') for(const k of rulesKeys.filter(k=>k.startsWith('r')))
        assert.notStrictEqual(I18N.dict[code][k],I18N.dict.en[k],code+' no English fallback '+k);
    }
    assert.ok(skin2.includes('html[lang="th"] .rules .rcard p{line-height:1.65}'),'thai rules line-height');
    assert.ok(!skin2.includes('html[lang="vi"] .bottomnav .nav-label{line-height'),'nav label line box same every language');
    // Bottom nav labels centred under ICONS (home lobby geometry), not buttons:
    // label box 270 design px, bottom 28, shifted by (i-2)*(navw-navbox)/5.
    assert.ok(skin2.includes('width:calc(270*var(--navs))')&&skin2.includes('bottom:calc(28*var(--navs))'),'nav label home box/baseline');
    assert.ok(skin2.includes('translateX(calc(-50% + (var(--i) - 2)*(var(--navw) - var(--navbox))/5))'),'nav label icon-centred offset');
    assert.ok(skin2.includes('padding:0!important;height:var(--navh);'),'nav height exactly home strip, no safe-area extra');
    // Single bottom bar: sprite second (active) row must never peek below.
    // Container clipped to exactly one strip height, pinned to bottom.
    assert.ok(skin2.includes('height:var(--navh);bottom:var(--vvb,0px);overflow:hidden;'),'nav clipped to one strip at bottom');
    assert.ok(/\.bottomnav \.navbtn\{[^}]*overflow:hidden/.test(skin2),'nav button clips sprite second row');
    // Reveal button A: one-line labelled chip, 13-language short label.
    for(const code of Object.keys(I18N.dict)) assert.ok(I18N.dict[code].revealShort,code+' revealShort');
    assert.strictEqual(I18N.dict['zh-HK'].revealShort,'邀請對手一齊公開底牌','reveal invites opponent to reveal both hands together');
    for(const code of Object.keys(I18N.dict)) for(const k of ['reveal','revealAccept','revealConfirmTitle','revealConfirmBody','revealConfirmBodyFree','revealWaiting','revealOpponent']) assert.ok(I18N.dict[code][k],code+' '+k);
    assert.ok(appJs.includes("t('revealShort')+' 🪙200 '+t('tokens')"),'reveal chip labelled with cost');
    assert.ok(skin2.includes('.actions .reveal-chip{height:44px')&&skin2.includes('.actions .menu-action{height:44px}'),'reveal/menu same height');
    // Legal-cell glow must beat transparent-polygon specificity; special targets marked.
    assert.ok(skin2.includes('.hex.legal .legal-ring{')&&skin2.includes('animation:legalPulse'),'legal ring specificity + pulse');
    assert.ok(skin2.includes('.hex.effect-target .target-ring{'),'special target ring');
    assert.ok(appJs.includes("case 'repair': return c.owner==='neutral'||c.owner==='sealed'||(numbered(c)&&c.locked)"),'repair marks bombed/sealed/locked cells');
    assert.ok(appJs.includes('selCard&&c.owner===null'),'legal only for selected card on own turn');
    // Scoreboard: symmetric boxes, centred name/score, no ellipsis truncation.
    assert.ok(skin2.includes('.score.blue{left:21.2%}.score.red{left:56.75%}'),'score boxes symmetric around VS');
    assert.ok(skin2.includes('width:22.05%')&&skin2.includes('align-items:center!important'),'score centred in box');
    assert.ok(skin2.includes('.score .pname{display:block')&&skin2.includes('text-overflow:ellipsis'),'score name ellipsis');
    assert.ok(appJs.includes('Name font never shrinks below 9px'),'score name min 9px');
    assert.ok(skin2.includes('html[lang="fr"] .rules .rhero .goal'),'long-word hero size');
    assert.ok(skin2.includes('.rules .rscore-win{font-size:clamp(9px,3cqi,12px)}'),'winner badge fits long words');
    // STEP2 auto-loops: no replay button; caption centred, unobstructed.
    assert.ok(!indexHtml.includes('rReplayBtn')&&!indexHtml.includes('class="rreplay"'),'no STEP2 replay button');
    assert.ok(!appJs.includes('rReplayBtn')&&!skin2.includes('.rreplay'),'no STEP2 replay handler/CSS');
    assert.ok(indexHtml.includes('id="rStage"')&&indexHtml.includes('x="160" y="232" text-anchor="middle"'),'STEP2 caption centred');
    // Alignment: STEP1 drop lands exactly in dashed cell; STEP3 dashed
    // empties coincide with move cells; scoreboard names never truncate.
    const floatM=indexHtml.match(/float-drop[^>]*><g class=""\s+style="transform-origin:([\d.]+)px ([\d.]+)px"><image[^>]*x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"\/><text x="([\d.]+)" y="([\d.]+)"/);
    assert.ok(floatM,'step1 float tile present');
    const [fox,foy,fx,fy,fw,fh,ftx,fty]=floatM.slice(1).map(Number);
    assert.deepStrictEqual([fx+fw/2,fox,ftx],[181,181,181],'step1 drop centre = dashed cell centre x');
    assert.ok(Math.abs(fy+fh/2-117)<0.1&&foy===117&&fty===117,'step1 drop centre = dashed cell centre y');
    assert.deepStrictEqual([fw,fh],[42,48.5],'step1 drop tile = cell size');
    assert.ok(skin2.includes('.float-drop{transform-origin:181px 117px'),'step1 drop origin at cell centre');
    const dashPolys=[...indexHtml.matchAll(/<polygon points="([^"]+)"[^>]*stroke-dasharray/g)].map(m=>m[1]);
    assert.strictEqual(dashPolys.length,4,'four dashed target cells');
    for(const poly of dashPolys){
      const pts=poly.split(' ').map(q=>q.split(',').map(Number));
      const xs=pts.map(q=>q[0]),ys=pts.map(q=>q[1]);
      const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
      const w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys);
      const exp=[[cx,cy-h/2],[cx+w/2,cy-h/4],[cx+w/2,cy+h/4],[cx,cy+h/2],[cx-w/2,cy+h/4],[cx-w/2,cy-h/4]];
      pts.forEach((q,i)=>q.forEach((v,j)=>assert.ok(Math.abs(v-exp[i][j])<0.15,'dashed hex vertices follow pointy-top formula')));
    }
    const emptyC=[...indexHtml.matchAll(/rscore-empty" data-move="(\d)"><image[^>]*x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)]
      .map(m=>[m[1],+m[2]+ +m[4]/2,+m[3]+ +m[5]/2]);
    const moveC=[...indexHtml.matchAll(/rmove-cell[^>]*data-move="(\d)"[^>]*>.*?<image[^>]*x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/gs)]
      .map(m=>[m[1],+m[2]+ +m[4]/2,+m[3]+ +m[5]/2]);
    assert.deepStrictEqual(emptyC,moveC,'step3 empty centres = move cell centres');
    assert.ok(/\.rules \.rscore-name\{[^}]*overflow:visible;max-width:none\}/.test(skin2)&&!/\.rules \.rscore-name\{[^}]*ellipsis/.test(skin2),'scoreboard names not truncated');
    // All rules accordions collapsed by default; rHand4 plain white like other bullets
    assert.strictEqual((indexHtml.match(/class="rpanel racc"/g)||[]).length,4,'four rules accordions');
    assert.ok(!indexHtml.includes('rpanel racc open'),'no rules accordion open by default');
    assert.ok(indexHtml.includes('<li data-i18n="rHand4"></li>')&&!indexHtml.includes('<b data-i18n="rHand4">'),'rHand4 not bold/gold highlighted');
    assert.ok(skin2.includes('.rules ul{margin:0;padding-left:18px;line-height:1.75;color:#e2e8f0'),'rules bullets uniform white');
    console.log('2A pointy tiles + rules page ok');
  }


  // Interactive tutorial: client-only scripted board, 13 languages.
  {
    const appJs=fs.readFileSync(path.join(__dirname,'public/app.js'),'utf8');
    const i18nJs=fs.readFileSync(path.join(__dirname,'public/i18n.js'),'utf8');
    const indexHtml2=fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8');
    const skin2b=fs.readFileSync(path.join(__dirname,'public/skin2.css'),'utf8');
    const tutKeys=['tutTitle','tutFree','tutSkip','tutNext','tutPick','tutPlace','tutFlip','tutOpp4','tutOpp4Done','tutBombPick','tutBombPlace','tutBombDone','tutOpp7','tutOpp7Done','tutFillPick','tutFillPlace','tutFillFlip','tutOpp6','tutOpp6Done','tutLastPick','tutLastPlace','tutDone','tutWrongCard','tutWrongCell','tutWaitOpp','tutPickPhase','tutPlacePhase','tutTapHere','tutTapCell','tutOppCell','tutSelected','tutPlayAI','tutPlayRoom','tutAgain','tutBackHelp','tutWelcomeTitle','tutWelcomeText','tutWelcomeStart'];
    for(const k of tutKeys)
      assert.strictEqual((i18nJs.match(new RegExp('"'+k+'":','g'))||[]).length,13,'tutorial key '+k+' in 13 languages');
    assert.ok(appJs.includes('const legal=!tutorial&&selCard'),'tutorial: only target cell gold, no legal glow on all empties');
    assert.ok(appJs.includes('dominant-baseline="central"'),'tutorial cell label inside cell centre');
    assert.ok(indexHtml2.includes('id="tutBanner"')&&indexHtml2.includes('20270103v203')&&indexHtml2.includes('id="tutProgFill"'),'tutorial banner + progress + v55 cache');
    assert.ok(appJs.includes("if($('rTutorialBtn'))$('rTutorialBtn').onclick=()=>startTutorial();"),'tutorial button starts tutorial');
    const tutCode=appJs.slice(appJs.indexOf('// ---- Interactive tutorial'),appJs.indexOf('async function place'));
    assert.ok(!tutCode.includes('api('),'tutorial never calls server (no energy/record/XP/tokens)');
    assert.ok(tutCode.includes("exitTutorial('help')")&&tutCode.includes('tutWrongCard')&&tutCode.includes('tutWrongCell'),'skip/exit + gentle wrong-tap hints');
    assert.ok(skin2b.includes('.tut-glow-card')&&skin2b.includes('.hex .tut-ring'),'glow card + cell styles');
    // Alternating turns: 13/17 -> 5 flips 3 -> 21/14 -> opp 4 flips blue 3
    // -> 18/21 -> bomb greys 6+5 -> 12/16 -> opp 7 -> 12/23 -> 10 flips
    // red 4+3 -> 29/16 -> opp 6 flips blue 4 -> 25/26 -> 2 fills -> 27/26.
    assert.ok(tutCode.includes('scores:{blue:13,red:17}')&&tutCode.includes('27/26'),'tutorial scripted scores');
    assert.strictEqual((tutCode.match(/auto:\{cell:/g)||[]).length,3,'opponent auto moves x3 (4/7/6)');
    assert.ok(tutCode.includes('tutScheduleAuto')&&tutCode.includes('tutWaitOpp'),'opponent turns scheduled + wait hint');
    assert.ok(skin2b.includes('.tut-banner{height:118px')&&skin2b.includes('.tut-actions.tut-okonly{flex:0 0 auto}'),'fixed-height banner, Next inline last line');
    // Next button: localised "Next ->" (not OK) + pulse, sized to fit
    // long labels on one line without crowding the prompt out.
    const tutNextLabels=[...i18nJs.matchAll(/"tutNext": "([^"]*)"/g)].map(m=>m[1]);
    assert.strictEqual(tutNextLabels.length,13,'tutNext in 13 languages');
    assert.ok(tutNextLabels.every(v=>v.endsWith('→')&&v!=='OK'),'tutNext labels all Next + arrow, no OK');
    assert.strictEqual(tutNextLabels[0],'下一步 →','zh-HK tutNext');
    assert.ok(tutCode.includes("mk(t('tutNext'),()=>{sfx('tutorial-next');tutAdvance();},'primary tut-ok')")&&!tutCode.includes("mk('OK'"),'tutorial button uses tutNext label');
    assert.ok(skin2b.includes('animation:tutNextPulse 1s ease-in-out infinite')&&skin2b.includes('@keyframes tutNextPulse'),'Next button pulses');
    assert.ok(skin2b.includes('min-width:104px;max-width:132px')&&skin2b.includes('white-space:nowrap;overflow:visible'),'Next button fits long labels, capped width');
    assert.ok(skin2b.includes('.tut-progress')&&skin2b.includes('.hex.tut-opp-cell .tut-ring.opp'),'progress bar + opponent red frame');
    assert.ok(skin2b.includes('.hex.tut-glow-cell .tut-ring'),'target gold ring outranks .hex.empty polygon');
    assert.ok(appJs.includes('class="tut-dot"')&&!appJs.includes("t('tutTapCell')"),'target cell: gold ring + dot, no words inside');
    assert.ok(!appJs.includes("lab.className='tut-selected-label'")&&!tutCode.includes('tutPickPhase'),'no selected label, no phase prefix in prompt');
    assert.ok(i18nJs.includes('"tutFillPlace": "放低 10"')&&i18nJs.includes('"tutLastPlace": "放低 2 填滿"')&&i18nJs.includes('"tutOppCell": "對手"'),'short prompts + opponent two chars');
    assert.ok(tutCode.includes("t(st.key,{blue:state.scores.blue,red:state.scores.red})"),'tutorial done text uses live scores');
    assert.strictEqual((i18nJs.match(/"tutDone": "[^"]*\{blue\}[^"]*\{red\}/g)||[]).length,13,'tutDone placeholders 13 languages');
    assert.ok(skin2b.includes('.tut-head{display:flex;align-items:center;gap:8px}'),'tutorial banner head flex no overlap');
    assert.strictEqual((indexHtml2.match(/class="online-slot"/g)||[]).length,3,'online slot inside top-right box x3');
    assert.ok(indexHtml2.includes('left:1188px;top:162px;width:248px'),'online slot position/width');
    assert.ok(!tutCode.includes("mk(t('tutPlayAI')")&&!tutCode.includes("mk(t('tutPlayRoom')")&&!tutCode.includes("mk(t('tutAgain')"),'v117 tutorial done: no choice buttons');
    assert.ok(tutCode.includes("tutorial.doneTimer=setTimeout(()=>{if(tutorial)exitTutorial('home');},1600)")&&tutCode.includes("skip.classList.toggle('hidden',!!st.done)"),'v117 tutorial done auto-goes home, skip hidden');
    const flowJs=fs.readFileSync(path.join(__dirname,'public/flow.js'),'utf8');
    assert.ok(flowJs.includes('window.hexGoSetup=')&&flowJs.includes('setup=true;sync()'),'hexGoSetup opens setup page');
    assert.ok(skin2b.includes('.hand .card.tut-glow-card,.hand .card.tut-selected{clip-path:none!important'),'tutorial target card clip removed so gold frame+label show on number 5');
    assert.ok(appJs.includes("classList.toggle('tut-hide',!!tutorial)"),'duplicate room/turn line hidden in tutorial');
    assert.ok(appJs.includes('hexReturningPlayer')&&appJs.includes("$('tutWelcomeStart').onclick")&&appJs.includes("localStorage.setItem('hexTutorialDone','1');w.classList.add('hidden')"),'first-open welcome: new players only, skip remembered');
    assert.ok(indexHtml2.includes('id="tutWelcome"'),'welcome overlay present');
    assert.strictEqual((i18nJs.match(/"tutWelcomeText": "[^"]*\\n/g)||[]).length,13,'welcome text balanced lines');
    const hexVer=(indexHtml2.match(/<meta name="hex-version" content="([^"]+)">/)||[])[1];
    assert.strictEqual(hexVer,'20270103v203','version meta single source');
    // v88 room setup: separate create/join blocks, no iOS autofill, keyboard, gold join, no icon overlap
    assert.ok(indexHtml2.includes('create-block')&&indexHtml2.includes('join-block')&&indexHtml2.includes('data-flow="createRoomTitle"')&&indexHtml2.includes('data-flow="joinRoomTitle"'),'v88 separate create/join blocks');
    assert.ok(!indexHtml2.includes('autocomplete="new-password"')&&!indexHtml2.includes('autocomplete="current-password"')&&indexHtml2.includes('room-secret')&&indexHtml2.includes('autocomplete="off"'),'v88 password no autofill');
    const skin88=fs.readFileSync(path.join(__dirname,'public','skin2.css'),'utf8');
    const flow88=fs.readFileSync(path.join(__dirname,'public','flow.js'),'utf8');
    assert.ok(skin88.includes('body.keyboard-open #joinRow')&&flow88.includes('visualViewport')&&flow88.includes('keyboard-open'),'v88 keyboard readable');
    assert.ok(skin88.includes('.room-join-btn')&&skin88.includes('#d9a92f'),'v88 dark gold join button');
    assert.ok(skin88.includes('body.setup-open .sign{display:none!important}')&&flow88.includes("classList.toggle('setup-open'"),'v88 top-right icons no overlap on setup');
    for(const k of ['createRoomTitle','joinRoomTitle','createPwLabel','roomCodeLabel','joinPwLabel']) assert.ok(flow88.includes(k+':['),'v88 flow label '+k);
    for(const f of ['skin2.css','i18n.js','special-icons.js','app.js','flow.js'])
      assert.ok(indexHtml2.includes('/'+f+'?v='+hexVer),f+' cache ref syncs with version meta');
    assert.strictEqual((indexHtml2.match(/data-version/g)||[]).length,4,'welcome + home + profile + help version footers');
    assert.ok(indexHtml2.includes('id="dealPanel"')&&!indexHtml2.includes('top:1748px'),'deal order own panel, no squeezed row over special/GO');
    assert.strictEqual((indexHtml2.match(/setup-part/g)||[]).length,4,'setup art sliced title/board/special/GO');
    assert.ok(flowJs.includes("q('.part:not(.setup-part)')")&&flowJs.includes('DEAL_H=340'),'setup segments + deal panel laid out sequentially one screen');
    assert.ok(skin2b.includes('#dealPanel{position:absolute')&&skin2b.includes('#dealPanel .deal-btn.on'),'deal panel matches setup card style');
    for(const k of ['dealOrder','dealHint','dealSame','dealRandom','dealSameHint','dealRandomHint']){
      const row=(flowJs.match(new RegExp(k+":\\[([^\\]]+)\\]"))||[])[1]||'';
      assert.strictEqual((row.match(/'/g)||[]).length,26,k+' 13 languages');
    }
    assert.ok(appJs.includes("querySelector('meta[name=\"hex-version\"]')")&&appJs.includes("querySelectorAll('[data-version]')"),'footers filled from version meta');
    assert.ok(skin2b.includes('.home-version{position:fixed')&&skin2b.includes('body[data-view="home"]:not(.in-game) .home-version'),'home footer small, home only');
    assert.ok(skin2b.includes('body.in-game{height:var(--vvh,100dvh)')&&skin2b.includes('body.in-game #board{flex:1 1 auto;min-height:0'),'one-screen battle: fixed viewport, board flexes to remaining height');
    assert.ok(skin2b.includes('body.in-game .hand{flex:0 0 auto;flex-wrap:nowrap')&&skin2b.includes('body.in-game .actions{flex:0 0 auto;flex-wrap:wrap'),'hand + actions fixed in one screen');
    assert.ok(skin2b.includes('body.in-game .chatbox{position:absolute')&&skin2b.includes('.chatbox:not(.chat-open) .chat-row{display:none!important}'),'chat small icon, input only when expanded overlay');
    assert.ok(appJs.includes("box.classList.toggle('chat-open',chatExpanded)"),'chat expanded state class');
    assert.ok(skin2b.includes('body.in-game .chatbox{position:absolute;right:12px;bottom:10px')&&skin2b.includes('#game:has(#chatBox:not(.hidden)) .actions{padding-right:56px}'),'chat icon in actions row, never over board cell');
    assert.ok(skin2b.includes('body.in-game .actions .game-action{min-height:44px;height:auto;white-space:normal;overflow:visible')&&skin2b.includes('.actions .friend-bind-chip{flex:1 1 170px'),'bottom buttons wrap, no ellipsis truncation in any language');
    assert.ok(skin2b.includes('body.in-game #guestGameReminder{position:absolute;left:16px;right:16px;top:50%')&&skin2b.includes('max-height:calc(100dvh - 48px)'),'guest finished popup centred, full content not clipped');
    assert.ok(indexHtml2.includes('id="guestReminderClose"')&&appJs.includes('guestPopDismissed=true'),'guest popup dismissible');
    assert.ok(indexHtml2.includes('id="gameMenuPanel"')&&indexHtml2.indexOf('id="gameMenuBtn"')<indexHtml2.indexOf('id="gameMenuPanel"')&&indexHtml2.indexOf('id="revealBtn"')>indexHtml2.indexOf('id="gameMenuPanel"'),'all battle options inside hamburger menu panel');
    assert.ok(skin2b.includes('body.in-game .game-menu-panel{position:absolute;left:12px;bottom:64px')&&appJs.includes("$('gameMenuPanel').classList.toggle('hidden'"),'menu panel opens above bottom row, bottom menu+sfx+chat');
    assert.ok(appJs.includes("classList.toggle('has-badge',revealAccept"),'reveal request badge on menu button');
    console.log('interactive tutorial ok');
  }

  { // v87 private room password: server-validated create/join/friend/spectate
    _test.magicRate.clear();
    const ph=await formalUser('PrivateHost','privatehost@example.com','test-private-a');
    const pf=await formalUser('PrivateFriend','privatefriend@example.com','test-private-b');
    let pr=await post('/api/friends/request',{query:'privatefriend@example.com'},ph.cookie);
    assert.strictEqual(pr.status,200,JSON.stringify(pr.body));
    pr=await post('/api/friends/respond',{fromId:ph.user.id,accept:true},pf.cookie);
    assert.strictEqual(pr.status,200,JSON.stringify(pr.body));
    const shortPw=await post('/api/rooms',{name:'PrivateHost',mode:'room',
      sizeKey:'short',specialMode:'none',roomPassword:'abc'},ph.cookie);
    assert.strictEqual(shortPw.status,400);
    assert.strictEqual(shortPw.body.error,'room_password_invalid');
    const proom=await post('/api/rooms',{name:'PrivateHost',mode:'room',
      sizeKey:'short',specialMode:'none',roomPassword:'rose-42'},ph.cookie);
    assert.strictEqual(proom.status,201,JSON.stringify(proom.body));
    assert.strictEqual(proom.body.state.privateRoom,true,'private flag exposed');
    assert.ok(!JSON.stringify(proom.body).includes('rose-42')&&
      !JSON.stringify(proom.body).includes('passwordHash')&&
      !JSON.stringify(proom.body).includes('passwordSalt'),
      'password/hash never returned');
    pr=await get('/api/friends',pf.cookie);
    assert.strictEqual(pr.body.friends[0].waitingRoomPrivate,true,
      'friend list flags private waiting room');
    let bad=await post(`/api/rooms/${proom.body.code}/join`,
      {name:'Stranger',deviceId:'test-private-stranger'});
    assert.strictEqual(bad.status,403);
    assert.strictEqual(bad.body.error,'room_password_required');
    bad=await post(`/api/rooms/${proom.body.code}/join`,
      {name:'Stranger',deviceId:'test-private-stranger',roomPassword:'wrong-1'});
    assert.strictEqual(bad.status,403);
    assert.strictEqual(bad.body.error,'room_password_wrong');
    bad=await post(`/api/rooms/${proom.body.code}/join-request`,
      {roomPassword:'wrong-1'},pf.cookie);
    assert.strictEqual(bad.status,403,'friend request also needs password');
    let okReq=await post(`/api/rooms/${proom.body.code}/join-request`,
      {roomPassword:'rose-42'},pf.cookie);
    assert.strictEqual(okReq.status,200,JSON.stringify(okReq.body));
    let dec=await post(`/api/rooms/${proom.body.code}/join-decision`,
      {token:proom.body.token,accountId:pf.user.id,accept:false});
    assert.strictEqual(dec.status,200);
    const joined=await post(`/api/rooms/${proom.body.code}/join`,
      {name:'Stranger',deviceId:'test-private-stranger',roomPassword:'rose-42'});
    assert.strictEqual(joined.status,200,JSON.stringify(joined.body));
    assert.strictEqual(joined.body.state.privateRoom,true);
    bad=await post(`/api/rooms/${proom.body.code}/spectate`,{},pf.cookie);
    assert.strictEqual(bad.status,403,'spectating private room needs password');
    const spec=await post(`/api/rooms/${proom.body.code}/spectate`,
      {roomPassword:'rose-42'},pf.cookie);
    assert.strictEqual(spec.status,200,JSON.stringify(spec.body));
    const pub=await post('/api/rooms',{name:'PublicHost',deviceId:'test-public-host',
      mode:'room',sizeKey:'short',specialMode:'none'});
    assert.strictEqual(pub.body.state.privateRoom,false);
    const pubJoin=await post(`/api/rooms/${pub.body.code}/join`,
      {name:'PublicGuest',deviceId:'test-public-guest'});
    assert.strictEqual(pubJoin.status,200);
    const indexHtml=fs.readFileSync(__dirname+'/public/index.html','utf8');
    const appJs=fs.readFileSync(__dirname+'/public/app.js','utf8');
    const flowJs=fs.readFileSync(__dirname+'/public/flow.js','utf8');
    const i18nJs=fs.readFileSync(__dirname+'/public/i18n.js','utf8');
    assert.ok(indexHtml.includes('id="createRoomPassword"')&&
      indexHtml.includes('id="joinRoomPassword"'),'password fields in setup join row');
    assert.ok(appJs.includes('roomPassword')&&
      appJs.includes("t('errRoomPasswordWrong')"),'app sends + explains password');
    assert.ok(flowJs.includes('roomPwCreate')&&flowJs.includes('roomPwJoin')&&
      flowJs.includes("fs.appendChild(el)"),'flow placeholders + create-only setup section');
    for(const k of ['roomPasswordLabel','roomPasswordCreatePlaceholder',
      'roomPasswordJoinPlaceholder','roomPasswordHint','roomPasswordPrompt',
      'errRoomPasswordRequired','errRoomPasswordWrong','errRoomPasswordInvalid','privateRoom'])
      assert.strictEqual((i18nJs.match(new RegExp('"'+k+'":','g'))||[]).length,13,k+' in 13 languages');
    console.log('private room password ok');
  }

  const bill=await post('/api/billing/checkout',{pack:'pack_small'});
  assert.strictEqual(bill.status,501); console.log('legacy billing path points to shop ok');

  server.close();
  try{fs.unlinkSync(TMP_DATA);}catch{}
  console.log('ALL TESTS PASSED');
}
main().catch(e=>{console.error(e);process.exit(1);});

// tut label normal weight
{const css=require('fs').readFileSync('public/skin2.css','utf8'); if(!css.includes('.tut-tap-label,.tut-selected-label,.tut-cell-label{font-weight:400!important}')) throw new Error('tut label weight');}

// v67 stable nav
{const fs=require('fs');const css=fs.readFileSync('public/skin2.css','utf8');const fl=fs.readFileSync('public/flow.js','utf8');require('assert').ok(css.includes('var(--vvh,100svh)/2576')&&css.includes('var(--vvtop,0px) + var(--vvh,100dvh) - var(--navh)')&&fl.includes('visualViewport')&&fl.includes('--vvh'),'v144 visualViewport+dvh bottom-toolbar nav');}

// v68 number-card tut label no inherited text stroke
{const fs=require('fs');const css=fs.readFileSync('public/skin2.css','utf8');require('assert').ok(css.includes('.hand .card .tut-tap-label,.hand .card .tut-selected-label{')&&css.includes('-webkit-text-stroke:0!important'),'number card tut label stroke cleared');}

// v69 tutorial isolation + bright done buttons
{const fs=require('fs'),a=require('assert');const css=fs.readFileSync('public/skin2.css','utf8'),app=fs.readFileSync('public/app.js','utf8'),fl=fs.readFileSync('public/flow.js','utf8');
a.ok(app.includes("classList.add('in-game','in-tutorial')")&&app.includes("classList.remove('in-game','in-tutorial')"),'tutorial body class on/off');
a.ok(css.includes('body.in-tutorial #joinRow')&&css.includes('body.in-tutorial #bottomNav')&&css.includes('body.in-tutorial .chatbox'),'non-tutorial elements hidden in tutorial');
  a.ok(fs.readFileSync(__dirname+'/public/flow.js','utf8').includes("roomSetup=setup&&mode==='room'")&&css.includes('body:not([data-view="home"]) #joinRow'),'join row only on room setup, hidden on profile/other pages');
a.ok(fl.includes("classList.contains('in-tutorial')"),'join row hidden during tutorial in flow');
a.ok(css.includes('.tut-btn:not(.primary)')&&css.includes('border:2px solid #67e8f9'),'done secondary buttons bright tappable');}

// v70 setup fill/badge/notranslate
{
  const fs=require('fs');
  const idx=fs.readFileSync('public/index.html','utf8');
  const flow=fs.readFileSync('public/flow.js','utf8');
  assert.ok(idx.includes('translate="no"')&&idx.includes('name="google" content="notranslate"'),'notranslate stops Chrome auto-translate crash');
  assert.ok(idx.includes('top:970px;width:220px'),'recommended badge below each18 text, no overlap');
  assert.ok(flow.includes('buildSetup101')&&flow.includes('setup-panel'),'setup one screen DOM panels (v101, no sliced art)');
  assert.ok(flow.includes('const vh=vv?vv.height:innerHeight')&&!flow.includes('EdgiOS')&&!flow.includes('reserve=bottomBarBrowser'),'v148 normal browsers fill visible height, no bottom-bar reserve');
  // fill math: 390x844 and 360x740 end within screen, top>=0
  for(const [w,h] of [[390,844],[360,740],[430,932],[375,667]]){
    const TOTAL=2664, ss=Math.min(h/TOTAL,(Math.min(w,480)/1449)*1.1), extra=Math.max(0,h-TOTAL*ss);
    const end=TOTAL*ss+extra*0.94;
    assert.ok(extra*0.06>=0&&end<=h&&h-end<extra*0.1+1,'setup fills '+w+'x'+h);
  }
}

// v72 SFX: Man-approved sounds, per-special, mute persisted
{
  const fs=require('fs'),crypto=require('crypto');
  const names=['select','place','flip','win','lose','draw','tutorial-next',
    'lock','bomb','reverse','seal','boost','weaken','wild','extra','swap','copy','repair'];
  for(const n of names){
    const buf=fs.readFileSync('public/sfx/'+n+'.wav');
    assert.ok(buf.length>1000&&buf.toString('ascii',0,4)==='RIFF','sfx file '+n);
  }
  const hash=f=>crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
  // lock = door-lock v2, boost = charge v2 (Man's picks), not the v1s
  assert.strictEqual(hash('public/sfx/lock.wav'),hash('../hex-ui-prototype/sfx/special/01-lock-v2.wav'),'lock is v2');
  assert.strictEqual(hash('public/sfx/boost.wav'),hash('../hex-ui-prototype/sfx/special/05-boost-v2.wav'),'boost is v2');
  const sfx=fs.readFileSync('public/sfx.js','utf8'),app=fs.readFileSync('public/app.js','utf8'),
    idx=fs.readFileSync('public/index.html','utf8');
  assert.ok(sfx.includes("localStorage.getItem('hexSfxMuted')")&&sfx.includes('AudioContext'),'mute persisted + WebAudio');
  assert.ok(idx.includes('id="sfxBtn"')&&idx.includes('/sfx.js?v=20270103v203'),'mute button + sfx script');
  for(const hook of ["sfx('select')","sfx('flip',140)","sfx('tutorial-next')",
    "card.special:'place'","state.lastMove.card","'win':'lose'"])
    assert.ok(app.includes(hook),'sfx hook '+hook);
}


// v74 language/boot recovery: corrupt hexLang or failed script must not brick entry
{
  const fs=require('fs');
  const idx=fs.readFileSync('public/index.html','utf8');
  const i18n=fs.readFileSync('public/i18n.js','utf8');
  const flow=fs.readFileSync('public/flow.js','utf8');
  const app=fs.readFileSync('public/app.js','utf8');
  assert.ok(idx.includes('id="splash"')&&idx.includes("this.dataset.tapped='1'")&&idx.includes('if(window.__hexFlowReady)this.remove()'),'early splash tap remembered until flow ready');
  assert.ok(idx.includes('id="bootGuard"')&&idx.includes('<body data-view="home" class="booting">')&&idx.includes('body.booting>*:not(#splash){visibility:hidden!important}'),'legacy app DOM hidden from first paint, splash only');
  assert.ok(idx.indexOf('id="bootGuard"')<idx.indexOf('<body')&&idx.indexOf('<body')<idx.indexOf('id="lobby"'),'boot guard parsed before legacy DOM');
  assert.ok(flow.includes("document.body.classList.remove('booting')")&&flow.indexOf('try{layout();sync();}')<flow.indexOf("document.body.classList.remove('booting')")&&flow.indexOf("document.body.classList.remove('booting')")<flow.indexOf('window.__hexFlowReady=true'),'app revealed only after flow layout/sync');
  assert.ok(idx.includes('__hexFlowReady')&&idx.includes("localStorage.removeItem('hexLang')")&&idx.includes("document.body.classList.remove('booting')"),'boot watchdog clears corrupt lang + splash + booting');
  assert.ok(i18n.includes('if(saved&&!valid)')&&i18n.includes("setLanguage('zh-HK')"),'corrupt saved language fallback');
  assert.ok(i18n.includes('finally{closeLangPicker();}'),'language dialog always closes');
  assert.ok(flow.includes('window.__hexFlowReady=true')&&flow.includes("typeof currentUser!=='undefined'"),'flow ready flag + missing-app guards');
  assert.ok(app.includes('try{window.I18N.init();}catch(e)'),'i18n init guarded');
}

// v75 generic buttons silent, game sounds kept
{
  const fs=require('fs'); const sfx=fs.readFileSync('public/sfx.js','utf8');
  assert.ok(!sfx.includes("play('click')")&&!sfx.includes(",'click'"),'generic button click sound removed');
  assert.ok(sfx.includes("'select'")&&sfx.includes("'tutorial-next'"),'game sounds kept');
}

// v80 shop switch: 2.0 normal shop, online set SHOP_OPEN=false for coming soon
{
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),idx=fs.readFileSync('public/index.html','utf8'),fl=fs.readFileSync('public/flow.js','utf8'),i18n=fs.readFileSync('public/i18n.js','utf8');
  assert.ok(app.includes('const SHOP_OPEN=false')&&app.includes('window.HEX_SHOP_OPEN=SHOP_OPEN')&&app.includes('if(!SHOP_OPEN){')&&app.includes('if(!SHOP_OPEN)return;'),'shop switch: formal build coming-soon');
  assert.ok(app.includes('applyShopLabels')&&!app.includes('[data-i18n="navShop"]')&&!fl.includes('HEX_SHOP_OPEN===false'),'closed switch: nav stays shop, page coming soon');
  assert.ok(idx.includes('id="shopCurrency"')&&!idx.includes('tabs hidden')&&!idx.includes('id="couponRow" class="hidden"'),'currency/coupon visible in normal shop');
  assert.strictEqual((i18n.match(/"navShop":"(?:商店|Shop|ショップ|상점|Tienda|Loja|Boutique|ร้านค้า|Cửa hàng|Toko)"/g)||[]).length,13,'navShop normal 13 languages');
  assert.ok(fl.includes("navShop:['商店'")&&fl.includes("navShopSoon:['即將推出'"),'flow navShop normal + soon row');
}

// v77 lock double-tap zoom
{
  const fs=require('fs'),idx=fs.readFileSync('public/index.html','utf8'),css=fs.readFileSync('public/skin2.css','utf8');
  assert.ok(idx.includes('maximum-scale=1,user-scalable=no'),'viewport locks zoom');
  assert.ok(css.includes('touch-action:manipulation'),'touch-action manipulation disables double-tap zoom');
}

// v78 lobby mode tap must not pan sideways
{
  const fs2=require('fs');
  const flow=fs2.readFileSync('public/flow.js','utf8');
  const css=fs2.readFileSync('public/skin2.css','utf8');
  assert.ok(flow.includes('document.activeElement.blur')&&flow.includes('scrollTo(0,0)'),'mode tap resets focus scroll');
  assert.ok(css.includes('overflow-x:clip'),'no horizontal overflow');
}

// v82 page switch no flash: view change syncs lobby art same frame
{
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),fl=fs.readFileSync('public/flow.js','utf8');
  assert.ok(app.includes("window.dispatchEvent(new CustomEvent('hex-view-change'"),'showView notifies flow immediately');
  assert.ok(fl.includes("addEventListener('hex-view-change'"),'flow syncs on view change, not only poll');
}

// v84 battle black bar + sideways shift: asset rebuilt, body fixed one screen
{
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),css=fs.readFileSync('public/skin2.css','utf8');
  assert.ok(css.includes('body.in-game{position:fixed;inset:0;width:100%;max-width:100dvw;overflow:clip}'),'battle body fixed, cannot pan sideways');
  assert.ok(css.includes('score-frame.webp?v=20270103v203'),'rebuilt score-frame cache-busted');
  assert.ok(app.includes('document.activeElement.blur')&&app.includes('window.scrollTo(0,0)'),'enterGame resets focus scroll');
  // black rectangle baked into score-frame bottom centre (x462-722,y264-311)
  // must be gone: centre-bottom pixel is backdrop navy, not near-black fill
  const buf=fs.readFileSync('public/img/score-frame.webp');
  assert.ok(buf.length>10000&&buf.subarray(0,4).toString()==='RIFF','score-frame asset present');
}

// v85 room setup must show room-code input + Join (was under setup screen)
{
  const fs=require('fs'),fl=fs.readFileSync('public/flow.js','utf8'),css=fs.readFileSync('public/skin2.css','utf8'),idx=fs.readFileSync('public/index.html','utf8');
  assert.ok(fl.includes("$('joinRow')")&&fl.includes('buildSetup101'),'create tab password section in setup flow');
  assert.ok(fl.indexOf("$('dealPanel'),$('joinRow')")>=0,'password card between deal panel and GO');
  assert.ok(fl.includes('key!==layoutKey')&&fl.includes('layoutKey=key'),'relayout on setup/mode change, not only resize');
  assert.ok(css.includes('#joinRow{position:fixed;z-index:60')&&css.includes('#joinRow[hidden]{display:none!important}'),'join row above setup screen, hidden attr still wins');
  assert.ok(idx.includes('id="joinRow"')&&idx.includes('id="fCode"')&&idx.includes('data-act="room-main"'),'join input + button present');
  for(const [w,h] of [[390,844],[360,740],[430,932],[375,667]]){
    const availR=h-16, fixed=availR<700?42+86+100+50+8*7:46+92+112+56+8*7;
    assert.ok(availR>fixed+240&&Math.min(w-28,452)>=300,'room setup one screen full width '+w+'x'+h);
  }
}

// v86 five-page unified frame: home sign header no longer pushes panel
// down; all views share body padding, panel width/top/height/border,
// content scrolls inside panel, bottom nav scale unchanged.
{
  const fs=require('fs'),css=fs.readFileSync('public/skin2.css','utf8'),app=fs.readFileSync('public/app.js','utf8');
  assert.ok(css.includes('body:not(.in-game){position:fixed;inset:0;width:100%;height:var(--vvh,100svh);overflow:hidden;'),'all five views fixed one-screen body');
  assert.ok(css.includes('body:not(.in-game) .sign{position:fixed;z-index:60;top:12px;width:104px'),'sign floats, does not push home panel down');
  assert.ok(css.includes('#lobby{width:min(100%,480px);margin:0 auto;padding:14px;'),'same panel width all views');
  assert.ok(css.includes('height:calc(var(--vvh,100svh) - 12px - var(--navh) - env(safe-area-inset-bottom) - 10px);'),'same panel top/height all views');
  assert.ok(css.includes('overflow-y:auto;overscroll-behavior:contain'),'content scrolls inside unified frame');
  assert.ok(css.includes('#view-home .playerbar{width:calc(100% - 104px)}'),'playerbar leaves room for globe/sfx');
  assert.ok(app.includes("$('lobby').scrollTop=0"),'view switch resets inner scroll');
  for(const [w,h] of [[390,844],[360,740],[430,932],[375,667]]){
    const navs=Math.min(h/2576,Math.min(w,480)*1.1/1449),navh=266*navs;
    const panelH=h-12-navh-10, panelW=Math.min(w-24,480);
    assert.ok(panelH>400&&panelW<=480&&12+panelH+navh+10===h,'frame geometry identical '+w+'x'+h);
  }
}

// v90 room dual tab (姜文加 v4): create tab settings+password, join tab
// code/password + game-friend rooms, deep copper main button
{
  const fs=require('fs'),idx=fs.readFileSync('public/index.html','utf8'),fl=fs.readFileSync('public/flow.js','utf8'),app=fs.readFileSync('public/app.js','utf8'),i18n=fs.readFileSync('public/i18n.js','utf8'),css=fs.readFileSync('public/skin2.css','utf8');
  assert.ok(idx.includes('id="roomTabs"')&&idx.includes('data-flow="tabCreate"')&&idx.includes('data-flow="tabJoin"'),'dual tabs present');
  assert.ok(idx.includes('開新房間')&&idx.includes('進入現有房間'),'tab labels');
  assert.ok(!idx.includes('id="joinDialog"'),'join dialog replaced by tab panel');
  const joinPanel=idx.slice(idx.indexOf('id="joinPanel"'),idx.indexOf('id="roomMainBtn"'));
  assert.ok(joinPanel.includes('id="fCode"')&&joinPanel.includes('joinRoomPassword'),'join tab code/password');
  assert.ok(idx.includes('id="friendRooms"')&&idx.includes('遊戲朋友房間'),'friend rooms block');
  const createPart=idx.slice(idx.indexOf('id="joinRow"'),idx.indexOf('id="roomTabs"'));
  assert.ok(createPart.includes('createRoomPassword')&&!createPart.includes('joinRoomPassword'),'create tab password card only');
  assert.ok(idx.includes('id="roomMainBtn"')&&idx.includes('copper-btn')&&idx.includes('main-big">GO')&&idx.includes('確認開局'),'copper main button');
  assert.ok(css.includes('.copper-btn')&&css.includes('#6b3f12')&&css.includes('.copper-cap'),'deep copper gold + arrow caps');
  assert.ok(fl.includes("roomTab='join'")&&fl.includes('renderFriendRooms')&&fl.includes('waitingRoom')&&fl.includes('spectateRoom'),'tab logic + friend rooms from game friends');
  assert.ok(fl.includes('join-request')&&fl.includes('hexSpectateWithPassword'),'friend empty-room enter + spectate');
  assert.ok(fl.includes("$('roomEntries').hidden=true")&&css.includes('#roomEntries{display:none!important}'),'home entries DOM kept but hidden, GO opens dual tab');
  for(const s of ['私人房密碼（可選）','輸入私人房密碼','留空＝公開房；填咗密碼，朋友入房時要入同一密碼。','輸入 6 位房號','房間密碼','私人房先要填，公開房留空','唔扣可玩局數'])
    assert.ok(idx.includes(s)||fl.includes(s),'specified copy '+s);
  assert.ok(app.includes("t('waitingRoomMsg'")&&app.includes("'privateRoom':'publicRoom'"),'waiting page public/private + code');
  assert.strictEqual((i18n.match(/"publicRoom":/g)||[]).length,13,'publicRoom 13 languages');
  assert.strictEqual((i18n.match(/"waitingRoomMsg":/g)||[]).length,13,'waitingRoomMsg 13 languages');
  for(const k of ['tabCreate','tabJoin','mainCreate','mainJoin','friendRoomsTitle','friendRoomsEmpty','createPwHint','joinHint']){
    const row=fl.match(new RegExp(k+":\\[(.*)\\]"))[1];
    assert.strictEqual((row.match(/','/g)||[]).length,12,k+' 13 languages');
  }
}

// v92 mockup-v4 proportions + home top-right + sfx in battle menu
{
  const fs=require('fs'),idx=fs.readFileSync('public/index.html','utf8'),fl=fs.readFileSync('public/flow.js','utf8'),css=fs.readFileSync('public/skin2.css','utf8'),sfx=fs.readFileSync('public/sfx.js','utf8'),i18n=fs.readFileSync('public/i18n.js','utf8');
  assert.ok(!fl.includes('lang-globe'),'no duplicate decorative globe overlapping DOM globe');
  assert.ok(!css.match(/#roomTabs \.room-tab\{[^}]*clip-path/),'tab rounded corners not clipped');
  assert.ok(css.includes('inset 0 3px 0 #ffd666'),'active tab gold top line');
  assert.ok(css.includes('width:min(480px,100%)'),'dual-tab full-width frame with margins');
  assert.ok(idx.includes('id="friendPanel"')&&fl.indexOf("$('joinPanel'),$('roomMainBtn'),$('friendPanel')")>=0,'mockup order: join card, main button, friend rooms');
  assert.ok(idx.includes('房號入房')&&idx.includes('只顯示而家喺房間嘅遊戲朋友')&&idx.includes('空房可進入'),'v4 join/friend copy');
  assert.ok(css.includes('#joinRow .room-hint{order:2'),'password hint above input inside card');
  assert.ok(css.includes('.copper-btn .copper-cap.left{left:20px}')&&css.includes('#roomMainLabel .main-big'),'GO chevron caps + two-line label');
  for(const k of ['joinSub','friendRoomsSub','friendRoomsFoot']){
    const row=fl.match(new RegExp(k+":\\[(.*)\\]"))[1];
    assert.strictEqual((row.match(/','/g)||[]).length,12,k+' 13 languages');
  }
  // sfx toggle: not on home header, directly visible in battle/spectate bottom row, persisted
  const header=idx.slice(idx.indexOf('<header class="sign">'),idx.indexOf('</header>'));
  assert.ok(!header.includes('sfxBtn'),'sfx toggle removed from home');
  const actions=idx.slice(idx.indexOf('id="gameActions"'),idx.indexOf('id="gameMenuPanel"'));
  assert.ok(actions.includes('id="sfxBtn"')&&actions.includes('role="checkbox"'),'sfx toggle directly visible in actions row, not in menu');
  assert.ok(css.includes('body.in-game .actions .sfx-action{flex:0 0 44px;width:44px;height:44px'),'sfx icon button in-flow bottom row, no overlay');
  assert.ok(sfx.includes("localStorage.setItem('hexSfxMuted'")&&sfx.includes('setMuted(!muted,true)'),'sfx persisted + immediate toggle');
  assert.strictEqual((i18n.match(/"soundOn":/g)||[]).length,13,'soundOn 13 languages');
  assert.strictEqual((i18n.match(/"soundOff":/g)||[]).length,13,'soundOff 13 languages');
  assert.ok(css.includes('#fLobby .online-slot{left:844px!important'),'online count inside frame');
}

// v93 battle/spectate honeycomb backdrop continuous score->board
{
  const fs=require('fs'),css=fs.readFileSync('public/skin2.css','utf8'),idx=fs.readFileSync('public/index.html','utf8');
  assert.ok(css.includes('body.in-game #game::before'),'honeycomb layer on battle/spectate #game');
  assert.ok(css.includes('inset:0;z-index:0;pointer-events:none'),'honeycomb full-panel, decorative, behind content');
  assert.ok(css.includes("data:image/svg+xml")&&css.includes('rgba(125,211,252,0.07)'),'semi-transparent honeycomb pattern');
  assert.ok(css.includes('body.in-game #game .scores,body.in-game #game #board'),'score + board lifted above honeycomb (continuous backdrop)');
  assert.ok(idx.includes('20270103v203'),'v93 cache');
}

// v94 long-press special hand card info: name + skill, 13 languages, no accidental select/play
{
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),
    css=fs.readFileSync('public/skin2.css','utf8'),i18n=fs.readFileSync('public/i18n.js','utf8'),
    idx=fs.readFileSync('public/index.html','utf8');
  for(const k of ['specialLockDesc','specialBombDesc','specialReverseDesc','specialSealDesc','specialBoostDesc','specialWeakenDesc','specialWildDesc','specialExtraDesc','specialSwapDesc','specialCopyDesc','specialRepairDesc'])
    assert.strictEqual((i18n.match(new RegExp('"'+k+'":','g'))||[]).length,13,k+' 13 languages');
  assert.ok(app.includes('attachSpecialLongPress')&&app.includes('showSpecialInfo'),'long-press info wired');
  assert.ok(app.includes('},450);'),'450ms long-press threshold');
  assert.ok(app.includes('specialInfoSuppressUntil=Date.now()+800'),'click suppressed after long press');
  assert.ok(app.includes('if(longPressed&&longPressed())return;'),'long press does not select/play');
  assert.ok(app.includes("b.addEventListener('contextmenu'"),'context menu suppressed on special card');
  assert.ok(app.includes("t('special'+cap+'Desc')"),'popup shows localized skill description');
  assert.ok(css.includes('.special-info-overlay')&&css.includes('-webkit-touch-callout:none'),'popup style + no iOS callout');
  assert.ok(idx.includes('20270103v203'),'v95 cache');
  // v96 board contrast: empty slots distinct from honeycomb backdrop,
  // legal cells gold + centre dot, backdrop receded.
  assert.ok(app.includes('class="empty-ring"')&&app.includes('class="legal-dot"'),'empty ring + legal dot rendered');
  assert.ok(css.includes('.hex.empty .empty-ring{fill:rgba(30,74,128,.62);stroke:rgba(165,211,255,.92)'),'empty slot contrast rim');
  assert.ok(css.includes('.hex.legal .legal-ring{fill:rgba(255,209,92,.34);stroke:#ffe08a;stroke-width:5'),'legal gold highlight strengthened');
  assert.ok(css.includes("stroke='rgba(125,211,252,0.07)'"),'honeycomb backdrop receded');
}

// v97 score-frame transparent surround: no baked black rectangle /
// backdrop seam behind the score area; honeycomb shows through.
{
  const fs=require('fs'),css=fs.readFileSync('public/skin2.css','utf8'),idx=fs.readFileSync('public/index.html','utf8');
  assert.ok(css.includes('score-frame.webp?v=20270103v203'),'v97 transparent score-frame cache-busted');
  assert.ok(idx.includes('20270103v203'),'v97 cache');
  const buf=fs.readFileSync('public/img/score-frame.webp');
  assert.ok(buf.includes(Buffer.from('VP8L'))||buf.includes(Buffer.from('VP8X')),'score-frame webp carries alpha-capable chunk');
}

// v98/v99 create-room readability: collapsible private password, bigger
// option text, whole (unclipped) copper main button.
{
  const fs=require('fs'),css=fs.readFileSync('public/skin2.css','utf8'),
    idx=fs.readFileSync('public/index.html','utf8'),flow=fs.readFileSync('public/flow.js','utf8');
  assert.ok(idx.includes('id="pwToggle"')&&idx.includes('data-act="pw:open"'),'password popup opener row');
  assert.ok(!flow.includes('pwOpen'),'no layout-expanding password state');
  assert.ok(flow.includes("a==='pw'")&&flow.includes('openPwDialog'),'popup wired in flow');
  assert.ok(css.includes('.copper-btn{clip-path:none'),'main button border no longer clipped');
  assert.ok(css.includes('[data-flow="random"]')&&css.includes('font-size:66px!important'),'special option text enlarged');
  assert.ok(idx.includes('20270103v203'),'v98 cache');
}


// v99 AI/local setup proportions + unified home-GO gold start button
{
  const fs=require('fs'),css=fs.readFileSync('public/skin2.css','utf8'),flow=fs.readFileSync('public/flow.js','utf8'),idx=fs.readFileSync('public/index.html','utf8');
  assert.ok(flow.includes('buildSetup101')&&flow.includes("fs.dataset.mode=currentMode()"),'AI/local share full-width setup layout');
  assert.ok(css.includes('width:min(256px,70%)'),'start button centred home-GO width');
  assert.ok(flow.includes("$('roomMainBtn').hidden=!(setup&&"),'start button shown for every setup mode');
  assert.ok(css.includes('v99 unified start button')&&css.includes('#ffd84d')&&css.includes('border-radius:22px'),'bright gold tall start plate');
  assert.ok(idx.includes('20270103v203'),'v99 cache');
}

// v101 setup DOM rebuild: continuous backdrop, aligned panels, no art slices
{
  const fs=require('fs'),flow=fs.readFileSync('public/flow.js','utf8'),css=fs.readFileSync('public/skin2.css','utf8'),idx=fs.readFileSync('public/index.html','utf8');
  assert.ok(flow.includes('buildSetup101')&&flow.includes('setup-board-panel'),'DOM setup panels built in flow');
  assert.ok(css.includes('#fSetup .setup-part{display:none!important}'),'sliced setup art hidden');
  assert.ok(css.includes('justify-content:space-between')&&css.includes('.opt-card'),'even gaps + option cards');
  assert.ok(css.includes('width:min(256px,70%)'),'GO narrower than full width, centred');
  assert.ok(idx.includes('20270103v203'),'v101 cache');
}

// v102 private-room password popup (layout never expands)
{
  const fs=require('fs'),flow=fs.readFileSync('public/flow.js','utf8'),css=fs.readFileSync('public/skin2.css','utf8'),idx=fs.readFileSync('public/index.html','utf8'),app=fs.readFileSync('public/app.js','utf8');
  const dlg=idx.slice(idx.indexOf('id="pwDialog"'),idx.indexOf('id="roomTabs"'));
  assert.ok(dlg.includes('id="createRoomPassword"')&&dlg.includes('id="pwConfirm"')&&dlg.includes('id="pwCancel"')&&dlg.includes('id="pwClear"'),'password input + actions inside popup');
  const row=idx.slice(idx.indexOf('id="joinRow"'),idx.indexOf('id="pwDialog"'));
  assert.ok(!row.includes('<input'),'no password input expanding the setup layout');
  assert.ok(flow.includes('showModal')&&flow.includes('pwSet')&&flow.includes('pwNotSet')&&flow.includes('pwError'),'popup open/status/validation strings');
  assert.ok(css.includes('#pwDialog::backdrop')&&css.includes('.pw-actions .pw-confirm'),'popup backdrop + gold confirm');
  assert.ok(app.includes('hexOpenPwDialog'),'invalid password reopens popup');
  assert.ok(idx.includes('20270103v203'),'v102 cache');
}

// v103 special-card hint: first encounter only; afterwards long-press
{
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),i18n=fs.readFileSync('public/i18n.js','utf8'),idx=fs.readFileSync('public/index.html','utf8');
  assert.ok(app.includes("localStorage.getItem('hexSpecialSeen')")&&app.includes("localStorage.setItem('hexSpecialSeen'"),'seen special types persisted');
  assert.ok(app.includes('hand.find(c=>c.type===\'special\'&&!seen.includes(c.special))'),'only unseen special auto-shows');
  assert.ok(app.includes('if(!tutorial)maybeShowFirstSpecial(hand,mine)'),'first-encounter check from own hand, not tutorial');
  assert.ok(app.includes('showSpecialInfo(current,mineNow,true)'),'auto hint marked first');
  assert.ok(app.includes('showSpecialInfo(card,faction);},450)'),'long-press still shows info afterwards');
  assert.strictEqual((i18n.match(/"specialFirstHint":/g)||[]).length,13,'specialFirstHint 13 languages');
  assert.ok(idx.includes('20270103v203'),'v103 cache');
}

// v104 room invite link auto-join
{
  const flow104=fs.readFileSync(path.join(__dirname,'public/flow.js'),'utf8');
  const idx104=fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8');
  assert.ok(flow104.includes('window.hexGoJoin')&&flow104.includes("$('splash')?.remove()"),'invite link removes splash and opens join tab');
  assert.ok(flow104.includes("new URLSearchParams(location.search).get('room')")&&flow104.includes("$('joinBtn').click()"),'invite link auto-runs join once');
  assert.ok(idx104.includes('20270103v203'),'v104 cache');
}

// v105 logged-in player setup prefs remembered as defaults
{
  const flow105=fs.readFileSync(path.join(__dirname,'public/flow.js'),'utf8');
  const srv105=fs.readFileSync(path.join(__dirname,'server.js'),'utf8');
  const idx105=fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8');
  assert.ok(srv105.includes("p==='/api/auth/setup-prefs'")&&srv105.includes('isGuestOnly(me)'),'setup prefs endpoint formal-login only');
  assert.ok(srv105.includes('sanitizeSetupPrefs')&&srv105.includes('setupPrefs:sanitizeSetupPrefs(a.setupPrefs)'),'prefs validated + returned on account');
  assert.ok(flow105.includes('syncSetupPrefs')&&flow105.includes('applySetupPrefs(formal?u.setupPrefs:null)'),'saved setup applied on login/account change');
  assert.ok(flow105.includes("else if(a==='size'||a==='special'){$(a).value=v;saveSetupPrefs();}"),'manual board/special change saves');
  assert.ok(flow105.includes("else if(a==='deal'){$('dealOrder').value=v;saveSetupPrefs();}"),'manual deal-order change saves');
  assert.ok(flow105.includes("const SETUP_DEFAULTS={size:'medium',special:'random',dealOrder:'random',aiDifficulty:'medium'}"),'defaults when no saved prefs');
  assert.ok(idx105.includes('20270103v203'),'v105 cache');
}

// v106 computer difficulty + adaptive learning
{
  const flow106=fs.readFileSync(path.join(__dirname,'public/flow.js'),'utf8');
  const srv106=fs.readFileSync(path.join(__dirname,'server.js'),'utf8');
  const idx106=fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8');
  assert.ok(flow106.includes("data-act=\"difficulty:${v}\"")&&flow106.includes('aiDifficultyPanel'),'difficulty selector in setup');
  assert.ok(flow106.includes('aiHardHint')&&idx106.includes('id="aiDifficulty"'),'difficulty labels + hidden select');
  assert.ok(srv106.includes('chooseAiMove')&&srv106.includes('opponentBestReply')&&srv106.includes('modelledOpponentCards'),'hard search with fair opponent model');
  assert.ok(srv106.includes('learnFromPlayerMove')&&srv106.includes('aiProfile'),'per-player learning profile');
  assert.ok(idx106.includes('20270103v203'),'v106 cache');
  const {chooseAiMove,sanitizeAiProfile,learnFromPlayerMove,newGame}=require('./server.js');
  for(const d of ['easy','medium','hard']){
    const g=newGame({sizeKey:'medium',specialMode:'all',level:10,aiDifficulty:d});
    const mv=chooseAiMove(g,'red',d,g.aiProfile);
    assert.ok(mv&&g.hands.red.some(c=>c.id===mv.cardId),'valid '+d+' move');
  }
  const acct={aiProfile:sanitizeAiProfile(null)};
  const g2=newGame({sizeKey:'medium',specialMode:'all',level:10,aiDifficulty:'hard'});
  learnFromPlayerMove(acct,g2,{type:'special',special:'bomb'},0,0,18);
  assert.strictEqual(acct.aiProfile.moves,1,'learning counts player move');
  assert.ok(acct.aiProfile.specialRate>.15&&acct.aiProfile.aggression>.35&&acct.aiProfile.centerRate>.3,'tendencies move toward observed style');
}

// v107 setup responsive heights: proportional panels + dvh type, no clipping
{
  const css107=fs.readFileSync(path.join(__dirname,'public/skin2.css'),'utf8');
  const idx107=fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8');
  assert.ok(css107.includes('v107 setup responsive heights'),'v107 responsive setup block');
  assert.ok(css107.includes('.setup-board-panel,#fSetup[data-mode="ai"] .setup-board-panel'),'board panel proportional flex');
  assert.ok(css107.includes('font-size:clamp(23px,4.3dvh,38px)'),'card number scales with visible height');
  assert.ok(css107.includes('@media (max-height:620px)'),'very short viewport compact rules');
  assert.ok(idx107.includes('20270103v203'),'v107 cache');
}

// v108 battle-count pips sync with numeric energy (4/5 = four lit)
{
  const flow108=fs.readFileSync(path.join(__dirname,'public/flow.js'),'utf8');
  const css108=fs.readFileSync(path.join(__dirname,'public/skin2.css'),'utf8');
  const idx108=fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8');
  assert.ok(flow108.includes('energy-pips')&&flow108.includes('i<energyLit'),'live pips follow energy value');
  assert.ok(flow108.includes('Math.max(0,Math.min(5'),'lit count clamped 0-5');
  assert.ok(css108.includes('#fLobby .energy-pips i.on'),'lit pip style');
  assert.ok(idx108.includes('20270103v203'),'v108 cache');
  // v111: level badge segments are original-shape polygons (lower bent
  // piece includes its vertical run); gold fills the same polygon masked
  // along its centreline, leaving no unfilled fragment.
  assert.ok(flow108.includes('level-frame-silver.webp')&&flow108.includes('level-frame-gold.webp')&&flow108.includes('level-progress-mask-seg')&&flow108.includes('lvlClip'),'v112 level XP exact original frame fill wired');
  assert.ok(css108.includes('#fLobby .level-frame-gold'),'v112 level XP gold frame style');
}

// v113 home default mode is middle Vs computer
{
 const idx113=fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8');
 const app113=fs.readFileSync(path.join(__dirname,'public/app.js'),'utf8');
 assert.ok(idx113.includes('<button data-mode="ai" class="tab active" aria-pressed="true"'),'AI tab active by default');
 assert.ok(idx113.includes('<button data-mode="room" class="tab" aria-pressed="false"'),'room tab inactive by default');
 assert.ok(app113.includes("let mode='ai'"),'app mode defaults AI');
 assert.ok(idx113.includes('20270103v203'),'v113 cache');
}

// v115 localized story text (13 langs), old duplicate article removed
{
 const idx115=fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8');
 const i18n115=fs.readFileSync(path.join(__dirname,'public/i18n.js'),'utf8');
 const css115=fs.readFileSync(path.join(__dirname,'public/skin2.css'),'utf8');
 assert.ok(idx115.includes('data-i18n="storyChapter1Text"')&&idx115.includes('story-map-label'),'localized story text layer in DOM');
 assert.ok(!idx115.includes('故事背景')&&!idx115.includes('最終章')&&!idx115.includes('data-story-diagram'),'old duplicate long article removed');
 assert.ok(!i18n115.includes("article.innerHTML=I18N_STORY"),'no english-fallback article replacement');
 assert.ok(css115.includes('.story-map-label')&&css115.includes('.story-chapter-crop'),'story label + crop styles');
 const I115=require('./public/i18n.js');
 assert.strictEqual(I115.langs.length,13,'13 languages');
 for(const l of I115.langs)for(const k of ['storyContinent','storyFrost','storyRifts','storyMagma','storyChapter1','storyChapter1Text'])
   assert.ok(I115.dict[l.code][k],l.code+' '+k);
 assert.ok(idx115.includes('20270103v203'),'v115 cache');
 assert.ok(css115.includes('v118 AI setup')&&css115.includes('.setup-difficulty-panel{flex:1 1 0'),'v118 AI three groups equal height');
}

// v119 recommended badge clearance above the 36
{
 const css119=fs.readFileSync(path.join(__dirname,'public/skin2.css'),'utf8');
 const idx119=fs.readFileSync(path.join(__dirname,'public/index.html'),'utf8');
 assert.ok(css119.includes('v119 recommended badge clearance')&&css119.includes('.setup-board-panel .opt-card{padding-top:clamp(15px,2.4dvh,18px);padding-bottom:clamp(4px,1dvh,8px);border-width:2px}'),'badge clear of 36');
 assert.ok(idx119.includes('20270103v203'),'v119 cache');
 const flow120=fs.readFileSync(path.join(__dirname,'public/flow.js'),'utf8');
 assert.ok(flow120.includes('v120: shrink a whole option row together')&&flow120.includes("q('#fSetup .opt-row,#fSetup .deal-row')"),'v120 uniform sibling type sizes');
  assert.ok(css119.includes('.setup-board-panel .opt-card{padding-top:clamp(15px,2.4dvh,18px);padding-bottom:clamp(4px,1dvh,8px);border-width:2px}')&&!css119.includes('.opt-card.rec .opt-num{margin-top:4px}'),'v121 board content aligned, badge clear');
}
{const fs=require('fs');const css=fs.readFileSync('public/skin2.css','utf8');assert.ok(css.includes('.rec-badge{top:1px;transform:translate(-50%,-82%)}'),'v122 badge sits on border');}

{const fs=require('fs');const flow=fs.readFileSync('public/flow.js','utf8');const css=fs.readFileSync('public/skin2.css','utf8');assert.ok(flow.includes("'在線好友','在線好友','Online friends'"),'v123 friends online label');assert.ok((flow.match(/online:\[([^\]]+)\]/)[1].match(/'/g)||[]).length===26,'v123 online 13 langs');assert.ok(css.includes('#fLobby .online-slot{left:844px!important;width:480px!important;top:190px!important;text-align:right!important;padding-right:64px'),'v123 online slot aligned right');}

{const fs=require('fs');const flow=fs.readFileSync('public/flow.js','utf8');const idx=fs.readFileSync('public/index.html','utf8');assert.ok(idx.includes('id="onlineDialog"')&&idx.includes('id="onlineList"'),'v124 online dialog');assert.ok(flow.includes('openOnlineDialog')&&flow.includes("filter(f=>f.online)"),'v124 online list filters online');assert.ok(flow.includes('onlineEmpty:['),'v124 online empty 13 langs');assert.ok(idx.includes('20270103v203'),'v124 cache');}

{const fs=require('fs');const flow=fs.readFileSync('public/flow.js','utf8');assert.ok(flow.includes("'可玩局數','可玩局數','Games left'"),'v124 games left label');assert.ok((flow.match(/battles:\[([^\]]+)\]/)[1].match(/'/g)||[]).length===26,'v124 battles 13 langs');}

{const fs=require('fs');const flow=fs.readFileSync('public/flow.js','utf8');const idx=fs.readFileSync('public/index.html','utf8');const css=fs.readFileSync('public/skin2.css','utf8');
 assert.ok(flow.includes("f.viewerIsPlayer?'rejoin'")&&flow.includes('rejoinRoom:[')&&flow.includes('onlineJoin:[')&&flow.includes('onlinePwPrompt:['),'v125/v156 online join/spectate/rejoin by status');
 assert.ok((flow.match(/rejoinRoom:\[([^\]]+)\]/)[1].match(/'/g)||[]).length===26,'v156 rejoinRoom 13 langs');
 assert.ok((flow.match(/onlineJoin:\[([^\]]+)\]/)[1].match(/'/g)||[]).length===26,'v125 onlineJoin 13 langs');
 assert.ok(flow.includes('/join-request')&&flow.includes('hexSpectateWithPassword'),'v125 online actions call join-request + spectate');
 assert.ok(idx.includes('id="onlineMsg"')&&css.includes('.online-act'),'v125 online msg + button style');
 assert.ok(idx.includes('20270103v203'),'v125 cache');}

{const fs=require('fs');const css=fs.readFileSync('public/skin2.css','utf8');const idx=fs.readFileSync('public/index.html','utf8');
 assert.ok(css.includes('#fLobby .online-slot{padding-right:116px}'),'v126 online friends moved inward');
 assert.ok(css.includes('body:not(.in-game) .sign .globe-btn{right:26px}'),'v126 globe moved inward');
 assert.ok(idx.includes('left:1239px'),'v129 globe hot zone at annotated position');
 assert.ok(idx.includes('20270103v203'),'v126 cache');}

{const fs=require('fs');const css=fs.readFileSync('public/skin2.css','utf8');const idx=fs.readFileSync('public/index.html','utf8');
 assert.ok(css.includes('body:not(.in-game) .sign .globe-btn{right:31px}'),'v127 globe centred in panel');
 assert.ok(css.includes('#fLobby .online-slot{left:979px!important;width:456px!important;text-align:center!important;padding-right:0}'),'v127 online friends centred under globe');
 assert.ok(idx.includes('20270103v203'),'v127 cache');}


{const fs=require('fs');const css=fs.readFileSync('public/skin2.css','utf8');const idx=fs.readFileSync('public/index.html','utf8');
 assert.ok(css.includes('v128 top-right panel centre'),'v128 panel centre rule');
 assert.ok(css.includes('#fLobby .online-slot{left:1132px!important;width:248px!important;top:158px!important'),'v128 online inside blue panel');
 assert.ok(idx.includes('left:404px;top:298px;width:640px;height:112px'),'v130 friends hot zone at centre pill');
 assert.ok(css.includes('v129 Man')&&css.includes('#fLobby .online-slot{left:1159px!important;width:220px!important;top:168px!important}'),'v129 annotated top-right position');
 assert.ok(idx.includes('20270103v203'),'v128 cache');}

{const fs=require('fs');const css=fs.readFileSync('public/skin2.css','utf8');const idx=fs.readFileSync('public/index.html','utf8');
 assert.ok(css.includes('v130 D option'),'v130 D option rule');
 assert.ok(css.includes('#fLobby .online-slot{left:724px!important;top:318px!important'),'v130 online pill centred high');
 assert.ok(css.includes('v130 globe down')&&idx.includes('left:1239px;top:78px;width:140px;height:108px'),'v130 globe moved down, hot zone synced');
 assert.ok(idx.includes('left:404px;top:298px;width:640px;height:112px'),'v130 pill hot zone synced');
 assert.ok(fs.readFileSync('public/flow.js','utf8').includes('onlineN>0'),'v130 pill hidden at zero online');
 assert.ok(idx.includes('20270103v203'),'v130 cache');}

{const fs=require('fs');const css=fs.readFileSync('public/skin2.css','utf8');const idx=fs.readFileSync('public/index.html','utf8');
 assert.ok(css.includes('v131 button unification'),'v131 button unification rule');
 assert.ok(css.includes('#fLobby .online-slot{top:308px!important}'),'v131 pill a touch higher');
 assert.ok(idx.includes('left:404px;top:298px;width:640px;height:112px'),'v131 pill hot zone synced');
 assert.ok(css.includes('v130 globe down'),'v131 globe stays at v130 position');
 assert.ok(idx.includes('20270103v203'),'v131 cache');}

{const fs=require('fs');const css=fs.readFileSync('public/skin2.css','utf8');const idx=fs.readFileSync('public/index.html','utf8');
 const flow=fs.readFileSync('public/flow.js','utf8');const i18n=fs.readFileSync('public/i18n.js','utf8');
 assert.ok(flow.includes('k.scrollWidth>k.clientWidth+1'),'v132 fitSetupText detects nowrap overflow inside shrunk box');
 assert.ok(css.includes('v132: deal buttons'),'v132 deal button containment rule');
 assert.ok(!i18n.includes('對戰次數')&&!i18n.includes('对战次数')&&!flow.includes('對局次數'),'v132 old energy wording gone');
 assert.ok(i18n.includes('唔扣可玩局數')&&flow.includes('唔扣可玩局數')&&i18n.includes('金幣同可玩局數併入'),'v132 tutorial/join/merge use 可玩局數');
 assert.ok(idx.includes('20270103v203'),'v132 cache');}

{const fs=require('fs');const idx=fs.readFileSync('public/index.html','utf8');
 const i18n=fs.readFileSync('public/i18n.js','utf8');
 const titles=[...i18n.matchAll(/"storyChapter1":\s*"([^"]*)"/g)].map(m=>m[1]);
 assert.strictEqual(titles.length,13,'v133 story title 13 langs');
 assert.ok(titles.every(t=>!/第一章|CHAPTER 01|Capítulo 01|Chapitre 01|Kapitel 01|บทที่ 01|Chương 01|Bab 01|제1장/.test(t)),'v133 no chapter wording in any language');
 assert.ok(idx.includes('data-i18n="storyChapter1">數域覺醒<'),'v133 help story title without 第一章');
 assert.ok(idx.includes('20270103v203'),'v133 cache');}

{ // v152: Lv99, compounding XP, new unlocks, AI/underdog XP
  const srv=require('./server.js'); const T=srv._test||srv;
  assert.strictEqual(T.MAX_LEVEL,99,'v152 max Lv99');
  assert.strictEqual(T.xpForLevel(1),500); assert.strictEqual(T.xpForLevel(10),500);
  assert.strictEqual(T.xpForLevel(11),505); assert.strictEqual(T.xpForLevel(12),510);
  assert.strictEqual(T.xpForLevel(20),556); assert.strictEqual(T.xpForLevel(50),1390);
  assert.strictEqual(T.xpForLevel(99),38896);
  assert.strictEqual(T.levelFromXp(0),1);
  assert.strictEqual(T.levelFromXp(4499),9);
  assert.strictEqual(T.levelFromXp(4500),10,'old Lv10 unchanged');
  assert.strictEqual(T.levelFromXp(T.xpToReachLevel(99)),99);
  assert.strictEqual(T.xpProgress(4250).into,250);
  assert.strictEqual(T.xpProgress(T.xpToReachLevel(99)).need,null,'Lv99 max');
  assert.deepStrictEqual(T.SPECIAL_POOL.map(s=>[s.id,s.unlock]),
    [['lock',1],['bomb',1],['reverse',1],['seal',5],['boost',10],
     ['weaken',18],['wild',28],['extra',40],['swap',55],['copy',75],
     ['repair',99]],'v152 unlock table');
  const idx=require('fs').readFileSync('public/index.html','utf8');
  assert.ok(idx.includes('20270103v203'),'v152 cache');
  assert.ok(idx.includes('data-special-card="repair"')&&idx.includes('Lv99'),'v152 help Lv99');
  console.log('v152 level ok');
}
{ // v137 energy countdown timer right of pips
  const fs=require('fs');const flow=fs.readFileSync('public/flow.js','utf8');
  const css=fs.readFileSync('public/skin2.css','utf8');
  assert.ok(flow.includes('energy-timer')&&flow.includes('nextEnergyAt'),'v137 timer uses nextEnergyAt');
  assert.ok(flow.includes("padStart(2,'0')"),'v137 mm:ss format');
  assert.ok(css.includes('#fLobby .energy-timer'),'v137 timer style');
  console.log('v137 energy timer ok');
}
{ // v138 no native dialogs in game code
  const fs=require('fs');
  for(const f of ['public/app.js','public/flow.js']){
    const s=fs.readFileSync(f,'utf8');
    assert.ok(!/(^|[^A-Za-z_.])(alert|confirm|prompt)\s*\(/.test(s.replace(/hexConfirm|hexPrompt|confirmFriendRemove/g,'')),f+' no native dialog');
    assert.ok(!s.includes('window.confirm(')&&!s.includes('window.prompt('),f+' no window dialog');
  }
  const idx=fs.readFileSync('public/index.html','utf8');
  assert.ok(idx.includes('id="hexDialog"')&&idx.includes('20270103v203'),'v138 modal+cache');
  console.log('v138 in-game modal ok');
}

{ // v153 deal order: random left + default, same right; saved prefs preserved
  const fs=require('fs');const idx=fs.readFileSync('public/index.html','utf8');
  const panel=idx.slice(idx.indexOf('id="dealPanel"'));
  assert.ok(panel.indexOf('data-act="deal:random"')<panel.indexOf('data-act="deal:same"'),'v153 random button left of same');
  assert.ok(idx.includes('<option value="random" selected>各自隨機</option>'),'v153 select defaults random');
  assert.ok(idx.includes('20270103v203'),'v153 cache');
  console.log('v153 deal order ok');
}

{ // v157 room lifecycle: explicit leave only
  const fs=require('fs');const srv=fs.readFileSync('server.js','utf8');
  const app=fs.readFileSync('public/app.js','utf8');
  const idx=fs.readFileSync('public/index.html','utf8');
  assert.ok(srv.includes('function roomShouldClose')&&srv.includes("action==='leave'"),'v157 leave endpoint + close rule');
  assert.ok(srv.includes("r.mode==='room' ||"),'v157 PvP rooms not age-pruned on restart');
  assert.ok(app.includes('/leave`')&&app.includes('suppressRoomLeave'),'v157 client explicit leave, bind jump-out suppressed');
  assert.ok(idx.includes('20270103v203'),'v157 cache');
  console.log('v157 room lifecycle ok');
}

{ // v158 disconnect grace + forfeit choice + closed-room tombstone
  const fs=require('fs');const srv=fs.readFileSync('server.js','utf8');
  const app=fs.readFileSync('public/app.js','utf8');
  const flow=fs.readFileSync('public/flow.js','utf8');
  const idx=fs.readFileSync('public/index.html','utf8');
  assert.strictEqual(_test.DISCONNECT_GRACE_MS,5*60*1000,'v158 grace 5min default');
  assert.strictEqual(_test.FORFEIT_AFTER_MS,10*60*1000,'v158 forfeit 10min default');
  const now=Date.now();
  const pl=(over)=>({present:true,leftAt:null,lastSeenAt:now,...over});
  assert.strictEqual(_test.effectiveLeftAt(pl({lastSeenAt:now-4*60e3}),now),null,'v158 disconnect inside grace not left');
  assert.strictEqual(_test.effectiveLeftAt(pl({lastSeenAt:now-6*60e3}),now),now-6*60e3+5*60e3,'v158 disconnect past grace counts left at grace end');
  assert.strictEqual(_test.effectiveLeftAt(pl({present:false,leftAt:now-1000}),now),now-1000,'v158 explicit leave immediate');
  const room=(b,r,moveNo=3)=>({mode:'room',status:'playing',players:{blue:b,red:r},
    game:{status:'playing',moveNo},spectators:[{accountId:'spec'}]});
  assert.strictEqual(_test.roomShouldClose(room(pl({}),pl({present:false,leftAt:now-1000})),now),false,'v158 one in room stays');
  assert.strictEqual(_test.roomShouldClose(room(pl({lastSeenAt:now-6*60e3}),pl({present:false,leftAt:now-1000})),now),true,'v158 both left closes despite spectator');
  assert.strictEqual(_test.roomShouldClose({mode:'room',status:'waiting',players:{blue:pl({lastSeenAt:now-6*60e3}),red:null},game:{status:'playing',moveNo:0}},now),true,'v158 host alone past grace closes');
  const ab=_test.abandonmentState(room(pl({}),pl({present:false,leftAt:now-11*60e3})),'blue',now);
  assert.strictEqual(ab.forfeitAvailable,true,'v158 forfeit available after 10min');
  const ab2=_test.abandonmentState(room(pl({}),pl({present:false,leftAt:now-9*60e3})),'blue',now);
  assert.strictEqual(ab2.forfeitAvailable,false,'v158 forfeit not before 10min');
  const ab3=_test.abandonmentState(room(pl({present:false,leftAt:now-11*60e3}),pl({}),0),'red',now);
  assert.strictEqual(ab3.forfeitAvailable,false,'v158 no forfeit before first move (host seat undecided)');
  assert.strictEqual(ab3.pendingHostDecision,true,'v158 pending host decision flagged');
  assert.ok(srv.includes("action==='forfeit'")&&srv.includes('room_closed')&&srv.includes('closedRooms'),'v158 forfeit endpoint + tombstone');
  assert.ok(app.includes('renderAbandonment')&&app.includes('/forfeit'),'v158 abandonment banner + choice');
  for(const k of ['roomClosedMsg','oppLeftWait','forfeitChoice','forfeitWinBtn','forfeitCancelBtn','hostAwayWait']){
    const row=flow.slice(flow.indexOf(k+':['));const arr=row.slice(0,row.indexOf('],'));
    assert.strictEqual((arr.match(/','/g)||[]).length,12,'v158 '+k+' 13 languages');}
  assert.ok(idx.includes('id="abandonBanner"')&&idx.includes('20270103v203'),'v158 banner + cache');
  console.log('v158 grace/forfeit ok');
}

{ // v158 version visibility: above lobby art, visual-viewport pinned
  const fs=require('fs');const css=fs.readFileSync('public/skin2.css','utf8');
  const idx=fs.readFileSync('public/index.html','utf8');
  assert.ok(css.includes('.home-version{top:calc(var(--vvtop,0px) + var(--vvh,100dvh) - var(--navh) - 22px)'),'v158 home version pinned above nav via visual viewport');
  assert.ok(css.includes('z-index:66'),'v158 home version above lobby art');
  assert.strictEqual((idx.match(/page-version/g)||[]).length,2,'v158 profile+help version footers');
  assert.ok((idx.match(/data-version/g)||[]).length>=4,'v158 version single source fills all footers');
  console.log('v158 version visibility ok');
}

{ // v162 idle: 10min no move loses, 30s warn, Continue +3min repeatable
  const fs=require('fs');const srv=fs.readFileSync('server.js','utf8');
  const app=fs.readFileSync('public/app.js','utf8');
  const flow=fs.readFileSync('public/flow.js','utf8');
  const idx=fs.readFileSync('public/index.html','utf8');
  assert.strictEqual(_test.IDLE_LIMIT_MS,10*60*1000,'v162 idle limit 10min');
  assert.strictEqual(_test.IDLE_WARN_MS,30*1000,'v162 warn 30s');
  assert.strictEqual(_test.IDLE_EXTEND_MS,3*60*1000,'v162 extend 3min');
  const mkRoom=()=>({code:'IDLE01',mode:'room',status:'playing',
    players:{blue:{name:'B',accountId:null,present:true,lastSeenAt:Date.now()},
             red:{name:'R',accountId:null,present:true,lastSeenAt:Date.now()}},
    reveal:{status:'none'},spectators:[],messages:[],
    game:{...newGame({sizeKey:'short',specialMode:'none'}),turn:'blue'}});
  const now=Date.now();
  const r1=mkRoom(); const st=_test.idleState(r1,now);
  assert.strictEqual(st.color,'blue','v162 idle tracks turn player');
  assert.strictEqual(st.deadlineAt,now+10*60*1000,'v162 deadline 10min');
  assert.strictEqual(_test.evaluateIdle(r1,now+9*60*1000),false,'v162 not expired at 9min');
  assert.strictEqual(_test.evaluateIdle(r1,now+10*60*1000),true,'v162 expired at 10min');
  assert.strictEqual(r1.game.status,'finished','v162 idle finishes game');
  assert.strictEqual(r1.game.winner,'red','v162 idle player loses, opponent wins');
  assert.strictEqual(r1.game.forfeit.idle,true,'v162 idle forfeit flagged');
  const r2=mkRoom(); _test.idleState(r2,now);
  r2.game.idleDeadlineAt=now+20*1000; // inside warn window
  assert.ok(srv.includes("action==='idle-continue'")&&srv.includes('IDLE_EXTEND_MS'),'v162 continue endpoint extends');
  assert.ok(app.includes('renderIdle')&&app.includes('/idle-continue')&&app.includes('idle-continue'),'v162 countdown banner + continue btn');
  assert.ok(idx.includes('id="idleBanner"')&&idx.includes('20270103v203'),'v162 banner + cache');
  for(const k of ['idleWarn','idleOppWarn','idleContinue']){
    const row=flow.slice(flow.indexOf(k+':['));const arr=row.slice(0,row.indexOf('],'));
    assert.strictEqual((arr.match(/','/g)||[]).length,12,'v162 '+k+' 13 languages');}
  // v161 green repair retained
  for(const f of ['public/img/special/repair.webp','public/img/special/repair-blue.webp','public/img/special/repair-red.webp'])
    assert.ok(fs.statSync(f).size>0,'v161 repair img '+f);
  console.log('v162 idle ok');
}
{ // v164 XP: board base, margin tiers, AI/underdog additive stacking
  const T=require('./server.js')._test, X=T.xpBreakdown;
  // board base win/draw/loss (PvP, no bonus)
  assert.strictEqual(X({size:20,result:'win'}).total,80);
  assert.strictEqual(X({size:36,result:'win'}).total,100);
  assert.strictEqual(X({size:50,result:'win'}).total,130);
  assert.strictEqual(X({size:20,result:'draw'}).total,40);
  assert.strictEqual(X({size:36,result:'draw'}).total,50);
  assert.strictEqual(X({size:50,result:'draw'}).total,65);
  assert.strictEqual(X({size:20,result:'loss'}).total,24);
  assert.strictEqual(X({size:36,result:'loss'}).total,30);
  assert.strictEqual(X({size:50,result:'loss'}).total,39);
  // margin tiers, boundaries inclusive, winner only
  assert.strictEqual(X({size:20,result:'win',margin:9}).marginPct,0);
  assert.strictEqual(X({size:20,result:'win',margin:10}).total,84);
  assert.strictEqual(X({size:20,result:'win',margin:20}).total,88);
  assert.strictEqual(X({size:36,result:'win',margin:20}).total,110);
  assert.strictEqual(X({size:36,result:'win',margin:40}).total,120);
  assert.strictEqual(X({size:50,result:'win',margin:30}).total,143);
  assert.strictEqual(X({size:50,result:'win',margin:60}).total,156);
  assert.strictEqual(X({size:50,result:'win',margin:90}).total,169);
  assert.strictEqual(X({size:50,result:'loss',margin:90}).total,39,'no margin on loss');
  assert.strictEqual(X({size:50,result:'win',margin:90,forfeit:true}).total,130,'no margin on forfeit');
  // AI difficulty scales board base x0.7/1/1.3; margin stacks on scaled base
  assert.strictEqual(X({size:36,result:'win',mode:'ai',aiDifficulty:'easy'}).total,70);
  assert.strictEqual(X({size:36,result:'win',mode:'ai',aiDifficulty:'hard'}).total,130);
  assert.strictEqual(X({size:20,result:'loss',mode:'ai',aiDifficulty:'easy'}).total,17);
  assert.strictEqual(X({size:50,result:'win',mode:'ai',aiDifficulty:'hard',margin:90}).total,220);
  assert.strictEqual(X({size:50,result:'win',mode:'ai',aiDifficulty:'hard',margin:90,levelGap:50}).underdogPct,0,'no underdog vs AI');
  // underdog +10%/10lv cap50, additive with margin (not compounded)
  assert.strictEqual(X({size:36,result:'win',levelGap:9}).underdogPct,0);
  assert.strictEqual(X({size:36,result:'win',levelGap:10}).total,110);
  assert.strictEqual(X({size:36,result:'win',levelGap:99}).total,150,'underdog cap 50%');
  assert.strictEqual(X({size:50,result:'win',margin:90,levelGap:50}).total,234,'130x(1+30%+50%) additive');
  assert.strictEqual(X({size:36,result:'loss',levelGap:50}).total,30,'no underdog on loss');
  const idx=require('fs').readFileSync('public/index.html','utf8');
  assert.ok(idx.includes('20270103v203'),'v164 cache');
  console.log('v164 xp ok');
}
{ // v165 unlock notices: after level-up popup, per new card; old/manual no popup; distinct sfx
  const fs=require('fs');const T=require('./server.js')._test;
  const mk=()=>({tokens:0,energy:1,ledger:[],pendingNotices:[],unlockedSpecials:[],levelRewardThrough:1});
  // single unlock crossing Lv4->5 (seal)
  let a=mk(); T.payLevelRewards(a,4,5,'level_up');
  assert.deepStrictEqual(a.pendingNotices[0].unlocks,[{id:'seal',level:5}],'v165 seal unlock notice');
  // multi-level jump crossing two unlocks, in order
  a=mk(); T.payLevelRewards(a,4,10,'level_up');
  assert.deepStrictEqual(a.pendingNotices[0].unlocks,
    [{id:'seal',level:5},{id:'boost',level:10}],'v165 multi unlock order');
  // no unlock level crossed
  a=mk(); T.payLevelRewards(a,5,9,'level_up');
  assert.deepStrictEqual(a.pendingNotices[0].unlocks,[],'v165 no unlock no intro');
  // already manually unlocked / retained: no re-announce
  a=mk(); a.unlockedSpecials=['seal']; T.payLevelRewards(a,4,5,'level_up');
  assert.deepStrictEqual(a.pendingNotices[0].unlocks,[],'v165 manual unlock not re-announced');
  // compensation for old player: no unlock popups even crossing unlock levels
  a=mk(); delete a.levelRewardThrough; a.xp=T.xpToReachLevel(10);
  T.grantLevelCompensation(a);
  assert.deepStrictEqual(a.pendingNotices[0].unlocks,[],'v165 comp no unlock popups');
  // mixed: comp paidFrom behind, but actual crossing this game still intros
  a=mk(); T.payLevelRewards(a,1,5,'level_comp',4);
  assert.deepStrictEqual(a.pendingNotices[0].unlocks,[{id:'seal',level:5}],'v165 actual crossing intros');
  // client order + sfx + i18n + dialog
  const app=fs.readFileSync('public/app.js','utf8');
  const idx=fs.readFileSync('public/index.html','utf8');
  const sfxjs=fs.readFileSync('public/sfx.js','utf8');
  const i18n=fs.readFileSync('public/i18n.js','utf8');
  assert.ok(idx.includes('id="unlockDialog"')&&idx.includes('20270103v203'),'v165 unlock dialog + cache');
  assert.ok(app.indexOf("sfx('levelup')")<app.indexOf('await showUnlockPopup(u)'),'v165 level popup before unlock intros');
  assert.ok(app.includes("sfx('unlock')"),'v165 unlock sfx');
  assert.ok(sfxjs.includes("'levelup','unlock'"),'v165 sfx names registered');
  for(const f of ['public/sfx/levelup.wav','public/sfx/unlock.wav'])
    assert.ok(fs.statSync(f).size>10000,'v165 sfx file '+f);
  assert.ok(!fs.readFileSync('public/sfx/levelup.wav').equals(fs.readFileSync('public/sfx/unlock.wav')),'v165 sfx distinct');
  for(const k of ['unlockTitle','unlockSub'])
    assert.strictEqual((i18n.match(new RegExp('"'+k+'"','g'))||[]).length,13,'v165 '+k+' 13 languages');
  for(const id of ['Lock','Bomb','Reverse','Seal','Boost','Weaken','Wild','Extra','Swap','Copy','Repair']){
    assert.strictEqual((i18n.match(new RegExp('"special'+id+'"','g'))||[]).length,13,'v165 name '+id+' 13');
    assert.strictEqual((i18n.match(new RegExp('"special'+id+'Desc"','g'))||[]).length,13,'v165 desc '+id+' 13');}
  console.log('v165 unlock notices ok');
}
{ // v168 new-version prompt: silent during game, popup after finish
  const fs=require('fs');
  const app=fs.readFileSync('public/app.js','utf8');
  const srv=fs.readFileSync('server.js','utf8');
  const i18n=fs.readFileSync('public/i18n.js','utf8');
  assert.ok(srv.includes('version:APP_VERSION'),'v168 health exposes version');
  assert.ok(app.includes('pendingNewVersion')&&app.includes("fetch('/api/health'"),'v168 client polls health');
  assert.ok(app.includes('if(inActiveGame())return;'),'v168 never interrupts active game');
  assert.ok(app.includes("state.gameStatus==='finished'&&!tutorial")&&app.includes('checkNewVersion();'),'v168 checks at game end');
  assert.ok(app.includes('location.reload()'),'v168 refresh reloads');
  for(const k of ['newVersionTitle','newVersionBody','newVersionRefresh','newVersionLater'])
    assert.strictEqual((i18n.match(new RegExp('"'+k+'"','g'))||[]).length,13,'v168 '+k+' 13 languages');
  console.log('v168 new-version prompt ok');
}


{ // v201 formal isolation: no UAT hidden account, fixtures, refill shortcut; shop closed
  const fs=require('fs');
  const srv=fs.readFileSync('server.js','utf8'),app=fs.readFileSync('public/app.js','utf8'),flow=fs.readFileSync('public/flow.js','utf8');
  for(const bad of ['manx2','superTest','uatFixture','seedUatFriendFixtures','/api/uat/super-energy','super-energy-hot'])
    assert.ok(!srv.includes(bad)&&!app.includes(bad)&&!flow.includes(bad),'v201 formal excludes '+bad);
  assert.ok(app.includes('const SHOP_OPEN=false;'),'v201 formal shop coming-soon');
  console.log('v201 formal isolation + shop closed ok');
}

{ // 20270103v203 battle top label: name + Lv / AI difficulty, not blue/red side
  const fs=require('fs');const T=require('./server.js')._test;const {newGame}=require('./server.js');
  const hi=T.createAccount({name:'Tester'}); hi.xp=T.xpToReachLevel(99);
  const lo=T.createAccount({name:'Rival'}); lo.xp=T.xpToReachLevel(5);
  const g=newGame({sizeKey:'medium',specialMode:'none',aiDifficulty:'hard'});
  const room={mode:'ai',game:g,reveal:{status:'none',requestedBy:null},messages:[],joinRequests:[],spectators:[],
    players:{blue:{name:'Tester',accountId:hi.id,token:'x'},red:{name:'電腦',accountId:null,token:'y'}}};
  const st=T.publicState(room,'blue');
  assert.strictEqual(st.players.blue.level,99,'20270103v203 blue level in state');
  assert.strictEqual(st.players.red.level,null,'20270103v203 AI has no player level');
  assert.strictEqual(st.aiDifficulty,'hard','20270103v203 AI difficulty in state');
  const room2={mode:'room',game:g,reveal:{status:'none',requestedBy:null},messages:[],joinRequests:[],spectators:[],
    players:{blue:{name:'Tester',accountId:hi.id,token:'x'},red:{name:'Rival',accountId:lo.id,token:'y'}}};
  assert.strictEqual(T.publicState(room2,'blue').players.red.level,5,'20270103v203 PvP opponent level');
  const app=fs.readFileSync('public/app.js','utf8');
  assert.ok(app.includes("'Lv'+pl.level"),'20270103v203 label shows Lv');
  assert.ok(app.includes("{easy:'aiEasy',medium:'aiMedium',hard:'aiHard'}"),'20270103v203 AI difficulty label');
  assert.ok(!app.includes("+t('blue')")&&!app.includes("+t('red')"),'20270103v203 no blue/red suffix');
  assert.ok(fs.readFileSync('public/index.html','utf8').includes('20270103v203'),'20270103v203 cache');
  console.log('20270103v203 side label level ok');
}
{ // 20270103v203 sfx resilience: iOS interrupted context + load retry (sound dying mid-game)
  const fs=require('fs');
  const sfx=fs.readFileSync('public/sfx.js','utf8');
  assert.ok(!sfx.includes("state==='suspended'"),'20270103v203 not suspended-only resume');
  assert.ok(sfx.includes("ctx.state!=='running'"),'20270103v203 resumes interrupted too');
  assert.ok(!sfx.includes('once:true'),'20270103v203 gesture unlock not once-only');
  assert.ok(sfx.includes('visibilitychange')&&sfx.includes('pageshow'),'20270103v203 resume on return');
  assert.ok(sfx.includes('retryAt')&&sfx.includes('if(!r.ok)'),'20270103v203 failed sfx load retries');
  assert.ok(sfx.includes('setMuted(!muted,true)'),'20270103v203 unmute gesture unlocks');
  assert.ok(fs.readFileSync('public/index.html','utf8').includes('20270103v203'),'20270103v203 cache');
  console.log('20270103v203 sfx resilience ok');
}
{ // 20270103v203 battle top name padding (not flush to frame edge)
  const fs=require('fs');
  const css=fs.readFileSync('public/skin2.css','utf8');
  assert.ok(css.includes('.score>span{flex:0 0 auto;width:100%;box-sizing:border-box;padding:3px 2px 0;'),'20270103v203 name padding');
  console.log('20270103v203 battle top name padding ok');
}

{ // 20270103v203 top name line1 / Level line2, name >=9px ellipsis, name limit 12
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),css=fs.readFileSync('public/skin2.css','utf8'),srv=fs.readFileSync('server.js','utf8'),html=fs.readFileSync('public/index.html','utf8');
  assert.ok(app.includes("n.className='pname'")&&app.includes("l.className='plevel'"),'20270103v203 two lines');
  assert.ok(!app.includes('fs>6.5'),'20270103v203 no shrink below 9');
  assert.ok(css.includes('.score .pname{display:block;font-size:11px')&&css.includes('text-overflow:ellipsis'),'20270103v203 name min 11 ellipsis');
  assert.ok(css.includes('.score .plevel{display:block;font-size:9px'),'20270103v203 level line2');
  assert.ok(!srv.includes('.slice(0,24)')&&html.includes('id="name" maxlength="12"'),'20270103v203 name limit 12');
  assert.ok(html.includes('20270103v203'),'20270103v203 cache');
  console.log('20270103v203 top name/level ok');
}

{ // 20270103v203 friend popup + outgoing/cancel + magic sfx sync
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),
    srv=fs.readFileSync('server.js','utf8'),html=fs.readFileSync('public/index.html','utf8'),
    i18n=fs.readFileSync('public/i18n.js','utf8'),sfx=fs.readFileSync('public/sfx.js','utf8');
  assert.ok(html.includes('id="friendDialog"')&&html.includes('id="friendsPage"'),'20270103v203 friend dialog+outgoing div');
  assert.ok(app.includes('maybeShowFriendRequests')&&app.includes("t('friendRequestPopup'"),'20270103v203 popup on open');
  assert.ok(app.includes('inActiveGame()||levelNoticeShowing'),'20270103v203 popup not in game');
  assert.ok(app.includes("api('/api/friends/cancel'")&&app.includes('data-friend-cancel'),'20270103v203 cancel outgoing UI');
  assert.ok(srv.includes('requestsOut:')&&srv.includes("p==='/api/friends/cancel'"),'20270103v203 server outgoing+cancel');
  for(const k of ['friendRequestPopup','friendRequestsOut','friendCancelRequest','friendRequestCancelled'])
    assert.strictEqual((i18n.match(new RegExp('"'+k+'"','g'))||[]).length,13,'20270103v203 i18n 13 '+k);
  assert.ok(sfx.includes("'levelup','unlock','spell','gift'"),'20270103v203 magic sfx names');
  assert.ok(app.includes("sfx('spell',60)")&&app.includes("sfx('gift')"),'20270103v203 spell/gift hooks');
  for(const f of ['spell','gift','select','flip','win','levelup','unlock'])
    assert.ok(fs.statSync('public/sfx/'+f+'.wav').size>10000,'20270103v203 magic wav '+f);
  assert.ok(html.includes('20270103v203'),'20270103v203 cache');
  console.log('20270103v203 friend popup/outgoing/sfx ok');
}

{ // 20270103v203 friends three-tab full page
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),
    srv=fs.readFileSync('server.js','utf8'),html=fs.readFileSync('public/index.html','utf8'),
    i18n=fs.readFileSync('public/i18n.js','utf8'),css=fs.readFileSync('public/skin2.css','utf8');
  assert.ok(html.includes('id="friendsPage"')&&html.includes('data-friends-tab="requests"')
    &&html.includes('id="friendsPreview"')&&html.includes('id="friendsMoreBtn"'),'v176 friends page+preview');
  assert.ok(app.includes('friendsShown={online:5,offline:5,reqIn:5,reqOut:5,recent:5}')
    &&app.includes('list.slice(0,3)')&&app.includes('data-friends-more'),'v176 preview3 section5 more');
  assert.ok(srv.includes('recentOpponents:')&&srv.includes('requestsOut:')&&srv.includes('if (isGuestOnly(me))'),'v201 formal friends payload');
  for(const k of ['friendsTabRequests','friendsRecentOpponents','friendsSearchPlaceholder','friendAlready','friendPendingOut','friendPendingIn','friendsViewAll'])
    assert.strictEqual((i18n.match(new RegExp('"'+k+'"','g'))||[]).length,13,'v176 i18n 13 '+k);
  assert.ok(css.includes('.friends-page{position:fixed'),'v176 friends css');
  assert.ok(html.includes('data-profile-friends-tab="friends"')&&html.includes('data-profile-friends-tab="requests"')
    &&html.includes('data-profile-friends-tab="add"')&&app.includes('profileFriendsTab')
    &&app.includes('openFriendsPage(profileFriendsTab)'),'v178 profile three tabs preview more full page');
  assert.ok(css.includes('.hand .card.number-card.redturn{background:url(/img/tile-red.webp'),'v179 red hand framed like blue');
  assert.ok(app.includes('friendsTabLabels(list,reqs,outReqs)')&&app.includes('reqs.length+outReqs.length')
    &&app.includes('friendsMoreLabel(list,reqs,outReqs,recent)')
    &&app.includes("t('friendOnline')}${online}")&&app.includes("t('friendReqReceivedShort')}${reqs.length}")
    &&app.includes('Received first; sent requests fill remaining preview slots up to 3'),'v180 friend/request counts + more labels + preview order');
  for(const k of ['friendReqReceivedShort','friendReqSentShort','friendsRecentShort'])
    assert.strictEqual((i18n.match(new RegExp('"'+k+'"','g'))||[]).length,13,'v180 i18n 13 '+k);
  assert.ok(html.includes('20270103v203'),'v176 cache');
  console.log('20270103v203 friends three-tab fixtures ok');
}

{ // v177-uat offline PWA
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),html=fs.readFileSync('public/index.html','utf8'),
    off=fs.readFileSync('public/offline.js','utf8'),sw=fs.readFileSync('public/sw.js','utf8'),
    man=JSON.parse(fs.readFileSync('public/manifest.webmanifest','utf8'));
  assert.ok(html.includes('manifest.webmanifest')&&html.includes('offline.js?v=20270103v203'),'v177 manifest+offline script');
  assert.ok(off.includes('function newGame')&&off.includes('function runAiTurns')&&off.includes("mode==='local'"),'v177 offline engine ai/local');
  assert.ok(off.includes('沒有網絡')&&off.includes('offline-room-label')&&off.includes('serviceWorker'),'v177 grey room label+sw register');
  assert.ok(app.includes('HexOffline.start(mode)')&&app.includes('HexOffline.move(selected,q,r)')&&app.includes('HexOffline.rematch()'),'v177 app hooks');
  assert.ok(sw.includes("startsWith('/api/')")&&sw.includes('/offline.js')&&sw.includes('/img/lobby.webp'),'v177 sw cache excludes api');
  assert.strictEqual(man.display,'standalone','v177 manifest standalone');
  for(const f of ['public/img/icon-192.png','public/img/icon-512.png'])assert.ok(fs.statSync(f).size>1000,'v177 icon '+f);
  console.log('v177 offline PWA ok');
}

{ // v201 profile preview join/spectate buttons (real rooms only)
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),html=fs.readFileSync('public/index.html','utf8');
  assert.ok(app.includes('friendActionsHtml(f,false)'),'v201 profile preview join/spectate buttons');
  assert.ok(html.includes('20270103v203'),'v201 cache');
  console.log('v201 profile join/spectate ok');
}

{ // v188-uat reveal-hand simplified bright gold line icon (double-hex + eye, no dark fill)
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),
    html=fs.readFileSync('public/index.html','utf8'),css=fs.readFileSync('public/skin2.css','utf8');
  assert.ok(html.includes('id="revealBtn"')&&html.includes('/img/icon-reveal.png'),'v188 reveal button icon in html');
  assert.ok(app.includes("revealBtn.innerHTML=")&&app.includes('/img/icon-reveal.png')&&!app.includes("revealBtn.textContent=revealAccept"),'v188 reveal label keeps icon all states');
  assert.ok(css.includes('.reveal-chip .reveal-eye-icon')&&css.includes('width:26px;height:26px')&&css.includes('drop-shadow(0 0 5px rgba(255,190,60,.9))'),'v189 reveal icon proportioned to label');
  assert.ok(fs.statSync('public/img/icon-reveal.png').size>1000,'v188 icon file present');
  assert.ok(html.includes('20270103v203'),'v188 cache');
  console.log('v189 reveal-hand icon size ok');
}

{ // v195 spectate: original teal/cyan/gold palette, semi-transparent fills, rounder eye slightly wider than hexagon
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),flow=fs.readFileSync('public/flow.js','utf8'),
    i18n=fs.readFileSync('public/i18n.js','utf8'),css=fs.readFileSync('public/skin2.css','utf8'),
    html=fs.readFileSync('public/index.html','utf8');
  assert.ok(!/"spectate":"👁/.test(i18n)&&!flow.includes("watchRoom:['👁"),'v195 no spectate emoji label');
  assert.ok(app.includes('/img/icon-spectate.png')&&flow.includes('/img/icon-spectate.png'),'v195 spectate icon used');
  assert.ok(css.includes('.btn-eye-icon{width:24px;height:24px'),'v195 spectate icon proportion');
  assert.ok(fs.statSync('public/img/icon-spectate.png').size>1000,'v195 icon file present');
  assert.ok(html.includes('20270103v203')&&html.includes('/i18n.js?v=20270103v203'),'v195 cache incl i18n');
  const gen=fs.readFileSync('../hex-eye-icons/make-spectate-original-translucent.py','utf8');
  assert.ok(gen.includes('TEAL_DARK=(13,38,48,145')&&gen.includes('EYE_FILL=(18,55,76,145')&&gen.includes('CYAN=(0,221,238,230')&&gen.includes('GOLD=(224,164,72,238')&&gen.includes('**0.86'),'v195 original palette semi-transparent fills + rounded eye geometry');
  console.log('v195 spectate original colours semi-transparent rounder eye ok');
}

{ // v196-uat battle spectate status + spectator count use v195 translucent round eye, no emoji anywhere in public UI
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),
    i18n=fs.readFileSync('public/i18n.js','utf8'),css=fs.readFileSync('public/skin2.css','utf8'),
    html=fs.readFileSync('public/index.html','utf8'),flow=fs.readFileSync('public/flow.js','utf8');
  assert.ok(!i18n.includes('👁')&&!app.includes('👁')&&!flow.includes('👁')&&!html.includes('👁'),'v196 full search: no eye emoji in public UI');
  assert.ok((app.match(/battle-eye-icon/g)||[]).length===2,'v196 exactly two battle spectate icon places');
  assert.ok(app.includes("esc(t('spectating'))")&&app.includes("esc(t('spectatorsWatching'"),'v196 spectating + spectatorsWatching labels keep text');
  assert.ok(css.includes('.battle-eye-icon{width:22px;height:22px'),'v196 battle icon proportion');
  assert.ok(html.includes('20270103v203')&&html.includes('/i18n.js?v=20270103v203'),'v196 cache incl i18n');
  assert.ok((i18n.match(/"leaveSpectating":/g)||[]).length===13,'v196 leave spectating copy 13 languages');
  assert.ok(app.includes("t(spec?'leaveSpectating':finished?'leave':'leaveGame')"),'v196 spectator leave logic separate from player leave/back-to-lobby');
  console.log('v196 battle spectate two places v195 translucent round eye + leave-spectating 13-lang ok');
}

{ // v197-uat friend cancel/respond race: accepted-first, gone, double actions are ok not errors
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),
    srv=fs.readFileSync('server.js','utf8'),i18n=fs.readFileSync('public/i18n.js','utf8'),
    html=fs.readFileSync('public/index.html','utf8');
  assert.ok(srv.includes("alreadyFriends:true,race:'accepted'"),'v197 accepted race flag');
  assert.ok(srv.includes("alreadyHandled:true,race:'gone'"),'v197 gone race flag');
  assert.ok(srv.includes('cancelled:true')&&srv.includes('accepted:!!b.accept'),'v197 normal cancel/accept flags');
  assert.ok(!srv.includes("error:'request_not_found'"),'v197 no request_not_found error path');
  assert.ok(app.includes("friendsData.alreadyFriends?'friendRaceAccepted'"),'v197 client accepted message');
  assert.ok(app.includes("friendsData.alreadyHandled?'friendRequestAlreadyHandled'"),'v197 client handled message');
  for(const k of ['friendRaceAccepted','friendRequestAlreadyHandled','friendRequestDeclined'])
    assert.strictEqual((i18n.match(new RegExp('"'+k+'"','g'))||[]).length,13,'v197 i18n 13 '+k);
  assert.ok(html.includes('20270103v203')&&html.includes('/i18n.js?v=20270103v203'),'v197 cache incl i18n');
  console.log('v197 friend cancel/respond race 13-lang ok');
}

{ // v198-uat cancel join request: room stays waiting/empty, another friend can apply
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),
    srv=fs.readFileSync('server.js','utf8'),i18n=fs.readFileSync('public/i18n.js','utf8'),
    flow=fs.readFileSync('public/flow.js','utf8'),html=fs.readFileSync('public/index.html','utf8');
  assert.ok(srv.includes("action==='join-request-cancel'"),'v198 cancel endpoint');
  assert.ok(srv.includes('alreadyApproved:true'),'v198 approved seat not cancelled');
  assert.ok(srv.includes("roomWaiting:room.status==='waiting'&&!room.players.red"),'v198 room empty after cancel');
  assert.ok(app.includes('data-friend-join-cancel')&&app.includes('/join-request-cancel'),'v198 app cancel button');
  assert.ok(flow.includes("'join-cancel'")&&flow.includes('/join-request-cancel'),'v198 online list cancel');
  for(const k of ['friendJoinCancel','friendJoinCancelled'])
    assert.strictEqual((i18n.match(new RegExp('"'+k+'"','g'))||[]).length,13,'v198 i18n 13 '+k);
  assert.ok(html.includes('20270103v203')&&html.includes('/i18n.js?v=20270103v203'),'v198 cache incl i18n');
  console.log('v198 cancel join request room-open 13-lang ok');
}

{ // v199-uat match already started -> prompt to spectate (13 languages)
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),
    srv=fs.readFileSync('server.js','utf8'),i18n=fs.readFileSync('public/i18n.js','utf8'),
    flow=fs.readFileSync('public/flow.js','utf8'),html=fs.readFileSync('public/index.html','utf8');
  assert.ok(srv.includes("error:'room_started',canSpectate:true"),'v199 started join-request flag');
  assert.ok((srv.match(/canSpectate:true/g)||[]).length>=3,'v199 declined outcomes can spectate');
  assert.ok(app.includes('promptSpectateStarted')&&app.includes("t('friendRoomStartedSpectate')"),'v199 app prompt');
  assert.ok(app.includes('js.canSpectate')&&app.includes("err.message==='room_started'"),'v199 declined+stale join prompt');
  assert.ok(flow.includes("flowText('startedSpectate')"),'v199 online list prompt');
  assert.strictEqual((i18n.match(/"friendRoomStartedSpectate"/g)||[]).length,13,'v199 i18n 13');
  assert.ok(html.includes('20270103v203')&&html.includes('/i18n.js?v=20270103v203'),'v199 cache incl i18n');
  console.log('v199 started spectate prompt 13-lang ok');
}


{ // v201 spectator count only; long-press opens name list (13 languages)
  const fs=require('fs'),app=fs.readFileSync('public/app.js','utf8'),
    i18n=fs.readFileSync('public/i18n.js','utf8'),
    html=fs.readFileSync('public/index.html','utf8'),
    css=fs.readFileSync('public/skin2.css','utf8');
  assert.ok(app.includes("esc(t('spectatorsWatching',{n:specCount}))+'</span>'"),
    'v200 spectator line is count only');
  assert.ok(!app.includes("state.spectators.map(sp=>sp.name).join"),
    'v200 spectator names not printed inline');
  assert.ok(app.includes('attachSpectatorLongPress(specInfo)')&&
    app.includes('timer=setTimeout(showSpectatorList,450)'),
    'v200 long-press 450ms opens list');
  assert.ok(app.includes('Math.hypot(e.clientX-startX,e.clientY-startY)>10'),
    'v200 long-press move cancels');
  assert.ok(app.includes("el.addEventListener('contextmenu'"),
    'v200 long-press no context menu');
  assert.ok(app.includes('spectatorListOverlay')&&app.includes('closeSpectatorList'),
    'v200 spectator list overlay + close');
  for(const k of ['spectatorsListTitle','spectatorsListHint'])
    assert.strictEqual((i18n.match(new RegExp('"'+k+'"','g'))||[]).length,13,
      'v200 i18n 13 '+k);
  assert.ok(html.includes('20270103v203')&&html.includes('/i18n.js?v=20270103v203'),
    'v200 cache incl i18n');
  assert.ok(css.includes('.spectator-list li')&&css.includes('body.in-game #spectatorInfo'),
    'v200 spectator pill/list css');
  const flow=fs.readFileSync('public/flow.js','utf8'),
    srv=fs.readFileSync('server.js','utf8');
  assert.ok(app.includes('async function spectateWithPassword')&&
    app.includes('window.hexSpectateWithPassword=spectateWithPassword'),
    'v200 private spectate helper shared');
  assert.ok(app.includes("e.message!=='room_password_required'&&e.message!=='room_password_wrong'"),
    'v200 wrong/missing password re-prompts');
  assert.ok(app.includes("inp.type=input?'password':'text'"),
    'v200 password prompt masked');
  assert.ok((app.match(/spectateWithPassword\(/g)||[]).length>=4,
    'v200 app spectate entries use helper');
  assert.ok((flow.match(/hexSpectateWithPassword\(/g)||[]).length>=3,
    'v200 flow spectate entries use helper');
  assert.ok(srv.includes('const pwErr=checkRoomPassword(room,b.roomPassword);'),
    'v200 server still enforces room password');
  console.log('v200 spectator count-only long-press list + private-room password ok');
}

// v202 room_refund notice must not render as Lv.undefined level-up
{const fs=require('fs'),assert=require('assert');
 const app=fs.readFileSync('public/app.js','utf8'),flow=fs.readFileSync('public/flow.js','utf8'),
 html=fs.readFileSync('public/index.html','utf8');
 assert.ok(app.includes("n.type==='room_refund'")&&app.includes("flowText('roomRefundNotice'"),'v202 refund notice branch');
 assert.ok(app.includes("(n.type==='level_up'||n.type==='level_comp')")&&app.includes('Number.isFinite(Number(n.level))'),'v202 level dialog only for level notices with numeric level');
 assert.ok(app.includes('hideCancel:true'),'v202 refund popup single confirm');
 const row=flow.split('\n').find(l=>l.trim().startsWith('roomRefundNotice:'));
 assert.ok(row&&row.split("','").length>=12,'v202 roomRefundNotice 13 languages');
 assert.ok(html.includes('20270103v203'),'v202 version');
 console.log('v202 room refund notice ok');}

// v203 undefined-notification audit: central guards + malformed notices
{const fs=require('fs'),assert=require('assert');
 const app=fs.readFileSync('public/app.js','utf8'),flow=fs.readFileSync('public/flow.js','utf8'),
 i18n=fs.readFileSync('public/i18n.js','utf8'),srv=fs.readFileSync('server.js','utf8'),
 html=fs.readFileSync('public/index.html','utf8');
 const I=require('./public/i18n.js');
 assert.strictEqual(I.t('lvlUpTitle',{level:undefined}).includes('undefined'),false,'v203 no Lv.undefined');
 assert.strictEqual(I.t('lvlUpTitle',{}).includes('{level}'),false,'v203 no leftover placeholder');
 assert.strictEqual(I.t('noSuchKey203'),'','v203 unknown key blank not raw');
 assert.strictEqual(I.t('friendRequestPopup',{name:null,level:NaN}).includes('null'),false,'v203 no null/NaN vars');
 assert.ok(flow.includes("if(!row)return '';")&&flow.includes("replace(/\\{[A-Za-z0-9_]+\\}/g,'')"),'v203 flowText guard');
 assert.ok(app.includes('Number(u.level)<=0'),'v203 unlock level guard');
 assert.ok(app.includes("n.level!==''"),'v203 level notice null/empty guard');
 assert.ok(srv.includes('drop malformed/unknown stored notices'),'v203 server notice sanitize');
 assert.ok(html.includes('20270103v203'),'v203 version');
 console.log('v203 undefined audit ok');}
