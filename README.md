# 台灣小孩冒險家 Taiwanese Kid Adventurer

給 3–8 歲小朋友的學習遊戲，用 iPad 或手機的瀏覽器就能玩，加到主畫面後也能離線使用。

- **五個科目**：注音、數學、英文、邏輯、生字
- **每題都會唸**：還不識字的小小孩也能自己玩
- **寵物與星星**：答對拿星星，在商店買東西給自己的寵物
- **家長區**（長按右上角小鎖頭，再回答乘法題）：
  - 每天學習時間、可換多少平板時間、7 天回顧
  - 常錯的內容
  - 每天可玩時間上限、生字課本與課次

小朋友的名字、星星和學習紀錄都只存在這台裝置的瀏覽器裡，不會上傳到任何地方。

> **著作權**：© 2026 Darren Lee 與原作者，保留所有權利。原始碼公開只是為了架設網站，**不是開源授權**；未經同意請勿複製、改作、轉載或商用。第三方素材依各自授權，詳見 [LICENSE](LICENSE)。

## 開啟網站（GitHub Pages）

1. 在這個 repo 點 **Settings → Pages**。
2. **Source** 選 **Deploy from a branch**，Branch 選 **main**、資料夾選 **/ (root)**，按 **Save**。
3. 等 1–2 分鐘，頁面上方會出現網址：`https://mykonos803.github.io/Taiwanese-Kid-Adventurer/`。

之後每次推送到 main，網站都會自動更新。

## 下載完整生字題庫

repo 裡預設只放了一冊（康軒一上）。要拿到全部 36 冊：

1. 點 **Actions** 分頁，選左邊的 **下載生字題庫**。
2. 按右邊的 **Run workflow**，再按綠色的 **Run workflow**。
3. 跑完後 `data/` 會有 36 個檔案，網站會跟著更新。

題庫來源：朋友的「練生字」網站，原始資料是教育部教育百科的生字詞彙表。

## 自然語音（BreezyVoice）

App 裡固定會講的句子（招呼、鼓勵、遊戲說明、單字…）可以事先做成自然的台灣口音音檔：

1. 點 **Actions** → 左邊 **產生自然語音** → **Run workflow**。第一次建議「這次最多做幾句」填 5 試聽，滿意再填 0 做全部。
2. 跑完後音檔存在 `voice/`，`voice/manifest.json` 記錄句子和音檔的對應，App 會自動優先播放。
3. **生字**：在「要做哪幾冊」填課本代號（例：`kang-1a`），會做那一冊所有生字和例句。孩子學到哪冊做哪冊。
4. **名字**：在「另外要做的句子或名字」填寵物名字（會存進公開 repo，孩子真名建議在家長區自己錄）。
5. 要加其他句子：在 `voice/lines.tsv` 加一行（代號、Tab、句子），再跑一次，只會補做新的。

語音模型：[BreezyVoice](https://github.com/mtkresearch/BreezyVoice)（聯發科研究院，Apache 2.0）。家長在家長區自己錄的聲音優先度最高。

## 在 iPad 上使用

1. 用 Safari 打開網址，點分享按鈕 → **加入主畫面**。
2. 想把小朋友留在 App 裡：**設定 → 輔助使用 → 引導使用模式** 打開並設定密碼。打開 App 後連按三下頂端按鈕（有 Home 鍵的機型就按 Home 鍵），選「開始」。

## 專案結構

| 檔案 | 用途 |
|---|---|
| `index.html` | 整個 App（畫面、遊戲、家長區） |
| `data/*.json` | 生字題庫，一冊一個檔案，例如 `kang-1a.json` 是康軒一年級上學期 |
| `pet3d.js` | 3D 寵物（8 種動物、帽子眼鏡、玩具、散步／睡覺／玩球等生活動作、頭像截圖）；裝置不支援 3D 時自動改用 emoji |
| `vendor/three.min.js` | 3D 繪圖元件（[three.js](https://threejs.org) r128，MIT 授權） |
| `vendor/hanzi-writer.min.js` | 寫字和筆順動畫元件（[Hanzi Writer](https://hanziwriter.org)，MIT 授權） |
| `img/coins/` | 新臺幣硬幣圖片（[中央銀行](https://www.cbc.gov.tw)網站、[券幣數位博物館](https://museum.cbc.gov.tw)，[政府資料開放授權條款－第1版](https://data.gov.tw/license)） |
| `voice/zy/` | 37 個注音符號真人錄音（[教育部《國語注音符號手冊》](https://language.moe.gov.tw/001/Upload/files/site_content/M0001/juyin/index.html)，CC BY 4.0；已切除前後空白、調整音量） |
| `voice/en/P-*` | 英文自然發音的字母聲音：[Open Letter Sounds](https://github.com/tavinathanson/nemophones)（CC0）；l、r、v 是 Colin Kennedy 的真人錄音（[LettersPractice](https://github.com/patched-network/letterspractice-audio)，CC BY-NC 4.0，僅限非商業使用）。詳見 `voice/en/phonics-credits.txt` |
| `models/kenney/` | 3D 食物、玩具、家具模型（[Kenney](https://kenney.nl)，CC0 公眾領域） |
| `emoji/` | 立體表情圖（Microsoft Fluent Emoji 3D，MIT 授權） |
| `data/twmap.json` | 冒險地圖的台灣縣市界線（內政部國土測繪中心，政府資料開放授權條款；taiwan-atlas 整理，MIT） |
| `sw.js` | 離線快取。改版後把裡面的 `VERSION` 加 1，iPad 才會拿到新版 |
| `manifest.webmanifest`、`icons/` | 加到主畫面用的名稱和圖示 |
| `.github/workflows/fetch-textbooks.yml` | 下載 36 冊題庫的自動流程 |

筆順資料在第一次寫某個字時，從 jsDelivr 讀取 [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data)（Arphic Public License），之後會存在 iPad 上。
