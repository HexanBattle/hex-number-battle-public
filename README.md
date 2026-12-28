# 六角數字對戰《Hexa Clash：紅藍之境》— 公開部署版

呢個係房號版嘅獨立公開版本，唔使 Muse 帳戶，任何人開條 link 都可以
開房、入房號同朋友網上對打，亦可以對電腦或者同機雙人。
收費空間已經預留，但**而家未有真收費**，唔會收任何人錢。

公開版：https://hex-number-battle.onrender.com
GitHub：https://github.com/HexanBattle/hex-number-battle-public

## 而家有咩玩

- 房號對戰：開房拎 6 位房號，朋友入房號加入，雙方畫面每 1.5 秒同步
- 對電腦、同機雙人
- 規則：大過相鄰對手先翻轉，**同分唔翻**；開局 4 張手牌，出牌後抽 1 張；
  雙方抽牌次序完全一樣（公平模式）；對方手牌唔會俾你睇到（伺服器遮住）
- 版圖：短局 20 格／中局 36 格／長局 50 格，成幅地圖自動縮放顯示，唔會切邊
- 11 張功能牌（鎖、炸彈、反轉、封格、強化、削弱、萬能、連擊、
  奪取、複製、修復），牌面用 icon 顯示，按等級逐步解鎖；房號局牌池按雙方較高等級決定（最高 Lv10），雙方牌組相同
- 香港霓虹設計：白色字芯薄光暈、迷幻紫藍粉底色、闊邊六角棋
- 故事《Hexa Clash：紅藍之境》（Rex 赤克斯／Blu 布魯，數域大陸 Numeria）喺主頁「讀故事」同玩法頁入面，連準確遊戲示範圖（不規則棋盤、紅藍空格混合、數字唔重複（短局 1–10、中局 1–18、長局 1–25）、特別牌 icon）
- 對戰次數上限 5、12 分鐘回 1 點、開局用 1 點；代幣新手 300、贏一局 +100；
  公開手牌要對方同意，同意後提出嗰方扣 200 代幣

## 登入同永久紀錄（Google／Apple／電郵／訪客）

玩家可以四種方式入嚟，紀錄（等級、經驗、勝負、每局歷史、代幣、對戰次數）
存喺伺服器資料庫，換機登入都搵得返，用嚟升 level（500 XP 一級，最高 Lv 10；
贏 +100 XP、和 +50、輸 +30）。

- **訪客試玩**：唔使登入即玩，紀錄跟住訪客帳戶。未有任何正式登入
  設定好之前，主頁只推訪客試玩，唔會顯示開新帳戶掣扮已經開通。
- **開新帳戶登入**：只顯示已經設定好嘅登入方式；未設定嘅
  Google／Apple／電郵唔會喺玩家介面出現或者提及，後台程式保留，
  設定好環境變數重新部署後先自動出現。
- **綁定／升級**：訪客之後隨時可以綁定 Google、Apple 或者電郵，
  等級同紀錄原封不動保留。
- **綁定獎勵**：第一次綁定正式帳戶（訪客綁定，或者開新帳戶第一次登入）
  送 100 代幣，只送一次。伺服器用 `bindingRewardClaimed` 旗標記錄，
  登出再登入、綁第二／第三種方式、合併已領取帳戶、後台改參數都唔會重送；
  合併時如果兩邊都未領取，會喺合併嗰陣送一次。獎勵會寫入代幣流水同後台紀錄
  （原因「綁定帳戶獎勵」），玩家畫面會顯示「綁定成功，送你 100 代幣」，
  領取後檔案頁顯示已領取。
- **先電郵、後綁其他**：用電郵登入咗嘅帳戶，之後可以再綁 Google 同 Apple；
  反過嚟 Google／Apple 帳戶亦可以後加電郵。大廳會顯示邊啲已綁定、
  邊啲未綁定，未綁定嗰啲有綁定掣。
- **衝突處理**：如果想綁嘅 Google／Apple／電郵已經屬於另一個帳戶，
  系統**唔會靜靜雞合併**，會彈出確認：撳「確認合併」先會將而家帳戶嘅
  經驗、勝負、歷史、代幣併入嗰個帳戶；撳「唔合併」就兩個帳戶分開保留，
  可以登出而家帳戶，再用嗰個方式登入返另一個帳戶。
  同一帳戶已經綁咗一個 Google，就唔可以再換另一個 Google（要先聯絡管理員處理）。

