'use strict';
/*
 * 六角數字對戰《藍紅霓虹》— publicly deployable room server.
 *
 * Accounts: guest trial + Google / Apple / email (magic link) login.
 * A guest account can bind (upgrade to) Google/Apple/email, and a logged-in
 * account can bind the other providers later (e.g. email first, then bind
 * Google + Apple), preserving level/XP/history/tokens/energy. If the
 * identity being bound already belongs to another account, nothing is
 * merged silently: the user gets an explicit merge-confirmation flow.
 *
 * Persistence: Postgres when DATABASE_URL is set (accounts, sessions,
 * magic-link tokens in one JSONB row), otherwise a local JSON file
 * (DATA_FILE, default ./data.json, gitignored) so records survive restarts
 * in dev. Rooms stay in memory (a live room does not survive a restart).
 * On Render the filesystem is ephemeral, so production MUST set
 * DATABASE_URL (Render Postgres) for permanent records.
 *
 * Charging: NO real charging is implemented. See /api/billing/* stubs.
 * Never commit real secrets; provider keys come from env vars only.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const net = require('net');
const tls = require('tls');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_COOKIE = 'hex_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAGIC_TTL_MS = 30 * 60 * 1000;

// ---------------------------------------------------------------- constants
const DIRS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
const SPECIAL_POOL = [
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
const XP_WIN = 100, XP_DRAW = 50, XP_LOSS = 30, XP_PER_LEVEL = 500, MAX_LEVEL = 10;
const TOKEN_PACKS = [ // TODO(charging): wire these to Stripe Prices
  { id:'pack_small', tokens:500,  priceEnv:'STRIPE_PRICE_PACK_SMALL' },
  { id:'pack_large', tokens:1500, priceEnv:'STRIPE_PRICE_PACK_LARGE' },
  { id:'pass_monthly', tokens:0, priceEnv:'STRIPE_PRICE_PASS_MONTHLY' },
];

const uid = () => crypto.randomBytes(12).toString('hex');
const randomToken = () => crypto.randomBytes(32).toString('base64url');
const hashToken = t => crypto.createHash('sha256').update(String(t)).digest('hex');
function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i=a.length-1;i>0;i--){ const j=Math.floor(rng()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
function mulberry(seed){ return function(){ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

// ---------------------------------------------------------------- provider config
const providerConfig = () => ({
  google: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  apple: !!(process.env.APPLE_CLIENT_ID && process.env.APPLE_TEAM_ID &&
            process.env.APPLE_KEY_ID && process.env.APPLE_PRIVATE_KEY),
  // In dev without SMTP, magic links are returned/logged instead of emailed.
  email: !!(process.env.SMTP_HOST && process.env.SMTP_FROM) || !IS_PROD,
  emailSmtp: !!(process.env.SMTP_HOST && process.env.SMTP_FROM),
});
function baseUrl(req){
  if (process.env.APP_BASE_URL) return process.env.APP_BASE_URL.replace(/\/+$/,'');
  const proto = (req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  return proto + '://' + (req.headers.host || ('localhost:' + PORT));
}

// ---------------------------------------------------------------- accounts model
function levelFromXp(xp){ return Math.min(MAX_LEVEL, 1 + Math.floor((xp||0)/XP_PER_LEVEL)); }
function normalizeAccount(a){
  a.providers = a.providers || {};
  if (a.deviceId && !a.providers.guest)
    a.providers.guest = { sub:a.deviceId, linkedAt:a.createdAt || Date.now() };
  a.name = a.name || '玩家';
  a.email = a.email || null;
  a.createdAt = a.createdAt || Date.now();
  a.lastLoginAt = a.lastLoginAt || a.createdAt;
  a.xp = a.xp || 0; a.tokens = a.tokens ?? STARTER_TOKENS;
  a.energy = a.energy ?? ENERGY_CAP;
  a.energyUpdatedAt = a.energyUpdatedAt || Date.now();
  a.wins = a.wins || 0; a.losses = a.losses || 0; a.draws = a.draws || 0;
  a.ledger = a.ledger || []; a.history = a.history || [];
  return a;
}
function isGuestOnly(a){
  return !a.providers.google && !a.providers.apple && !a.providers.email;
}
function refreshEnergy(acct){
  const now = Date.now();
  while (acct.energy < ENERGY_CAP && acct.energyUpdatedAt + ENERGY_REGEN_MS <= now){
    acct.energy++; acct.energyUpdatedAt += ENERGY_REGEN_MS;
  }
  if (acct.energy >= ENERGY_CAP) acct.energyUpdatedAt = now;
  return acct;
}
function publicAccount(a, full){
  refreshEnergy(a);
  const level = levelFromXp(a.xp);
  const out = { id:a.id, name:a.name, email:a.email,
    providers:Object.keys(a.providers), guestOnly:isGuestOnly(a),
    energy:a.energy, energyCap:ENERGY_CAP,
    nextEnergyAt: a.energy>=ENERGY_CAP ? null : a.energyUpdatedAt+ENERGY_REGEN_MS,
    tokens:a.tokens, xp:a.xp, level,
    xpIntoLevel: level>=MAX_LEVEL ? XP_PER_LEVEL : a.xp % XP_PER_LEVEL,
    xpForNextLevel: level>=MAX_LEVEL ? null : XP_PER_LEVEL,
    wins:a.wins, losses:a.losses, draws:a.draws,
    createdAt:a.createdAt, lastLoginAt:a.lastLoginAt };
  if (full) out.history = a.history.slice(0,20);
  return out;
}

// ---------------------------------------------------------------- persistent store
class PersistentStore {
  constructor(opts={}){
    this.rooms = new Map();
    this.accounts = new Map();
    this.sessions = new Map();      // tokenHash -> {accountId, createdAt, expiresAt}
    this.magicTokens = new Map();   // tokenHash -> {email, bindAccountId, expiresAt}
    this.pendingMerges = new Map(); // id -> {fromAccountId, toAccountId, provider, expiresAt}
    this.dataFile = opts.dataFile !== undefined ? opts.dataFile
      : (process.env.DATA_FILE || path.join(__dirname, 'data.json'));
    this.databaseUrl = opts.databaseUrl !== undefined ? opts.databaseUrl
      : (process.env.DATABASE_URL || '');
    this.mode = this.databaseUrl ? 'postgres'
      : (this.dataFile === ':memory:' ? 'memory' : 'file');
    this._pgQueue = Promise.resolve();
    this.ready = this._init();
  }
  serialize(){
    const entries = m => [...m.entries()].map(([k,v]) => ({ key:k, ...v }));
    return { accounts:[...this.accounts.values()],
      sessions:entries(this.sessions), magicTokens:entries(this.magicTokens),
      pendingMerges:entries(this.pendingMerges) };
  }
  loadData(d){
    if (!d) return;
    for (const a of d.accounts || []) this.accounts.set(a.id, normalizeAccount(a));
    const load = (map, rows) => { for (const r of rows || []){ const {key,...v}=r; map.set(key,v); } };
    load(this.sessions, d.sessions); load(this.magicTokens, d.magicTokens);
    load(this.pendingMerges, d.pendingMerges);
    const now = Date.now();
    for (const [k,s] of this.sessions) if (s.expiresAt < now) this.sessions.delete(k);
    for (const [k,s] of this.magicTokens) if (s.expiresAt < now) this.magicTokens.delete(k);
    for (const [k,s] of this.pendingMerges) if (s.expiresAt < now) this.pendingMerges.delete(k);
  }
  async _init(){
    if (this.mode === 'postgres'){
      const { Pool } = require('pg'); // only dependency, only when DATABASE_URL set
      const url = this.databaseUrl;
      let ssl = false;
      if (process.env.DATABASE_SSL === 'true') ssl = { rejectUnauthorized:false };
      else if (process.env.DATABASE_SSL !== 'false' &&
               (/sslmode=require/.test(url) || /\.render\.com/.test(url)))
        ssl = { rejectUnauthorized:false };
      this.pool = new Pool({ connectionString:url, ssl, max:5 });
      await this.pool.query(
        'CREATE TABLE IF NOT EXISTS hex_store (key TEXT PRIMARY KEY, data JSONB NOT NULL)');
      const r = await this.pool.query("SELECT data FROM hex_store WHERE key='state'");
      if (r.rows.length) this.loadData(r.rows[0].data);
    } else if (this.mode === 'file' && fs.existsSync(this.dataFile)){
      try { this.loadData(JSON.parse(fs.readFileSync(this.dataFile,'utf8'))); }
      catch(e){ console.error('data file unreadable, starting empty:', e.message); }
    }
  }
  save(){
    if (this.mode === 'file'){
      const tmp = this.dataFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.serialize()));
      fs.renameSync(tmp, this.dataFile);
    } else if (this.mode === 'postgres'){
      const snapshot = JSON.stringify(this.serialize());
      this._pgQueue = this._pgQueue.then(() => this.pool.query(
        "INSERT INTO hex_store(key,data) VALUES('state',$1::jsonb) " +
        'ON CONFLICT(key) DO UPDATE SET data=EXCLUDED.data', [snapshot]))
        .catch(e => console.error('postgres save failed:', e.message));
    }
  }
  flush(){ return this._pgQueue; }
  getRoom(code){ return this.rooms.get(code); }
  setRoom(code, room){ this.rooms.set(code, room); }
  getAccount(id){ return this.accounts.get(id); }
  setAccount(id, acct){ this.accounts.set(id, acct); this.save(); }
  deleteAccount(id){ this.accounts.delete(id); this.save(); }
  findAccountByDevice(deviceId){
    for (const a of this.accounts.values())
      if (a.deviceId === deviceId || (a.providers.guest && a.providers.guest.sub === deviceId)) return a;
    return null;
  }
  findAccountByProvider(provider, sub){
    for (const a of this.accounts.values())
      if (a.providers[provider] && a.providers[provider].sub === sub) return a;
    return null;
  }
}
const store = new PersistentStore();
const roomCode = () => {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let c = ''; for (let i=0;i<6;i++) c += chars[crypto.randomInt(chars.length)];
  return store.getRoom(c) ? roomCode() : c;
};

// ---------------------------------------------------------------- account operations
function createAccount({ name, email, deviceId } = {}){
  const a = normalizeAccount({ id:uid(), deviceId:deviceId || uid(),
    name:(name || '玩家').slice(0,24), email:email || null,
    createdAt:Date.now(), lastLoginAt:Date.now(), xp:0,
    energy:ENERGY_CAP, energyUpdatedAt:Date.now(), tokens:STARTER_TOKENS,
    wins:0, losses:0, draws:0, history:[],
    ledger:[{ at:Date.now(), type:'starter', tokens:STARTER_TOKENS }] });
  store.setAccount(a.id, a);
  return a;
}
function getOrCreateGuestAccount(name, deviceId){
  let a = deviceId ? store.findAccountByDevice(deviceId) : null;
  // A deviceId alone must never impersonate a bound (real-login) account.
  if (a && !isGuestOnly(a)) a = null;
  if (!a) a = createAccount({ name, deviceId });
  if (name) a.name = String(name).slice(0,24);
  store.save();
  return a;
}
function spendEnergy(acct){
  refreshEnergy(acct);
  if (acct.energy < 1) return false;
  if (acct.energy === ENERGY_CAP) acct.energyUpdatedAt = Date.now();
  acct.energy--; store.save(); return true;
}
function addTokens(acct, amount, type){
  acct.tokens += amount;
  acct.ledger.push({ at:Date.now(), type, tokens:amount, balance:acct.tokens });
}
/*
 * Bind / log in with a provider identity.
 * - Identity already on the current account: just log in.
 * - Identity on ANOTHER account: conflict, no silent merge. Returns
 *   { conflict:true, mergeId } for the explicit confirmation flow.
 * - Identity unbound: attach to current account (guest upgrade or adding
 *   Google/Apple to an email account etc.), or create a fresh account.
 * - Current account already bound to a DIFFERENT identity of same provider:
 *   error 'provider_already_bound' (unlinking is not offered).
 */
