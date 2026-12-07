# Official-result auto-import — design (v1)

**Date:** 7 December 2026 (Asia/Hong_Kong)  
**Repo branch:** `feat/official-result-auto-import`  
**User direction (t88u):** When official result tables are out, import them directly (no second human review), but every import must leave a visible record. World Athletics rankings should preferably refresh themselves.

This note freezes the v1 rules. Code lands in a PR only; nothing is applied to production Supabase until Liene approves the optional SQL.

---

## 1. Sources (allowlist)

| Source | Role in v1 | Notes |
|---|---|---|
| `https://waseda-ac.jp/competition/detail/{id}` | Primary personal / team result tables | Club’s own published results. Polite User-Agent; stop on 403/429. |
| Hakone official (`hakone-ekiden.jp`) 公式 tables | Parser + classifier stubs; import only when page is clearly 公式/公式記録 | Skip 速報 / preliminary. |
| `daigaku-ekiden.com` | Documented allowlist only | Environment previously saw 403; Action may retry with polite delay, never WAF evasion. |
| World Athletics weekly rankings | **No automated scrape in v1** | See §5. Keep dated snapshot + outbound links; manual refresh helper only. |

Forbidden: aoharunote, blogs, fan boards, social posts, diary bodies, photos, logos, news prose. Citations are not a license.

---

## 2. Official vs preliminary

Import **only** when the page (or operator override) is classified as official:

- **Official signals:** 公式, 公式記録, 正式結果, absence of preliminary markers on Waseda competition result pages that already publish final tables.
- **Skip signals:** 速報, 速報値, 暫定, preliminary, unofficial, 非公式.
- Waseda `competition/detail` pages that already show final result tables are treated as official club publications unless a skip signal appears.
- Hakone race-day 速報 is never imported; wait for 公式記録.

Skipped runs still write a log entry with `status: skipped_preliminary` so the owner can see what was refused.

---

## 3. Import pipeline (no second review, with audit)

1. Fetch HTML (or read `--file` fixture) from an allowlisted URL.
2. Classify official vs preliminary → skip if preliminary.
3. Parse meet name, date, events, athlete rows (name, grade-in-paren, time, rank/comment, stage).
4. Match names against `OFFICIAL_CLUB_ROSTER` / long-distance roster using the same `nameSearch` normalization as the site. Same-name different generations: if more than one roster identity could match, **still import** (per user) but flag `matchConfidence: low` / `ambiguous`.
5. **Never** set or derive PB fields from imported results (`pb` on source pages is ignored for writes).
6. Emit:
   - a machine-readable run log under `data/import-logs/<runId>.json` + index;
   - an idempotent patch into `data/auto-imported-results.js` (static content model).
7. Re-running the same source URL is idempotent: existing result IDs are counted as `skipped_existing`.
8. Revert: `node scripts/revert-official-import.mjs --run <runId>` removes that run’s IDs from the static file and marks the log `reverted`.

**Production Supabase auto-write is off.** Optional SQL defines `wsd_atlas_import_runs` / `wsd_atlas_import_rows` for DB-backed logs and a future gated publisher. Until Liene applies that SQL and flips the documented enable flag, the only live path is static data via PR/merge.

---

## 4. Visible log / admin UI

- File logs: `data/import-logs/index.json` lists runs; each run file has time, source URL, classification, counts (added/updated/skipped), per-row raw fields, match confidence, and revert metadata.
- Admin tab **导入记录 / 公式インポート**: loads the static index (works without new SQL). If the optional tables exist, also shows DB runs.
- Operator can revert from CLI; admin UI shows revert status (CLI revert for v1; DB undo waits on SQL).

---

## 5. World Athletics decision

**Do not scrape or redistribute weekly rankings automatically in v1.**

Reasons:

- No public World Athletics API for rankings redistributed to third-party sites.
- Third-party integration guidance states rankings may be shown only with permission; otherwise link out.
- Shop / IP materials reserve copyright; RSS syndication (historical) was limited to approved non-commercial use and is not a licence for weekly ranking tables.
- `robots.txt` allows crawling the site generally, but crawl permission ≠ redistribution licence.

**v1 alternative:** keep `data/world-ranking-snapshot.js` as a dated, hand-verified snapshot with outbound `source_url` / `asia_source_url`. `scripts/refresh-world-rankings.mjs` only validates links / prints the manual checklist — it does **not** fetch ranking tables.

If World Athletics later grants a licence or publishes an official feed, revisit.

---

## 6. Waiting on DB approval

Ship only as `sql/optional-official-import-log.sql` in the PR. **Do not apply** to project `oflrjljywtqpgrcetwob` until Liene confirms.

Tables (draft):

- `wsd_atlas_import_runs` — run metadata, source, classification, counts, status, revert pointer.
- `wsd_atlas_import_rows` — per-row raw + matched fields, confidence, action.

RLS: admin read/write only (same admin RPCs as other Atlas tables). No anon write. No automatic publisher trigger in the SQL.

---

## 7. Out of scope for this PR

- Enabling GitHub Actions to push import commits to `main`.
- Auto-writing `wsd_public_content`.
- Scraping World Athletics.
- Inferring PBs, bios, height/weight, birthdays.
- Evading 403/WAF on any host.


---

## 8. Auto-publish path (approved 2026-12-07)

After import-log SQL was applied and Liene approved live publish:

- Scheduled Actions job applies to **static** `data/auto-imported-results.js` only.
- Opens a **bot PR** and requests squash **auto-merge after CI** (never direct push to `main`).
- Requires repo secret `OFFICIAL_IMPORT_TOKEN` (PAT) so the data PR triggers workflows.
- Fact-fingerprint dedup avoids re-adding performances already present in static catalogs.
- `wsd_public_content` auto-write remains **off**.