未設定嘅登入方式唔會喺玩家介面顯示；冇任何一種設定好時，只顯示訪客試玩同「正式登入即將推出 · 綁定送 100 代幣」。

### 未設定之前，咩用到、咩用唔到

- 未填 Google／Apple／電郵（Brevo／SMTP）任何 key：訪客試玩照玩；
  玩家介面唔顯示未設定嘅登入方式，亦唔顯示開新帳戶掣。
- 未設定 `DATABASE_URL`：紀錄存喺伺服器本地檔案，喺自己電腦試玩可以保留；
  但 **Render 嘅檔案系統係暫時性**，重啟／重新部署就會唔見，
  所以公開版一定要設定 Postgres（見下面），先至係真永久紀錄。
- 設定好邊樣，嗰樣即刻用到，唔使改程式，填完環境變數重新部署就得。

## 設定登入（要你自己開帳戶攞 key，我唔可以代開）

所有 key 都係填入 Render 後台：入你個 Web Service → **Environment** →
逐個加下面嘅環境變數。**唔好將真 key 放上 GitHub。**
完整名單喺 `.env.example`。

### 0. 基本（一定要）

- `APP_BASE_URL` = `https://hex-number-battle.onrender.com`
- `SESSION_SECRET` = 一串長隨機字（用嚟簽登入 cookie）。
  `render.yaml` 已經設定自動產生；手動部署就要自己填。
- `DATABASE_URL` = Postgres 連線字串（見下面「永久紀錄」）。

### 1. Google 登入（免費）

1. 去 https://console.cloud.google.com 開新專案（例如 hex-number-battle）。
2. **APIs & Services → OAuth consent screen**：揀 External，填 App 名、
   支援電郵，儲存。
3. **APIs & Services → Credentials → Create Credentials → OAuth client ID**：
   Application type 揀 **Web application**。
4. **Authorized JavaScript origins** 加：`https://hex-number-battle.onrender.com`
5. **Authorized redirect URIs** 加（要一字不差）：
   `https://hex-number-battle.onrender.com/auth/google/callback`
6. 建立後會俾你 Client ID 同 Client Secret，填入 Render 環境變數
   `GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`，重新部署。

費用：Google OAuth 本身免費（以 Google 最新條款為準）。

### 2. Apple 登入（要 Apple Developer 會員）

1. 要先有 Apple Developer Program 會員（年費，金額以 Apple 網站為準，
   記得自己 check；冇會員就做唔到 Apple 登入，Google／電郵照用）。
2. 去 https://developer.apple.com → Certificates, Identifiers & Profiles：
   - **Identifiers → App IDs**：開一個 App ID，勾選 Sign In with Apple。
   - **Identifiers → Services IDs**：開一個 Services ID
     （例如 `com.你個名.hexbattle.web`），呢個就係 `APPLE_CLIENT_ID`。
     勾選 Sign In with Apple → Configure：
     Primary App ID 揀上面嗰個；Domains 填 `hex-number-battle.onrender.com`；
     Return URLs 填（要一字不差）：
     `https://hex-number-battle.onrender.com/auth/apple/callback`
   - 如果 Apple 要你做 domain verification，會俾你一個
     `apple-developer-domain-association.txt` 檔案內容：
     將內容填入 Render 環境變數 `APPLE_DOMAIN_ASSOCIATION`，
     重新部署後伺服器會自動喺
     `https://hex-number-battle.onrender.com/.well-known/apple-developer-domain-association.txt`
     提供嗰個檔案，返去 Apple 後台撳 Verify。
   - **Keys**：開一條新 key，勾選 Sign In with Apple，下載 `.p8` 檔案
     （只可以下載一次，保管好）。Key ID 就係 `APPLE_KEY_ID`；
     `.p8` 檔案內容填入 `APPLE_PRIVATE_KEY`
     （換行用 `\n` 表示，一行過貼入 Render）。
   - Team ID 喺 Apple Developer 後台右上角／Membership 頁面搵到，
     填入 `APPLE_TEAM_ID`。
3. 四個變數填齊（`APPLE_CLIENT_ID`、`APPLE_TEAM_ID`、`APPLE_KEY_ID`、
   `APPLE_PRIVATE_KEY`），重新部署。

