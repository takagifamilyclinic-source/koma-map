# おばけ屋敷の戦い 実装メモ（短い計画）

設計：`docs/2026-11-30-obake-battle-design.md`。進め方：この会話の中でClaudeが順に作る（サブエージェントは使わない）。

## ファイル

| ファイル | 役目 |
|---|---|
| `rules.js` | ルールだけ。画面なし。`window.Rules` と `module.exports` の両方に出す |
| `test.js` | `node test.js` でルールを試す（assert＋でたらめ操作の通し試験） |
| `main.js` | 描画・入力（タッチ／マウス）・演出・音 |
| `index.html` | 入口。`version.txt` を見て古ければ読み直す |
| `tameshi.html` | 最初のお試し版（旧 index.html） |

## rules.js の口

- `newGame(heroIds, rng) -> state`：`{heroes:[{id,c,r,hp,maxHp,acted,down}], enemies:[{uid,type,c,r,hp}], wave, phase:'player'|'enemy'|'won'|'lost', bossTurns}`
- `options(state, heroId) -> {moves:[[c,r]], attacks:[uid]}`
- `act(state, heroId, c, r) -> events | null`（置けないマスは null）
- `endTurn(state)`／`enemyTurn(state) -> events`
- events の種類：`move attack die knock waveClear wave win emove eattack down summon lose`

## 順番

1. `rules.js`＋`test.js`（試験が通るまで）
2. `main.js`：盤・コマ置き・光るマス・敵の絵
3. 演出（カットイン・揺れ・数字・ボス登場・紙ふぶき）と音
4. `?bot=1` の自動プレイで通し確認＋画面撮影
5. GitHub Pagesへ出して200を確認

## 気をつける入力（試験で押さえる）

- 置けないマス・柱・仲間のいるマスに置いた → 何も変わらない（null）
- 弾く先が無い敵 → コマの元いたマスへ
- 敵が道をふさがれて動けない → その場にとどまる（止まらない）
- 手を離すと点が消える／滑らせて動かす → どちらでも確定できる（main.js）
- 演出中のタッチ → 無視する（main.js）
