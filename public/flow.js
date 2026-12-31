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
 joinPlaceholder:['輸入 6 位房號','輸入 6 位房號','Enter 6-character room code','6文字のルームコード','6자리 방 코드 입력','输入 6 位房号','Código de sala de 6 caracteres','Código da sala de 6 caracteres','Code du salon (6 caractères)','6-stelliger Raumcode','รหัสห้อง 6 ตัวอักษร','Nhập mã phòng 6 ký tự','Kode ruang 6 karakter'],
 createRoomTitle:['開新房間','開新房間','Create new room','新しいルーム作成','새 방 만들기','开新房','Crear sala nueva','Criar nova sala','Créer un salon','Neuen Raum erstellen','สร้างห้องใหม่','Tạo phòng mới','Buat ruang baru'],
 joinRoomTitle:['房號入房','房號入房','Room code entry','ルームに参加','방 참가','加入房间','Unirse a sala','Entrar na sala','Rejoindre un salon','Raum beitreten','เข้าร่วมห้อง','Vào phòng','Gabung ruang'],
 createPwLabel:['私人房密碼（可選）','私人房密碼（可選）','Private room password (optional)','ルームパスワード（任意）','방 비밀번호(선택)','房间密码（可选）','Contraseña de sala (opcional)','Senha da sala (opcional)','Mot de passe du salon (optionnel)','Raumpasswort (optional)','รหัสห้อง (ไม่บังคับ)','Mật khẩu phòng (tùy chọn)','Kata sandi ruang (opsional)'],
 roomCodeLabel:['房號','房號','Room code','ルームコード','방 코드','房号','Código de sala','Código da sala','Code du salon','Raumcode','รหัสห้อง','Mã phòng','Kode ruang'],
 joinPwLabel:['房間密碼','房間密碼','Room password','ルームパスワード（あれば）','방 비밀번호(있는 경우)','房间密码（如有）','Contraseña de sala (si tiene)','Senha da sala (se houver)','Mot de passe du salon (si besoin)','Raumpasswort (falls vorhanden)','รหัสห้อง (ถ้ามี)','Mật khẩu phòng (nếu có)','Kata sandi ruang (jika ada)'],
 join:['加入','加入','Join','参加','참가','加入','Unirse','Entrar','Rejoindre','Beitreten','เข้าร่วม','Tham gia','Gabung'],
 roomPwCreate:['輸入私人房密碼','輸入私人房密碼','Set a 4–20 character password (or leave blank)','4〜20文字のパスワード（空欄可）','4–20자 비밀번호(비워도 됨)','设置 4–20 字密码（可留空）','Contraseña de 4–20 caracteres (o vacío)','Senha de 4–20 caracteres (ou vazio)','Mot de passe 4–20 caractères (ou vide)','Passwort 4–20 Zeichen (oder leer)','รหัส 4–20 ตัวอักษร (เว้นว่างได้)','Mật khẩu 4–20 ký tự (hoặc để trống)','Kata sandi 4–20 karakter (atau kosong)'],
 roomPwJoin:['私人房先要填，公開房留空','私人房先要填，公開房留空','Private rooms only — leave blank for public','プライベートルームのみ','비공개 방만 입력','私人房才需填写','Solo salas privadas','Só salas privadas','Salons privés uniquement','Nur private Räume','เฉพาะห้องส่วนตัว','Chỉ phòng riêng','Hanya ruang privat'],
 createPwHint:['留空＝公開房；填咗密碼，朋友入房時要入同一密碼。','留空＝公開房；填了密碼，朋友入房時要入同一密碼。','Leave blank for a public room. If set, friends must enter the correct password to join.','空欄なら公開ルーム。設定すると、正しいパスワードを入力した友達だけ参加できます。','비우면 공개 방입니다. 설정하면 올바른 비밀번호를 입력한 친구만 참가할 수 있습니다.','留空即公开房；设置后，朋友要输入正确密码才能加入。','Vacío = sala pública. Si la defines, tus amigos deberán introducir la contraseña correcta.','Vazio = sala pública. Se definir, os amigos terão de introduzir a senha correta.','Vide = salon public. Si défini, vos amis devront saisir le bon mot de passe.','Leer = öffentlicher Raum. Mit Passwort müssen Freunde das richtige Passwort eingeben.','เว้นว่างคือห้องสาธารณะ หากตั้งรหัส เพื่อนต้องใส่รหัสที่ถูกต้องจึงเข้าร่วมได้','Để trống là phòng công khai. Nếu đặt mật khẩu, bạn bè phải nhập đúng mới vào được.','Kosong = ruang publik. Jika diatur, teman harus memasukkan kata sandi yang benar.'],
 joinHint:['公開房唔使填密碼；私人房請填房主俾你嘅密碼。密碼唔啱會即時提示，唔扣對局次數。','公開房不用填密碼；私人房請填房主給你的密碼。密碼不對會即時提示，不扣對局次數。','Public rooms need no password. For a private room, enter the password from the host.','公開ルームはパスワード不要です。プライベートルームはホストから聞いたパスワードを入力してください。','공개 방은 비밀번호가 필요 없습니다. 비공개 방은 방장이 알려준 비밀번호를 입력하세요.','公开房不用填密码；私人房请填房主给你的密码。','Las salas públicas no necesitan contraseña. En una privada, introduce la que te dio el anfitrión.','Salas públicas não precisam de senha. Numa privada, introduza a senha do anfitrião.','Les salons publics ne demandent pas de mot de passe. Pour un salon privé, saisissez celui de l’hôte.','Öffentliche Räume brauchen kein Passwort. Für private Räume das Passwort des Gastgebers eingeben.','ห้องสาธารณะไม่ต้องใส่รหัส ห้องส่วนตัวให้ใส่รหัสจากเจ้าของห้อง','Phòng công khai không cần mật khẩu. Phòng riêng hãy nhập mật khẩu chủ phòng đưa.','Ruang publik tidak perlu kata sandi. Untuk ruang privat, masukkan kata sandi dari host.'],
 createEntry:['開新房','開新房','Create room','ルーム作成','방 만들기','开新房','Crear sala','Criar sala','Créer un salon','Raum erstellen','สร้างห้อง','Tạo phòng','Buat ruang'],
 joinEntry:['加入房間','加入房間','Join room','ルームに参加','방 참가','加入房间','Unirse a sala','Entrar na sala','Rejoindre un salon','Raum beitreten','เข้าร่วมห้อง','Vào phòng','Gabung ruang'],
 tabCreate:['開新房間','開新房間','Create new room','新しいルーム作成','새 방 만들기','开新房间','Crear sala nueva','Criar nova sala','Créer un salon','Neuen Raum erstellen','สร้างห้องใหม่','Tạo phòng mới','Buat ruang baru'],
 tabJoin:['進入現有房間','進入現有房間','Join existing room','既存ルームに参加','기존 방 참가','进入现有房间','Unirse a sala existente','Entrar em sala existente','Rejoindre un salon existant','Bestehendem Raum beitreten','เข้าร่วมห้องที่มีอยู่','Vào phòng có sẵn','Gabung ruang yang ada'],
 mainCreate:['GO／確認開局','GO／確認開局','GO / Confirm & play','GO／対戦開始','GO / 대전 시작','GO／确认开局','GO / Confirmar y jugar','GO / Confirmar e jogar','GO / Confirmer et jouer','GO / Bestätigen & spielen','GO / ยืนยันเริ่มเกม','GO / Xác nhận chơi','GO / Konfirmasi & main'],
 mainJoin:['加入／進入房間','加入／進入房間','Join / Enter room','参加／ルームに入る','참가 / 방 입장','加入／进入房间','Unirse / Entrar','Entrar na sala','Rejoindre / Entrer','Beitreten / Raum betreten','เข้าร่วม / เข้าห้อง','Tham gia / Vào phòng','Gabung / Masuk ruang'],
 friendRoomsTitle:['遊戲朋友房間','遊戲朋友房間','Game friends’ rooms','ゲーム友達のルーム','게임 친구 방','游戏朋友房间','Salas de amigos del juego','Salas de amigos do jogo','Salons des amis du jeu','Räume der Spielfreunde','ห้องของเพื่อนในเกม','Phòng của bạn trong game','Ruang teman game'],
 joinSub:['輸入朋友俾你嘅房號','輸入朋友給你的房號','Enter the room code your friend gave you','友達から聞いたルームコードを入力','친구가 알려준 방 코드 입력','输入朋友给你的房号','Introduce el código que te dio tu amigo','Introduza o código que o seu amigo lhe deu','Saisissez le code donné par votre ami','Gib den Raumcode deines Freundes ein','ใส่รหัสห้องที่เพื่อนให้มา','Nhập mã phòng bạn bè đưa cho bạn','Masukkan kode ruang dari temanmu'],
 friendRoomsSub:['只顯示而家喺房間嘅遊戲朋友','只顯示現在在房間的遊戲朋友','Only game friends currently in a room','今ルームにいるゲーム友達のみ','지금 방에 있는 게임 친구만 표시','只显示现在在房间的游戏朋友','Solo amigos del juego que están en una sala','Só amigos do jogo que estão numa sala','Seuls les amis du jeu dans un salon','Nur Spielfreunde, die gerade in einem Raum sind','เฉพาะเพื่อนในเกมที่อยู่ในห้องตอนนี้','Chỉ bạn trong game đang ở trong phòng','Hanya teman game yang sedang di ruang'],
 friendRoomsFoot:['空房可進入 · 正在遊戲可觀戰 · 私人房要密碼','空房可進入 · 正在遊戲可觀戰 · 私人房要密碼','Open rooms: enter · In a match: watch · Private: password','空きルームは参加 · 対戦中は観戦 · プライベートはパスワード','빈 방 입장 · 대전 중 관전 · 비공개 방은 비밀번호','空房可进入 · 正在游戏可观战 · 私人房要密码','Sala abierta: entrar · En partida: ver · Privada: contraseña','Sala aberta: entrar · Em partida: assistir · Privada: senha','Salon ouvert : entrer · En partie : regarder · Privé : mot de passe','Offen: betreten · Im Spiel: zuschauen · Privat: Passwort','ห้องว่าง: เข้า · กำลังเล่น: ชม · ส่วนตัว: รหัสผ่าน','Phòng trống: vào · Đang chơi: xem · Riêng tư: mật khẩu','Terbuka: masuk · Bermain: tonton · Privat: kata sandi'],
 friendRoomsEmpty:['暫時冇遊戲朋友喺房間。','暫時沒有遊戲朋友在房間。','No game friends are in a room right now.','今ルームにいるゲーム友達はいません。','지금 방에 있는 게임 친구가 없습니다。','暂时没有游戏朋友在房间。','Ningún amigo del juego está en una sala ahora.','Nenhum amigo do jogo está numa sala agora.','Aucun ami du jeu n’est dans un salon pour le moment.','Gerade ist kein Spielfreund in einem Raum.','ตอนนี้ไม่มีเพื่อนในเกมอยู่ในห้อง','Hiện không có bạn trong game ở phòng nào.','Belum ada teman game di ruang saat ini.'],
 friendWaitingRoom:['空房 · 等待加入','空房 · 等待加入','Open room · waiting','空きルーム · 待機中','빈 방 · 대기 중','空房 · 等待加入','Sala abierta · esperando','Sala aberta · à espera','Salon ouvert · en attente','Offener Raum · wartet','ห้องว่าง · รอเข้าร่วม','Phòng trống · đang chờ','Ruang terbuka · menunggu'],
 friendPlayingRoom:['正在遊戲','正在遊戲','In a match','対戦中','대전 중','正在游戏','En partida','Em partida','En partie','Im Spiel','กำลังเล่น','Đang chơi','Sedang bermain'],
 enterRoom:['進入','進入','Enter','入る','입장','进入','Entrar','Entrar','Entrer','Betreten','เข้า','Vào','Masuk'],
 watchRoom:['觀戰','觀戰','Watch','観戦','관전','观战','Ver','Assistir','Regarder','Zuschauen','ชม','Xem','Tonton'],
 privateTag:['🔒 私人房','🔒 私人房','🔒 Private','🔒 プライベート','🔒 비공개','🔒 私人房','🔒 Privada','🔒 Privada','🔒 Privé','🔒 Privat','🔒 ส่วนตัว','🔒 Riêng tư','🔒 Privat'],
 joinPending:['已申請，等房主確認…','已申請，等房主確認…','Request sent — waiting for the host…','申請済み、ホストの確認待ち…','신청 완료, 방장 확인 대기 중…','已申请，等房主确认…','Solicitud enviada, esperando al anfitrión…','Pedido enviado, à espera do anfitrião…','Demande envoyée, en attente de l’hôte…','Anfrage gesendet, warte auf Gastgeber…','ส่งคำขอแล้ว รอเจ้าของห้อง…','Đã gửi yêu cầu, chờ chủ phòng…','Permintaan terkirim, menunggu host…'],
 collection:['功能牌圖鑑 · 最高 Lv10','功能牌圖鑑 · 最高 Lv10','Special cards · Max Lv10','特殊カード図鑑 · 最大Lv10','특수 카드 도감 · 최대 Lv10','功能牌图鉴 · 最高 Lv10','Cartas especiales · Máx. Lv10','Cartas especiais · Máx. Lv10','Cartes spéciales · Max Lv10','Spezialkarten · Max. Lv10','การ์ดพิเศษ · สูงสุด Lv10','Thẻ đặc biệt · Tối đa Lv10','Kartu spesial · Maks Lv10'],
 pwSet:['已設定','已設定','Set','設定済み','설정됨','已设置','Definida','Definida','Définie','Gesetzt','ตั้งแล้ว','Đã đặt','Terpasang'],
 pwNotSet:['未設定','未設定','Not set','未設定','미설정','未设置','Sin definir','Não definida','Non définie','Nicht gesetzt','ยังไม่ตั้ง','Chưa đặt','Belum diatur'],
 pwConfirm:['確定','確定','Confirm','確定','확인','确定','Confirmar','Confirmar','Confirmer','Bestätigen','ยืนยัน','Xác nhận','Konfirmasi'],
 pwClear:['清除','清除','Clear','クリア','지우기','清除','Borrar','Limpar','Effacer','Löschen','ล้าง','Xóa','Hapus'],
 pwError:['密碼要 4–20 字，或者留空。','密碼要 4–20 字，或者留空。','Password must be 4–20 characters, or leave it blank.','パスワードは4〜20文字、または空欄にしてください。','비밀번호는 4–20자이거나 비워 두세요.','密码要 4–20 字，或者留空。','La contraseña debe tener 4–20 caracteres o estar vacía.','A senha deve ter 4–20 caracteres ou ficar vazia.','Le mot de passe doit contenir 4–20 caractères ou rester vide.','Passwort muss 4–20 Zeichen haben oder leer bleiben.','รหัสต้องมี 4–20 ตัวอักษร หรือเว้นว่าง','Mật khẩu phải có 4–20 ký tự hoặc để trống.','Kata sandi harus 4–20 karakter atau kosong.'],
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
  q('[data-flow]').forEach(e=>{if(e.id!=='roomMainLabel')e.textContent=flowText(e.dataset.flow);});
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