### 3. 電郵登入（magic link，Brevo HTTPS API 優先）

玩家填電郵，系統寄一條 30 分鐘有效、只可以用一次嘅登入／綁定連結去嗰個郵箱，
撳連結就登入，唔使密碼。

**重要：Render 免費 Web Service 會封鎖對外 SMTP 連接埠（25／465／587）**，
所以喺 Render 免費 plan 用 Gmail SMTP 寄信會失敗（畫面出 `server_error`）。
解決方法係用寄信服務嘅 **HTTPS API** 寄信，唔經 SMTP 連接埠。
程式已經支援 Brevo（免費 plan 有每日額度，超出要收費，價錢自己 check），
唔使買域名都可以做「單一寄件人驗證」：

1. 去 https://www.brevo.com 免費註冊（可以用 GitHub／Google 登入）。
2. 入 Brevo 後台 **Settings → Senders, Domains & Dedicated IPs → Senders**，
   撳 **Add a sender**，寄件人名稱填 `Hexa Clash`，
   寄件電郵填 `happygingerland@gmail.com`，儲存。
3. Brevo 會寄一封驗證電郵去 `happygingerland@gmail.com`，
   開嗰封電郵撳驗證連結，寄件人狀態變成已驗證先寄到信。
   （如果之後買咗自己域名，可以改做域名驗證，寄件人會再專業啲。）
4. 入 **Settings → SMTP & API → API Keys**，撳 **Generate a new API key**，
   名稱填 `Hexa Clash`，複製條 key（只顯示一次，唔好貼上 GitHub／唔好傳俾任何人）。
5. 去 Render 後台 Web Service → **Environment**，加兩個環境變數：
   - `BREVO_API_KEY` = 上面複製嗰條 Brevo API key
   - `EMAIL_FROM` = `Hexa Clash <happygingerland@gmail.com>`
     （要同 Brevo 已驗證寄件人一模一樣）
6. 撳 **Save, rebuild, and deploy**。部署完去遊戲檔案頁填電郵試寄，
   收到「登入連結」電郵、撳連結綁定成功就完成。
   之後 Gmail 嗰啲 `SMTP_*` 環境變數可以留低唔用，或者刪走都得；
   程式有 `BREVO_API_KEY` 就會優先用 Brevo HTTPS 寄信。

寄唔到嗰陣，遊戲畫面會顯示友善提示（唔再係 `server_error`），
Render Logs 會記低 Brevo 回覆狀態碼（唔會記 API key 或者登入連結），
方便查係 key 錯、寄件人未驗證定超出免費額度。

