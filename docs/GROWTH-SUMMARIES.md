# Growth summaries (成长总结)

Simplified Chinese paragraphs for an athlete profile. A draft is generated after the daily official-result import. It is not shown on the site until it is explicitly approved.

The model is Zhipu `glm-4.7-flash` only (`https://open.bigmodel.cn/api/paas/v4/chat/completions`). The job does not enable web search. FlashX and other models are not used.

## Secret

In the repository: Settings → Secrets and variables → Actions → New repository secret.

- Name: `ZHIPU_API_KEY`
- Value: the Zhipu API key

Do not commit the key. If the secret is missing, `.github/workflows/official-import.yml` still imports results. The log says generation was skipped.

## What the daily job does

After a successful import that added long-distance results, the workflow runs `scripts/generate-growth-summaries.mjs` for those athletes only. DNS, DNF and DQ rows are ignored. Names go through `data/athlete-name-aliases.js`.

Each draft is checked against that athlete's fact sheet (official sourced long-distance marks, plus 箱根 / 出云 / 全日本大学 line-ups). A draft is kept only when the checker accepts it. A rejection is logged and does not replace a previous draft. An API failure leaves both the draft and the approved text unchanged.

Drafts are stored in `internal/growth-summary-drafts.json`. The Pages build copies `data/` and does not copy `internal/`. No page imports the draft file.

The import PR auto-merges, same as before. It does not modify `data/growth-summaries.js`, which is the only file the profile renders.

## How to review and approve

1. Read the pending text:

   ```bash
   node scripts/approve-growth-summary.mjs --list
   ```

   Or open `internal/growth-summary-drafts.json` and read `athletes` entries with `"status": "pending"`.

2. Approve one athlete. This re-checks the draft against current site data, then copies it into `data/growth-summaries.js`.

   ```bash
   node scripts/approve-growth-summary.mjs --name "工藤 慎作"
   ```

3. Commit that published-file change on a branch and merge the pull request. The profile stays empty until the merge.

   After this change is on `main`, the same step is available as Actions → Approve growth summary → Run workflow, with the athlete name as the input. That workflow opens a pull request and does not auto-merge.

The profile shows an approved paragraph in Simplified Chinese, with a small “AI 生成” label. No approved summary means the profile shows nothing.

## Checker

A summary is rejected when any of these are true:

- The athlete's name is missing.
- Length is outside 120–180 characters (whitespace removed, punctuation included).
- It is not exactly three sentences.
- It contains a number, year, leg or place that is not on the fact sheet.
- It contains a forbidden phrase (`持续进步`, grade or OB wording, `最好区间成绩`, or a non-university ekiden).
- The 5000m sentence is not the first recorded year's best to the latest year's best.
- Another event is not that event's recorded best, or the 三大学驿传 count / 区间赏 count does not match.