let setup=false, lastMsg='', flowLang='', layoutKey='', roomTab='create', friendRoomsSig='';
const currentMode=()=>document.querySelector('.mode-tabs .tab.active')?.dataset.mode||'ai';
// Home/lobby only: cover the gear baked into the lobby art with a line
// globe (language), matching the header globe on the home view.
// Simple lobby life: cropped overlays of the same art float/glow over
// themselves (masked edges, pedestals stay still), VS lightning pulses.
q('#fLobby .part.mid .st').forEach(st=>st.insertAdjacentHTML('beforeend',
  '<div class="hero-anim blu" aria-hidden="true"></div><div class="hero-anim rex" aria-hidden="true"></div><div class="hero-anim vs" aria-hidden="true"></div>'));

// v101 setup rebuild: one continuous honeycomb backdrop + DOM panels.
// The sliced setup art caused black bands between sections, inset panels
// that never aligned with DOM panels, and a stretched collage look.
// Panels/cards are now real DOM (same data-act/data-flow wiring), full
// width, even small gaps, original card proportions, password collapsed.
(function buildSetup101(){
  const fs=$('fSetup'); if(!fs||$('setupHead'))return;
  const head=document.createElement('div');head.id='setupHead';
  head.innerHTML='<button type="button" class="setup-back" data-act="back" aria-label="返回">‹</button>'
    +'<div class="setup-title"><span data-flow="setupA">對局</span><i data-flow="setupB">設定</i></div>'
    +'<div class="setup-wallet"><i class="coin-dot"></i><span class="vCoin"></span><b>⚔</b><span class="vEn"></span></div>';
  const board=document.createElement('section');board.className='setup-panel setup-board-panel';
  board.innerHTML='<div class="setup-phead"><h3 data-flow="boardSize">版圖大小</h3><p data-flow="boardHint">揀格數同對局長短</p></div>'
    +'<div class="opt-row">'
    +[['short','20','short','each10',''],['medium','36','medium','each18',' rec'],['long','50','long','each25',' red']].map(([v,n,a,b,c])=>
      `<button type="button" class="opt-card${c}" data-act="size:${v}" aria-pressed="false">${v==='medium'?'<span class="rec-badge" data-flow="recommended">推薦</span>':''}<b class="opt-num">${n}</b><span class="opt-cells" data-flow="cells">格</span><small data-flow="${a}"></small><small data-flow="${b}"></small></button>`).join('')
    +'</div>';
  const special=document.createElement('section');special.className='setup-panel setup-special-panel';
  special.innerHTML='<div class="setup-phead"><h3 data-flow="special">特別牌</h3><p data-flow="specialHint">揀特別牌模式</p></div>'
    +'<div class="opt-row">'
    +`<button type="button" class="opt-card" data-act="special:random" aria-pressed="false"><b class="opt-name" data-flow="random">隨機</b><small class="vMax"></small></button>`
    +`<button type="button" class="opt-card" data-act="special:all" aria-pressed="false"><b class="opt-name" data-flow="all">全部</b><small data-flow="allHint">盡量放滿</small></button>`
    +`<button type="button" class="opt-card" data-act="special:none" aria-pressed="false"><b class="opt-name" data-flow="none">唔用</b><small data-flow="noneHint">只用數字牌</small></button>`
    +'</div>';
  [head,$('roomTabs'),board,special,$('dealPanel'),$('joinRow'),$('joinPanel'),$('roomMainBtn'),$('friendPanel')]
    .forEach(el=>{if(el)fs.appendChild(el);});
})();