function resolveProviderLogin({ provider, sub, email, name, currentAccount }){
  const existing = store.findAccountByProvider(provider, sub);
  if (existing && currentAccount && existing.id !== currentAccount.id){
    const mergeId = uid();
    store.pendingMerges.set(mergeId, { fromAccountId:currentAccount.id,
      toAccountId:existing.id, provider, expiresAt:Date.now() + 15*60*1000 });
    store.save();
    return { conflict:true, mergeId, existing };
  }
  if (existing){
    existing.lastLoginAt = Date.now();
    if (email && !existing.email) existing.email = email;
    if (existing.providers[provider]) existing.providers[provider].email = email || existing.providers[provider].email;
    store.save();
    return { account:existing };
  }
  const target = currentAccount || createAccount({ name, email });
  const bound = target.providers[provider];
  if (bound && bound.sub !== sub) return { error:'provider_already_bound' };
  target.providers[provider] = { sub, email:email || null, linkedAt:Date.now() };
  if (email && !target.email) target.email = email;
  if (name && (target.name === '玩家' || !target.name)) target.name = String(name).slice(0,24);
  target.lastLoginAt = Date.now();
  store.save();
  return { account:target };
}
function mergeAccounts(from, to){
  to.xp += from.xp; to.wins += from.wins; to.losses += from.losses; to.draws += from.draws;
  to.tokens += from.tokens;
  refreshEnergy(from); refreshEnergy(to);
  if (from.energy > to.energy){ to.energy = from.energy; to.energyUpdatedAt = from.energyUpdatedAt; }
  to.history = [...from.history, ...to.history]
    .sort((x,y) => new Date(y.at) - new Date(x.at)).slice(0,200);
  to.ledger = [...to.ledger, ...from.ledger,
    { at:Date.now(), type:'merge_in', tokens:from.tokens, balance:to.tokens }];
  for (const [p,v] of Object.entries(from.providers))
    if (!to.providers[p]) to.providers[p] = v;
  if (!to.email && from.email) to.email = from.email;
  to.lastLoginAt = Date.now();
  for (const s of store.sessions.values())
    if (s.accountId === from.id) s.accountId = to.id;
  store.accounts.delete(from.id);
  store.save();
  return to;
}

