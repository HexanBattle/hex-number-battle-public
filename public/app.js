'use strict';
const $=id=>document.getElementById(id);
const ICONS={lock:'🔒',bomb:'💣',reverse:'⇄',seal:'⛔',boost:'⬆',weaken:'⬇',wild:'★',extra:'↺',swap:'⇋',copy:'⧉',repair:'✚'};
let mode='room', session=null, state=null, selected=null, poll=null;
let deviceId=localStorage.getItem('hexDeviceId');
if(!deviceId){deviceId=Math.random().toString(36).slice(2)+Date.now();localStorage.setItem('hexDeviceId',deviceId);}
$('name').value=localStorage.getItem('hexName')||'';

async function api(path,body){
  const r=await fetch(path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined});
  const d=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(d.error||('HTTP '+r.status));
  return d;
}
async function refreshWallet(){
  try{ const d=await api('/api/account',{name:$('name').value||undefined,deviceId});
    const a=d.account;
    $('wallet').textContent=`Lv ${a.level} · ⚡ ${a.energy}/${a.energyCap} · 🪙 ${a.tokens} 代幣（贏一局 +100）`;
  }catch(e){ $('wallet').textContent='未能連接伺服器'; }
}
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