**SMTP 後備（付費 plan／自己電腦先用到）：**
如果之後升級 Render 付費 plan，或者喺自己電腦行，
程式仍然支援 SMTP：填 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USER`、
`SMTP_PASS`、`SMTP_FROM` 就得（例如 Gmail App Password）。
冇 `BREVO_API_KEY` 嗰陣先會用 SMTP。**正式環境（production）SMTP 要加 `EMAIL_ALLOW_SMTP=true` 先會當已設定**（付費 plan 先好開）；未開嗰陣玩家介面唔會顯示電郵登入選項，唔會俾玩家撳到寄唔出嘅掣。

### 4. 永久紀錄：Render Postgres

`render.yaml` 已經寫好一個免費 Postgres（`hex-number-battle-db`）同自動將
`DATABASE_URL` 駁去 Web Service。用 Blueprint 部署／同步就會自動建立。

如果想手動：Render 後台 **New → Postgres** 開一個，
喺資料庫頁面複製 **Internal Database URL**，
填入 Web Service 環境變數 `DATABASE_URL`，重新部署。

注意：Render 免費 Postgres 嘅條款（例如保留期／到期）會變，
正式長期用之前自己去 Render 網站 check 最新價錢同條款；
想穩陣就升級付費 plan，或者用外部 Postgres（例如 Neon／Supabase，
將佢哋俾嘅連線字串填入 `DATABASE_URL` 就得，
如果對方要求 SSL，加 `DATABASE_SSL=true`）。

## 喺自己電腦試玩（唔使部署）

需要先裝 Node.js（https://nodejs.org，下載 LTS 版安裝就得）。
喺呢個資料夾開 Terminal／命令提示字元，輸入：

```bash
npm install
node server.js
```

然後用瀏覽器開 http://localhost:3000 就玩得。撳 Ctrl+C 停止。
本地紀錄存喺 `data.json`（唔會上 GitHub），重啟都保留。
未設定電郵服務（Brevo／SMTP）嗰陣，電郵登入連結會直接喺畫面俾你（開發模式，
正式環境唔會咁做）。想驗證功能正常，可以行 `node test.js`，
見到 `ALL TESTS PASSED` 就係正常。

## 公開部署（Render）

1. 將呢個資料夾內容放上 GitHub repo 根目錄（唔好多一層資料夾）。
2. 去 https://render.com 用 GitHub 帳戶註冊／登入（免費）。
3. 撳 **New → Blueprint**，揀個 repo。Render 會自動讀 `render.yaml`，
   建立 Web Service 同 Postgres，唔使你填指令。
4. 喺 Web Service → **Environment** 填返上面嘅登入 key（想開邊種填邊種）。
5. 之後更新遊戲：將新檔案再上傳去 GitHub，Render 會自動重新部署。

### 費用要留意（部署前自己再 check 最新價錢）

- Render 免費 plan：唔使錢，但冇人用嗰陣伺服器會瞓覺，
  下一個人開 link 要等大約半分鐘至一分鐘先醒。
- Render 免費 Postgres：條款同保留期自己 check，長期用建議付費。
- Apple Developer 會員年費（做 Apple 登入先要）。
- Brevo／SMTP 寄信服務超出免費額度要收費。Render 免費 plan 封鎖 SMTP 連接埠，電郵登入要用 Brevo HTTPS API（見上面第 3 點）。
- 域名唔係必須，想買先買。如果之後換域名，要改 `APP_BASE_URL`，
  同埋去 Google／Apple 後台改返 redirect URI／return URL。

### 其他部署選擇

- **Fly.io**：`fly.toml` 同 `Dockerfile` 已準備好，要開 Fly 帳戶、
  裝 flyctl、行 `fly launch` 同 `fly deploy`，同樣要自己設定
  `DATABASE_URL` 同登入 key。通常要綁信用卡，費用按用量計。
- **Vercel**：適合放靜態網頁，但房間對戰需要長駐伺服器，唔建議做後端。

## 收費空間（預留咗，未開通）

- 伺服器記帳：對戰次數、代幣、經驗、等級、對局歷史都喺伺服器資料庫，
  正式登入帳戶跟得實，之後收費先有得跟。
- 代幣包同月費 Pass 嘅資料結構（`TOKEN_PACKS`）
- 收費 API 位：`/api/billing/*` 而家會回覆「未開通」
- 環境變數範本：`.env.example`（Stripe key 嗰啲位）

真係要收費嗰陣，順序係：先確認 Postgres 永久紀錄行緊 →
你自己開 Stripe 帳戶 → key 填入 Render 環境變數 →
接 Stripe Checkout 同 webhook，付款成功先入代幣 →
加條款、私隱政策、退款政策頁面，先至公開收費。

## 檔案一覽

- `server.js` — 伺服器＋遊戲引擎＋登入（Google／Apple／電郵／訪客綁定）
  ＋永久 store（Postgres／本地 JSON）
- `public/` — 遊戲畫面（index.html／style.css／app.js），大廳有登入面板、
  已綁定顯示、等級進度同最近對局
- `render.yaml` — Render 部署設定（Web Service＋Postgres＋環境變數位）
- `fly.toml`、`Dockerfile` — Fly.io 部署設定
- `.env.example` — 所有環境變數範本（唔好填真 key 上 GitHub）
- `test.js` — 自動測試（`node test.js`）

## 已知限制

- 房間本身存喺記憶體，伺服器重啟嗰陣進行中嘅房間會唔見
  （帳戶同紀錄有資料庫，唔受影響）。
- 冇設定 `DATABASE_URL` 嗰陣紀錄只存本地檔案，Render 上面會因重啟消失。
- 同一帳戶唔可以換綁另一個同類登入方式（例如換另一個 Google）。
- 電腦 AI 係貪心演算法，未有分難度學習。
- 互動教學係簡化版教練提示，未有完整逐步引導同新牌練習局。

## 員工後台（/admin）＋優惠系統

後台係正式員工帳戶系統，唔係共用密碼：

- 角色：`owner`（主管理員）＞ `admin` ＞ `customer_service`（客戶服務）。
- 客戶服務可以：搜尋／睇玩家資料同對局、派代幣／對戰次數、派現有優惠、
  手動改玩家參數（等級、XP、代幣、對戰次數、勝負和、顯示名，必須填原因）。
- 客戶服務唔可以：管理員工、開／改新優惠、睇完整更改紀錄、刪帳戶。
- owner／admin 可以：新增／停用員工、改角色、重設員工密碼、
  開／改／停用優惠、睇完整審計紀錄。只有 owner 可以管理 owner 帳戶。
- 所有後台更改（改玩家、派獎、派優惠、員工管理）都會留審計紀錄：
  邊個員工、幾時、改邊位玩家／員工、舊值→新值、原因。

### 第一次啟用（bootstrap owner）

1. 喺 Render → 你個 Web Service → Environment，加：
   - `ADMIN_USERNAME`：你想用嘅 owner 用戶名（例如 `owner`）
   - `ADMIN_PASSWORD`：一個強而獨特嘅密碼（唔好同其他網站共用，
     唔好寫入 GitHub，唔好俾任何人）
2. 重新部署後，開 `https://hex-number-battle.onrender.com/admin`，
   用上面用戶名＋密碼登入。系統只會喺「未有任何員工帳戶」嗰陣
   用呢兩個環境變數建立第一個 owner；之後改環境變數唔會改到密碼。
3. 登入後去「我的帳戶」改一個新密碼。改完可以將 Render 入面嘅
   `ADMIN_PASSWORD` 刪走，員工帳戶照常運作。
4. 去「員工帳戶」新增客戶服務帳戶：填用戶名、臨時密碼（至少 10 字）、
   角色揀「客戶服務」。將臨時密碼安全咁俾同事，佢第一次登入要改密碼。
5. 可選：`ADMIN_EMAILS` 填你已驗證登入嘅電郵，白名單電郵可以
   唔用員工密碼入後台做 owner。

安全提示：員工密碼用 scrypt 加鹽雜湊儲存，登入有次數限制，
後台 session 同玩家 session 分開；停用員工會即時踢走佢嘅後台登入。
唔好將 owner 帳戶借俾人用——每位同事開自己嘅帳戶，紀錄先分得清。

### 優惠／推廣

- owner／admin 喺後台「優惠／推廣」開優惠：送代幣、送對戰次數、
  折扣券（百分比／固定金額，喺商店結帳嗰陣核銷）、
  免費公開手牌次數、解鎖特別牌。
- 可設定開始／結束時間、對象（全部玩家／新玩家／指定玩家）、
  最多領取人數、優惠碼。
- 客戶服務可以將現有優惠派俾指定玩家（玩家資料頁「派現有優惠」），
  亦可以快速派代幣／對戰次數（必須填原因）。
- 玩家喺遊戲大廳「我的優惠」見到同領取，每人每個優惠只可以領一次；
  伺服器會驗證到期、名額、對象同優惠碼，領取會入帳同留紀錄。
- 折扣券領取後會存喺玩家帳戶（券碼、折扣、到期、未用／已用），
  玩家喺商店結帳填券碼，付款成功先標記已用。


## Stripe 收錢商店（測試模式就緒，未開通唔會收錢）

商店保留 Stripe Checkout 後台結構，但**目前唔正式開通任何收錢平台、唔填 keys、唔會收任何錢**：
玩家版面會顯示「商店即將推出」，購買掣唔會去到付款頁。
填咗測試 keys（`sk_test_`）之後會顯示「測試模式 · 唔會真扣款」。

賣緊咩（後台「商店產品」可以改價錢／數量／上架下架，
價錢用最小單位：HK$18 = 1800、NT$75 = 7500）：

- 代幣包 · 小：500 代幣，HK$18 / NT$75
- 代幣包 · 大：1,500 代幣，HK$45 / NT$190
- 對戰次數補滿：HK$12 / NT$50
- 公開手牌包：5 次免費公開手牌，HK$15 / NT$65
- 月費 Pass（30 日）：1,000 代幣＋10 次免費公開手牌＋Pass 身份，
  HK$38 / NT$160。**一次性付款買 30 日，唔自動續費**
  （真訂閱自動續費要之後再接 Stripe Billing，唔好誤會已經有）。

購買流程：玩家必須先綁定正式帳戶（訪客唔買得，訪客進度會保留），
揀產品同貨幣（HKD／TWD）、填折扣券碼（如有），去 Stripe 安全付款頁；
**付款成功後 Stripe webhook 通知伺服器，伺服器先入帳**
（代幣／對戰次數／公開手牌／Pass），折扣券先標記已用。
Webhook 重送唔會重複入帳。訂單喺後台「訂單」分頁查到：
客戶服務可以睇，owner／admin 先可以退款（經 Stripe 原路退，
或者揀手動退款只改紀錄）同派補償，全部要填原因、留審計紀錄。

### 開通步驟（你要自己做，keys 唔好俾任何人、唔好入 GitHub）

1. 自己去 stripe.com 開帳戶（個人／公司資料、銀行戶口、稅務資料
   要你自己填，呢啲冇人可以代你開）。
2. 先用**測試模式**：Stripe Dashboard 右上角開 Test mode，
   Developers → API keys，抄低 Publishable key（`pk_test_...`）
   同 Secret key（`sk_test_...`）。
3. Developers → Webhooks → Add endpoint：
   - Endpoint URL：`https://hex-number-battle.onrender.com/api/stripe/webhook`
   - Events：`checkout.session.completed`、`checkout.session.expired`
   - 抄低嗰個 endpoint 嘅 Signing secret（`whsec_...`）。
4. 去 Render → Web Service → Environment，填：
   `STRIPE_PUBLISHABLE_KEY`、`STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET`
   （全部填測試模式嗰組），儲存等重新部署。
5. 用正式帳戶登入遊戲，商店應該顯示「測試模式」。
   用 Stripe 測試卡付款：卡號 `4242 4242 4242 4242`，
   到期日填任何未來日期，CVC 任何 3 位數，郵編任何。
   付款後返遊戲，代幣應該入帳；後台「訂單」應該見到已付款訂單。
   再試埋取消付款、折扣券、退款各一次。
6. 測試全部無問題，先考慮正式收錢（下面清單）。

### 正式收錢前清單（go-live）

- [ ] Stripe 帳戶完成身份／公司／銀行／稅務驗證，開通正式模式
- [ ] 喺正式模式重做一次 Webhook endpoint（正式模式嘅 `whsec_` 同
      測試模式唔同），將 Render 三條 keys 換成正式 keys（`pk_live_`／`sk_live_`）
- [ ] 審閱 `/terms`、`/privacy`、`/refund` 三頁草稿，填返營運者名稱、
      聯絡電郵、退款期限；唔肯定就搵律師睇，唔好直接照用草稿收錢
- [ ] 確認產品價錢、貨幣、稅務處理（Stripe Tax 要唔要開）
- [ ] 確認資料庫係付費／長保存方案，訂單同帳戶紀錄唔會因免費資料庫
      到期消失；定期備份
- [ ] 用真卡買一次最平產品，再退款一次，確認入帳同退款都正常
- [ ] 客服流程定好：邊個可以退款、幾耐回覆、未成年購買點處理

安全提示：Secret key 同 Webhook secret 只可以放 Render Environment，
唔好寫入 GitHub、唔好傳俾任何人（包括 Muse）。如果懷疑洩露，
即刻去 Stripe Dashboard 換 key。

## 語言選擇（13 種）

玩家介面支援廣東話（預設）、繁體中文（台灣）、English、日本語、한국어、
简体中文、Español、Português、Français、Deutsch、ไทย、Tiếng Việt、
Bahasa Indonesia。主頁頂部右上角有 🌐 地球掣、「檔案 → 設定」有語言列，撳開彈窗先揀語言（唔再喺頁首長期顯示下拉選單）；第一次入嚟
會按瀏覽器語言自動配對最接近嘅支援語言，之後選擇會記喺瀏覽器
（localStorage `hexLang`）。介面、玩法、商店／優惠標籤同遊戲提示會跟住切換；
故事全文有廣東話、台灣繁中同英文版，其他語言暫時顯示英文故事加提示。
後台（/admin）維持廣東話。字典喺 `public/i18n.js`，新增文字要同時補齊
13 種語言，`node test.js` 會檢查有冇漏 key。
