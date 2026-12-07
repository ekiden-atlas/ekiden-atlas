# 官方成绩自动导入

面向运营者：把**官方（公式）**成绩表写入静态数据 `data/auto-imported-results.js`，留下可查看、可回滚的导入日志，并在 CI 通过后合并到 `main`，由 GitHub Pages 发布到线上。

**不会**：从成绩推导 PB；导入速报；爬取世界田联周排名；直接 push 到 `main`；自动写入 `wsd_public_content`。

设计说明：`docs/OFFICIAL-RESULT-IMPORT-DESIGN.md`。

## 线上如何更新

1. 每天 **08:17（日本时间）** 或手动 `workflow_dispatch` 跑 `.github/workflows/official-import.yml`。
2. 任务读取 `data/official-import-sources.json`，并（默认）从 `https://waseda-ac.jp/competition/result` 发现最近若干场比赛详情页。
3. 只导入判定为官方的表格；速报整页跳过并记日志。
4. 若有新增行：在 `bot/official-import-…` 分支提交、开 PR，并 `gh pr merge --auto --squash`。
5. PR 的 validate/CI 变绿后自动合并 → `deploy.yml` 部署 Pages → https://ekiden-atlas.github.io/ 出现新成绩。
6. 无新数据时 no-op（退出 0，不开 PR）。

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
