'use strict';
/* Offline PWA: same engine/AI as server.js, extracted verbatim. */
(function(){
const DIRS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
const SPECIAL_POOL = [
  { id:'lock',    icon:'🔒', unlock:1 },
  { id:'bomb',    icon:'💣', unlock:1 },
  { id:'reverse', icon:'⇄',  unlock:1 },
  { id:'seal',    icon:'⛔', unlock:5 },
  { id:'boost',   icon:'⬆',  unlock:10 },
  { id:'weaken',  icon:'⬇',  unlock:18 },
  { id:'wild',    icon:'★',  unlock:28 },
  { id:'extra',   icon:'↺',  unlock:40 },
  { id:'swap',    icon:'⇋',  unlock:55 },
  { id:'copy',    icon:'⧉',  unlock:75 },
  { id:'repair',  icon:'✚',  unlock:99 },
];
const BOARD_SIZES = { short:20, medium:36, long:50 };
function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i=a.length-1;i>0;i--){ const j=Math.floor(rng()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
function uid(){return Math.random().toString(36).slice(2)+Date.now().toString(36);}
function mulberry(seed){ return function(){ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function sanitizeAiProfile(v){
  const n=(x,d=0)=>Number.isFinite(+x)?+x:d;
  const rate=(x,d)=>Math.max(0,Math.min(1,n(x,d)));
  v=v&&typeof v==='object'?v:{};
  return { games:Math.max(0,Math.floor(n(v.games))), wins:Math.max(0,Math.floor(n(v.wins))),
    losses:Math.max(0,Math.floor(n(v.losses))), draws:Math.max(0,Math.floor(n(v.draws))),
    moves:Math.max(0,Math.floor(n(v.moves))), aggression:rate(v.aggression,.35),
    specialRate:rate(v.specialRate,.15), highCardRate:rate(v.highCardRate,.25),
    centerRate:rate(v.centerRate,.3), avgMargin:Math.max(-100,Math.min(100,n(v.avgMargin))) };
}
function sanitizeAiDifficulty(v){return ['easy','medium','hard'].includes(v)?v:'medium';}
function genBoard(size, rng){
  const cells = new Map(); const key=(q,r)=>q+','+r;
  cells.set(key(0,0), { q:0, r:0 });
  const frontier = [[0,0]];
  while (cells.size < size){
    const [q,r] = frontier[Math.floor(rng()*frontier.length)];
    const opts = DIRS.map(([dq,dr])=>[q+dq,r+dr]).filter(([a,b])=>!cells.has(key(a,b)));
    if (!opts.length){ frontier.splice(frontier.indexOf(frontier.find(f=>f[0]===q&&f[1]===r)),1); continue; }
    const [nq,nr] = opts[Math.floor(rng()*opts.length)];
    cells.set(key(nq,nr), { q:nq, r:nr }); frontier.push([nq,nr]);
  }
  return [...cells.values()].map(c=>({ ...c, owner:null, value:null, locked:false, special:null, specialOwner:null, prevOwner:null }));
}
// v163: opening hand (first 4 cards) holds at most 1 special card, so a
// player never starts with a hand full of specials and no numbers to play.
// Excess specials in the first 4 are swapped with number cards drawn at
// random from the rest of the deck: card contents are unchanged, and draws
// after the opening hand have no restriction. Always possible because
// every deck keeps at least 4 number cards (specialCount <= perPlayer-4).
function limitOpeningSpecials(cards, rng){
  const a = cards.slice();
  const opening = Math.min(4, a.length);
  const excess = [];
  let seen = 0;
  for (let i=0;i<opening;i++)
    if (a[i].type==='special' && ++seen>1) excess.push(i);
  if (!excess.length) return a;
  const numberAt = shuffle(
    a.map((c,i)=>i).filter(i=>i>=opening && a[i].type==='num'), rng);
  excess.forEach((pos,k)=>{ const j=numberAt[k]; [a[pos],a[j]]=[a[j],a[pos]]; });
  return a;
}
function buildDecks(size, specialMode, level, rng, unlockedSpecials, dealOrder){
  dealOrder = dealOrder==='same' ? 'same' : 'random';
  const perPlayer = size/2;
  const pool = SPECIAL_POOL.filter(s=>s.unlock<=level ||
    (unlockedSpecials||[]).includes(s.id)).map(s=>s.id);
  let specialCount = 0;
  if (specialMode==='all') specialCount = Math.min(pool.length, Math.max(0, perPlayer-4));
  else if (specialMode==='random'){
    const cap = size<=20?3:size<=36?6:8;
    specialCount = Math.floor(rng()*(Math.min(cap,pool.length)+1));
  }
  const specials = shuffle(pool, rng).slice(0, specialCount);
  const numCount = perPlayer - specialCount;
  // unique numbers 1..numCount (short 1-10, medium 1-18, long 1-25 with no specials);
  // special cards replace the highest numbers
  const values = [];
  for (let i=0;i<numCount;i++) values.push(i+1);
  const template = shuffle(
    [...values.map(v=>({type:'num',value:v})), ...specials.map(s=>({type:'special',special:s}))],
    rng);
  // Deal order (host setting): 'same' = identical draw order;
  // 'random' (default) = identical card set (same numbers + specials), each
  // side shuffled independently so only the order differs. Either way both
  // sides hold the same contents and each opening hand is capped at
  // 1 special (v163); in 'same' mode the cap is applied once to the shared
  // order so both sides stay identical.
  const mk = (color, cards) => cards.map((c,i)=>({ id:color+'-'+i, ...c }));
  if (dealOrder==='random')
    return { blue: mk('blue', limitOpeningSpecials(shuffle(template, rng), rng)),
             red: mk('red', limitOpeningSpecials(shuffle(template, rng), rng)) };
  const ordered = limitOpeningSpecials(template, rng);
  return { blue: mk('blue', ordered), red: mk('red', ordered) };
}
function newGame({ sizeKey='short', specialMode='random', level=1, firstPlayer='blue', unlockedSpecials, dealOrder='random', aiDifficulty='medium', aiProfile=null, cells=null }){
  dealOrder = dealOrder==='same' ? 'same' : 'random';
  const size = BOARD_SIZES[sizeKey] || 20;
  const rng = mulberry(Math.floor(Math.random()*2**31));
  const decks = buildDecks(size, specialMode, level, rng, unlockedSpecials, dealOrder);
  const game = {
    size, sizeKey, specialMode, dealOrder, level, firstPlayer, turn:firstPlayer,
    aiDifficulty:sanitizeAiDifficulty(aiDifficulty), aiProfile:sanitizeAiProfile(aiProfile),
    // v167: joining rebuilds decks for agreed pool but preserves host board shape.
    cells: (Array.isArray(cells)&&cells.length===size?cells.map(c=>({q:c.q,r:c.r,owner:null,value:null,locked:false,special:null,specialOwner:null,prevOwner:null})):genBoard(size, rng)),
    hands: { blue:[], red:[] }, decks,
    status:'playing', winner:null, moveNo:0, lastMove:null, awarded:false, gameId:uid(),
  };
  for (const color of ['blue','red'])
    for (let i=0;i<4 && game.decks[color].length;i++) game.hands[color].push(game.decks[color].shift());
  return game;
}
const cellAt = (g,q,r)=>g.cells.find(c=>c.q===q&&c.r===r);
const neighbours = (g,c)=>DIRS.map(([dq,dr])=>cellAt(g,c.q+dq,c.r+dr)).filter(Boolean);
function scores(g){
  let blue=0, red=0;
  for (const c of g.cells){ if(c.owner==='blue')blue+=c.value||0; if(c.owner==='red')red+=c.value||0; }
  return { blue, red };
}
function flipWithNumber(g, placed, color){
  // settled rule: strictly greater flips only; equal does NOT flip
  for (const n of neighbours(g, placed)){
    if ((n.owner==='blue'||n.owner==='red') && n.owner!==color && !n.locked && placed.value > n.value)
      n.owner = color;
  }
}
function applySpecialEffect(g, color, cell, effect){
  // Applies a normal special card's effect at its cell.
  const opp = color==='blue'?'red':'blue';
  const adj = neighbours(g,cell);
  const numbered = adj.filter(n=>n.owner==='blue'||n.owner==='red');
  switch(effect){
    case 'lock': numbered.forEach(n=>n.locked=true); break;
    case 'bomb': numbered.filter(n=>!n.locked).forEach(n=>{n.prevOwner=n.owner;n.owner='neutral';}); break;
    case 'reverse': numbered.filter(n=>!n.locked).forEach(n=>{n.owner=n.owner==='blue'?'red':'blue';}); break;
    case 'seal': adj.filter(n=>n.owner===null).forEach(n=>{n.owner='sealed';}); break;
    case 'boost': numbered.filter(n=>n.owner===color).forEach(n=>{n.value+=2;}); break;
    case 'weaken': numbered.filter(n=>n.owner===opp).forEach(n=>{n.value=Math.max(1,n.value-2);}); break;
    case 'repair':
      // Restore bombed neutral tiles to the player's colour, unlock
      // adjacent locked numbers (either side), and unseal adjacent
      // sealed cells back to empty playable cells.
      adj.filter(n=>n.owner==='neutral').forEach(n=>{n.owner=color;n.prevOwner=null;});
      numbered.forEach(n=>{n.locked=false;});
      adj.filter(n=>n.owner==='sealed').forEach(n=>{n.owner=null;n.value=null;n.locked=false;n.special=null;n.specialOwner=null;n.prevOwner=null;});
      break;
    case 'wild': numbered.filter(n=>n.owner===opp&&!n.locked).forEach(n=>{n.owner=color;}); break;
    case 'extra': return true;
    case 'swap': {
      const own=g.cells.filter(c=>c.owner===color), foe=g.cells.filter(c=>c.owner===opp);
      if (own.length&&foe.length){
        const a=own.reduce((m,c)=>c.value<m.value?c:m), b=foe.reduce((m,c)=>c.value>m.value?c:m);
        a.owner=opp; b.owner=color;
      } break; }
  }
  return false;
}
function applyMove(g, color, card, q, r){
  const cell = cellAt(g,q,r);
  if (!cell) return 'cell_not_found';
  if (cell.owner!==null) return 'cell_occupied';
  let extraTurn = false;
  if (card.type==='num'){
    cell.owner=color; cell.value=card.value; cell.special=null; cell.specialOwner=color;
    flipWithNumber(g, cell, color);
  } else if (card.special==='copy'){
    // Copy the largest adjacent number from either side (own + opponent),
    // owned by the player who played it, then flip smaller adjacent
    // opponent numbers as normal (equal does not flip; locked immune).
    // Bombed neutral tiles are neither side, so they are not a source.
    // No adjacent number (empty/special/sealed only): wasted card,
    // occupies the cell, scores nothing, no effect.
    const numbered = neighbours(g,cell).filter(n=>n.owner==='blue'||n.owner==='red');
    if (numbered.length){
      cell.owner=color; cell.value=Math.max(...numbered.map(n=>n.value||0));
      cell.special='copy'; cell.specialOwner=color;
      flipWithNumber(g, cell, color);
    } else {
      cell.owner='special'; cell.special='copy'; cell.copiedSpecial=null;
      cell.specialOwner=color; cell.value=null;
    }
  } else {
    cell.owner='special'; cell.special=card.special; cell.specialOwner=color; cell.value=null;
    extraTurn = applySpecialEffect(g,color,cell,card.special);
  }
  const opp = color==='blue'?'red':'blue';
  g.moveNo++; g.lastMove={ color, q, r, card:card.special||card.value };
  if (g.decks[color].length) g.hands[color].push(g.decks[color].shift());
  // Restored/edge states: an empty hand with cards still in deck draws.
  for (const c of ['blue','red'])
    if (!g.hands[c].length && g.decks[c].length) g.hands[c].push(g.decks[c].shift());
  const playable = g.cells.some(c=>c.owner===null);
  const cardsLeft = ['blue','red'].some(c=>g.hands[c].length||g.decks[c].length);
  if (!playable || !cardsLeft){
    g.status='finished';
    const s=scores(g); g.winner = s.blue===s.red?'draw':(s.blue>s.red?'blue':'red');
  } else {
    // Preferred next player (extra turn keeps it), but never strand the
    // turn on a player with no cards while the other side still has some
    // (e.g. Combo as the very last card).
    g.turn = extraTurn ? color : opp;
    if (!g.hands[g.turn].length) g.turn = g.turn==='blue'?'red':'blue';
  }
  return null;
}
function cloneGame(g){ return JSON.parse(JSON.stringify(g)); }
function legalMoves(g,color){
  const out=[];
  for (const card of g.hands[color]||[]){
    for (const cell of g.cells.filter(c=>c.owner===null)){
      out.push({cardId:card.id,card,q:cell.q,r:cell.r});
    }
  }
  return out;
}
function applyCandidate(g,color,mv){
  const clone=cloneGame(g);
  const card=clone.hands[color].find(c=>c.id===mv.cardId);
  if(!card)return null;
  clone.hands[color]=clone.hands[color].filter(c=>c.id!==mv.cardId);
  if(applyMove(clone,color,card,mv.q,mv.r))return null;
  return clone;
}
// Positional evaluation from `color`'s perspective. Immediate score is
// dominant; adjacency potential, locked tiles, centre control, remaining
// hand strength and learned player tendencies break the greedy ties that
// made the old computer predictable.
function evaluateBoard(g,color,profile){
  const opp=color==='blue'?'red':'blue', s=scores(g), prof=sanitizeAiProfile(profile);
  let v=(s[color]-s[opp])*10;
  if(g.status==='finished')return v+(g.winner===color?10000:g.winner==='draw'?0:-10000);
  const centerW=1.2+prof.centerRate*2.2;
  for(const c of g.cells){
    const dist=Math.max(Math.abs(c.q),Math.abs(c.r),Math.abs(c.q+c.r));
    const centre=Math.max(0,3-dist);
    if(c.owner===color||c.owner===opp){
      const sign=c.owner===color?1:-1;
      v+=sign*centre*centerW;
      if(c.locked)v+=sign*(5+prof.aggression*7);
      // A high tile surrounded by empties is vulnerable to flips.
      const emptyAdj=neighbours(g,c).filter(n=>n.owner===null).length;
      v-=sign*Math.max(0,(c.value||0)-8)*emptyAdj*.08*(1+prof.aggression);
    }else if(c.owner==='special'&&c.specialOwner){
      v+=(c.specialOwner===color?1:-1)*(2.2+prof.specialRate*2.5);
    }else if(c.owner===null){
      const adj=neighbours(g,c);
      const own=adj.filter(n=>n.owner===color).length;
      const foe=adj.filter(n=>n.owner===opp).length;
      v+=(own-foe)*.55+centre*.35;
      // Deny the player's favourite central / high-value flip lanes.
      if(foe&&prof.aggression>.45)v-=foe*prof.aggression*.8;
    }
  }
  const handValue=hand=>(hand||[]).reduce((sum,c)=>sum+(c.type==='special'?7+prof.specialRate*3:(c.value||0)*.28),0);
  v+=handValue(g.hands[color])*.7;
  // Preserve a high card longer against players who save theirs.
  const ownHigh=Math.max(0,...(g.hands[color]||[]).filter(c=>c.type==='num').map(c=>c.value||0));
  v+=ownHigh*prof.highCardRate*.18;
  return v;
}
// Fair opponent model for hard search: never reads the player's hidden
// hand. It samples representative cards from the unseen pool (player hand
// + deck combined, order unknown) — a high, median and special threat.
function modelledOpponentCards(g,color){
  const opp=color==='blue'?'red':'blue';
  const unseen=[...(g.hands[opp]||[]),...(g.decks[opp]||[])];
  const nums=unseen.filter(c=>c.type==='num').sort((a,b)=>a.value-b.value);
  const specials=unseen.filter(c=>c.type==='special');
  const picks=[];
  if(nums.length){picks.push(nums[nums.length-1]);picks.push(nums[Math.floor(nums.length/2)]);}
  if(specials.length)picks.push(specials[0]);
  return picks.map((c,i)=>({...c,id:'model-'+i}));
}
function opponentBestReply(g,color,profile){
  const opp=color==='blue'?'red':'blue';
  if(g.status!=='playing')return evaluateBoard(g,color,profile);
  if(g.turn===color){
    // Combo / extra turn: value the best follow-up we can actually play.
    let best=-Infinity;
    for(const mv of legalMoves(g,color)){
      const next=applyCandidate(g,color,mv);
      if(next)best=Math.max(best,evaluateBoard(next,color,profile));
    }
    return best===-Infinity?evaluateBoard(g,color,profile):best;
  }
  let worst=Infinity;
  const modelCards=modelledOpponentCards(g,color);
  for(const card of modelCards){
    for(const cell of g.cells.filter(c=>c.owner===null)){
      const clone=cloneGame(g);
      clone.hands[opp]=[{...card}];
      const cCard=clone.hands[opp][0];
      clone.hands[opp]=[];
      if(applyMove(clone,opp,cCard,cell.q,cell.r))continue;
      worst=Math.min(worst,evaluateBoard(clone,color,profile));
    }
  }
  return worst===Infinity?evaluateBoard(g,color,profile):worst;
}
function chooseAiMove(g,color='red',difficulty,profile){
  difficulty=sanitizeAiDifficulty(difficulty||g.aiDifficulty);
  profile=sanitizeAiProfile(profile||g.aiProfile);
  const ranked=[];
  for(const mv of legalMoves(g,color)){
    const next=applyCandidate(g,color,mv);
    if(!next)continue;
    ranked.push({...mv,next,value:evaluateBoard(next,color,profile)});
  }
  if(!ranked.length)return null;
  ranked.sort((a,b)=>b.value-a.value);
  let chosen;
  if(difficulty==='easy'){
    // Mostly relaxed/random, sometimes a reasonable move; rarely optimal.
    if(Math.random()<.68)chosen=ranked[Math.floor(Math.random()*ranked.length)];
    else{
      const lo=Math.floor(ranked.length*.35), hi=Math.max(lo+1,Math.floor(ranked.length*.85));
      chosen=ranked[lo+Math.floor(Math.random()*(hi-lo))];
    }
  }else if(difficulty==='medium'){
    // One-ply positional play with small noise.
    chosen=ranked.map(m=>({m,v:m.value+Math.random()*7})).sort((a,b)=>b.v-a.v)[0].m;
  }else{
    // Hard: prune to the best candidates, then minimax against the fair
    // modelled opponent reply. Learned tendencies enter evaluateBoard.
    let best=-Infinity;
    for(const cand of ranked.slice(0,16)){
      const reply=opponentBestReply(cand.next,color,profile);
      const total=cand.value*.35+reply*.65+Math.random()*.15;
      if(total>best){best=total;chosen=cand;}
    }
  }
  return {diff:chosen.value,cardId:chosen.cardId,q:chosen.q,r:chosen.r};
}
function aiMove(g){ return chooseAiMove(g,'red',g.aiDifficulty,g.aiProfile); }
function runAiTurns(g){
  // Loop so Combo does not strand the game on red.
  let guard=0;
  while (g.status==='playing' && g.turn==='red' && guard++<200){
    const mv=aiMove(g); if (!mv) break;
    const ai=g.hands.red.find(c=>c.id===mv.cardId); if (!ai) break;
    g.hands.red=g.hands.red.filter(c=>c.id!==mv.cardId);
    if (applyMove(g,'red',ai,mv.q,mv.r)) break;
  }
}

const LABELS={'zh-HK':'沒有網絡','zh-TW':'沒有網路','en':'No network','ja':'ネットワークなし','ko':'네트워크 없음','zh-CN':'没有网络','es':'Sin red','pt':'Sem rede','fr':'Pas de réseau','de':'Kein Netzwerk','th':'ไม่มีเครือข่าย','vi':'Không có mạng','id':'Tidak ada jaringan'};
let game=null, meta=null;
const isOffline=()=>!navigator.onLine;
const label=()=>LABELS[window.I18N?.lang]||LABELS.en;
function cachedProfile(){
 try{const u=(typeof currentUser!=='undefined'&&currentUser)||null;
  if(u){const p={name:u.name,level:u.level||1,unlockedSpecials:u.unlockedSpecials||[]};localStorage.setItem('hexOfflineProfile',JSON.stringify(p));return p;}
  return JSON.parse(localStorage.getItem('hexOfflineProfile')||'null')||{name:localStorage.getItem('hexName')||'玩家',level:1,unlockedSpecials:[]};
 }catch(e){return {name:'玩家',level:1,unlockedSpecials:[]};}
}
function publicOffline(){
 const reveal=meta.mode==='local';
 const hand=c=>(reveal||c==='blue')?game.hands[c]:game.hands[c].map(()=>({hidden:true}));
 return {code:'OFFLINE',mode:meta.mode,status:'playing',privateRoom:false,offline:true,
  players:{blue:{name:meta.name,level:meta.level,present:true},red:{name:meta.mode==='local'?'玩家 2':'電腦',level:meta.mode==='local'?meta.level:null,present:true}},
  abandonment:null,idle:null,you:'blue',spectator:false,spectators:[],firstPlayer:game.firstPlayer,
  turn:game.turn,moveNo:game.moveNo,gameId:game.gameId,size:game.size,sizeKey:game.sizeKey,
  specialMode:game.specialMode,dealOrder:game.dealOrder,level:game.level,aiDifficulty:game.aiDifficulty,
  cells:game.cells,scores:scores(game),winner:game.winner,gameStatus:game.status,
  hands:{blue:hand('blue'),red:hand('red')},deckCounts:{blue:game.decks.blue.length,red:game.decks.red.length},
  lastMove:game.lastMove,reveal:{status:'none',requestedBy:null,cost:200},messages:[],chatPermanent:false,
  chatPermanentCost:100,joinRequests:[],opponent:null};
}
function start(mode,firstPlayer='blue'){
 const p=cachedProfile(), name=(document.getElementById('name')?.value||p.name||'玩家').slice(0,12);
 meta={mode,name,level:p.level||1};
 game=newGame({sizeKey:document.getElementById('size').value,specialMode:document.getElementById('special').value,
  level:p.level||1,unlockedSpecials:p.unlockedSpecials||[],dealOrder:document.getElementById('dealOrder')?.value||'random',
  aiDifficulty:document.getElementById('aiDifficulty')?.value||'medium',firstPlayer});
 if(mode==='ai'&&game.turn==='red')runAiTurns(game);
 return {code:'OFFLINE',color:'blue',token:'offline',localRedToken:'offline-red',offline:true,state:publicOffline()};
}
function move(cardId,q,r){
 if(!game||!meta)throw new Error('offline_no_game');
 const color=meta.mode==='local'?game.turn:'blue';
 const card=game.hands[color].find(c=>c.id===cardId); if(!card)throw new Error('card_not_in_hand');
 game.hands[color]=game.hands[color].filter(c=>c.id!==cardId);
 const err=applyMove(game,color,card,q,r);
 if(err){game.hands[color].push(card);throw new Error(err);}
 if(meta.mode==='ai')runAiTurns(game);
 return {state:publicOffline()};
}
function rematch(){const first=game?.firstPlayer==='blue'?'red':'blue';return start(meta.mode,first);}
function syncUi(){
 const off=isOffline(); document.body.classList.toggle('is-offline',off);
 document.querySelectorAll('[data-mode="room"]').forEach(b=>{b.disabled=off;b.classList.toggle('offline-disabled',off);b.setAttribute('aria-disabled',String(off));});
 document.querySelectorAll('[data-act="mode:room"]').forEach(b=>{
  b.disabled=off;b.classList.toggle('offline-room-hot',off);
  let s=b.querySelector('.offline-room-label');
  if(off&&!s){s=document.createElement('span');s.className='offline-room-label';b.appendChild(s);}
  if(s){s.textContent=label();s.hidden=!off;}
 });
 if(off&&typeof mode!=='undefined'&&mode==='room')document.querySelector('[data-mode="ai"]')?.click();
}
window.HexOffline={isOffline,start,move,rematch,syncUi,label,active:()=>!!(typeof session!=='undefined'&&session&&session.offline)};
addEventListener('online',syncUi);addEventListener('offline',syncUi);
addEventListener('hex-lang-change',syncUi);
setInterval(()=>{cachedProfile();syncUi();},2000);
if(document.readyState==='loading')addEventListener('DOMContentLoaded',syncUi);else syncUi();
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
})();