// ---------------------------------------------------------------- sessions
function sessionSecret(){ return process.env.SESSION_SECRET || 'dev-only-insecure-secret'; }
function signSessionToken(token){
  const sig = crypto.createHmac('sha256', sessionSecret()).update(token).digest('base64url');
  return token + '.' + sig;
}
function parseCookies(req){
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')){
    const i = part.indexOf('='); if (i < 0) continue;
    out[part.slice(0,i).trim()] = decodeURIComponent(part.slice(i+1).trim());
  }
  return out;
}
function createSession(res, req, account){
  const token = randomToken();
  store.sessions.set(hashToken(token),
    { accountId:account.id, createdAt:Date.now(), expiresAt:Date.now() + SESSION_TTL_MS });
  store.save();
  const secure = IS_PROD || (req.headers['x-forwarded-proto'] || '').includes('https');
  res.setHeader('Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(signSessionToken(token))}; Path=/; HttpOnly; ` +
    `SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS/1000)}${secure ? '; Secure' : ''}`);
}
function clearSession(res, req){
  const raw = parseCookies(req)[SESSION_COOKIE];
  if (raw) store.sessions.delete(hashToken(raw.split('.')[0]));
  store.save();
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}
function sessionAccount(req){
  const raw = parseCookies(req)[SESSION_COOKIE];
  if (!raw) return null;
  const [token, sig] = raw.split('.');
  if (!token || !sig) return null;
  const expect = crypto.createHmac('sha256', sessionSecret()).update(token).digest('base64url');
  if (sig.length !== expect.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
  const s = store.sessions.get(hashToken(token));
  if (!s || s.expiresAt < Date.now()) return null;
  return store.getAccount(s.accountId) || null;
}
// OAuth state (CSRF) + Apple nonce: short-lived, in-memory only.
const oauthStates = new Map();
function newOAuthState(provider, bindAccountId){
  const state = randomToken();
  oauthStates.set(state, { provider, bindAccountId:bindAccountId || null,
    nonce:randomToken(), expiresAt:Date.now() + 10*60*1000 });
  return state;
}
function takeOAuthState(state, provider){
  const s = oauthStates.get(state);
  oauthStates.delete(state);
  if (!s || s.provider !== provider || s.expiresAt < Date.now()) return null;
  return s;
}

// ---------------------------------------------------------------- email (magic link via SMTP)
function smtpSend({ to, subject, text }){
  const host = process.env.SMTP_HOST, from = process.env.SMTP_FROM;
  const port = parseInt(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER, pass = process.env.SMTP_PASS;
  const implicitTls = process.env.SMTP_SECURE === 'true' || port === 465;
  return new Promise((resolve, reject) => {
    let sock, buf = '', waiters = [], lines = [];
    const timer = setTimeout(() => fail(new Error('smtp_timeout')), 20000);
    function fail(e){ clearTimeout(timer); try{ sock && sock.destroy(); }catch{} reject(e); }
    function onData(d){
      buf += d.toString('utf8');
      let i;
      while ((i = buf.indexOf('\r\n')) >= 0){
        const line = buf.slice(0,i); buf = buf.slice(i+2);
        lines.push(line);
        if (/^\d{3} /.test(line)){ // final line of a (possibly multiline) reply
          const reply = lines.join('\n'); lines = [];
          const w = waiters.shift(); if (w) w(reply);
        }
      }
    }
    function read(){ return new Promise(r => waiters.push(r)); }
    async function cmd(c, expect){
      if (c) sock.write(c + '\r\n');
      const reply = await read();
      if (expect && !reply.startsWith(expect)) throw new Error('smtp: ' + reply);
      return reply;
    }
    function attach(s){ sock = s; sock.on('data', onData); sock.on('error', fail); }
    (async () => {
      attach(implicitTls
        ? tls.connect({ host, port, servername:host })
        : net.connect({ host, port }));
      await new Promise((r,j) => { sock.once('connect', r); sock.once('secureConnect', r); sock.once('error', j); });
      await cmd(null, '220');
      let ehlo = await cmd('EHLO hex-number-battle', '250');
      if (!implicitTls && /STARTTLS/i.test(ehlo) && process.env.SMTP_STARTTLS !== 'false'){
        await cmd('STARTTLS', '220');
        const plain = sock; plain.removeAllListeners('data');
        attach(tls.connect({ socket:plain, servername:host }));
        await new Promise((r,j) => { sock.once('secureConnect', r); sock.once('error', j); });
        ehlo = await cmd('EHLO hex-number-battle', '250');
      }
      if (user){
        await cmd('AUTH LOGIN', '334');
        await cmd(Buffer.from(user).toString('base64'), '334');
        await cmd(Buffer.from(pass || '').toString('base64'), '235');
      }
      await cmd(`MAIL FROM:<${from}>`, '250');
      await cmd(`RCPT TO:<${to}>`, '250');
      await cmd('DATA', '354');
      const body = text.replace(/^\./gm, '..');
      await cmd(`From: ${from}\r\nTo: ${to}\r\nSubject: ${subject}\r\n` +
        `Content-Type: text/plain; charset=utf-8\r\n\r\n${body}\r\n.`, '250');
      clearTimeout(timer);
      try{ sock.write('QUIT\r\n'); sock.end(); }catch{}
      resolve();
    })().catch(fail);
  });
}

// ---------------------------------------------------------------- OAuth provider calls
async function fetchJson(url, opts){
  const r = await fetch(url, opts);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('provider_http_' + r.status + ': ' + JSON.stringify(d).slice(0,200));
  return d;
}
async function googleExchange(code, redirectUri){
  const tok = await fetchJson('https://oauth2.googleapis.com/token', {
    method:'POST', headers:{ 'Content-Type':'application/x-www-form-urlencoded' },
    body:new URLSearchParams({ code, client_id:process.env.GOOGLE_CLIENT_ID,
      client_secret:process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri:redirectUri, grant_type:'authorization_code' }) });
  const info = await fetchJson('https://openidconnect.googleapis.com/v1/userinfo',
    { headers:{ Authorization:'Bearer ' + tok.access_token } });
  return { sub:String(info.sub), email:info.email || null, name:info.name || null };
}
const b64urlJson = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
function appleClientSecret(){
  const key = (process.env.APPLE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  const now = Math.floor(Date.now()/1000);
  const head = b64urlJson({ alg:'ES256', kid:process.env.APPLE_KEY_ID });
  const body = b64urlJson({ iss:process.env.APPLE_TEAM_ID, iat:now, exp:now + 180*24*3600,
    aud:'https://appleid.apple.com', sub:process.env.APPLE_CLIENT_ID });
  const sig = crypto.sign('sha256', Buffer.from(head + '.' + body),
    { key, dsaEncoding:'ieee-p1363' }).toString('base64url');
  return head + '.' + body + '.' + sig;
}
let appleJwksCache = null;
async function verifyAppleIdToken(idToken, nonce){
  const [h, p, s] = String(idToken).split('.');
  const header = JSON.parse(Buffer.from(h,'base64url').toString());
  const payload = JSON.parse(Buffer.from(p,'base64url').toString());
  if (!appleJwksCache || appleJwksCache.exp < Date.now()){
    appleJwksCache = { keys:(await fetchJson('https://appleid.apple.com/auth/keys')).keys,
      exp:Date.now() + 3600*1000 };
  }
  const jwk = appleJwksCache.keys.find(k => k.kid === header.kid);
  if (!jwk) throw new Error('apple_unknown_kid');
  const pub = crypto.createPublicKey({ key:jwk, format:'jwk' });
  const ok = crypto.verify('RSA-SHA256', Buffer.from(h + '.' + p), pub,
    Buffer.from(s,'base64url'));
  if (!ok) throw new Error('apple_bad_signature');
  if (payload.iss !== 'https://appleid.apple.com') throw new Error('apple_bad_iss');
  if (payload.aud !== process.env.APPLE_CLIENT_ID) throw new Error('apple_bad_aud');
  if (payload.exp * 1000 < Date.now()) throw new Error('apple_token_expired');
  if (nonce && payload.nonce && payload.nonce !== nonce) throw new Error('apple_bad_nonce');
  return payload;
}
async function appleExchange(code, redirectUri, nonce, userJson){
  const tok = await fetchJson('https://appleid.apple.com/auth/token', {
    method:'POST', headers:{ 'Content-Type':'application/x-www-form-urlencoded' },
    body:new URLSearchParams({ code, client_id:process.env.APPLE_CLIENT_ID,
      client_secret:appleClientSecret(), redirect_uri:redirectUri,
      grant_type:'authorization_code' }) });
  const payload = await verifyAppleIdToken(tok.id_token, nonce);
  let name = null;
  try{ const u = JSON.parse(userJson || '{}');
    if (u.name) name = [u.name.firstName, u.name.lastName].filter(Boolean).join(' ') || null;
  }catch{}
  return { sub:String(payload.sub), email:payload.email || null, name };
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
  const s=scores(g);
  for (const color of ['blue','red']){
    const p=room.players[color]; if(!p||!p.accountId) continue;
    const acct=store.getAccount(p.accountId); if(!acct) continue;
    const oppColor = color==='blue'?'red':'blue';
    const won=g.winner===color, draw=g.winner==='draw';
    const xpEarned = won?XP_WIN:draw?XP_DRAW:XP_LOSS;
    const tokensEarned = won?WIN_TOKENS:0;
    if (won){ acct.wins++; addTokens(acct, WIN_TOKENS, 'win'); }
    else if (draw) acct.draws++; else acct.losses++;
    acct.xp += xpEarned;
    acct.history.unshift({
      at:new Date().toISOString(), mode:room.mode, sizeKey:g.sizeKey, boardSize:g.size,
      opponentType: room.mode==='ai' ? 'ai' : room.mode==='local' ? 'local' : 'player',
      opponentName: room.players[oppColor] ? room.players[oppColor].name : '對手',
      color, result: won?'win':draw?'draw':'loss',
      scoreFor:s[color], scoreAgainst:s[oppColor],
      xpEarned, tokensEarned, levelAfter:levelFromXp(acct.xp) });
    acct.history = acct.history.slice(0,200);
  }
  store.save();
}

// ---------------------------------------------------------------- http helpers
function send(res, status, body, type='application/json'){
  const data = type==='application/json' ? JSON.stringify(body) : body;
  if (!res.headersSent) res.writeHead(status,
    { 'Content-Type':type+'; charset=utf-8', 'Cache-Control':'no-store' });
  res.end(data);
}
function redirect(res, location){
  res.writeHead(302, { Location:location, 'Cache-Control':'no-store' });
  res.end();
}
function readRaw(req){ return new Promise(resolve=>{
  let d=''; req.on('data',c=>{d+=c; if(d.length>1e6)req.destroy();});
  req.on('end',()=>resolve(d));
});}
async function readBody(req){
  const raw = await readRaw(req);
  if ((req.headers['content-type']||'').includes('application/x-www-form-urlencoded'))
    return Object.fromEntries(new URLSearchParams(raw));
  try{ return JSON.parse(raw||'{}'); }catch{ return {}; }
}
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
const magicRate = new Map(); // email/ip -> [timestamps]
function magicRateOk(key){
  const now=Date.now(), arr=(magicRate.get(key)||[]).filter(t=>now-t<15*60*1000);
  if (arr.length>=5) return false;
  arr.push(now); magicRate.set(key,arr); return true;
}
function sameOriginOk(req){
  const origin = req.headers.origin;
  if (!origin) return true;
  try{ return new URL(origin).host === req.headers.host; }catch{ return false; }
}
function finishProviderLogin(req, res, provider, identity, currentAccount){
  const r = resolveProviderLogin({ provider, ...identity, currentAccount });
  if (r.error) return redirect(res, '/?auth_error=' + r.error);
  if (r.conflict)
    return redirect(res, '/?auth_error=provider_conflict&merge=' + r.mergeId);
  createSession(res, req, r.account);
  return redirect(res, '/?auth=' + provider + '_ok');
}

const server = http.createServer(async (req,res)=>{
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try{
    await store.ready;
    const me = sessionAccount(req);
    if (p==='/api/health') return send(res,200,{ ok:true, service:'hex-number-battle',
      rooms:store.rooms.size, persistence:store.mode, auth:providerConfig() });
    if (p==='/api/config') return send(res,200,{
      chargingEnabled:false,
      energyCap:ENERGY_CAP, energyRegenMinutes:12, winTokens:WIN_TOKENS,
      revealCost:REVEAL_COST, tokenPacks:TOKEN_PACKS.map(t=>({id:t.id,tokens:t.tokens})),
      specialPool:SPECIAL_POOL, boardSizes:BOARD_SIZES,
      auth:providerConfig(), persistence:store.mode });

    // ---- Apple domain verification file (Services ID setup) ----
    if (p==='/.well-known/apple-developer-domain-association.txt'){
      if (!process.env.APPLE_DOMAIN_ASSOCIATION)
        return send(res,404,{error:'not_configured'});
      return send(res,200,process.env.APPLE_DOMAIN_ASSOCIATION,'text/plain');
    }

    // ---- auth API ----
    if (p==='/api/auth/config')
      return send(res,200,{ providers:providerConfig(),
        user: me ? publicAccount(me,true) : null, persistence:store.mode });
    if (p==='/api/auth/me')
      return send(res,200,{ user: me ? publicAccount(me,true) : null,
        providers:providerConfig() });
    if (p==='/api/auth/guest' && req.method==='POST'){
      if (!sameOriginOk(req)) return send(res,403,{error:'bad_origin'});
      const b=await readBody(req);
      const acct = me || getOrCreateGuestAccount(b.name, b.deviceId);
      acct.lastLoginAt=Date.now(); store.save();
      createSession(res, req, acct);
      return send(res,200,{ user:publicAccount(acct,true) });
    }
    if (p==='/api/auth/logout' && req.method==='POST'){
      clearSession(res, req);
      return send(res,200,{ ok:true });
    }
    if (p==='/api/auth/email/request' && req.method==='POST'){
      if (!sameOriginOk(req)) return send(res,403,{error:'bad_origin'});
      const b=await readBody(req);
      const email=String(b.email||'').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return send(res,400,{error:'bad_email'});
      if (me && me.providers.email && me.providers.email.sub!==email)
        return send(res,409,{error:'provider_already_bound'});
      const cfg=providerConfig();
      if (!cfg.emailSmtp && IS_PROD)
        return send(res,501,{ error:'email_not_configured',
          message:'電郵登入未設定（SMTP 未填），請先用 Google／Apple 或者訪客模式。' });
      if (!magicRateOk(email) || !magicRateOk(req.socket.remoteAddress||''))
        return send(res,429,{error:'too_many_requests'});
      const token=randomToken();
      store.magicTokens.set(hashToken(token),
        { email, bindAccountId: me ? me.id : null, expiresAt:Date.now()+MAGIC_TTL_MS });
      store.save();
      const link=baseUrl(req)+'/auth/email/callback?token='+token;
      if (cfg.emailSmtp){
        await smtpSend({ to:email, subject:'六角數字對戰《藍紅霓虹》登入連結',
          text:'撳呢條連結登入（30 分鐘內有效，只可以用一次）：\n'+link+
               '\n\n如果唔係你要求登入，請忽略呢封電郵。' });
        return send(res,200,{ ok:true, sent:true });
      }
      console.log('[dev] magic link for '+email+': '+link);
      return send(res,200,{ ok:true, sent:false, devLink:link,
        message:'開發模式：SMTP 未設定，登入連結直接俾你（正式環境唔會咁做）。' });
    }
    if (p==='/auth/email/callback' && req.method==='GET'){
      const token=url.searchParams.get('token')||'';
      const rec=store.magicTokens.get(hashToken(token));
      store.magicTokens.delete(hashToken(token)); store.save();
      if (!rec || rec.expiresAt<Date.now())
        return redirect(res,'/?auth_error=magic_link_expired');
      const bindAccount = rec.bindAccountId ? store.getAccount(rec.bindAccountId) : me;
      return finishProviderLogin(req,res,'email',
        { sub:rec.email, email:rec.email, name:null }, bindAccount);
    }
    if (p==='/api/auth/merge/confirm' && req.method==='POST'){
      if (!sameOriginOk(req)) return send(res,403,{error:'bad_origin'});
      const b=await readBody(req);
      const rec=store.pendingMerges.get(b.mergeId);
      if (!rec || rec.expiresAt<Date.now())
        return send(res,410,{error:'merge_expired'});
      if (!me || me.id!==rec.fromAccountId)
        return send(res,403,{error:'merge_not_yours'});
      const to=store.getAccount(rec.toAccountId);
      store.pendingMerges.delete(b.mergeId);
      if (!to) return send(res,404,{error:'merge_target_gone'});
      mergeAccounts(me, to);
      createSession(res, req, to);
      return send(res,200,{ user:publicAccount(to,true) });
    }
    if (p==='/api/auth/merge/cancel' && req.method==='POST'){
      const b=await readBody(req);
      store.pendingMerges.delete(b.mergeId); store.save();
      return send(res,200,{ ok:true });
    }

    // ---- Google OAuth ----
    if (p==='/auth/google'){
      if (!providerConfig().google)
        return send(res,501,{ error:'google_not_configured',
          message:'Google 登入未設定：要填 GOOGLE_CLIENT_ID／GOOGLE_CLIENT_SECRET。' });
      const state=newOAuthState('google', me && me.id);
      const q=new URLSearchParams({ client_id:process.env.GOOGLE_CLIENT_ID,
        redirect_uri:baseUrl(req)+'/auth/google/callback', response_type:'code',
        scope:'openid email profile', state, prompt:'select_account' });
      return redirect(res,'https://accounts.google.com/o/oauth2/v2/auth?'+q);
    }
    if (p==='/auth/google/callback'){
      const st=takeOAuthState(url.searchParams.get('state')||'','google');
      if (!st || url.searchParams.get('error'))
        return redirect(res,'/?auth_error=google_cancelled_or_expired');
      try{
        const identity=await googleExchange(url.searchParams.get('code'),
          baseUrl(req)+'/auth/google/callback');
        const bindAccount = st.bindAccountId ? store.getAccount(st.bindAccountId) : me;
        return finishProviderLogin(req,res,'google',identity,bindAccount);
      }catch(e){ console.error('google login failed:',e.message);
        return redirect(res,'/?auth_error=google_failed'); }
    }

    // ---- Apple Sign In ----
    if (p==='/auth/apple'){
      if (!providerConfig().apple)
        return send(res,501,{ error:'apple_not_configured',
          message:'Apple 登入未設定：要填 APPLE_CLIENT_ID／TEAM_ID／KEY_ID／PRIVATE_KEY。' });
      const state=newOAuthState('apple', me && me.id);
      const st=oauthStates.get(state);
      const q=new URLSearchParams({ client_id:process.env.APPLE_CLIENT_ID,
        redirect_uri:baseUrl(req)+'/auth/apple/callback', response_type:'code',
        scope:'name email', response_mode:'form_post', state, nonce:st.nonce });
      return redirect(res,'https://appleid.apple.com/auth/authorize?'+q);
    }
    if (p==='/auth/apple/callback' && req.method==='POST'){
      const b=await readBody(req);
      const st=takeOAuthState(b.state||'','apple');
      if (!st || b.error)
        return redirect(res,'/?auth_error=apple_cancelled_or_expired');
      try{
        const identity=await appleExchange(b.code,
          baseUrl(req)+'/auth/apple/callback', st.nonce, b.user);
        const bindAccount = st.bindAccountId ? store.getAccount(st.bindAccountId) : me;
        return finishProviderLogin(req,res,'apple',identity,bindAccount);
      }catch(e){ console.error('apple login failed:',e.message);
        return redirect(res,'/?auth_error=apple_failed'); }
    }

    // ---- legacy account endpoint (device guest; session wins) ----
    if (p==='/api/account' && req.method==='POST'){
      const b=await readBody(req);
      const acct = me || getOrCreateGuestAccount(b.name, b.deviceId);
      return send(res,200,{ account:publicAccount(acct,true) });
    }
    // ---- charging stubs (no real money moves here) ----
    if (p.startsWith('/api/billing/')){
      return send(res,501,{ error:'charging_not_enabled',
        todo:'TODO(charging): create Stripe account, set STRIPE_SECRET_KEY / STRIPE_PRICE_* env vars, ' +
             'implement Checkout Session + webhook that credits the server-side token ledger, ' +
             'add terms/privacy/refund pages and a persistent database first.' });
    }

    // ---- rooms ----
    const playerAccount = b => {
      const acct = me || getOrCreateGuestAccount(b.name, b.deviceId);
      if (b.name) acct.name=String(b.name).slice(0,24);
      return acct;
    };
    if (p==='/api/rooms' && req.method==='POST'){
      const b=await readBody(req);
      const acct=playerAccount(b);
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
        account:publicAccount(acct,true), state:publicState(room,'blue') });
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
        const acct=playerAccount(b);
        if (!spendEnergy(acct)) return send(res,402,{error:'out_of_energy',account:publicAccount(acct)});
        room.players.red={name:acct.name,accountId:acct.id,token:uid()};
        room.status='playing';
        return send(res,200,{ code:room.code,color:'red',token:room.players.red.token,
          account:publicAccount(acct,true), state:publicState(room,'red') });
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
        const nextFirst = room.game.firstPlayer==='blue'?'red':'blue';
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
        if (b.op==='request'){ room.reveal={status:'requested',requestedBy:color}; }
        else if (b.op==='cancel' && room.reveal.requestedBy===color){ room.reveal={status:'none',requestedBy:null}; }
        else if (b.op==='accept' && room.reveal.status==='requested' && room.reveal.requestedBy!==color){
          const reqPlayer=room.players[room.reveal.requestedBy];
          const acct=reqPlayer&&reqPlayer.accountId?store.getAccount(reqPlayer.accountId):null;
          if (acct){ if(acct.tokens<REVEAL_COST) return send(res,402,{error:'not_enough_tokens'});
            addTokens(acct,-REVEAL_COST,'reveal_hand'); store.save(); }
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
if (require.main===module){
  store.ready.then(() => server.listen(PORT, () =>
    console.log('hex-number-battle listening on '+PORT+' persistence='+store.mode)))
    .catch(e => { console.error('store init failed:', e); process.exit(1); });
}
module.exports={ server, store, PersistentStore, newGame, applyMove, scores,
  _test:{ resolveProviderLogin, mergeAccounts, awardIfFinished, createAccount,
    getOrCreateGuestAccount, publicAccount, levelFromXp, appleClientSecret } };
