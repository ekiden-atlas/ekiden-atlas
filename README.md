# Ekiden Atlas · 驿传资料库

面向驿传爱好者的早稻田长跑档案，收录选手履历、个人赛果和日本大学驿传战绩。

**[🖼️ 在线预览 · ekiden-atlas.github.io](https://ekiden-atlas.github.io/)** · [日本語 README](README.ja.md)

## 📖 项目初衷

中文网络里，日本大学驿传的资料比较零散。想查早稻田一位选手跑过哪些比赛、在哪一届驿传跑过哪一棒，常常得翻日文官网、各地田径协会的成绩单和论坛。

我长期关注出云、全日本和箱根三大驿传，也一直在收集、校对选手数据，所以做了 Ekiden Atlas，把赛事介绍、选手档案和赛果集中整理。档案主要围绕早稻田现役长距离选手。在资料可查的情况下，从小学或最早能找到的比赛收录到大学。它是我自己的查阅资料库，也希望给喜欢驿传的同好一份清楚、方便核对的中文参考。

## ✨ 网站功能

- **三大驿传介绍**　看出云、全日本和箱根的赛制、重点区间和观赛看点。 [首页](https://ekiden-atlas.github.io/)
- **选手档案与对比**　查个人最佳、历年赛果、驿传出战履历和成长轨迹。收藏选手后，可按同一项目对比年度最佳，并展开查看逐场成绩。 [选手一览](https://ekiden-atlas.github.io/#athletes) · [我的关注](https://ekiden-atlas.github.io/#athletes?watch=1)
- **赛程和赛果**　用列表或月历查看赛程，按条件查比赛成绩。 [赛事日程](https://ekiden-atlas.github.io/#schedule) · [比赛成绩](https://ekiden-atlas.github.io/#results)
- **记录档案**　查历届驿传队伍成绩、区间表现、校纪录和历代榜。 [记录档案](https://ekiden-atlas.github.io/#archive)

网站提供简体中文、繁体中文和日文界面。

## 📦 技术栈

- **前端**　HTML、CSS 和原生 JavaScript。
- **数据**　仓库内的静态快照支持基本浏览。Supabase 用于补充数据、登录和投稿审核。
- **发布**　GitHub Actions 构建与检查，GitHub Pages 托管。

## 📝 数据来源与版权

优先采用赛事主办方的原始成绩单、早稻田大学竞走部公开资料、田径协会公布的赛果和 World Athletics 榜单。论坛等二手线索可作为查找原始记录的起点，具体赛果以页面所附出处为准。 [来源与版权说明](docs/COPYRIGHT-AND-SOURCES.md)

本站整理成绩、日期、名次等事实，并自行编写赛事介绍。原始成绩单、新闻、照片和标志的相关权利归各权利人所有。引用链接用于核对出处，转载原始材料请遵守来源方的使用条款。

## ⚠️ 免责说明

这是个人维护的非商业、非官方项目，与早稻田大学、早稻田大学竞走部及赛事主办方无隶属或合作关系。档案可能有遗漏、录入错误或更新延迟。赛程、参赛名单、成绩和排名以发布机构的最新公告为准。

## サイトについて・利用案内

### 非公式・無関係の声明

本サイトは個人運営の非公式資料サイトです。早稲田大学、早稲田大学競走部、および各大会の主催者とは関係ありません。

### 記録データについて

記録は、大会主催者や大学・競技団体の公式発表、報道、その他の公開資料にもとづいてまとめています。誤りや抜け、更新の遅れを含むことがあります。成績・順位・出場の有無は、各発表元の最新の公式結果が優先します。誤りを見つけた場合は、サイトの[フィードバックフォーム](https://ekiden-atlas.github.io/#feedback-form)またはフッターに掲載しているメールでお知らせください。

### 選手・関係者の方へ

選手ご本人やご家族から、記録の訂正や掲載の削除をご希望の場合は、[フィードバックフォーム](https://ekiden-atlas.github.io/#feedback-form)またはフッターに掲載しているメールでご連絡ください。速やかに対応します。

### 共有・引用について

本サイトへのリンクは自由です。資料を引用するときは、「EKIDEN ATLAS」の名称、該当ページへのリンク、および元の出典を示してください。本サイト独自の解説や図表の転載、整理したデータのまとまった利用（スクレイピングや再配布を含みます）は、事前にサイト掲載の連絡先メールへご連絡ください。

### 掲載方針

許諾のない選手写真、大会写真、公式ロゴ、部員日記の全文は掲載しません。第三者の著作物の権利は、それぞれの権利者に帰属します。

## 关于本站与使用说明

个人运营的非官方资料站，与早稻田大学、该校竞走部及各赛事主办方无关。记录依据官方公告、报道和公开资料整理，可能有误，以官方成绩为准。纠错、删除，以及选手本人或家属的请求，请用站内[反馈表单](https://ekiden-atlas.github.io/#feedback-form)或页脚邮箱，我们会尽快处理。链接可自由分享；引用时请注明 EKIDEN ATLAS、页面链接和原始出处。转载原创解说或图表，以及批量使用整理后的数据（含抓取、再分发），须事先通过本站页脚的联系邮箱联系。不刊登未经许可的选手照片、赛事照片、官方标志或队伍日志全文。第三方作品归其权利人所有。

## About this site

Personally run and unofficial, with no relationship to Waseda University, its track and field team, or race organizers. Records come from official announcements, press, and other public materials. They may contain errors, and official results prevail. Use the on-site [feedback form](https://ekiden-atlas.github.io/#feedback-form) or the footer email addresses to report an error or to request a correction or removal, including requests from athletes or families. Requests are handled promptly. Links may be shared freely. Quotations should cite EKIDEN ATLAS, the page link, and the original source. Reprinting original commentary or charts, or bulk use of the compiled data (including scraping and redistribution), requires prior contact by the email addresses on the site. Unlicensed athlete photos, race photos, official logos, and full team diaries are not published. Third-party works remain with their owners.

## 🤝 欢迎贡献

欢迎补充遗漏的赛果和官方成绩单，也欢迎纠正姓名、日期、区间、名次或坏链接。提交时能附上选手姓名、赛事和出处链接就有帮助。网站功能问题可在 GitHub 提报。 [站内投稿](https://ekiden-atlas.github.io/#submissions) · [GitHub Issues](https://github.com/ekiden-atlas/ekiden-atlas.github.io/issues)

## 📄 本地运行

在仓库根目录启动静态服务器，然后打开 [http://localhost:8080/](http://localhost:8080/)。

```bash
python3 -m http.server 8080
```

运行检查和生成静态发布目录需要 Node.js。在另一个终端执行以下命令，构建结果会放在 `dist/`。

```bash
npm test
node tests/data-integrity.mjs
node scripts/build-site.mjs
```

[部署说明](docs/DEPLOY.md) · [投稿与审核说明](docs/SUBMISSION-REVIEW-AND-ATTACHMENTS.md)
