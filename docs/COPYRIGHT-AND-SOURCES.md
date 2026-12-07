# Copyright / sources audit · 2026-11-18

## Excluded outright
- All player portraits, event photographs, third-party images and any ambiguous photo licensing.
- Official university/department/event logos, copyrighted identity artwork, sponsor artwork, official mascots.
- Official member diary titles/bodies, long excerpts, translations of unpublished articles, full news text and third-party charts.
- `wsd_community_submissions.image_path` and image storage: intentionally never fetched or rendered.
- `wsd_community_editorial.body`, `wsd_event_news.summary`: intentionally not migrated, as the provenance and republication rights of prose are not established.

## Included
- Numerical race results, athlete name (original Japanese), date, event/leg, time, rank and original source URL, as fact fields.
- PB fields from original 2026 roster (clearly marked as not yet individually verified) and World Athletics ranking facts with source and dated snapshot.
- New concise explanatory text, not quoted from any news page, plus CSS-only shapes, custom favicon and original layout.
- Click-through links to original sources without inline image, logo or copied article text.

## To verify before announcing “officially confirmed”
- Each PB result should have a meet/date and a direct official result citation.
- Rankings should specify whether season list, Japanese national student list, Japanese-national student all-time list, world performance list or World Athletics *points* ranking.
- No mixed-category inferred ranking, or inferred world PB rank.
- All 1920–2026 competition records originate in the previous project; the project should retain an editorial verification queue, especially when courses changed.

## Permission and attribution
Source links are citations, **not** licenses to copy media. If permission is ambiguous, do not import it. Requests to remove content should be processed as factual-error or copyright reports in a future contact workflow. Do not copy Google OAuth profile photos.

## Non-affiliation disclaimer
简体中文：本网站为独立运营的非官方资料平台，与早稻田大学、早稻田大学竞走部及赛事主办方不存在官方隶属或合作关系。

日本語：本サイトは独立運営の非公式資料プラットフォームであり、早稲田大学、早稲田大学競走部および大会主催者との公式な所属・提携関係はありません。

## 2026-11-18 独立抽样核查

- 早稻田竞走部男子 5000m 历代榜：山口竣平 13:17.19（第2）、増子陽太 13:20.35（第4）、鈴木琉胤 13:20.64（第5）。来源：https://waseda-ac.jp/record/detail/2 。
- 2026 日本学生男子 5000m 年榜（非历代榜）：山口第1、増子第3、鈴木第4。来源：https://www.rikujyokyogi.co.jp/archives/207020 。仅代表页面于 2026-11-18 的名次快照，不能作为日本学生历代排名。
- 2026 出云 2:05:56、全日本 5:03:31 的夺冠团队成绩可交叉核对：https://waseda-ac.jp/competition/detail/1039 、https://waseda-ac.jp/competition/detail/1066 、https://daigaku-ekiden.com/news/index.html 。

其他未独立复核的原站 PB 仍以「原站快照待逐项复核」显示，不通过上述样本核查推定全站已核实。

## Automated collection (2026-12)

Official-result auto-import only allowlists club/official competition tables and never copies diary bodies, photos, or logos. World Athletics weekly rankings are **not** scraped; the site keeps a dated manual snapshot with outbound links until a redistribution licence exists. See `docs/OFFICIAL-RESULT-IMPORT.md`.
