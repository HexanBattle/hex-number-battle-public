'use strict';
/*
 * 六角數字對戰《藍紅霓虹》— publicly deployable room server.
 * No external dependencies, no external DB required for first deploy.
 *
 * Persistence: MemoryStore below is the persistence interface. For a real
 * public launch with charging, replace it with Postgres/Redis implementing
 * the same get/set methods — rooms, accounts and the token ledger must
 * survive restarts before taking real money.
 *
 * Charging: NO real charging is implemented. See /api/billing/* stubs and
 * .env.example (STRIPE_SECRET_KEY etc. are TODO placeholders, never commit
 * real secrets).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

// ---------------------------------------------------------------- store
class MemoryStore {
  constructor() { this.rooms = new Map(); this.accounts = new Map(); }
  getRoom(code) { return this.rooms.get(code); }
  setRoom(code, room) { this.rooms.set(code, room); }
  getAccount(id) { return this.accounts.get(id); }
  setAccount(id, acct) { this.accounts.set(id, acct); }
  findAccountByDevice(deviceId) {
    for (const a of this.accounts.values()) if (a.deviceId === deviceId) return a;
    return null;
  }
}
const store = new MemoryStore();

// ---------------------------------------------------------------- constants
const DIRS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
const SPECIAL_POOL = [
  // fair-mode unlock levels (pool is set by the lower-level player)
  { id:'lock',    icon:'🔒', unlock:1 },
  { id:'bomb',    icon:'💣', unlock:1 },
  { id:'reverse', icon:'⇄',  unlock:1 },
  { id:'seal',    icon:'⛔', unlock:2 },
  { id:'boost',   icon:'⬆',  unlock:3 },
  { id:'weaken',  icon:'⬇',  unlock:4 },
  { id:'wild',    icon:'★',  unlock:5 },
  { id:'extra',   icon:'↺',  unlock:6 },
  { id:'swap',    icon:'⇋',  unlock:8 },
  { id:'copy',    icon:'⧉',  unlock:10 },
  { id:'repair',  icon:'✚',  unlock:10 },
];
const BOARD_SIZES = { short:20, medium:36, long:50 };
const ENERGY_CAP = 5, ENERGY_REGEN_MS = 12*60*1000;
const STARTER_TOKENS = 300, WIN_TOKENS = 100, REVEAL_COST = 200;
const TOKEN_PACKS = [ // TODO(charging): wire these to Stripe Prices
  { id:'pack_small', tokens:500,  priceEnv:'STRIPE_PRICE_PACK_SMALL' },
  { id:'pack_large', tokens:1500, priceEnv:'STRIPE_PRICE_PACK_LARGE' },
  { id:'pass_monthly', tokens:0, priceEnv:'STRIPE_PRICE_PASS_MONTHLY' },
];

const uid = () => crypto.randomBytes(12).toString('hex');
const roomCode = () => {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let c = ''; for (let i=0;i<6;i++) c += chars[crypto.randomInt(chars.length)];
  return store.getRoom(c) ? roomCode() : c;
};
function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i=a.length-1;i>0;i--){ const j=Math.floor(rng()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
function mulberry(seed){ return function(){ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

// ---------------------------------------------------------------- accounts / ledger hooks
function levelFromXp(xp){ return Math.min(10, 1 + Math.floor(xp/500)); }
function refreshEnergy(acct){
  const now = Date.now();
  while (acct.energy < ENERGY_CAP && acct.energyUpdatedAt + ENERGY_REGEN_MS <= now){
    acct.energy++; acct.energyUpdatedAt += ENERGY_REGEN_MS;
  }
  if (acct.energy >= ENERGY_CAP) acct.energyUpdatedAt = now;
  return acct;
}
function publicAccount(a){
  refreshEnergy(a);
  return { id:a.id, name:a.name, energy:a.energy, energyCap:ENERGY_CAP,
    nextEnergyAt: a.energy>=ENERGY_CAP ? null : a.energyUpdatedAt+ENERGY_REGEN_MS,
    tokens:a.tokens, xp:a.xp, level:levelFromXp(a.xp) };
}
function getOrCreateAccount(name, deviceId){
  let a = deviceId ? store.findAccountByDevice(deviceId) : null;
  if (!a){
    a = { id:uid(), deviceId:deviceId||uid(), name:(name||'玩家').slice(0,24),
      energy:ENERGY_CAP, energyUpdatedAt:Date.now(), tokens:STARTER_TOKENS, xp:0,
      ledger:[{ at:Date.now(), type:'starter', tokens:STARTER_TOKENS }] };
    store.setAccount(a.id, a);
  }
  if (name) a.name = String(name).slice(0,24);
  return a;
}
function spendEnergy(acct){
  refreshEnergy(acct);
  if (acct.energy < 1) return false;
  if (acct.energy === ENERGY_CAP) acct.energyUpdatedAt = Date.now();
  acct.energy--; return true;
}
function addTokens(acct, amount, type){
  acct.tokens += amount;
  acct.ledger.push({ at:Date.now(), type, tokens:amount, balance:acct.tokens });
}

// ---------------------------------------------------------------- game engine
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
  return [...cells.values()].map(c=>({ ...c, owner:null, value:null, locked:false, special:null, specialOwner:null }));
}
function buildDecks(size, specialMode, level, rng){
  const perPlayer = size/2;
  const pool = SPECIAL_POOL.filter(s=>s.unlock<=level).map(s=>s.id);
  let specialCount = 0;
  if (specialMode==='all') specialCount = Math.min(pool.length, Math.max(0, perPlayer-4));
  else if (specialMode==='random'){
    const cap = size<=20?3:size<=36?6:8;
    specialCount = Math.floor(rng()*(Math.min(cap,pool.length)+1));
  }
  const specials = shuffle(pool, rng).slice(0, specialCount);
  const numCount = perPlayer - specialCount;
  const values = [];
  for (let i=0;i<numCount;i++) values.push((i%10)+1);
  const template = shuffle(
    [...values.map(v=>({type:'num',value:v})), ...specials.map(s=>({type:'special',special:s}))],
    rng);
  // identical draw order for both players (fair mode)
  const mk = color => template.map((c,i)=>({ id:color+'-'+i, ...c }));
  return { blue: mk('blue'), red: mk('red') };
}
function newGame({ sizeKey='short', specialMode='random', level=1, firstPlayer='blue' }){
  const size = BOARD_SIZES[sizeKey] || 20;
  const rng = mulberry(crypto.randomInt(2**31));
  const decks = buildDecks(size, specialMode, level, rng);
  const game = {
    size, sizeKey, specialMode, level, firstPlayer, turn:firstPlayer,
    cells: genBoard(size, rng),
    hands: { blue:[], red:[] }, decks,
    status:'playing', winner:null, moveNo:0, lastMove:null, awarded:false,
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
function applyMove(g, color, card, q, r, wildValue){
  const cell = cellAt(g,q,r);
  if (!cell) return '格不存在';
  if (cell.owner!==null) return '嗰格已經有牌';
  const opp = color==='blue'?'red':'blue';
  let extraTurn = false;
  if (card.type==='num' || card.special==='wild' || card.special==='copy'){
    let value = card.value;
    if (card.special==='wild') value = Math.min(10, Math.max(1, parseInt(wildValue)||10));
    if (card.special==='copy'){
      const own = neighbours(g,cell).filter(n=>n.owner===color).map(n=>n.value||0);
      value = own.length ? Math.max(...own) : 1;
    }
    cell.owner=color; cell.value=value; cell.special=card.special||null; cell.specialOwner=color;
    flipWithNumber(g, cell, color);
  } else {
    cell.owner='special'; cell.special=card.special; cell.specialOwner=color; cell.value=null;
    const adj = neighbours(g,cell);
    const numbered = adj.filter(n=>n.owner==='blue'||n.owner==='red');
    switch(card.special){
      case 'lock': numbered.forEach(n=>n.locked=true); break;
      case 'bomb': numbered.filter(n=>!n.locked).forEach(n=>{n.owner='neutral';}); break;
      case 'reverse': numbered.filter(n=>!n.locked).forEach(n=>{n.owner=n.owner==='blue'?'red':'blue';}); break;
      case 'seal': adj.filter(n=>n.owner===null).forEach(n=>{n.owner='sealed';}); break;
      case 'boost': numbered.filter(n=>n.owner===color).forEach(n=>{n.value+=2;}); break;
      case 'weaken': numbered.filter(n=>n.owner===opp).forEach(n=>{n.value=Math.max(1,n.value-2);}); break;
      case 'repair': adj.filter(n=>n.owner==='neutral').forEach(n=>{n.owner=color;}); break;
      case 'extra': extraTurn=true; break;
      case 'swap': {
        const own=g.cells.filter(c=>c.owner===color), foe=g.cells.filter(c=>c.owner===opp);
        if (own.length&&foe.length){
          const a=own.reduce((m,c)=>c.value<m.value?c:m), b=foe.reduce((m,c)=>c.value>m.value?c:m);
          a.owner=opp; b.owner=color;
        } break; }
    }
  }
  g.moveNo++; g.lastMove={ color, q, r, card:card.special||card.value };
  if (g.decks[color].length) g.hands[color].push(g.decks[color].shift());
  const playable = g.cells.some(c=>c.owner===null);
  const cardsLeft = ['blue','red'].some(c=>g.hands[c].length||g.decks[c].length);
  if (!playable || !cardsLeft){
    g.status='finished';
    const s=scores(g); g.winner = s.blue===s.red?'draw':(s.blue>s.red?'blue':'red');
  } else {
    g.turn = extraTurn ? color : opp;
    // if next player has no cards, pass back
    if (!g.hands[g.turn].length && g.hands[color].length) g.turn=color;
  }
  return null;
}
function aiMove(g){
  const color='red'; let best=null;
  for (const card of g.hands[color]){
    for (const cell of g.cells.filter(c=>c.owner===null)){
      const clone = JSON.parse(JSON.stringify(g));
      const cCard = clone.hands[color].find(c=>c.id===card.id);
      clone.hands[color]=clone.hands[color].filter(c=>c.id!==card.id);
      if (applyMove(clone,color,cCard,cell.q,cell.r,10)) continue;
      const s=scores(clone), diff=s.red-s.blue + Math.random()*0.5;
      if (!best||diff>best.diff) best={diff,cardId:card.id,q:cell.q,r:cell.r};
    }
  }
  return best;
}

// ---------------------------------------------------------------- rooms / redaction
function publicState(room, viewerColor){
  const g=room.game, reveal = room.reveal.status==='accepted' || room.mode==='local';
  const handFor = color => (reveal || color===viewerColor)
    ? g.hands[color]
    : g.hands[color].map(()=>({ hidden:true }));
  return {
    code:room.code, mode:room.mode, status:room.status,
    players:{ blue:room.players.blue?{name:room.players.blue.name}:null,
              red:room.players.red?{name:room.players.red.name}:null },
    you:viewerColor, firstPlayer:g.firstPlayer, turn:g.turn, moveNo:g.moveNo,
    size:g.size, sizeKey:g.sizeKey, specialMode:g.specialMode,
    cells:g.cells, scores:scores(g), winner:g.winner, gameStatus:g.status,
    hands:{ blue:handFor('blue'), red:handFor('red') },
    deckCounts:{ blue:g.decks.blue.length, red:g.decks.red.length },
    lastMove:g.lastMove,
    reveal:{ status:room.reveal.status, requestedBy:room.reveal.requestedBy, cost:REVEAL_COST },
  };
}
function awardIfFinished(room){
  const g=room.game;
  if (g.status!=='finished'||g.awarded) return;
  g.awarded=true;
  for (const color of ['blue','red']){
    const p=room.players[color]; if(!p||!p.accountId) continue;
    const acct=store.getAccount(p.accountId); if(!acct) continue;
    const won=g.winner===color, draw=g.winner==='draw';
    if (won) addTokens(acct, WIN_TOKENS, 'win');
    acct.xp += won?100:draw?50:30;
  }
}

// ---------------------------------------------------------------- http helpers
function send(res, status, body, type='application/json'){
  const data = type==='application/json' ? JSON.stringify(body) : body;
  res.writeHead(status, { 'Content-Type':type+'; charset=utf-8', 'Cache-Control':'no-store' });
  res.end(data);
}
function readBody(req){ return new Promise(resolve=>{
  let d=''; req.on('data',c=>{d+=c; if(d.length>1e6)req.destroy();});
  req.on('end',()=>{ try{resolve(JSON.parse(d||'{}'));}catch{resolve({});} });
});}
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};

const server = http.createServer(async (req,res)=>{
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try{
    if (p==='/api/health') return send(res,200,{ok:true,service:'hex-number-battle',rooms:store.rooms.size});
    if (p==='/api/config') return send(res,200,{
      chargingEnabled:false, // TODO(charging): flip only after Stripe + persistent DB + terms are live
      energyCap:ENERGY_CAP, energyRegenMinutes:12, winTokens:WIN_TOKENS,
      revealCost:REVEAL_COST, tokenPacks:TOKEN_PACKS.map(t=>({id:t.id,tokens:t.tokens})),
      specialPool:SPECIAL_POOL, boardSizes:BOARD_SIZES });
    if (p==='/api/account' && req.method==='POST'){
      const b=await readBody(req);
      return send(res,200,{ account:publicAccount(getOrCreateAccount(b.name,b.deviceId)) });
    }
    // ---- charging stubs (no real money moves here) ----
    if (p.startsWith('/api/billing/')){
      return send(res,501,{ error:'charging_not_enabled',
        todo:'TODO(charging): create Stripe account, set STRIPE_SECRET_KEY / STRIPE_PRICE_* env vars, ' +
             'implement Checkout Session + webhook that credits the server-side token ledger, ' +
             'add terms/privacy/refund pages and a persistent database first.' });
    }
    if (p==='/api/rooms' && req.method==='POST'){
      const b=await readBody(req);
      const acct=getOrCreateAccount(b.name,b.deviceId);
      if (!spendEnergy(acct)) return send(res,402,{error:'out_of_energy',account:publicAccount(acct)});
      const mode=['room','ai','local'].includes(b.mode)?b.mode:'room';
      const level=Math.min(10,Math.max(1,parseInt(b.level)||levelFromXp(acct.xp)));
      const code=roomCode();
      const room={ code, mode, status: mode==='room'?'waiting':'playing',
        players:{ blue:{name:acct.name,accountId:acct.id,token:uid()},
                  red: mode==='ai'?{name:'電腦',accountId:null,token:uid()}
                     : mode==='local'?{name:'紅方（同機）',accountId:null,token:uid()}:null },
        game:newGame({sizeKey:b.sizeKey,specialMode:b.specialMode,level}),
        reveal:{status:'none',requestedBy:null} };
      store.setRoom(code,room);
      return send(res,201,{ code, color:'blue', token:room.players.blue.token,
        localRedToken: mode==='local'?room.players.red.token:null,
        account:publicAccount(acct), state:publicState(room,'blue') });
    }
    const m = p.match(/^\/api\/rooms\/([A-Z0-9]{6})(\/(join|move|rematch|reveal))?$/);
    if (m){
      const room=store.getRoom(m[1]);
      if (!room) return send(res,404,{error:'room_not_found'});
      const action=m[3];
      if (!action && req.method==='GET'){
        const token=url.searchParams.get('token');
        const color = room.players.blue&&room.players.blue.token===token?'blue'
                    : room.players.red&&room.players.red.token===token?'red':null;
        if (!color) return send(res,403,{error:'bad_token'});
        return send(res,200,{ state:publicState(room,color) });
      }
      const b=await readBody(req);
      if (action==='join'){
        if (room.mode!=='room') return send(res,400,{error:'not_a_room_game'});
        if (room.players.red) return send(res,409,{error:'room_full'});
        const acct=getOrCreateAccount(b.name,b.deviceId);
        if (!spendEnergy(acct)) return send(res,402,{error:'out_of_energy',account:publicAccount(acct)});
        room.players.red={name:acct.name,accountId:acct.id,token:uid()};
        room.status='playing';
        return send(res,200,{ code:room.code,color:'red',token:room.players.red.token,
          account:publicAccount(acct), state:publicState(room,'red') });
      }
      const color = room.players.blue&&room.players.blue.token===b.token?'blue'
                  : room.players.red&&room.players.red.token===b.token?'red':null;
      if (!color) return send(res,403,{error:'bad_token'});
      if (action==='move'){
        const g=room.game;
        if (room.status!=='playing') return send(res,409,{error:'waiting_for_opponent'});
        if (g.status!=='playing') return send(res,409,{error:'game_finished'});
        if (g.turn!==color) return send(res,409,{error:'not_your_turn'});
        const idx=g.hands[color].findIndex(c=>c.id===b.cardId);
        if (idx<0) return send(res,400,{error:'card_not_in_hand'});
        const [card]=g.hands[color].splice(idx,1);
        const err=applyMove(g,color,card,parseInt(b.q),parseInt(b.r),b.wildValue);
        if (err){ g.hands[color].splice(idx,0,card); return send(res,400,{error:err}); }
        if (room.mode==='ai' && g.status==='playing' && g.turn==='red'){
          const mv=aiMove(g);
          if (mv){ const ai=g.hands.red.find(c=>c.id===mv.cardId);
            g.hands.red=g.hands.red.filter(c=>c.id!==mv.cardId);
            applyMove(g,'red',ai,mv.q,mv.r,10); }
        }
        awardIfFinished(room);
        return send(res,200,{ state:publicState(room,color) });
      }
      if (action==='rematch'){
        const nextFirst = room.game.firstPlayer==='blue'?'red':'blue'; // alternate first player
        room.game=newGame({sizeKey:room.game.sizeKey,specialMode:room.game.specialMode,
          level:room.game.level,firstPlayer:nextFirst});
        room.reveal={status:'none',requestedBy:null}; room.status='playing';
        if (room.mode==='ai' && room.game.turn==='red'){
          const mv=aiMove(room.game);
          if (mv){ const ai=room.game.hands.red.find(c=>c.id===mv.cardId);
            room.game.hands.red=room.game.hands.red.filter(c=>c.id!==mv.cardId);
            applyMove(room.game,'red',ai,mv.q,mv.r,10); }
        }
        return send(res,200,{ state:publicState(room,color) });
      }
      if (action==='reveal'){
        // mutual-consent reveal: requester pays only after opponent accepts
        if (b.op==='request'){ room.reveal={status:'requested',requestedBy:color}; }
        else if (b.op==='cancel' && room.reveal.requestedBy===color){ room.reveal={status:'none',requestedBy:null}; }
        else if (b.op==='accept' && room.reveal.status==='requested' && room.reveal.requestedBy!==color){
          const reqPlayer=room.players[room.reveal.requestedBy];
          const acct=reqPlayer&&reqPlayer.accountId?store.getAccount(reqPlayer.accountId):null;
          if (acct){ if(acct.tokens<REVEAL_COST) return send(res,402,{error:'not_enough_tokens'});
            addTokens(acct,-REVEAL_COST,'reveal_hand'); }
          room.reveal.status='accepted';
        } else return send(res,400,{error:'bad_reveal_op'});
        return send(res,200,{ state:publicState(room,color) });
      }
    }
    // static files
    const file = p==='/' ? 'index.html' : p.slice(1);
    const full = path.join(PUBLIC_DIR, path.normalize(file));
    if (!full.startsWith(PUBLIC_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory())
      return send(res,404,{error:'not_found'});
    return send(res,200,fs.readFileSync(full),MIME[path.extname(full)]||'application/octet-stream');
  }catch(e){ console.error(e); return send(res,500,{error:'server_error'}); }
});
if (require.main===module) server.listen(PORT,()=>console.log('hex-number-battle listening on '+PORT));
module.exports={ server, store, newGame, applyMove, scores };
