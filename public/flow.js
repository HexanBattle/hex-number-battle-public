// 開始頁、大廳、設定：版面用設計圖，功能撳返原本嘅掣
(()=>{
const $=id=>document.getElementById(id), q=s=>document.querySelectorAll(s);
const set=(c,v)=>q('.screen .'+c).forEach(e=>{ if(e.textContent!==String(v)) e.textContent=v; });
// Lobby/setup art is text-free; these labels are a live text layer so all
// 13 languages keep the same look. Short forms fit the art's label slots.
const FLOW_LANGS=['zh-HK','zh-TW','en','ja','ko','zh-CN','es','pt','fr','de','th','vi','id'];
const FLOW_ROWS={
 battles:['對戰次數','對戰次數','Battles','対戦回数','대전 횟수','对战次数','Partidas','Partidas','Parties','Kämpfe','จำนวนครั้ง','Lượt đấu','Pertandingan'],
 full:['已滿','已滿','Full','満タン','가득 참','已满','Lleno','Cheio','Plein','Voll','เต็ม','Đầy','Penuh'],
 online:['在線','在線','Online','オンライン','온라인','在线','En línea','Online','En ligne','Online','ออนไลน์','Trực tuyến','Online'],
 room:['房號對戰','房號對戰','Room match','ルーム対戦','방 대전','房号对战','Sala','Sala','Salon','Raumspiel','ห้อง','Phòng','Ruang'],
 ai:['對電腦','對電腦','Vs computer','コンピューター','컴퓨터 대전','对战电脑','Vs ordenador','Vs computador','Vs ordinateur','Gegen Computer','สู้คอม','Đấu máy','Vs komputer'],
 local:['同機雙人','同機雙人','Same device','同じ端末で2人','같은 기기 2인','同机双人','2P local','2P local','2P local','2P lokal','2 คนเครื่องเดียว','2P cùng máy','2P lokal'],
 navHome:['主頁','首頁','Home','ホーム','홈','首页','Inicio','Início','Accueil','Start','หน้าแรก','Trang chủ','Beranda'],
 navProfile:['檔案','檔案','Profile','プロフィール','프로필','档案','Perfil','Perfil','Profil','Profil','โปรไฟล์','Hồ sơ','Profil'],
 navShop:['商店','商店','Shop','ショップ','상점','商店','Tienda','Loja','Boutique','Shop','ร้านค้า','Cửa hàng','Toko'],
 navShopSoon:['即將推出','即將推出','Coming soon','近日公開','곧 출시','即将推出','Próximamente','Em breve','Bientôt','Bald da','เร็ว ๆ นี้','Sắp ra mắt','Segera hadir'],
 navOffers:['優惠','優惠','Offers','特典','혜택','优惠','Ofertas','Ofertas','Offres','Angebote','ข้อเสนอ','Ưu đãi','Penawaran'],
 navHelp:['玩法','玩法','Help','遊び方','도움말','玩法','Ayuda','Ajuda','Aide','Hilfe','วิธีเล่น','Cách chơi','Bantuan'],
 setupA:['對局','對局','Match ','対戦','대전 ','对局','Partida ','Partida ','Partie ','Spiel ','การแข่ง','Trận đấu','Pertandingan '],
 setupB:['設定','設定','Setup','設定','설정','设置','Ajustes','Config.','Réglages','Einstellung','ตั้งค่า','Cài đặt','Pengaturan'],
 boardSize:['版圖大小','棋盤大小','Board size','盤面サイズ','보드 크기','棋盘大小','Tamaño del tablero','Tamanho do tabuleiro','Taille du plateau','Spielfeldgröße','ขนาดกระดาน','Kích thước bàn','Ukuran papan'],
 boardHint:['揀格數同對局長短','選格數與對局長短','Choose cells & length','マス数と長さを選択','칸 수와 길이 선택','选格数与对局长短','Elige casillas y duración','Escolha casas e duração','Choisissez cases et durée','Felder & Länge wählen','เลือกช่องและความยาว','Chọn ô & độ dài','Pilih petak & durasi'],
 cells:['格','格','cells','マス','칸','格','casillas','casas','cases','Felder','ช่อง','ô','petak'],
 short:['短局','短局','Short','短い対戦','짧은 대전','短局','Corta','Curta','Courte','Kurz','สั้น','Ngắn','Singkat'],
 medium:['中局','中局','Medium','通常対戦','보통 대전','中局','Media','Média','Moyenne','Mittel','กลาง','Vừa','Sedang'],
 long:['長局','長局','Long','長い対戦','긴 대전','长局','Larga','Longa','Longue','Lang','ยาว','Dài','Panjang'],
 each10:['每人 10 張','每人 10 張','10 cards each','1人10枚','1인 10장','每人 10 张','10 cartas c/u','10 cartas cada','10 cartes chacun','10 Karten je Spieler','คนละ 10 ใบ','Mỗi người 10 lá','10 kartu/orang'],
 each18:['每人 18 張','每人 18 張','18 cards each','1人18枚','1인 18장','每人 18 张','18 cartas c/u','18 cartas cada','18 cartes chacun','18 Karten je Spieler','คนละ 18 ใบ','Mỗi người 18 lá','18 kartu/orang'],
 each25:['每人 25 張','每人 25 張','25 cards each','1人25枚','1인 25장','每人 25 张','25 cartas c/u','25 cartas cada','25 cartes chacun','25 Karten je Spieler','คนละ 25 ใบ','Mỗi người 25 lá','25 kartu/orang'],
 special:['特別牌','特殊牌','Special cards','特殊カード','특수 카드','特殊牌','Cartas especiales','Cartas especiais','Cartes spéciales','Spezialkarten','การ์ดพิเศษ','Thẻ đặc biệt','Kartu spesial'],
 specialHint:['揀特別牌模式','選特殊牌模式','Choose special mode','特殊カード方式を選択','특수 카드 방식 선택','选特殊牌模式','Elige el modo especial','Escolha o modo especial','Choisissez le mode spécial','Spezialmodus wählen','เลือกโหมดการ์ดพิเศษ','Chọn chế độ thẻ đặc biệt','Pilih mode kartu spesial'],
 random:['隨機','隨機','Random','ランダム','무작위','随机','Aleatorio','Aleatório','Aléatoire','Zufällig','สุ่ม','Ngẫu nhiên','Acak'],
 all:['全部','全部','All','全部','전부','全部','Todas','Todas','Toutes','Alle','ทั้งหมด','Tất cả','Semua'],
 allHint:['盡量放滿','盡量放滿','As many as fit','可能な限り','최대한 많이','尽量放满','Las que quepan','Quantas couberem','Autant que possible','So viele wie passen','มากเท่าที่ใส่ได้','Nhiều nhất có thể','Sebanyak muat'],
 none:['唔用','不用','None','なし','없음','不用','Ninguna','Nenhuma','Aucune','Keine','ไม่ใช้','Không dùng','Tidak ada'],
 noneHint:['只用數字牌','只用數字牌','Numbers only','数字のみ','숫자만','只用数字牌','Solo números','Só números','Nombres seulement','Nur Zahlen','ตัวเลขเท่านั้น','Chỉ thẻ số','Angka saja'],
 dealOrder:['發牌順序','發牌順序','Deal order','配る順番','카드 순서','发牌顺序','Orden de reparto','Ordem das cartas','Ordre des cartes','Kartenfolge','ลำดับไพ่','Thứ tự chia bài','Urutan kartu'],
 dealSame:['相同','相同','Same','同じ','같음','相同','Igual','Igual','Identique','Gleich','เหมือนกัน','Giống nhau','Sama'],
 dealHint:['雙方牌一樣，揀順序','雙方牌一樣，選順序','Same cards — pick the order','同じカード、順番を選ぶ','같은 카드, 순서 선택','双方牌一样，选顺序','Mismas cartas, elige el orden','Mesmas cartas, escolha a ordem','Mêmes cartes, choisissez l’ordre','Gleiche Karten, Reihenfolge wählen','ไพ่เหมือนกัน เลือกลำดับ','Bài giống nhau, chọn thứ tự','Kartu sama, pilih urutan'],
 dealSameHint:['同一順序','同一順序','Same sequence','同じ順番','같은 순서','同一顺序','Misma secuencia','Mesma sequência','Même séquence','Gleiche Reihenfolge','ลำดับเดียวกัน','Cùng thứ tự','Urutan sama'],
 dealRandomHint:['順序唔同','順序不同','Different order','順番は別','순서 다름','顺序不同','Orden distinto','Ordem diferente','Ordre différent','Andere Reihenfolge','ลำดับต่างกัน','Thứ tự khác','Urutan berbeda'],
 dealRandom:['各自隨機','各自隨機','Each shuffled','各自シャッフル','각자 섞음','各自随机','Cada uno mezclado','Cada um embaralhado','Chacun mélangé','Je getrennt gemischt','สุ่มแยกกัน','Mỗi bên xáo riêng','Masing-masing acak'],
 confirm:['確認開局','確認開局','Confirm & play','対戦開始','대전 시작','确认开局','Confirmar y jugar','Confirmar e jogar','Confirmer et jouer','Bestätigen & spielen','ยืนยันเริ่มเกม','Xác nhận chơi','Konfirmasi & main'],
 recommended:['推薦','推薦','Recommended','おすすめ','추천','推荐','Recomendado','Recomendado','Recommandé','Empfohlen','แนะนำ','Đề xuất','Disarankan'],
 joinPlaceholder:['輸入房號','輸入房號','Enter room code','ルームコード入力','방 코드 입력','输入房号','Código de sala','Código da sala','Code du salon','Raumcode','รหัสห้อง','Nhập mã phòng','Kode ruang'],
 createRoomTitle:['開房','開房','Create room','ルーム作成','방 만들기','开房','Crear sala','Criar sala','Créer un salon','Raum erstellen','สร้างห้อง','Tạo phòng','Buat ruang'],
 joinRoomTitle:['入房','入房','Join room','ルーム参加','방 참가','入房','Unirse a sala','Entrar na sala','Rejoindre un salon','Raum beitreten','เข้าร่วมห้อง','Vào phòng','Gabung ruang'],
 createPwLabel:['私人房密碼（可選）','私人房密碼（可選）','Private password (optional)','プライベートパスワード（任意）','비공개 비밀번호(선택)','私人房密码（可选）','Contraseña privada (opcional)','Senha privada (opcional)','Mot de passe privé (optionnel)','Privates Passwort (optional)','รหัสห้องส่วนตัว (ไม่บังคับ)','Mật khẩu phòng riêng (tùy chọn)','Kata sandi privat (opsional)'],
 roomCodeLabel:['房號','房號','Room code','ルームコード','방 코드','房号','Código de sala','Código da sala','Code du salon','Raumcode','รหัสห้อง','Mã phòng','Kode ruang'],
 joinPwLabel:['私人房密碼（如有）','私人房密碼（如有）','Room password (if any)','ルームパスワード（あれば）','방 비밀번호(있는 경우)','私人房密码（如有）','Contraseña de la sala (si tiene)','Senha da sala (se houver)','Mot de passe du salon (si besoin)','Raumpasswort (falls vorhanden)','รหัสห้อง (ถ้ามี)','Mật khẩu phòng (nếu có)','Kata sandi ruang (jika ada)'],
 join:['加入','加入','Join','参加','참가','加入','Unirse','Entrar','Rejoindre','Beitreten','เข้าร่วม','Tham gia','Gabung'],
 roomPwCreate:['留空＝公開房','留空＝公開房','Blank = public room','空欄＝公開ルーム','비우면 공개 방','留空＝公开房','Vacío = sala pública','Vazio = sala pública','Vide = salon public','Leer = öffentlicher Raum','เว้นว่าง = ห้องสาธารณะ','Để trống = phòng công khai','Kosong = ruang publik'],
 roomPwJoin:['私人房密碼（如有）','私人房密碼（如有）','Room password (if any)','ルームパスワード（あれば）','방 비밀번호(있는 경우)','私人房密码（如有）','Contraseña de la sala (si tiene)','Senha da sala (se houver)','Mot de passe du salon (si besoin)','Raumpasswort (falls vorhanden)','รหัสห้อง (ถ้ามี)','Mật khẩu phòng (nếu có)','Kata sandi ruang (jika ada)'],
 collection:['功能牌圖鑑 · 最高 Lv10','功能牌圖鑑 · 最高 Lv10','Special cards · Max Lv10','特殊カード図鑑 · 最大Lv10','특수 카드 도감 · 최대 Lv10','功能牌图鉴 · 最高 Lv10','Cartas especiales · Máx. Lv10','Cartas especiais · Máx. Lv10','Cartes spéciales · Max Lv10','Spezialkarten · Max. Lv10','การ์ดพิเศษ · สูงสุด Lv10','Thẻ đặc biệt · Tối đa Lv10','Kartu spesial · Maks Lv10'],
 deleteFriend:['刪除好友','刪除好友','Remove friend','友達を削除','친구 삭제','删除好友','Eliminar amigo','Remover amigo','Supprimer l’ami','Freund entfernen','ลบเพื่อน','Xóa bạn','Hapus teman'],
 cancel:['取消','取消','Cancel','キャンセル','취소','取消','Cancelar','Cancelar','Annuler','Abbrechen','ยกเลิก','Hủy','Batal'],
 delete:['刪除','刪除','Delete','削除','삭제','删除','Eliminar','Excluir','Supprimer','Löschen','ลบ','Xóa','Hapus'],
 max:['最多 {n} 張','最多 {n} 張','Up to {n}','最大{n}枚','최대 {n}장','最多 {n} 张','Hasta {n}','Até {n}','Jusqu’à {n}','Bis zu {n}','สูงสุด {n} ใบ','Tối đa {n} lá','Maks {n} kartu'],
 deleteAsk:['確定要刪除好友「{name}」？刪除後要重新發送邀請先可以加返。','確定要刪除好友「{name}」？刪除後要重新發送邀請才能加回。','Remove friend “{name}”? You will need a new invitation to add them again.','友達「{name}」を削除しますか？再度追加するには招待が必要です。','친구 “{name}”을(를) 삭제할까요? 다시 추가하려면 새 초대가 필요합니다.','确定要删除好友“{name}”？删除后要重新发送邀请才能加回。','¿Eliminar a “{name}”? Necesitarás una nueva invitación para añadirle.','Remover “{name}”? Será preciso um novo convite para adicionar de novo.','Supprimer « {name} » ? Une nouvelle invitation sera nécessaire.','Freund „{name}“ entfernen? Zum erneuten Hinzufügen ist eine Einladung nötig.','ลบเพื่อน “{name}” หรือไม่? ต้องเชิญใหม่จึงจะเพิ่มกลับได้','Xóa bạn “{name}”? Cần lời mời mới để thêm lại.','Hapus teman “{name}”? Perlu undangan baru untuk menambah lagi.']
};
function flowText(key,vars){
  const row=FLOW_ROWS[key]; if(!row)return key;
  let s=row[Math.max(0,FLOW_LANGS.indexOf(window.I18N?.lang||'zh-HK'))]||row[0];
  if(vars)for(const k of Object.keys(vars))s=s.split('{'+k+'}').join(String(vars[k]));
  return s;
}
function applyFlowLang(){
  q('[data-flow]').forEach(e=>{e.textContent=flowText(e.dataset.flow);});
  // Deal-order pills: shrink long translations to fit the pill, no overflow.
  // Deal panel: shrink long translations inside title/hint/buttons.
  q('#dealPanel .deal-head span,#dealPanel .deal-hint span,#dealPanel .deal-btn span,#dealPanel .deal-btn small').forEach(e=>{
    e.style.fontSize=''; let size=parseFloat(getComputedStyle(e).fontSize)||16, guard=0;
    while(e.scrollWidth>e.parentElement.clientWidth&&size>9&&guard++<40){size-=0.5;e.style.fontSize=size+'px';}
  });
  q('[data-flow-placeholder]').forEach(e=>{e.placeholder=flowText(e.dataset.flowPlaceholder);});
  // Shrink long translations inside their art slot instead of overflowing.
  // Measure the outer slot span (inner labels flow inside it, centred).
  const measure=document.createElement('canvas').getContext('2d');
  q('.screen .st>span').forEach(e=>{
    if(!e.dataset.baseSize)e.dataset.baseSize=parseFloat(getComputedStyle(e).fontSize)||16;
    e.style.fontSize=e.dataset.baseSize+'px';
    const limit=e.clientWidth||parseFloat(e.style.width)||400;
    let size=+e.dataset.baseSize, guard=0;
    const isMode=!!e.querySelector('[data-flow="room"],[data-flow="ai"],[data-flow="local"]')||e.classList.contains('online-slot');
    const textWidth=()=>{
      if(!isMode)return e.scrollWidth;
      const cs=getComputedStyle(e);
      measure.font=`${cs.fontWeight} ${size}px ${cs.fontFamily}`;
      // 8px safety each side inside the 320px mode-label slot.
      return measure.measureText(e.textContent.trim()).width+16;
    };
    while(textWidth()>limit&&size>24&&guard++<32){size-=1;e.style.fontSize=size+'px';}
  });
}

let setup=false, lastMsg='', flowLang='', layoutKey='';
const currentMode=()=>document.querySelector('.mode-tabs .tab.active')?.dataset.mode||'ai';
// Home/lobby only: cover the gear baked into the lobby art with a line
// globe (language), matching the header globe on the home view.
// Simple lobby life: cropped overlays of the same art float/glow over
// themselves (masked edges, pedestals stay still), VS lightning pulses.
q('#fLobby .part.mid .st').forEach(st=>st.insertAdjacentHTML('beforeend',
  '<div class="hero-anim blu" aria-hidden="true"></div><div class="hero-anim rex" aria-hidden="true"></div><div class="hero-anim vs" aria-hidden="true"></div>'));
q('#fLobby .st').forEach(st=>st.insertAdjacentHTML('beforeend',
  '<div class="lang-globe" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="#7dd3fc" stroke-width="1.5"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/></svg></div>'));
function layout(){
  // 設計圖係 1449x2576 (9:16)，手機通常更高：唔好上下留黑邊。
  // 闊度最多裁 10% 兩邊，中段再輕微拉高填滿剩餘高度，熱區同圖一齊變形所以仍然對位。
  const w=Math.max(280,Math.min(innerWidth||480,document.documentElement.clientWidth||innerWidth||480,480)); const probe=document.createElement('div');probe.style.cssText='position:fixed;height:100svh;width:0;visibility:hidden';document.body.appendChild(probe);const h=Math.min(probe.offsetHeight||innerHeight,document.documentElement.clientHeight||innerHeight,innerHeight);probe.remove(); // svh stable + never taller than the fixed screen (no top crop)
  const s=Math.min(h/2576,(w/1449)*1.1), left=(w-1449*s)/2;
  const topH=300*s, botH=(2576-2310)*s;
  q('.part:not(.setup-part)').forEach(p=>{
    const y0=+p.dataset.y0,y1=+p.dataset.y1, c=p.classList;
    let height=(y1-y0)*s, top=(h-2576*s)/2, sy=s;
    if(c.contains('top')) top=0;
    else if(c.contains('bot')) top=h-height;
    else if(c.contains('mid')){ top=topH; height=Math.max(0,h-topH-botH); sy=height/(y1-y0); }
    else if(c.contains('all')){ top=0; height=h; sy=h/2576; }
    p.style.cssText=`width:${1449*s}px;height:${height}px;left:${left}px;top:${top}px`;
    p.firstChild.style.transform=`scale(${s},${sy}) translateY(${-y0}px)`;
  });
  // Setup: art sliced into board / special / GO segments with the deal-order
  // panel as its own section between special and GO (no overlap, one screen).
  const DEAL_H=372,GAP=36;
  // Room mode reserves its own section for the room-code input + Join
  // between the deal panel and GO. Before this the row sat at bottom:4px
  // under the fixed setup screen (z-index 50), so it was invisible.
  const JOIN_H=(setup&&currentMode()==='room')?920:0; // v88 two labelled blocks: create + join, stacked full-width fields
  const TOTAL=2220+DEAL_H+JOIN_H+(JOIN_H?3:2)*GAP;
  const ss=Math.min(h/TOTAL,(w/1449)*1.1), sl=(w-1449*ss)/2;
  // Fill the whole screen height: spare height (tall phones are width-
  // limited) goes into section gaps + a taller deal panel, never a
  // short page with a big empty strip at the bottom (2026-12-29).
  const extra=Math.max(0,h-TOTAL*ss), gapPx=GAP*ss+extra*0.22, dealPx=DEAL_H*ss+extra*0.22;
  let y=extra*0.06, seg=0;
  q('#fSetup .setup-part').forEach(p=>{
    const y0=+p.dataset.y0,y1=+p.dataset.y1;
    if(seg>0&&y1!==2220)y+=gapPx-GAP*ss;
    p.style.cssText=`width:${1449*ss}px;height:${(y1-y0)*ss}px;left:${sl}px;top:${y}px`;
    p.firstChild.style.transform=`scale(${ss},${ss}) translateY(${-y0}px)`;
    y+=(y1-y0)*ss; seg++;
    if(y1===1820){const dp=$('dealPanel');dp.style.cssText=`left:${sl+100*ss}px;top:${y+gapPx}px;width:${1249*ss}px;height:${dealPx}px;--ds:${ss}`;y+=gapPx+dealPx+gapPx;
      if(JOIN_H){$('joinRow').style.cssText=`left:${sl+100*ss}px;top:${y}px;width:${1249*ss}px;height:${JOIN_H*ss}px`;y+=JOIN_H*ss+gapPx;}}
  });
}
function mark(){
  const mode=currentMode();
  q('#fLobby [data-act^="mode:"]').forEach(b=>b.classList.toggle('on',b.dataset.act==='mode:'+mode));
  q('#fSetup [data-act^="size:"],#fSetup [data-act^="special:"],#fSetup [data-act^="deal:"]').forEach(b=>{
    const [k,v]=b.dataset.act.split(':'), on=$(k==='deal'?'dealOrder':k).value===v;
    b.classList.toggle('on',on);
    b.classList.toggle('dim',!on&&(v==='medium'||v==='random'));
    b.setAttribute('aria-pressed',String(on));
  });
  const u=(typeof currentUser!=='undefined'&&currentUser)||{};
  set('vLv',u.level??1); set('vCoin',(u.tokens??300).toLocaleString()); set('vEn',(u.energy??5)+'/5');
  set('vMax',flowText('max',{n:({short:3,medium:6,long:8})[$('size').value]}));
  $('joinRow').hidden=!setup||mode!=='room'||document.body.dataset.view!=='home'||document.body.classList.contains('in-game')||document.body.classList.contains('in-tutorial');
  q('#fLobby .st i').forEach(e=>{ const n=String((typeof friendsData!=='undefined'&&friendsData.onlineCount)||0); if(e.textContent!==n) e.textContent=n; });
  q('[data-flow="full"]').forEach(e=>{e.style.visibility=(u.energy??5)<5?'hidden':'';});
}
function toast(m){ $('fToast').textContent=m; $('fToast').hidden=false; setTimeout(()=>$('fToast').hidden=true,3500); }
function sync(){
  const lobby=!document.body.classList.contains('in-game')&&!$('view-home').classList.contains('hidden')&&!$('lobby').classList.contains('hidden');
  if(!lobby) setup=false;
  $('fLobby').hidden=!lobby||setup; $('fSetup').hidden=!setup; document.body.classList.toggle('setup-open',!!setup);
  const m=$('lobbyMsg')?.textContent.trim()||'';
  if(m&&m!==lastMsg&&lobby) toast(m);
  lastMsg=m; mark();
  // Setup height depends on mode (room adds the join section), so
  // relayout whenever setup/mode/viewport changes — not only on resize.
  const key=setup+'|'+currentMode()+'|'+innerWidth+'x'+innerHeight;
  if(key!==layoutKey){layoutKey=key;try{layout();}catch(e){}}
}
// Tutorial done buttons land here: select the mode and open its setup page
// (not just the home tab), so Start creates the AI game / room.
window.hexGoSetup=m=>{document.querySelector(`.mode-tabs [data-mode="${m}"]`)?.click();setup=true;sync();};
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]'); if(!b) return;
  const [a,v]=b.dataset.act.split(':');
  const nav=n=>document.querySelector(`#bottomNav [data-view="${n}"]`).click();
  if(a==='splash') b.remove();
  else if(a==='mode') document.querySelector(`.mode-tabs [data-mode="${v}"]`).click();
  else if(a==='size'||a==='special') $(a).value=v;
  else if(a==='deal') $('dealOrder').value=v;
  else if(a==='go') setup=true;
  else if(a==='back') setup=false;
  else if(a==='start'){ setup=false; $('createBtn').click(); }
  else if(a==='join'){ $('joinCode').value=$('fCode').value.toUpperCase(); setup=false; $('joinBtn').click(); }
  else if(a==='lang') document.querySelector('[data-lang-open]').click();
  else if(a==='friends'){ nav('profile'); setTimeout(()=>$('friendsList')?.scrollIntoView(),100); }
  else nav(a);
  sync();
  // Mode hotspots proxy-click hidden tabs; browser focus-scroll would
  // pan the fixed lobby sideways (left blurred strip). Reset it.
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  scrollTo(0,0);
});
window.confirmFriendRemove=id=>new Promise(done=>{
  const d=$('fDel'), f=((typeof friendsData!=='undefined'&&friendsData.friends)||[]).find(x=>String(x.id)===id);
  d.querySelector('p').textContent=flowText('deleteAsk',{name:f?f.name:''});
  const end=ok=>{ d.close(); done(ok); };
  d.querySelectorAll('button').forEach(b=>b.onclick=()=>end(b.value==='yes'));
  d.oncancel=()=>done(false);
  d.showModal();
});
$('size').value='medium';
addEventListener('hex-view-change',()=>{try{sync();}catch(e){}}); // immediate, not 250ms poll (page flash)
addEventListener('resize',()=>{try{layout();}catch(e){}}); addEventListener('hex-lang-change',()=>{try{applyFlowLang();}catch(e){}});
try{applyFlowLang();}catch(e){try{localStorage.removeItem('hexLang');window.I18N&&window.I18N.setLanguage('zh-HK');applyFlowLang();}catch(_){}}
try{layout();sync();}catch(e){}
window.__hexFlowReady=true;
setInterval(()=>{try{if(flowLang!==(window.I18N?.lang||'')){flowLang=window.I18N?.lang||'';applyFlowLang();}sync();}catch(e){}},250);

// v88 keyboard: keep room blocks readable above the iOS keyboard.
(function(){const jr=$('joinRow');if(!jr)return;const vv=window.visualViewport;
function kb(){const open=jr.contains(document.activeElement);document.body.classList.toggle('keyboard-open',open);
 if(vv){const covered=Math.max(0,innerHeight-vv.height-vv.offsetTop);document.documentElement.style.setProperty('--kb-covered',covered+'px');}
 if(open)setTimeout(()=>document.activeElement?.scrollIntoView({block:'center'}),60);}
jr.addEventListener('focusin',kb);jr.addEventListener('focusout',()=>setTimeout(kb,80));
vv?.addEventListener('resize',kb);vv?.addEventListener('scroll',kb);})();
})();
