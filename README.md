# EKIDEN ATLAS

**简体中文** · [日本語](README.ja.md)

**早稻田长跑档案**

从箱根驿传认识一支队伍，再沿着选手的成绩看他们是怎么跑到这里的。EKIDEN ATLAS 是一个独立整理的中日双语档案，收录早稻田长距离选手的赛果和日本大学驿传战绩。

**[浏览网站](https://ekiden-atlas.github.io/)**

## 为什么做这个网站

作为早稻田长跑的爱好者，我常常想知道，一位选手在进入大学之前跑过哪些比赛，又是怎样一步步跑到今天的。可真要顺着时间往回查，资料往往散在竞走部官网、各地田径协会的成绩单和不同赛事的档案里。想拼出一位选手的参赛轨迹，常常得翻好几个网站。

所以我做了 EKIDEN ATLAS。目前，档案主要围绕**本年度早稻田竞走部的现役长距离选手**，把能查到的比赛成绩按时间整理到选手个人页。资料允许的话，会从小学或最早能查到的比赛开始，一路收录到中学、高中和大学，让读者能在同一个地方看到选手的成长轨迹，也能顺着出处查阅原始赛果。

早年和地方赛事的资料有时很难找，档案里仍会有遗漏。如果你手上有未收录的成绩单，或者发现某条记录有误，欢迎通过站内投稿补充或纠正。

## 从哪里开始

| 想找什么 | 网站入口 |
| --- | --- |
| 刚看完箱根，想弄清三大驿传有什么区别 | [数据怎么看](https://ekiden-atlas.github.io/#guide) |
| 想看一位选手的 PB、历年成绩和驿传表现 | [选手一览](https://ekiden-atlas.github.io/#athletes) |
| 想查一场比赛，或看看早稻田接下来跑哪一场 | [比赛成绩](https://ekiden-atlas.github.io/#results) · [赛事日程](https://ekiden-atlas.github.io/#schedule) |
| 想翻往届驿传、早稻田校纪录或历代榜 | [记录档案](https://ekiden-atlas.github.io/#archive) |

## 成绩从哪里来

档案优先采用赛事主办方成绩单、早稻田大学竞走部资料和田径协会公布的数据，并尽可能随赛果附上出处。往年和地方赛事仍在补录，个别成绩可能缺少完整的日期或名次。个人最佳、赛季最佳和赛事名次按各自口径展示。

发现遗漏或有原始赛果可以补充，欢迎使用站内投稿。 [赛果补充与纠错](https://ekiden-atlas.github.io/#submissions) · [来源与版权说明](docs/COPYRIGHT-AND-SOURCES.md)

## 本地运行

网站使用 HTML、CSS 和 JavaScript，由 GitHub Pages 发布。成绩快照位于 `data/`，中日文界面文案位于 `js/i18n.js`。部署和投稿模块的细节见下方文档。

```bash
python3 -m http.server 8080
npm test
node tests/data-integrity.mjs
```

启动后可在 [localhost:8080](http://localhost:8080/) 浏览。测试命令请在另一个终端执行。

[部署说明](docs/DEPLOY.md) · [投稿与审核](docs/SUBMISSION-REVIEW-AND-ATTACHMENTS.md) · [档案迁移记录](docs/ISSUE-2-DATA-AUDIT.md)

---

本站独立运营，与早稻田大学、早稻田大学竞走部及赛事主办方无官方隶属关系。
