# 官方成绩自动导入

面向运营者：把**官方（公式）**成绩表写入静态数据 `data/auto-imported-results.js`，留下可查看、可回滚的导入日志，并在 CI 通过后合并到 `main`，由 GitHub Pages 发布到线上。

**不会**：从成绩推导 PB；导入速报；爬取世界田联周排名；直接 push 到 `main`；自动写入 `wsd_public_content`。

设计说明：`docs/OFFICIAL-RESULT-IMPORT-DESIGN.md`。

## 线上如何更新

1. 每天 **23:07（日本时间）** 跑 `.github/workflows/official-import.yml`。也可以手动 `workflow_dispatch`。见下文「什么时候跑」。
2. 任务读取 `data/official-import-sources.json`，并（默认）从 `https://waseda-ac.jp/competition/result` 发现最近若干场比赛详情页。
3. 只导入判定为官方的表格；速报整页跳过并记日志。
4. 若有新增行：在 `bot/official-import-…` 分支提交、开 PR，并 `gh pr merge --auto --squash`。
5. PR 的 validate/CI 变绿后自动合并 → `deploy.yml` 部署 Pages → https://ekiden-atlas.github.io/ 出现新成绩。
6. 无新数据时 no-op（退出 0，不开 PR）。

## 什么时候跑

目标时刻是每天 **23:07（日本时间）**，即 UTC 14:07。日本没有夏令时，全年都是这个时刻。长距离部员日志检查（`.github/workflows/check-club-diaries.yml`）使用同一个时刻；它原有的检查和写入方式不变。

GitHub 自己的 `schedule` **不能**保证这个时刻。文档写明：Actions 繁忙时计划任务会推迟，每小时开始尤其容易推迟，负荷够高时排队中的任务会被丢掉，而且丢掉的那一次不会补跑。把 cron 的分钟从 0 改成别的数字，只是避开整点高峰，消不了好几个小时的延误。本仓库每天的 Pages 部署就是这样：连续多天都晚数小时才被 GitHub 创建出来。

准时触发放在 **Cloudflare Workers 免费计划的 Cron** 上，代码在 `workers/schedule-dispatch`（与 AI 助手 Worker 分开）。它到点调用这两个 workflow 已有的 `workflow_dispatch`。GitHub 的 `schedule` 仍保留作后备：Worker 还没部署，或 dispatch token 失效时，导入仍会跑，只是可能晚数小时。若这一档 23:07 已经有过一次非 dry-run 的成功导入（或仍在跑），晚点的 `schedule` 会自己跳过，避免同一晚再开一个发布 PR。手动 `workflow_dispatch` 不受这个跳过影响。若已经有一个打开的 `bot/official-import-` PR，同一次导入不会再开第二个。

### 合并之后请你做的一次性设置

1. 建一个 **fine-grained PAT**，只授权本仓库，权限只要 **Actions: Read and write**。不要给 Contents。不要把 token 写进仓库、`wrangler.jsonc` 或聊天记录。
2. 在 `workers/schedule-dispatch` 目录执行：

```bash
npx wrangler secret put GITHUB_DISPATCH_TOKEN
npx wrangler deploy
```

3. 这是一个新 Worker。不要改 AI 助手 Worker，也不要给它加 Cron。
4. 免费计划每个账号最多 5 个 Cron，这里用 1 个（每天一次）。不需要付费计划，也不需要新的 Actions secret。`OFFICIAL_IMPORT_TOKEN` 保持原样。

完成这次部署之前，导入和日志检查仍只靠 GitHub `schedule`，不能指望它们在 23:07 开始。token 过期后，Worker 会失败并记在 Cloudflare 日志里，GitHub `schedule` 仍会作为晚点的后备继续跑。

## 你需要配置的权限（最少）

在仓库 **Settings → Secrets and variables → Actions** 添加：

| Secret | 用途 |
|---|---|
| `OFFICIAL_IMPORT_TOKEN` | Fine-grained PAT，仅本仓库：**Contents Read/Write** + **Pull requests Read/Write** |

只用默认 `GITHUB_TOKEN` **不够**：用它 push 的提交不会触发新的 workflow，数据 PR 的 CI 不会跑，auto-merge 会卡住。

另在 **Settings → Actions → General** 打开 *Allow GitHub Actions to create and approve pull requests*（若分支保护需要）。

未配置 token 时，workflow 仍会做 dry-run 探针并上传 artifact，但**不会**开发布 PR。

## 本地命令

```bash
# 批量（发现 + 允许列表）
node scripts/run-official-import-batch.mjs --dry-run
node scripts/run-official-import-batch.mjs --apply

# 单页
node scripts/import-official-results.mjs \
  --file tests/fixtures/official-import/waseda-mini-official.html \
  --url https://waseda-ac.jp/competition/detail/973 \
  --apply

# 回滚某次导入
node scripts/revert-official-import.mjs --run run-…

# 世界田联：仅校验快照，不爬取
node scripts/refresh-world-rankings.mjs
```

允许主机：`waseda-ac.jp`、`www.hakone-ekiden.jp` / `hakone-ekiden.jp`。  
箱根请把**公式記録** URL 写进 `data/official-import-sources.json`（不要用速报链接；发现逻辑不会自动抓箱根）。

## 管理页

后台「导入记录」读取 `data/import-logs/index.json`；若已应用 `sql/optional-official-import-log.sql`，也可看数据库日志。

## 回滚

```bash
node scripts/revert-official-import.mjs --run <runId>
```

然后开 PR 提交对 `data/auto-imported-results.js` 与日志的还原。
