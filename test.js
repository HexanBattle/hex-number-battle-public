'use strict';
const assert=require('assert');
const {server,newGame,applyMove,scores}=require('./server');

// engine: equal does not flip, strictly greater flips
{
  const g=newGame({sizeKey:'short',specialMode:'none'});
  const [a,b]=g.cells;
  // force adjacency: use neighbours of first cell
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

async function main(){
  await new Promise(r=>server.listen(0,r));
  const base='http://127.0.0.1:'+server.address().port;
  const post=async(p,b)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return{status:r.status,body:await r.json()};}
  let r=await fetch(base+'/api/health'); assert.strictEqual(r.status,200);
  console.log('health ok',await r.json());
  r=await fetch(base+'/'); assert.strictEqual(r.status,200);
  assert.ok((await r.text()).includes('六角對戰')); console.log('index ok');

  const host=await post('/api/rooms',{name:'Host',deviceId:'test-host',mode:'room',sizeKey:'short',specialMode:'random'});
  assert.strictEqual(host.status,201,JSON.stringify(host.body));
  assert.strictEqual(host.body.state.hands.blue.length,4);
  assert.ok(host.body.state.hands.red.every(c=>c.hidden),'opponent hand must be redacted');
  console.log('create room ok',host.body.code);

  const guest=await post(`/api/rooms/${host.body.code}/join`,{name:'Guest',deviceId:'test-guest'});
  assert.strictEqual(guest.status,200,JSON.stringify(guest.body));
  assert.strictEqual(guest.body.color,'red');
  assert.ok(guest.body.state.hands.blue.every(c=>c.hidden));
  console.log('join ok');

  // identical draw order: first cards should match type/value/special
  const hb=host.body.state.hands.blue, gr=guest.body.state.hands.red;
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

  server.close(); console.log('ALL TESTS PASSED');
}
main().catch(e=>{console.error(e);process.exit(1);});
