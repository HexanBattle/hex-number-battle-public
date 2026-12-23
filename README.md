# 六角數字對戰《藍紅霓虹》— 公開部署版

呢個係房號版嘅獨立公開版本，唔使 Muse 帳戶，任何人開條 link 都可以
開房、入房號同朋友網上對打，亦可以對電腦或者同機雙人。
收費空間已經預留，但**而家未有真收費**，唔會收任何人錢。

## 而家有咩玩

- 房號對戰：開房拎 6 位房號，朋友入房號加入，雙方畫面每 1.5 秒同步
- 對電腦、同機雙人
- 規則：大過相鄰對手先翻轉，**同分唔翻**；開局 4 張手牌，出牌後抽 1 張；
  雙方抽牌次序完全一樣（公平模式）；對方手牌唔會俾你睇到（伺服器遮住）
- 版圖：短局 20 格／中局 36 格／長局 50 格
- 11 張功能牌（鎖、炸彈、反轉、封格、強化、削弱、萬能、多一回合、
  交換、複製、修復），牌面用 icon 顯示，按等級逐步解鎖
- 香港霓虹設計：白色字芯薄光暈、迷幻紫藍粉底色、闊邊六角棋
- 故事《藍紅霓虹》喺大廳「讀故事」入面
- 帳戶雛形：體力上限 5、12 分鐘回 1 點、開局用 1 點；
  代幣新手 300、贏一局 +100；公開手牌要對方同意，同意後提出嗰方扣 200 代幣

## 喺自己電腦試玩（唔使部署）

需要先裝 Node.js（https://nodejs.org，下載 LTS 版安裝就得）。
喺呢個資料夾開 Terminal／命令提示字元，輸入：

```bash
node server.js
```

然後用瀏覽器開 http://localhost:3000 就玩得。撳 Ctrl+C 停止。
想驗證功能正常，可以行 `node test.js`，見到 `ALL TESTS PASSED` 就係正常。

## 公開部署（推薦：Render，免費起步）

你已經有 GitHub 帳戶 HexanBattle，仲差一個 Render 帳戶，要你自己開
（因為要你自己嘅電郵同同意條款，我唔可以代開）。

1. 將呢個資料夾 `hex-number-battle-public` 嘅內容放上 GitHub：
   可以開一個新 repo（例如 `hex-number-battle-public`），將入面所有檔案
   上傳去 repo 根目錄（唔好多一層資料夾）。
2. 去 https://render.com 用 GitHub 帳戶註冊／登入（免費）。
3. 撳 **New → Blueprint**，揀啱啱嗰個 repo。Render 會自動讀
   `render.yaml`，唔使你填指令。
4. 撳 **Apply／Deploy**，等幾分鐘。完成後 Render 會俾你一條
   `https://hex-number-battle-xxxx.onrender.com` 嘅 link，
   嗰條就係公開遊戲 link，send 俾朋友就玩得。
5. 之後更新遊戲：將新檔案再上傳去 GitHub，Render 會自動重新部署。

### 費用要留意（部署前自己再 check 最新價錢）

- Render 免費 plan：唔使錢，但冇人用嗰陣伺服器會瞓覺，
  下一個人開 link 要等大約半分鐘至一分鐘先醒。想即開即玩，
  要升級付費 plan（大約每月幾蚊美金起，以 Render 網站為準）。
- 域名（例如 hexbattle.com）唔係必須，想買先買，一年大約幾十至幾百港紙。
- 而家版本用記憶體存房間同帳戶，伺服器重啟後房間同代幣會唔見。
  免費試玩冇問題，但**收錢之前一定要先加資料庫**（見下面）。

### 其他部署選擇

- **Fly.io**：`fly.toml` 同 `Dockerfile` 已準備好，要開 Fly 帳戶、
  裝 flyctl、行 `fly launch` 同 `fly deploy`。通常要綁信用卡，
  費用按用量計，適合之後想擴展嗰陣用。
- **Vercel**：適合放靜態網頁，但房間對戰需要長駐伺服器同即時同步，
  唔建議用 Vercel 做呢個遊戲嘅後端。可以將來用 Vercel 放宣傳頁，
  遊戲本身放 Render／Fly。

## 收費空間（預留咗，未開通）

已經預留好嘅位：

- 伺服器記帳：體力、代幣、經驗、等級都喺伺服器嗰邊計，
  唔係存喺玩家部機，冇咁易作弊（`server.js` 入面嘅 account／ledger）
- 代幣包同月費 Pass 嘅資料結構（`TOKEN_PACKS`）
- 收費 API 位：`/api/billing/*` 而家會回覆「未開通」，
  入面寫明之後要做嘅嘢
- 環境變數範本：`.env.example`（Stripe key 嗰啲位，唔好將真 key 放上 GitHub）

真係要收費嗰陣，順序係：

1. 先加資料庫（例如 Render Postgres），令帳戶同代幣唔會因重啟消失
2. 你自己開 Stripe 帳戶（要公司／個人資料同銀行戶口，我唔可以代開）
3. 喺 Stripe 整代幣包價錢，將 key 填入 Render 嘅 Environment 設定
4. 接 Stripe Checkout 同 webhook，付款成功先入代幣
5. 加條款、私隱政策、退款政策頁面，先至公開收費

## 檔案一覽

- `server.js` — 伺服器＋遊戲引擎（驗證每一步、遮住對方手牌）
- `public/` — 遊戲畫面（index.html／style.css／app.js）
- `render.yaml` — Render 部署設定（推薦）
- `fly.toml`、`Dockerfile` — Fly.io 部署設定
- `.env.example` — 之後收費用嘅環境變數範本（唔好填真 key 上 GitHub）
- `test.js` — 自動測試（`node test.js`）

## 已知限制

- 房間同帳戶存喺記憶體，伺服器重啟會唔見（免費試玩版限制）
- 帳戶係用裝置編號認人，換機／清瀏覽器資料會變新帳戶
- 電腦 AI 係貪心演算法，未有分難度學習
- 互動教學係簡化版教練提示，未有完整逐步引導同新牌練習局
