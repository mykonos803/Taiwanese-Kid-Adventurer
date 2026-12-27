# 回歸測試

每次改完程式，跑一次確認沒有把別的地方改壞。

```bash
pip install playwright        # 第一次才需要；電腦上有 Google Chrome 就會直接用
python3 tests/run.py --quick  # 快速版，約 12 分鐘
python3 tests/run.py          # 完整版，約 25 分鐘（多了手機尺寸、橫拿、語音掃描）
python3 tests/run.py games ui # 只跑某幾項
TKA_ONLY=hz/h6,en/eo python3 tests/run.py games   # 只測某幾個遊戲
```

全部通過會顯示「失敗 0 項」。「注意」不算失敗，是值得人看一眼的地方。

推到 GitHub 後，`.github/workflows/test.yml` 也會在雲端自動跑快速版，結果在 repo 的 Actions 頁面。

## 測什麼

| 項目 | 內容 |
|---|---|
| static | 程式語法、所有 JSON、語音檔都在、offline.json 有沒有過期、禁用字 |
| ui | 首頁、六科、單字書、小屋各分頁、冒險地圖、家長報告與設定；白天／夜間、直拿／橫拿／手機 |
| games | 每個遊戲答幾題：能出題、答對算對、選項 ≥ 58px、沒超出畫面 |
| logic | 破音字和同音字不會出現在錯誤選項、句子排排看、單字書收集、特殊遊戲（寫字、迷宮…）打得開 |
| baby | 幼幼班 12 個遊戲都玩得完 |
| parent | 有紀錄時家長報告四個分頁正常、設定會存起來 |
| contrast | 文字和背景的對比度（低於 2 算失敗） |
| offline | 斷網後 App 打得開、播過的語音和看過的圖片還在 |
| voice | 4,000 多個中文語音檔沒有空白或太小聲（需要 ffmpeg） |

## 新增功能時

- 新遊戲只要登記在 `GAMES` 裡，games 會自動測到。
- 新增圖片、模型、資料檔後要跑 `python3 tools/build_offline.py`，不然 static 會提醒。
- App 的變數不是全域的，測試透過 index.html 留的 `__aud`、`__q()`、`startGame()`、`show()` 讀狀態，改程式時別刪掉。