function layout(){
  // 設計圖係 1449x2576 (9:16)，手機通常更高：唔好上下留黑邊。
  // 闊度最多裁 10% 兩邊，中段再輕微拉高填滿剩餘高度，熱區同圖一齊變形所以仍然對位。
  const w=Math.max(280,Math.min(innerWidth||480,document.documentElement.clientWidth||innerWidth||480,480)); const probe=document.createElement('div');probe.style.cssText='position:fixed;height:100svh;width:0;visibility:hidden';document.body.appendChild(probe);const h=Math.min(probe.offsetHeight||innerHeight,document.documentElement.clientHeight||innerHeight,innerHeight);probe.remove(); // svh stable + never taller than the fixed screen (no top crop)
  const s=Math.min(h/2576,(w/1449)*1.1), left=(innerWidth-w)/2+(w-1449*s)/2; // centre 480 cap in full viewport (desktop was left-aligned)
  const topH=300*s, botH=(2576-2310)*s;
  q('.part:not(.setup-part)').forEach(p=>{
    const y0=+p.dataset.y0,y1=+p.dataset.y1, c=p.classList;
    let height=(y1-y0)*s, top=(h-2576*s)/2, sy=s;
    if(c.contains('top')) top=0;
    else if(c.contains('bot')) top=h-height;
    else if(c.contains('mid')){ top=topH; height=Math.max(0,h-topH-botH); sy=height/(y1-y0); }
    else if(c.contains('all')){ top=0; height=h; sy=h/2576; }
    p.style.cssText=`width:${1449*s}px;height:${height}px;left:${left}px;top:${top}px;opacity:1`;
    p.firstChild.style.transform=`scale(${s},${sy}) translateY(${-y0}px)`;
  });
  // Setup: art sliced into board / special / GO segments with the deal-order
  // panel as its own section between special and GO (no overlap, one screen).
  const DEAL_H=340,GAP=36,TAB_H=210,MAIN_H=280;
  const room=setup&&currentMode()==='room', joinTab=room&&roomTab==='join';
  if(setup){
    // v101: DOM flex layout (CSS) — no sliced art, no stretch, no black
    // bands. Just record mode/tab/password state for CSS sizing.
    const fs=$('fSetup');fs.dataset.mode=currentMode();fs.dataset.tab=roomTab;fs.dataset.pw='closed';
    ['roomTabs','dealPanel','joinRow','joinPanel','friendPanel','roomMainBtn'].forEach(id=>{const el=$(id);if(el)el.removeAttribute('style');});
    return;
  }
  return;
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
  $('roomEntries').hidden=true; // home GO opens dual-tab setup; no overlay entries covering GO
  const roomSetup=setup&&mode==='room'&&document.body.dataset.view==='home'&&!document.body.classList.contains('in-game')&&!document.body.classList.contains('in-tutorial');
  $('joinRow').hidden=!roomSetup||roomTab!=='create';
  const pwt=$('pwToggle'); if(pwt){
    const dlg=$('pwDialog'), committed=dlg&&dlg.open?(dlg.dataset.prev||''):($('createRoomPassword')?.value||'');
    pwt.querySelector('.pw-state').textContent=(committed?'🔒 '+flowText('pwSet'):flowText('pwNotSet'));}
  $('roomTabs').hidden=!roomSetup; $('joinPanel').hidden=!roomSetup||roomTab!=='join'; $('friendPanel').hidden=!roomSetup||roomTab!=='join';
  $('roomMainBtn').hidden=!(setup&&document.body.dataset.view==='home'&&!document.body.classList.contains('in-game')&&!document.body.classList.contains('in-tutorial'));
  $('dealPanel').style.display=(roomSetup&&roomTab==='join')?'none':'';
  q('#fSetup .setup-panel').forEach(el=>{el.hidden=!!(roomSetup&&roomTab==='join');});
  q('#roomTabs .room-tab').forEach(b=>{const on=b.dataset.act==='tab:'+roomTab;b.classList.toggle('on',on);b.setAttribute('aria-selected',String(on));});
  const ml=$('roomMainLabel'), mk=roomTab==='join'?'mainJoin':'mainCreate';
  const mtxt=flowText(mk);
  if(ml.dataset.flow!==mk||ml.dataset.txt!==mtxt){ml.dataset.flow=mk;ml.dataset.txt=mtxt;
    const seg=mtxt.split(/[／/]/).map(x=>x.trim()).filter(Boolean);
    ml.innerHTML='<b class="main-big"></b><small class="main-small"></small>';
    ml.querySelector('.main-big').textContent=seg[0]||mtxt;
    ml.querySelector('.main-small').textContent=seg.slice(1).join(' / ');}
  if(roomSetup&&roomTab==='join')renderFriendRooms();
  q('#fLobby .st i').forEach(e=>{ const n=String((typeof friendsData!=='undefined'&&friendsData.onlineCount)||0); if(e.textContent!==n) e.textContent=n; });
  q('[data-flow="full"]').forEach(e=>{e.style.visibility=(u.energy??5)<5?'hidden':'';});
}
function escHtml(x){return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function renderFriendRooms(){
  const list=((typeof friendsData!=='undefined'&&friendsData.friends)||[])
    .filter(f=>f.waitingRoom||f.spectateRoom);
  const sig=JSON.stringify(list.map(f=>[f.id,f.name,f.waitingRoom,f.waitingRoomPrivate,f.spectateRoom,f.spectateRoomPrivate]))+'|'+(window.I18N?.lang||'');
  if(sig===friendRoomsSig)return; friendRoomsSig=sig;
  $('friendRooms').innerHTML=list.length?list.map(f=>{
    const wait=!!f.waitingRoom, code=wait?f.waitingRoom:f.spectateRoom;
    const priv=wait?f.waitingRoomPrivate:f.spectateRoomPrivate;
    return `<div class="friend-room-row"><span class="friend-room-main"><span class="friend-room-name">${escHtml(f.name)}</span><span class="friend-room-sub">${flowText(wait?'friendWaitingRoom':'friendPlayingRoom')}${priv?' · '+flowText('privateTag'):''}</span></span><button type="button" class="friend-room-btn" data-act="friend-room" data-code="${escHtml(code)}" data-kind="${wait?'join':'spectate'}" data-private="${priv?'1':''}">${flowText(wait?'enterRoom':'watchRoom')}</button></div>`;
  }).join(''):`<p class="room-hint">${flowText('friendRoomsEmpty')}</p>`;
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
  const key=setup+'|'+currentMode()+'|'+roomTab+'|'+innerWidth+'x'+innerHeight;
  if(key!==layoutKey){layoutKey=key;try{layout();}catch(e){}}
}
// Tutorial done buttons land here: select the mode and open its setup page
// (not just the home tab), so Start creates the AI game / room.
window.hexGoSetup=m=>{document.querySelector(`.mode-tabs [data-mode="${m}"]`)?.click();roomTab='create';setup=true;sync();};
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]'); if(!b) return;
  const [a,v]=b.dataset.act.split(':');
  const nav=n=>document.querySelector(`#bottomNav [data-view="${n}"]`).click();
  if(a==='splash') b.remove();
  else if(a==='mode') document.querySelector(`.mode-tabs [data-mode="${v}"]`).click();
  else if(a==='size'||a==='special') $(a).value=v;
  else if(a==='deal') $('dealOrder').value=v;
  else if(a==='go'){roomTab='create';setup=true;}
  else if(a==='go-create'){roomTab='create';setup=true;}
  else if(a==='go-join'){roomTab='join';setup=true;}
  else if(a==='tab'){roomTab=v;layoutKey='';}
  else if(a==='pw'){openPwDialog();}
  else if(a==='room-main'){
    if(roomTab==='join'){$('joinCode').value=$('fCode').value.toUpperCase();$('joinBtn').click();}
    else{setup=false;$('createBtn').click();}
  }
  else if(a==='friend-room'){friendRoomAction(b);return;}
  else if(a==='back') setup=false;
  else if(a==='start'){ setup=false; $('createBtn').click(); }
  else if(a==='lang') document.querySelector('[data-lang-open]').click();
  else if(a==='friends'){ nav('profile'); setTimeout(()=>$('friendsList')?.scrollIntoView(),100); }
  else nav(a);
  sync();
  // Mode hotspots proxy-click hidden tabs; browser focus-scroll would
  // pan the fixed lobby sideways (left blurred strip). Reset it.
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  scrollTo(0,0);
});
async function friendRoomAction(b){
  const code=b.dataset.code, priv=!!b.dataset.private;
  const pw=$('joinRoomPassword').value.trim();
  $('fCode').value=code;
  if(priv&&!pw){$('joinMsg').textContent=flowText('joinHint');$('joinRoomPassword').focus();return;}
  b.disabled=true;
  try{
    if(b.dataset.kind==='join'){
      await api(`/api/rooms/${code}/join-request`,{roomPassword:pw});
      $('joinMsg').textContent=flowText('joinPending');
      if(typeof loadFriends==='function')loadFriends(true);
    }else{
      const d=await api(`/api/rooms/${code}/spectate`,{roomPassword:pw});
      setup=false;enterGame(d);
    }
  }catch(e){$('joinMsg').textContent=(typeof friendlyError==='function')?friendlyError(e.message):e.message;
    if(e.message==='room_password_required'||e.message==='room_password_wrong')$('joinRoomPassword').focus();}
  finally{b.disabled=false;sync();}
}
// v102: private-room password is entered in a popup; the setup layout
// never expands/shrinks for it. Cancel/Esc/backdrop restore the old value.
function openPwDialog(){
  const d=$('pwDialog'); if(!d||d.open)return;
  d.dataset.prev=$('createRoomPassword').value; $('pwError').hidden=true;
  d.showModal();
  setTimeout(()=>{const i=$('createRoomPassword');i.focus();i.select();},60);
}
window.hexOpenPwDialog=openPwDialog;
(function(){
  const d=$('pwDialog'); if(!d)return;
  const restore=()=>{$('createRoomPassword').value=d.dataset.prev||'';};
  $('pwConfirm').onclick=()=>{
    const v=$('createRoomPassword').value.trim();
    if(v&&(v.length<4||v.length>20)){$('pwError').hidden=false;$('createRoomPassword').focus();return;}
    $('createRoomPassword').value=v; $('pwError').hidden=true; d.close(); sync();
  };
  $('pwCancel').onclick=()=>{restore();d.close();sync();};
  $('pwClear').onclick=()=>{$('createRoomPassword').value='';$('pwError').hidden=true;$('createRoomPassword').focus();};
  d.addEventListener('cancel',()=>{restore();setTimeout(sync,0);});
  d.addEventListener('click',e=>{if(e.target===d){restore();d.close();sync();}});
  $('createRoomPassword').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('pwConfirm').click();}});
})();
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
// Reveal the app only now that the lobby art is laid out behind splash.
// An early splash tap is remembered, never exposing the legacy DOM.
document.body.classList.remove('booting');
const bootSplash=$('splash'); if(bootSplash&&bootSplash.dataset.tapped)bootSplash.remove();
window.__hexFlowReady=true;
setInterval(()=>{try{if(flowLang!==(window.I18N?.lang||'')){flowLang=window.I18N?.lang||'';applyFlowLang();}sync();}catch(e){}},250);

// v88 keyboard: keep room blocks readable above the iOS keyboard.
(function(){const jr=$('joinRow');if(!jr)return;const vv=window.visualViewport;
function kb(){const open=$('joinPanel')?.contains(document.activeElement);document.body.classList.toggle('keyboard-open',open);
 if(vv){const covered=Math.max(0,innerHeight-vv.height-vv.offsetTop);document.documentElement.style.setProperty('--kb-covered',covered+'px');}
 if(open)setTimeout(()=>document.activeElement?.scrollIntoView({block:'center'}),60);}
jr.addEventListener('focusin',kb);jr.addEventListener('focusout',()=>setTimeout(kb,80));
$('joinPanel')?.addEventListener('focusin',kb);$('joinPanel')?.addEventListener('focusout',()=>setTimeout(kb,80));
vv?.addEventListener('resize',kb);vv?.addEventListener('scroll',kb);})();
})();
