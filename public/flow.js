// 開始頁、大廳、設定：版面用設計圖，功能撳返原本嘅掣
(()=>{
const $=id=>document.getElementById(id), q=s=>document.querySelectorAll(s);
const set=(c,v)=>q('.screen .'+c).forEach(e=>{ if(e.textContent!==String(v)) e.textContent=v; });
// Lobby/setup art is text-free; these labels are a live text layer so all
// 13 languages keep the same look. Short forms fit the art's label slots.
const FLOW_LANGS=['zh-HK','zh-TW','en','ja','ko','zh-CN','es','pt','fr','de','th','vi','id'];
const FLOW_ROWS={
 battles:['可玩局數','可玩局數','Games left','残り対戦数','남은 대전','可玩局数','Partidas restantes','Jogos restantes','Parties restantes','Spiele übrig','เกมที่เหลือ','Lượt còn lại','Sisa permainan'],
 full:['已滿','已滿','Full','満タン','가득 참','已满','Lleno','Cheio','Plein','Voll','เต็ม','Đầy','Penuh'],
 online:['在線好友','在線好友','Online friends','オンラインの友達','온라인 친구','在线好友','Amigos en línea','Amigos online','Amis en ligne','Freunde online','เพื่อนออนไลน์','Bạn bè trực tuyến','Teman online'],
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
 joinHint:['公開房唔使填密碼；私人房請填房主俾你嘅密碼。密碼唔啱會即時提示，唔扣可玩局數。','公開房不用填密碼；私人房請填房主給你的密碼。密碼不對會即時提示，不扣可玩局數。','Public rooms need no password. For a private room, enter the password from the host. A wrong password is flagged at once and uses no games.','公開ルームはパスワード不要です。プライベートルームはホストから聞いたパスワードを入力してください。間違えても残り対戦数は減りません。','공개 방은 비밀번호가 필요 없습니다. 비공개 방은 방장이 알려준 비밀번호를 입력하세요. 틀려도 남은 대전은 줄지 않습니다.','公开房不用填密码；私人房请填房主给你的密码。','Las salas públicas no necesitan contraseña. En una privada, introduce la que te dio el anfitrión. Una contraseña incorrecta no gasta partidas.','Salas públicas não precisam de senha. Numa privada, introduza a senha do anfitrião. Uma senha errada não gasta jogos.','Les salons publics ne demandent pas de mot de passe. Pour un salon privé, saisissez celui de l’hôte. Un mot de passe incorrect ne dépense aucune partie.','Öffentliche Räume brauchen kein Passwort. Für private Räume das Passwort des Gastgebers eingeben. Ein falsches Passwort verbraucht keine Spiele.','ห้องสาธารณะไม่ต้องใส่รหัส ห้องส่วนตัวให้ใส่รหัสจากเจ้าของห้อง ใส่ผิดจะไม่หักเกมที่เหลือ','Phòng công khai không cần mật khẩu. Phòng riêng hãy nhập mật khẩu chủ phòng đưa. Nhập sai không tốn lượt còn lại.','Ruang publik tidak perlu kata sandi. Untuk ruang privat, masukkan kata sandi dari host. Kata sandi salah tidak mengurangi sisa permainan.'],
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
 roomClosedMsg:['呢間房已經關閉：玩家都離開咗，唔可以再入返。','這間房已經關閉：玩家都離開了，不能再進入。','This room is closed: the players have left, so it cannot be rejoined.','このルームは閉じました：プレイヤーが退出したため再入できません。','이 방은 닫혔습니다: 플레이어가 모두 나가 다시 들어갈 수 없습니다.','这间房已经关闭：玩家都离开了，不能再进入。','Esta sala está cerrada: los jugadores se han ido y no se puede volver a entrar.','Esta sala está fechada: os jogadores saíram e não é possível voltar.','Ce salon est fermé : les joueurs sont partis, impossible d’y revenir.','Dieser Raum ist geschlossen: Die Spieler sind gegangen, ein Wiedereintritt ist nicht möglich.','ห้องนี้ปิดแล้ว: ผู้เล่นออกไปแล้ว กลับเข้าไม่ได้','Phòng này đã đóng: người chơi đã rời đi, không thể vào lại.','Ruang ini sudah ditutup: pemain telah pergi dan tidak bisa masuk lagi.'],
 roomRefundNotice:['房間 {code} 已經關閉，未完成對局嘅可玩局數已退返俾你。','房間 {code} 已經關閉，未完成對局的可玩局數已退回給你。','Room {code} has closed. The game count for the unfinished match has been refunded.','ルーム {code} は閉じました。未完了の対戦回数は返却されました。','방 {code}이(가) 닫혔습니다. 끝나지 않은 대전 횟수가 반환됐습니다.','房间 {code} 已经关闭，未完成对局的可玩局数已退回给你。','La sala {code} se ha cerrado. Se te ha devuelto la partida sin terminar.','A sala {code} fechou. O jogo da partida inacabada foi devolvido.','Le salon {code} est fermé. La partie inachevée vous a été remboursée.','Raum {code} ist geschlossen. Das unvollendete Spiel wurde zurückerstattet.','ห้อง {code} ปิดแล้ว คืนจำนวนเกมของแมตช์ที่ยังไม่จบให้คุณแล้ว','Phòng {code} đã đóng. Lượt chơi của trận chưa hoàn thành đã được hoàn lại.','Ruang {code} telah ditutup. Jatah permainan pertandingan yang belum selesai telah dikembalikan.'],
 oppLeftWait:['對手已經離開。等滿 10 分鐘，你可以揀判對手棄局勝出，或者取消對局退返可玩局數。','對手已經離開。等滿 10 分鐘，你可以選判對手棄局勝出，或取消對局退回可玩局數。','Your opponent has left. After 10 minutes you can claim a forfeit win, or cancel the match and get your game count back.','相手が退出しました。10分経つと、棄権勝ちにするか、対戦を取消して回数を戻すか選べます。','상대가 나갔습니다. 10분이 지나면 기권승을 선언하거나 대전을 취소해 횟수를 돌려받을 수 있습니다.','对手已经离开。等满 10 分钟，你可以选判对手弃局胜出，或取消对局退回可玩局数。','Tu rival se ha ido. Tras 10 minutos puedes reclamar la victoria por abandono o cancelar y recuperar tu partida.','O rival saiu. Após 10 minutos podes reclamar vitória por desistência ou cancelar e recuperar o jogo.','Votre adversaire est parti. Après 10 minutes, vous pouvez réclamer la victoire par forfait ou annuler et récupérer votre partie.','Dein Gegner ist gegangen. Nach 10 Minuten kannst du einen Aufgabe-Sieg beanspruchen oder abbrechen und dein Spiel zurückbekommen.','คู่ต่อสู้ออกไปแล้ว หลัง 10 นาที คุณสามารถชนะเพราะอีกฝ่ายสละสิทธิ์ หรือยกเลิกและรับจำนวนเกมคืน','Đối thủ đã rời đi. Sau 10 phút bạn có thể nhận thắng do bỏ cuộc, hoặc hủy trận và nhận lại lượt chơi.','Lawan telah pergi. Setelah 10 menit kamu bisa mengklaim menang WO, atau membatalkan dan mendapatkan kembali jatah permainan.'],
 forfeitChoice:['對手離開超過 10 分鐘。揀判對手棄局勝出（正常計分結算），定取消對局（雙方退返可玩局數）？','對手離開超過 10 分鐘。選判對手棄局勝出（正常計分結算），還是取消對局（雙方退回可玩局數）？','Your opponent has been gone over 10 minutes. Claim a forfeit win (normal settlement), or cancel the match (both game counts refunded)?','相手が10分以上不在です。棄権勝ち（通常精算）か、取消（双方の回数を返却）か選んでください。','상대가 10분 넘게 없습니다. 기권승(정상 정산)과 취소(양쪽 횟수 환불) 중 선택하세요.','对手离开超过 10 分钟。选判对手弃局胜出（正常计分结算），还是取消对局（双方退回可玩局数）？','Tu rival lleva más de 10 minutos fuera. ¿Victoria por abandono (liquidación normal) o cancelar (se devuelve la partida a ambos)?','O rival está fora há mais de 10 minutos. Vitória por desistência (acerto normal) ou cancelar (ambos recuperam o jogo)?','Votre adversaire est absent depuis plus de 10 minutes. Victoire par forfait (règlement normal) ou annulation (parties remboursées aux deux) ?','Dein Gegner ist seit über 10 Minuten weg. Aufgabe-Sieg (normale Abrechnung) oder Abbruch (beide Spiele zurück)?','คู่ต่อสู้หายไปเกิน 10 นาที ชนะเพราะสละสิทธิ์ (คิดคะแนนปกติ) หรือยกเลิก (คืนจำนวนเกมทั้งสองฝ่าย)?','Đối thủ vắng hơn 10 phút. Thắng do bỏ cuộc (kết toán bình thường) hay hủy trận (hoàn lượt cho cả hai)?','Lawan pergi lebih dari 10 menit. Menang WO (penyelesaian normal) atau batal (jatah kedua pemain dikembalikan)?'],
 forfeitWinBtn:['判對手棄局，我勝出','判對手棄局，我勝出','Claim forfeit win','棄権勝ちにする','기권승 선언','判对手弃局，我胜出','Reclamar victoria','Reclamar vitória','Réclamer la victoire','Aufgabe-Sieg','ชนะเพราะสละสิทธิ์','Nhận thắng bỏ cuộc','Klaim menang WO'],
 forfeitCancelBtn:['取消對局，退返局數','取消對局，退回局數','Cancel match, refund counts','取消して回数を戻す','취소하고 횟수 환불','取消对局，退回局数','Cancelar y recuperar','Cancelar e recuperar','Annuler et rembourser','Abbrechen, Spiele zurück','ยกเลิกและคืนจำนวนเกม','Hủy trận, hoàn lượt','Batalkan, kembalikan jatah'],
 hostAwayWait:['房主暫時唔喺房入面，寬限時間內可以重返，房間會保留。','房主暫時不在房內，寬限時間內可以重返，房間會保留。','The host is away for now and can return within the grace period; the room is kept.','ホストは一時不在です。猶予時間内に戻ればルームは維持されます。','방장이 잠시 없습니다. 유예 시간 안에 돌아오면 방이 유지됩니다.','房主暂时不在房内，宽限时间内可以重返，房间会保留。','El anfitrión está ausente por ahora y puede volver dentro del plazo de gracia; la sala se mantiene.','O anfitrião está ausente por agora e pode voltar dentro do prazo de tolerância; a sala mantém-se.','L’hôte est absent pour le moment et peut revenir pendant le délai de grâce ; le salon est conservé.','Der Gastgeber ist gerade weg und kann innerhalb der Kulanzzeit zurückkehren; der Raum bleibt.','เจ้าของห้องไม่อยู่ชั่วคราว กลับได้ภายในเวลาผ่อนผัน ห้องจะยังอยู่','Chủ phòng tạm vắng và có thể quay lại trong thời gian gia hạn; phòng được giữ.','Host sedang pergi dan bisa kembali dalam masa tenggang; ruang tetap ada.'],

 idleWarn:['仲有 {s} 秒唔出牌，將判輸。撳「繼續」延長 3 分鐘，或者出一張牌取消倒數。','還有 {s} 秒不出牌，將判輸。按「繼續」延長 3 分鐘，或出一張牌取消倒數。','{s}s left — no move means you lose. Tap Continue for +3 minutes, or play a card to cancel.','あと{s}秒で手がなければ負けです。「続ける」で3分延長、カードを出せば取消。','{s}초 안에 두지 않으면 패배합니다. 계속을 눌러 3분 연장하거나 카드를 내세요.','还有 {s} 秒不出牌，将判输。按“继续”延长 3 分钟，或出一张牌取消倒数。','Quedan {s}s: sin jugada pierdes. Toca Continuar para +3 minutos o juega una carta.','Faltam {s}s: sem jogada perdes. Toca Continuar para +3 minutos ou joga uma carta.','Plus que {s}s : sans coup, défaite. Touchez Continuer pour +3 minutes ou jouez une carte.','Noch {s}s: kein Zug heißt Niederlage. Weiter tippen für +3 Minuten oder Karte spielen.','เหลือ {s} วิ ไม่เดินจะแพ้ กดดำเนินการต่อเพื่อ +3 นาที หรือลงการ์ด','Còn {s}s: không đi sẽ thua. Nhấn Tiếp tục để +3 phút hoặc đánh một lá bài.','Tersisa {s} dtk: tidak jalan berarti kalah. Ketuk Lanjut untuk +3 menit atau mainkan kartu.'],
 idleOppWarn:['對手仲有 {s} 秒唔出牌，將判輸。','對手還有 {s} 秒不出牌，將判輸。','Opponent has {s}s left — no move means they lose.','相手はあと{s}秒、手がなければ負けです。','상대는 {s}초 남았습니다. 두지 않으면 패배합니다.','对手还有 {s} 秒不出牌，将判输。','A tu rival le quedan {s}s: sin jugada pierde.','Ao rival faltam {s}s: sem jogada perde.','Votre adversaire a {s}s : sans coup, défaite.','Dein Gegner hat noch {s}s: kein Zug heißt Niederlage.','คู่ต่อสู้เหลือ {s} วิ ไม่เดินจะแพ้','Đối thủ còn {s}s: không đi sẽ thua.','Lawan tersisa {s} dtk: tidak jalan berarti kalah.'],
 idleContinue:['繼續（+3 分鐘）','繼續（+3 分鐘）','Continue (+3 min)','続ける（+3分）','계속 (+3분)','继续（+3 分钟）','Continuar (+3 min)','Continuar (+3 min)','Continuer (+3 min)','Weiter (+3 Min)','ดำเนินการต่อ (+3 นาที)','Tiếp tục (+3 phút)','Lanjut (+3 mnt)'],
 rejoinRoom:['重返遊戲','重返遊戲','Rejoin game','ゲームに戻る','게임 복귀','重返游戏','Volver al juego','Voltar ao jogo','Reprendre la partie','Zurück ins Spiel','กลับเข้าเกม','Quay lại game','Kembali ke game'],
 privateTag:['🔒 私人房','🔒 私人房','🔒 Private','🔒 プライベート','🔒 비공개','🔒 私人房','🔒 Privada','🔒 Privada','🔒 Privé','🔒 Privat','🔒 ส่วนตัว','🔒 Riêng tư','🔒 Privat'],
 joinPending:['已申請，等房主確認…','已申請，等房主確認…','Request sent — waiting for the host…','申請済み、ホストの確認待ち…','신청 완료, 방장 확인 대기 중…','已申请，等房主确认…','Solicitud enviada, esperando al anfitrión…','Pedido enviado, à espera do anfitrião…','Demande envoyée, en attente de l’hôte…','Anfrage gesendet, warte auf Gastgeber…','ส่งคำขอแล้ว รอเจ้าของห้อง…','Đã gửi yêu cầu, chờ chủ phòng…','Permintaan terkirim, menunggu host…'],
 collection:['功能牌圖鑑 · 最高 Lv99','功能牌圖鑑 · 最高 Lv99','Special cards · Max Lv99','特殊カード図鑑 · 最大Lv99','특수 카드 도감 · 최대 Lv99','功能牌图鉴 · 最高 Lv99','Cartas especiales · Máx. Lv99','Cartas especiais · Máx. Lv99','Cartes spéciales · Max Lv99','Spezialkarten · Max. Lv99','การ์ดพิเศษ · สูงสุด Lv99','Thẻ đặc biệt · Tối đa Lv99','Kartu spesial · Maks Lv99'],
 pwSet:['已設定','已設定','Set','設定済み','설정됨','已设置','Definida','Definida','Définie','Gesetzt','ตั้งแล้ว','Đã đặt','Terpasang'],
 pwNotSet:['未設定','未設定','Not set','未設定','미설정','未设置','Sin definir','Não definida','Non définie','Nicht gesetzt','ยังไม่ตั้ง','Chưa đặt','Belum diatur'],
 pwConfirm:['確定','確定','Confirm','確定','확인','确定','Confirmar','Confirmar','Confirmer','Bestätigen','ยืนยัน','Xác nhận','Konfirmasi'],
 pwClear:['清除','清除','Clear','クリア','지우기','清除','Borrar','Limpar','Effacer','Löschen','ล้าง','Xóa','Hapus'],
 pwError:['密碼要 4–20 字，或者留空。','密碼要 4–20 字，或者留空。','Password must be 4–20 characters, or leave it blank.','パスワードは4〜20文字、または空欄にしてください。','비밀번호는 4–20자이거나 비워 두세요.','密码要 4–20 字，或者留空。','La contraseña debe tener 4–20 caracteres o estar vacía.','A senha deve ter 4–20 caracteres ou ficar vazia.','Le mot de passe doit contenir 4–20 caractères ou rester vide.','Passwort muss 4–20 Zeichen haben oder leer bleiben.','รหัสต้องมี 4–20 ตัวอักษร หรือเว้นว่าง','Mật khẩu phải có 4–20 ký tự hoặc để trống.','Kata sandi harus 4–20 karakter atau kosong.'],
 deleteFriend:['刪除好友','刪除好友','Remove friend','友達を削除','친구 삭제','删除好友','Eliminar amigo','Remover amigo','Supprimer l’ami','Freund entfernen','ลบเพื่อน','Xóa bạn','Hapus teman'],
 cancel:['取消','取消','Cancel','キャンセル','취소','取消','Cancelar','Cancelar','Annuler','Abbrechen','ยกเลิก','Hủy','Batal'],
 delete:['刪除','刪除','Delete','削除','삭제','删除','Eliminar','Excluir','Supprimer','Löschen','ลบ','Xóa','Hapus'],
 max:['最多 {n} 張','最多 {n} 張','Up to {n}','最大{n}枚','최대 {n}장','最多 {n} 张','Hasta {n}','Até {n}','Jusqu’à {n}','Bis zu {n}','สูงสุด {n} ใบ','Tối đa {n} lá','Maks {n} kartu'],
 aiDifficulty:['電腦難度','電腦難度','Computer difficulty','コンピューターの強さ','컴퓨터 난이도','电脑难度','Dificultad','Dificuldade','Difficulté','Schwierigkeit','ระดับคอมพิวเตอร์','Độ khó máy','Kesulitan komputer'],
 aiDiffHint:['難會預測你下一步，並按你打法調整','難會預測你下一步，並按你的打法調整','Hard predicts your next move and adapts to your style','難しいは次の一手を予測し、打ち方に適応します','어려움은 다음 수를 예측하고 스타일에 적응합니다','困难会预测你的下一步，并按打法调整','Difícil predice tu jugada y se adapta a tu estilo','Difícil prevê a jogada e adapta-se ao estilo','Difficile prévoit votre coup et s’adapte à votre style','Schwer sagt deinen Zug voraus und passt sich an','ยากจะคาดเดาตาเดินและปรับตามสไตล์','Khó dự đoán nước đi và thích ứng lối chơi','Sulit memprediksi langkah dan menyesuaikan gaya'],
 aiEasy:['易','易','Easy','簡単','쉬움','易','Fácil','Fácil','Facile','Leicht','ง่าย','Dễ','Mudah'],
 aiEasyHint:['輕鬆練習','輕鬆練習','Relaxed practice','気軽に練習','가볍게 연습','轻松练习','Práctica tranquila','Treino leve','Entraînement doux','Locker üben','ฝึกสบาย ๆ','Luyện nhẹ','Latihan santai'],
 aiMedium:['中','中','Medium','普通','보통','中','Media','Média','Moyen','Mittel','ปานกลาง','Trung bình','Sedang'],
 aiMediumHint:['會搶分同守位','會搶分與守位','Scores and defends','得点と守備','득점과 수비','会抢分与守位','Puntúa y defiende','Pontua e defende','Marque et défend','Punktet und verteidigt','ทำคะแนนและป้องกัน','Ghi điểm và phòng thủ','Menyerang dan bertahan'],
 aiHard:['難','難','Hard','難しい','어려움','难','Difícil','Difícil','Difficile','Schwer','ยาก','Khó','Sulit'],
 aiHardHint:['搜尋＋學習打法','搜尋＋學習打法','Search + learns your style','探索＋打ち方を学習','탐색 + 스타일 학습','搜索＋学习你的打法','Búsqueda + aprende tu estilo','Busca + aprende o estilo','Recherche + apprend votre style','Suche + lernt deinen Stil','ค้นหา + เรียนรู้สไตล์','Tìm kiếm + học lối chơi','Pencarian + belajar gaya'],
 onlineEmpty:['暫時冇好友在線。','暫時沒有好友在線。','No friends are online right now.','オンラインの友達はいません。','온라인 친구가 없습니다.','暂时没有好友在线。','Ningún amigo en línea ahora.','Nenhum amigo online agora.','Aucun ami en ligne pour le moment.','Gerade ist kein Freund online.','ไม่มีเพื่อนออนไลน์ตอนนี้','Chưa có bạn bè trực tuyến.','Belum ada teman online.'],
 onlineNow:['在線','在線','Online','オンライン','온라인','在线','En línea','Online','En ligne','Online','ออนไลน์','Trực tuyến','Online'],
 onlineWaiting:['空房 · 等待加入','空房 · 等待加入','Open room · waiting','空きルーム · 待機中','빈 방 · 대기 중','空房 · 等待加入','Sala abierta · esperando','Sala aberta · à espera','Salon ouvert · en attente','Offener Raum · wartet','ห้องว่าง · รอเข้าร่วม','Phòng trống · đang chờ','Ruang terbuka · menunggu'],
 onlinePlaying:['正在遊戲','正在遊戲','In a match','対戦中','대전 중','正在游戏','En partida','Em partida','En partie','Im Spiel','กำลังเล่น','Đang chơi','Sedang bermain'],
 onlineJoin:['申請入房','申請入房','Request to join','参加を申請','참가 신청','申请入房','Solicitar unirse','Pedir para entrar','Demander à rejoindre','Beitritt anfragen','ขอเข้าร่วม','Xin vào phòng','Minta gabung'],
 startedSpectate:['對局已經開始，轉去觀戰？','對局已經開始，轉去觀戰？','The match has already started. Watch instead?','対戦はもう始まっています。観戦しますか？','대국이 이미 시작됐어요. 관전할까요?','对局已经开始，转去观战？','La partida ya ha empezado. ¿Verla?','A partida já começou. Assistir?','La partie a déjà commencé. Regarder ?','Das Spiel läuft schon. Zuschauen?','เกมเริ่มแล้ว ดูแทนไหม?','Trận đã bắt đầu. Xem thay nhé?','Pertandingan sudah mulai. Menonton saja?'],
 joinCancel:['取消申請','取消申請','Cancel request','申請を取り消す','신청 취소','取消申请','Cancelar solicitud','Cancelar pedido','Annuler la demande','Anfrage abbrechen','ยกเลิกคำขอ','Hủy yêu cầu','Batalkan permintaan'],
 joinCancelled:['已取消加入申請，房間仍然空置，其他好友可以申請。','已取消加入申請，房間仍然空置，其他好友可以申請。','Join request cancelled — the room is still open for another friend.','参加申請を取り消しました。ルームはまだ空いています。','참가 신청을 취소했어요. 방은 아직 비어 있어요.','已取消加入申请，房间仍然空置，其他好友可以申请。','Solicitud cancelada: la sala sigue abierta para otro amigo.','Pedido cancelado: a sala continua aberta para outro amigo.','Demande annulée : le salon reste ouvert à un autre ami.','Anfrage abgebrochen – der Raum ist weiter für einen anderen Freund offen.','ยกเลิกคำขอแล้ว ห้องยังว่างให้เพื่อนคนอื่นขอเข้าได้','Đã hủy yêu cầu — phòng vẫn trống cho bạn khác xin vào.','Permintaan dibatalkan — ruang masih terbuka untuk teman lain.'],
 onlineJoinSent:['已申請…','已申請…','Requested…','申請済み…','신청 완료…','已申请…','Solicitado…','Pedido enviado…','Demande envoyée…','Angefragt…','ส่งคำขอแล้ว…','Đã xin…','Terkirim…'],
 onlinePwPrompt:['呢間係私人房，請輸入房間密碼：','這是私人房，請輸入房間密碼：','This is a private room. Enter the room password:','プライベートルームです。パスワードを入力してください：','비공개 방입니다. 방 비밀번호를 입력하세요:','这是私人房，请输入房间密码：','Es una sala privada. Introduce la contraseña:','É uma sala privada. Introduza a senha:','Salon privé. Saisissez le mot de passe :','Privater Raum. Bitte Passwort eingeben:','ห้องส่วนตัว กรุณาใส่รหัสห้อง:','Phòng riêng. Nhập mật khẩu phòng:','Ruang privat. Masukkan kata sandi ruang:'],
 deleteAsk:['確定要刪除好友「{name}」？刪除後要重新發送邀請先可以加返。','確定要刪除好友「{name}」？刪除後要重新發送邀請才能加回。','Remove friend “{name}”? You will need a new invitation to add them again.','友達「{name}」を削除しますか？再度追加するには招待が必要です。','친구 “{name}”을(를) 삭제할까요? 다시 추가하려면 새 초대가 필요합니다.','确定要删除好友“{name}”？删除后要重新发送邀请才能加回。','¿Eliminar a “{name}”? Necesitarás una nueva invitación para añadirle.','Remover “{name}”? Será preciso um novo convite para adicionar de novo.','Supprimer « {name} » ? Une nouvelle invitation sera nécessaire.','Freund „{name}“ entfernen? Zum erneuten Hinzufügen ist eine Einladung nötig.','ลบเพื่อน “{name}” หรือไม่? ต้องเชิญใหม่จึงจะเพิ่มกลับได้','Xóa bạn “{name}”? Cần lời mời mới để thêm lại.','Hapus teman “{name}”? Perlu undangan baru untuk menambah lagi.']
};
function flowText(key,vars){
  const row=FLOW_ROWS[key]; if(!row)return '';
  let s=row[Math.max(0,FLOW_LANGS.indexOf(window.I18N?.lang||'zh-HK'))]||row[0]||'';
  if(vars)for(const k of Object.keys(vars)){
    const v=vars[k];
    s=s.split('{'+k+'}').join(v==null||(typeof v==='number'&&!Number.isFinite(v))?'':String(v));
  }
  return s.replace(/\{[A-Za-z0-9_]+\}/g,'');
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

let setup=false, lastMsg='', flowLang='', layoutKey='', roomTab='create', friendRoomsSig='', prefsAccountKey='__boot';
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
  const difficulty=document.createElement('section');difficulty.id='aiDifficultyPanel';difficulty.className='setup-panel setup-difficulty-panel';
  difficulty.innerHTML='<div class="setup-phead"><h3 data-flow="aiDifficulty">電腦難度</h3><p data-flow="aiDiffHint">難會預測你下一步，並按你打法調整</p></div>'
    +'<div class="opt-row">'
    +[['easy','aiEasy','aiEasyHint'],['medium','aiMedium','aiMediumHint'],['hard','aiHard','aiHardHint']].map(([v,a,b])=>
      `<button type="button" class="opt-card${v==='hard'?' red':''}" data-act="difficulty:${v}" aria-pressed="false"><b class="opt-name" data-flow="${a}"></b><small data-flow="${b}"></small></button>`).join('')
    +'</div>';
  [head,$('roomTabs'),board,special,difficulty,$('dealPanel'),$('joinRow'),$('joinPanel'),$('roomMainBtn'),$('friendPanel')]
    .forEach(el=>{if(el)fs.appendChild(el);});
})();

// v105: a formally logged-in player's last setup (board size, special
// mode, deal order) is stored on the account and becomes the default
// next time. Only a manual change updates it; guests keep defaults.
// The private-room password is deliberately never remembered.
const SETUP_DEFAULTS={size:'medium',special:'random',dealOrder:'random',aiDifficulty:'medium'};
const SETUP_VALUES={size:['short','medium','long'],special:['random','all','none'],dealOrder:['same','random'],aiDifficulty:['easy','medium','hard']};
function validSetupPrefs(v){
  if(!v)return null;
  const out={...SETUP_DEFAULTS,...v}; // older saved prefs gain medium difficulty
  return Object.keys(SETUP_VALUES).every(k=>SETUP_VALUES[k].includes(out[k]))?out:null;
}
function applySetupPrefs(v){
  const prefs=validSetupPrefs(v)||SETUP_DEFAULTS;
  $('size').value=prefs.size; $('special').value=prefs.special; $('dealOrder').value=prefs.dealOrder; if($('aiDifficulty'))$('aiDifficulty').value=prefs.aiDifficulty;
}
function syncSetupPrefs(){
  const u=(typeof currentUser!=='undefined'&&currentUser)||null;
  const formal=!!(u&&!u.guestOnly&&u.id);
  const key=formal?String(u.id):'';
  if(key===prefsAccountKey)return;
  prefsAccountKey=key;
  // Account changed (login/logout/switch): apply that account's saved
  // setup, or the defaults — never leak the previous player's choices.
  applySetupPrefs(formal?u.setupPrefs:null);
}
let prefsSaveTimer=null;
function saveSetupPrefs(){
  const u=(typeof currentUser!=='undefined'&&currentUser)||null;
  if(!u||u.guestOnly||!u.id)return;
  const prefs={size:$('size').value,special:$('special').value,dealOrder:$('dealOrder').value,aiDifficulty:$('aiDifficulty')?.value||'medium'};
  if(!validSetupPrefs(prefs))return;
  u.setupPrefs=prefs; // optimistic: re-entering setup keeps the choice
  clearTimeout(prefsSaveTimer);
  prefsSaveTimer=setTimeout(()=>{
    if(typeof api!=='function')return;
    api('/api/auth/setup-prefs',prefs).then(d=>{if(d&&d.user)currentUser=d.user;}).catch(()=>{});
  },250);
}

// v107: long translations (de/fr) wrap taller than their card; shrink
// card text until it fits the card box instead of clipping top/bottom.
let fitKey='';
function fitSetupText(){
  const fs=$('fSetup'); if(!fs||fs.hidden||!setup)return;
  const key=[innerWidth,innerHeight,window.I18N?.lang||'',currentMode(),roomTab].join('|');
  if(key===fitKey)return; fitKey=key;
  const els=q('#fSetup .opt-card b,#fSetup .opt-card small,#fSetup .deal-btn span,#fSetup .deal-btn small,.setup-title,#roomMainLabel .main-small');
  els.forEach(e=>{e.style.removeProperty('font-size');});
  const title=document.querySelector('#setupHead .setup-title');
  if(title){let size=parseFloat(getComputedStyle(title).fontSize)||26,g=0;
    const cv=document.createElement('canvas').getContext('2d');
    const tw=()=>{const cs=getComputedStyle(title);cv.font=`${cs.fontWeight} ${size}px ${cs.fontFamily}`;return cv.measureText(title.textContent.trim()).width*1.14+size*0.2;};
    while(tw()>title.clientWidth&&size>14&&g++<40){size-=0.5;title.style.fontSize=size+'px';}}
  // v120: shrink a whole option row together, never one card alone, so
  // sibling cards (e.g. 20/36/50) always keep identical type sizes.
  q('#fSetup .opt-row,#fSetup .deal-row').forEach(row=>{
    const cards=[...row.querySelectorAll('.opt-card,.deal-btn')].filter(c=>c.clientHeight);
    if(!cards.length)return;
    const over=card=>{const r=card.getBoundingClientRect();
      // v132: nowrap text can overflow its own shrunk flex box while the
      // box rect stays inside the card (de deal button) — check the
      // child's scroll size too, not just its rect.
      return card.scrollHeight>card.clientHeight+1||card.scrollWidth>card.clientWidth+1||
        [...card.children].some(k=>!k.classList.contains('rec-badge')&&(()=>{const kr=k.getBoundingClientRect();return k.scrollWidth>k.clientWidth+1||k.scrollHeight>k.clientHeight+1||kr.top<r.top+2||kr.bottom>r.bottom-3||kr.left<r.left-1||kr.right>r.right+1;})());};
    let g=0;
    while(cards.some(over)&&g++<40){
      let shrunk=false;
      cards.forEach(card=>card.querySelectorAll('b,small,span:not(.rec-badge)').forEach(e=>{
        const size=parseFloat(getComputedStyle(e).fontSize)||12;
        if(size>9){e.style.setProperty('font-size',(size-0.5)+'px','important');shrunk=true;}
      }));
      if(!shrunk)break;
    }
  });
  const go=$('roomMainBtn'),gl=$('roomMainLabel');
  if(go&&gl){let g=0;while(gl.scrollWidth>go.clientWidth-70&&g++<20){
    const sm=gl.querySelector('.main-small');if(!sm)break;
    const size=parseFloat(getComputedStyle(sm).fontSize)||14;
    if(size<=9.5)break;sm.style.fontSize=(size-0.5)+'px';}}
}
let _vvFrozen=null;
function syncViewport(){const ae=document.activeElement;const editing=ae&&(/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)||ae.isContentEditable);const vv=window.visualViewport;const vh=vv?vv.height:innerHeight;const top=vv?vv.offsetTop:0;/* Normal browsers fill visible height; no bottom-bar reserve (Norton overlay accepted). Do not subtract lvh-dvh difference: that double-counted Safari toolbar and shrank home with black bands. */if(editing&&_vvFrozen){}else{_vvFrozen={vh,top,covered:0};}const f=_vvFrozen;document.documentElement.style.setProperty('--vvh',f.vh+'px');document.documentElement.style.setProperty('--vvtop',f.top+'px');document.documentElement.style.setProperty('--vvb','0px');document.documentElement.classList.toggle('kb-open',!!editing);if(window.__hexLayout&&!syncViewport._busy){syncViewport._busy=1;try{window.__hexLayout();}catch(e){}syncViewport._busy=0;}}
addEventListener('resize',syncViewport);addEventListener('focusin',syncViewport);addEventListener('focusout',()=>setTimeout(syncViewport,80));addEventListener('orientationchange',()=>setTimeout(syncViewport,120));window.visualViewport?.addEventListener('resize',()=>{syncViewport();try{layout();}catch(e){}});window.visualViewport?.addEventListener('scroll',syncViewport);syncViewport();
function layout(){window.__hexLayout=layout;
  // 設計圖係 1449x2576 (9:16)，手機通常更高：唔好上下留黑邊。
  // 闊度最多裁 10% 兩邊，中段再輕微拉高填滿剩餘高度，熱區同圖一齊變形所以仍然對位。
  const w=Math.max(280,Math.min(innerWidth||480,document.documentElement.clientWidth||innerWidth||480,480)); const probe=document.createElement('div');probe.style.cssText='position:fixed;height:100svh;width:0;visibility:hidden';document.body.appendChild(probe);const _vvh=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vvh'))||innerHeight;const h=_vvh||innerHeight;probe.remove();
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
    fitKey='';requestAnimationFrame(fitSetupText);
    return;
  }
  return;
}
function mark(){
  const mode=currentMode();
  q('#fLobby [data-act^="mode:"]').forEach(b=>b.classList.toggle('on',b.dataset.act==='mode:'+mode));
  q('#fSetup [data-act^="size:"],#fSetup [data-act^="special:"],#fSetup [data-act^="deal:"],#fSetup [data-act^="difficulty:"]').forEach(b=>{
    const [k,v]=b.dataset.act.split(':'), on=$(k==='deal'?'dealOrder':k==='difficulty'?'aiDifficulty':k).value===v;
    b.classList.toggle('on',on);
    b.classList.toggle('dim',!on&&(v==='medium'||v==='random'));
    b.setAttribute('aria-pressed',String(on));
  });
  const u=(typeof currentUser!=='undefined'&&currentUser)||{};
  set('vLv',Number.isFinite(u.level)?u.level:1); set('vCoin',(Number.isFinite(u.tokens)?u.tokens:300).toLocaleString()); set('vEn',(Number.isFinite(u.energy)?u.energy:5)+'/5');
  set('vMax',flowText('max',{n:({short:3,medium:6,long:8})[$('size').value]??''}));
  $('roomEntries').hidden=true; // home GO opens dual-tab setup; no overlay entries covering GO
  const roomSetup=setup&&mode==='room'&&document.body.dataset.view==='home'&&!document.body.classList.contains('in-game')&&!document.body.classList.contains('in-tutorial');
  $('joinRow').hidden=!roomSetup||roomTab!=='create';
  const pwt=$('pwToggle'); if(pwt){
    const dlg=$('pwDialog'), committed=dlg&&dlg.open?(dlg.dataset.prev||''):($('createRoomPassword')?.value||'');
    pwt.querySelector('.pw-state').textContent=(committed?'🔒 '+flowText('pwSet'):flowText('pwNotSet'));}
  $('roomTabs').hidden=!roomSetup; $('joinPanel').hidden=!roomSetup||roomTab!=='join'; $('friendPanel').hidden=!roomSetup||roomTab!=='join';
  $('roomMainBtn').hidden=!(setup&&document.body.dataset.view==='home'&&!document.body.classList.contains('in-game')&&!document.body.classList.contains('in-tutorial'));
  $('dealPanel').style.display=(roomSetup&&roomTab==='join')?'none':'';
  q('#fSetup .setup-panel').forEach(el=>{el.hidden=!!(roomSetup&&roomTab==='join')||(el.id==='aiDifficultyPanel'&&mode!=='ai');});
  q('#roomTabs .room-tab').forEach(b=>{const on=b.dataset.act==='tab:'+roomTab;b.classList.toggle('on',on);b.setAttribute('aria-selected',String(on));});
  const ml=$('roomMainLabel'), mk=roomTab==='join'?'mainJoin':'mainCreate';
  const mtxt=flowText(mk);
  if(ml.dataset.flow!==mk||ml.dataset.txt!==mtxt){ml.dataset.flow=mk;ml.dataset.txt=mtxt;
    const seg=mtxt.split(/[／/]/).map(x=>x.trim()).filter(Boolean);
    ml.innerHTML='<b class="main-big"></b><small class="main-small"></small>';
    ml.querySelector('.main-big').textContent=seg[0]||mtxt;
    ml.querySelector('.main-small').textContent=seg.slice(1).join(' / ');}
  if(roomSetup&&roomTab==='join')renderFriendRooms();
  const onlineN=(typeof friendsData!=='undefined'&&friendsData.onlineCount)||0;
  q('#fLobby .st i').forEach(e=>{ const n=String(onlineN); if(e.textContent!==n) e.textContent=n; });
  // v130: no online friends -> pill (and its hot zone) fully hidden.
  q('#fLobby .online-slot').forEach(e=>{e.style.visibility=onlineN>0?'':'hidden';});
  q('#fLobby [data-act="friends"]').forEach(e=>{e.style.display=onlineN>0?'':'none';});
  q('[data-flow="full"]').forEach(e=>{e.style.visibility='hidden';}); // v139: full = blank, no text
  // v108: lobby art has five lit pips baked in; overlay live pips so the
  // lights always match the numeric battle count (4/5 = four lit).
  const energyLit=Math.max(0,Math.min(5,Math.round(Number.isFinite(u.energy)?u.energy:5)));
  // v137: countdown to next +1 (mm:ss) in the empty slot right of the
  // five pips; only while not full. Server nextEnergyAt is the source.
  const nextAt=(u.energy??5)<5?Number(u.nextEnergyAt||0):0;
  const remainSec=nextAt?Math.ceil((nextAt-Date.now())/1000):0;
  if(nextAt&&remainSec<=0&&!window.__energyRefreshing){
    window.__energyRefreshing=true;
    const done=()=>{window.__energyRefreshing=false;};
    if(typeof refreshWallet==='function')refreshWallet().then(done,done);else done();
  }
  const timerTxt=nextAt&&remainSec>0
    ?String(Math.floor(remainSec/60)).padStart(2,'0')+':'+String(remainSec%60).padStart(2,'0'):'';
  q('#fLobby .st').forEach(st=>{
    let pips=st.querySelector('.energy-pips');
    if(!pips){pips=document.createElement('span');pips.className='energy-pips';pips.setAttribute('aria-hidden','true');
      pips.innerHTML='<i></i>'.repeat(5);st.appendChild(pips);}
    [...pips.children].forEach((pip,i)=>pip.classList.toggle('on',i<energyLit));
    pips.dataset.lit=String(energyLit);
    let timer=st.querySelector('.energy-timer');
    if(!timer){timer=document.createElement('span');timer.className='energy-timer';st.appendChild(timer);}
    if(timer.textContent!==timerTxt)timer.textContent=timerTxt;
    timer.style.visibility=timerTxt?'':'hidden';
    timer.dataset.remain=String(Math.max(0,remainSec));
  });
  // v112: level frame is extracted from the original lobby art itself.
  // Silver/gold assets share the exact six segment silhouettes and facet
  // shading; gold is clipped to one original segment at a time and masked
  // along that segment's centreline, so fill follows the frame shape with
  // a boundary perpendicular to the border (no approximate polygon overlay).
  const xpPct=u.xpForNextLevel?Math.max(0,Math.min(1,(u.xpIntoLevel||0)/u.xpForNextLevel))
    :(u.level>=99?1:0);
  // [segment polygon, centreline, cumulative start incl. small gaps]
  const levelSegs=[
    ['155,275 200,250 200,230 155,256','M155 270 L205 235',0],
    ['208,244 257,216 257,165 239,178 239,209 208,228','M205 235 L248 208 L248 158',48.8],
    ['239,169 257,155 257,93 219,70 199,82 205,88 239,108','M248 176 L248 108 L196 80',119],
    ['155,45 197,72 188,84 155,62','M190 78 L155 44',220.2],
    ['155,275 110,250 110,230 155,256','M155 270 L105 235',0],
    ['102,244 53,216 53,165 71,178 71,209 102,228','M105 235 L62 208 L62 158',48.8],
    ['71,169 53,155 53,93 91,70 111,82 105,88 71,108','M62 176 L62 108 L114 80',119],
    ['155,45 113,72 122,84 155,62','M120 78 L155 44',220.2]];
  const levelHalfLen=252.6;
  q('#fLobby .st').forEach((st,bi)=>{
    let badge=st.querySelector('.level-progress');
    if(!badge||!badge.querySelector('.level-frame-gold')){
      if(badge)badge.remove();
      badge=document.createElement('span');badge.className='level-progress';badge.setAttribute('aria-hidden','true');
      badge.innerHTML='<svg viewBox="38 30 234 252"><defs>'+levelSegs.map(([pts,d,start],i)=>
        `<clipPath id="lvlClip${bi}-${i}"><polygon points="${pts}"></polygon></clipPath>`+
        `<mask id="lvlMask${bi}-${i}" maskUnits="userSpaceOnUse" x="38" y="30" width="234" height="252">`+
        `<path class="level-progress-mask-seg" data-start="${start}" d="${d}"></path></mask>`).join('')+'</defs>'+
        '<image class="level-frame-silver" href="/img/level-frame-silver.webp?v=20270103v203" x="38" y="30" width="234" height="252"></image>'+
        levelSegs.map((_,i)=>
        `<image class="level-frame-gold" href="/img/level-frame-gold.webp?v=20270103v203" x="38" y="30" width="234" height="252" clip-path="url(#lvlClip${bi}-${i})" mask="url(#lvlMask${bi}-${i})"></image>`).join('')+'</svg>';
      st.appendChild(badge);}
    const target=xpPct*levelHalfLen;
    badge.querySelectorAll('.level-progress-mask-seg').forEach(segEl=>{
      const len=segEl.getTotalLength(), start=parseFloat(segEl.dataset.start);
      const visible=Math.max(0,Math.min(len,target-start));
      segEl.setAttribute('stroke-dasharray',visible.toFixed(2)+' '+(len+1).toFixed(2));
      segEl.dataset.visible=visible.toFixed(2);segEl.dataset.len=len.toFixed(2);
    });
    badge.dataset.xpPct=String(Math.round(xpPct*100));
  });
}
function escHtml(x){return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function renderFriendRooms(){
  const list=((typeof friendsData!=='undefined'&&friendsData.friends)||[])
    .filter(f=>f.waitingRoom||f.spectateRoom);
  const sig=JSON.stringify(list.map(f=>[f.id,f.name,f.waitingRoom,f.waitingRoomPrivate,f.spectateRoom,f.spectateRoomPrivate,f.viewerIsPlayer]))+'|'+(window.I18N?.lang||'');
  if(sig===friendRoomsSig)return; friendRoomsSig=sig;
  $('friendRooms').innerHTML=list.length?list.map(f=>{
    const wait=!!f.waitingRoom, code=wait?f.waitingRoom:f.spectateRoom;
    const priv=wait?f.waitingRoomPrivate:f.spectateRoomPrivate;
    return `<div class="friend-room-row"><span class="friend-room-main"><span class="friend-room-name">${escHtml(f.name)}</span><span class="friend-room-sub">${flowText(wait?'friendWaitingRoom':'friendPlayingRoom')}${priv?' · '+flowText('privateTag'):''}</span></span><button type="button" class="friend-room-btn" data-act="friend-room" data-code="${escHtml(code)}" data-kind="${f.viewerIsPlayer?'rejoin':wait?'join':'spectate'}" data-private="${f.viewerIsPlayer?'':priv?'1':''}">${f.viewerIsPlayer||wait?flowText(f.viewerIsPlayer?'rejoinRoom':'enterRoom'):'<img class="btn-eye-icon" src="/img/icon-spectate.png" alt="" aria-hidden="true"><span>'+escHtml(flowText('watchRoom'))+'</span>'}</button></div>`;
  }).join(''):`<p class="room-hint">${flowText('friendRoomsEmpty')}</p>`;
}
function toast(m){ $('fToast').textContent=m; $('fToast').hidden=false; setTimeout(()=>$('fToast').hidden=true,3500); }
function sync(){
  const lobby=!document.body.classList.contains('in-game')&&!$('view-home').classList.contains('hidden')&&!$('lobby').classList.contains('hidden');
  if(!lobby) setup=false;
  $('fLobby').hidden=!lobby||setup; $('fSetup').hidden=!setup; document.body.classList.toggle('setup-open',!!setup);
  const m=$('lobbyMsg')?.textContent.trim()||'';
  if(m&&m!==lastMsg&&lobby) toast(m);
  lastMsg=m; syncSetupPrefs(); mark();
  // Setup height depends on mode (room adds the join section), so
  // relayout whenever setup/mode/viewport changes — not only on resize.
  const key=setup+'|'+currentMode()+'|'+roomTab+'|'+innerWidth+'x'+innerHeight;
  if(key!==layoutKey){layoutKey=key;try{layout();}catch(e){}}
}
// Tutorial done buttons land here: select the mode and open its setup page
// (not just the home tab), so Start creates the AI game / room.
window.hexGoSetup=m=>{document.querySelector(`.mode-tabs [data-mode="${m}"]`)?.click();roomTab='create';setup=true;sync();};
// v104 room invite link: ?room=CODE goes straight into the room.
// Splash is removed, join tab is shown behind the attempt, and the
// existing join button runs once — success lands in game, failure
// (private/full/gone) stays on join tab with the error + password focus.
window.hexGoJoin=code=>{document.querySelector('.mode-tabs [data-mode="room"]')?.click();roomTab='join';setup=true;$('fCode').value=code;$('joinCode').value=code;$('splash')?.remove();sync();};
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]'); if(!b) return;
  const [a,v]=b.dataset.act.split(':');
  const nav=n=>document.querySelector(`#bottomNav [data-view="${n}"]`).click();
  if(a==='splash') b.remove();
  else if(a==='mode') document.querySelector(`.mode-tabs [data-mode="${v}"]`).click();
  else if(a==='size'||a==='special'){$(a).value=v;saveSetupPrefs();}
  else if(a==='deal'){$('dealOrder').value=v;saveSetupPrefs();}
  else if(a==='difficulty'){$('aiDifficulty').value=v;saveSetupPrefs();}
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
  else if(a==='friends'){ openOnlineDialog(); return; }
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
  if(priv&&!pw&&b.dataset.kind!=='spectate'){$('joinMsg').textContent=flowText('joinHint');$('joinRoomPassword').focus();return;}
  b.disabled=true;
  try{
    if(b.dataset.kind==='rejoin'){
      const d=await api(`/api/rooms/${code}/join`,{deviceId:localStorage.getItem('hexDeviceId')||''});
      setup=false;enterGame(d);
    }else if(b.dataset.kind==='join'){
      await api(`/api/rooms/${code}/join-request`,{roomPassword:pw});
      $('joinMsg').textContent=flowText('joinPending');
      if(typeof loadFriends==='function')loadFriends(true);
    }else{
      const d=await window.hexSpectateWithPassword(code,pw,priv);
      if(!d)return;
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
const onlineJoinPending=new Set();
function renderOnlineList(){
  const list=((typeof friendsData!=='undefined'&&friendsData.friends)||[]).filter(f=>f.online);
  $('onlineList').innerHTML=list.length?list.map(f=>{
    const wait=!!f.waitingRoom, watch=!wait&&!!f.spectateRoom;
    const code=wait?f.waitingRoom:watch?f.spectateRoom:'';
    const priv=wait?f.waitingRoomPrivate:watch?f.spectateRoomPrivate:false;
    const pending=wait&&(onlineJoinPending.has(code)||(typeof friendsData!=='undefined'&&friendsData.joinStatus&&friendsData.joinStatus.status==='pending'&&friendsData.joinStatus.code===code));
    // Status decides the action: open room -> request to join, match in
    // progress -> spectate, merely online -> no button at all.
    const btn=(wait||watch)?`<button type="button" class="online-act${watch&&!f.viewerIsPlayer?' watch':''}" data-online-act="${f.viewerIsPlayer?'rejoin':pending?'join-cancel':wait?'join':'spectate'}" data-code="${escHtml(code)}" data-private="${f.viewerIsPlayer||pending?'':priv?'1':''}">${f.viewerIsPlayer||pending||wait?flowText(f.viewerIsPlayer?'rejoinRoom':pending?'joinCancel':'onlineJoin'):'<img class="btn-eye-icon" src="/img/icon-spectate.png" alt="" aria-hidden="true"><span>'+escHtml(flowText('watchRoom'))+'</span>'}</button>`:'';
    return `<div class="online-row"><span class="online-dot on" aria-hidden="true"></span><span class="online-main"><span class="online-name">${escHtml(f.name)}</span><span class="online-sub">Lv ${Number.isFinite(f.level)?f.level:1} · ${flowText(wait?'onlineWaiting':watch?'onlinePlaying':'onlineNow')}${priv?' · '+flowText('privateTag'):''}</span></span>${btn}</div>`;
  }).join('')
    :`<p class="online-empty">${flowText('onlineEmpty')}</p>`;
  $('onlineTitle').textContent=flowText('online')+'：'+list.length;
}
async function onlineListAction(b){
  const code=b.dataset.code, priv=!!b.dataset.private;
  const pw=(priv&&b.dataset.onlineAct==='join')
    ?await window.hexPrompt(flowText('onlinePwPrompt')):null;
  if(priv&&b.dataset.onlineAct==='join'&&pw===null)return;
  b.disabled=true; $('onlineMsg').textContent='';
  try{
    if(b.dataset.onlineAct==='rejoin'){
      const d=await api(`/api/rooms/${code}/join`,{deviceId:localStorage.getItem('hexDeviceId')||''});
      $('onlineDialog').close(); setup=false; enterGame(d);
    }else if(b.dataset.onlineAct==='join-cancel'){
      await api(`/api/rooms/${code}/join-request-cancel`,{});
      onlineJoinPending.delete(code);
      $('onlineMsg').textContent=flowText('joinCancelled');
      if(typeof loadFriends==='function')await loadFriends(true);
      renderOnlineList();
    }else if(b.dataset.onlineAct==='join'){
      await api(`/api/rooms/${code}/join-request`,{roomPassword:pw||''});
      onlineJoinPending.add(code);
      $('onlineMsg').textContent=flowText('joinPending');
      renderOnlineList();
      if(typeof loadFriends==='function')loadFriends(true);
    }else{
      const d=await window.hexSpectateWithPassword(code,'',priv);
      if(!d){b.disabled=false;return;}
      $('onlineDialog').close(); setup=false; enterGame(d);
    }
  }catch(e){
    if(e.message==='room_started'&&e.data&&e.data.canSpectate&&window.hexConfirm){
      b.disabled=false;
      if(await window.hexConfirm(flowText('startedSpectate'))){
        try{const d=await window.hexSpectateWithPassword(code,pw||'',priv);
          if(d){$('onlineDialog').close();setup=false;enterGame(d);}return;}
        catch(e2){$('onlineMsg').textContent=(typeof friendlyError==='function')?friendlyError(e2.message):e2.message;}
      }
      if(typeof loadFriends==='function')loadFriends(true).then(()=>renderOnlineList());
      return;
    }
    $('onlineMsg').textContent=(typeof friendlyError==='function')?friendlyError(e.message):e.message;
    b.disabled=false;
  }
}
function openOnlineDialog(){
  const d=$('onlineDialog'); if(!d||d.open)return;
  renderOnlineList(); d.showModal();
  if(typeof loadFriends==='function')Promise.resolve(loadFriends(true)).then(()=>{if(d.open)renderOnlineList();}).catch(()=>{});
}
(function(){const d=$('onlineDialog');if(!d)return;
  $('onlineClose').onclick=()=>d.close();
  $('onlineList').addEventListener('click',e=>{const b=e.target.closest('[data-online-act]');if(b&&!b.disabled)onlineListAction(b);});
  d.addEventListener('click',e=>{if(e.target===d)d.close();});
})();
window.confirmFriendRemove=id=>new Promise(done=>{
  const d=$('fDel'), f=((typeof friendsData!=='undefined'&&friendsData.friends)||[]).find(x=>String(x.id)===id);
  d.querySelector('p').textContent=flowText('deleteAsk',{name:f?f.name:''});
  const end=ok=>{ d.close(); done(ok); };
  d.querySelectorAll('button').forEach(b=>b.onclick=()=>end(b.value==='yes'));
  d.oncancel=()=>done(false);
  d.showModal();
});
['size','special','dealOrder','aiDifficulty'].forEach(id=>$(id)?.addEventListener('change',saveSetupPrefs));
addEventListener('hex-view-change',()=>{try{sync();}catch(e){}}); // immediate, not 250ms poll (page flash)
addEventListener('resize',()=>{try{layout();}catch(e){}}); addEventListener('hex-lang-change',()=>{try{applyFlowLang();}catch(e){}});
try{applyFlowLang();}catch(e){try{localStorage.removeItem('hexLang');window.I18N&&window.I18N.setLanguage('zh-HK');applyFlowLang();}catch(_){}}
try{layout();sync();}catch(e){}
// Reveal the app only now that the lobby art is laid out behind splash.
// An early splash tap is remembered, never exposing the legacy DOM.
document.body.classList.remove('booting');
const bootSplash=$('splash'); if(bootSplash&&bootSplash.dataset.tapped)bootSplash.remove();
window.flowText=flowText;
window.__hexFlowReady=true;
(function(){const code=(new URLSearchParams(location.search).get('room')||'').trim().toUpperCase();if(!code)return;window.hexGoJoin(code);if(/^[A-Z0-9]{6}$/.test(code)){if(window.hexInviteJoin)window.hexInviteJoin(code);}else $('joinMsg').textContent=flowText('joinHint');})();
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
