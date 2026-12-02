# EKIDEN ATLAS

[简体中文](README.md) · **日本語**

**早稲田長距離アーカイブ**

箱根駅伝をきっかけにチームを知り、選手の記録をたどって、ここまでの歩みを見る。EKIDEN ATLAS は、早稲田の長距離選手と大学駅伝の成績をまとめた、日中二言語のアーカイブです。

**[サイトを見る](https://ekiden-atlas.github.io/)**

## 資料を探す

| 知りたいこと | サイト内の入口 |
| --- | --- |
| 出雲・全日本・箱根の違いを知りたい | [データの見方](https://ekiden-atlas.github.io/#guide) |
| 選手の自己ベスト、過去の成績、駅伝での走りを見たい | [選手一覧](https://ekiden-atlas.github.io/#athletes) |
| 大会結果や今後の出場予定を調べたい | [競技結果](https://ekiden-atlas.github.io/#results) · [大会予定](https://ekiden-atlas.github.io/#schedule) |
| 過去の駅伝、早稲田の大学記録、歴代ランキングを見たい | [記録アーカイブ](https://ekiden-atlas.github.io/#archive) |

## 記録の出典

大会主催者の公式結果、早稲田大学競走部の資料、陸上競技協会の公表資料を優先し、可能な限り出典を添えています。過去の大会や地域の大会は順次追加しており、日付や順位が確認できていない記録もあります。自己ベスト、シーズンベスト、大会順位はそれぞれの基準で掲載しています。

記録の追加や訂正は、サイトの投稿フォームからお寄せください。 [投稿フォーム](https://ekiden-atlas.github.io/#submissions) · [出典と著作権](docs/COPYRIGHT-AND-SOURCES.md)

## ローカルでの実行

サイトは HTML、CSS、JavaScript で構成され、GitHub Pages で公開しています。記録データは `data/`、日本語・中国語の表示文言は `js/i18n.js` にあります。

```bash
python3 -m http.server 8080
npm test
node tests/data-integrity.mjs
```

サーバー起動後、[localhost:8080](http://localhost:8080/) で閲覧できます。テストは別のターミナルで実行してください。

[デプロイ手順](docs/DEPLOY.md) · [投稿と審査](docs/SUBMISSION-REVIEW-AND-ATTACHMENTS.md) · [データ移行の記録](docs/ISSUE-2-DATA-AUDIT.md)

---

本サイトは独立運営の非公式アーカイブです。早稲田大学、早稲田大学競走部、大会主催者との公式な所属・提携関係はありません。
