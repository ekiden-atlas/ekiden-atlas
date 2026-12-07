# 官方成绩自动导入（v1）

面向运营者：把**官方**成绩表写入静态数据，并留下可查看、可回滚的导入日志。  
**不会**从成绩推导 PB；**不会**导入速报；**不会**在未批准 SQL 前写入生产 Supabase。

设计说明见仓库外 `/workspace/ekiden-auto-import-design.md`（PR 描述也会摘要）。

## 命令

```bash
# 解析本地 HTML（推荐；遇 403 时用）
node scripts/import-official-results.mjs \
  --file tests/fixtures/official-import/waseda-competition-973.html \
  --url https://waseda-ac.jp/competition/detail/973 \
  --dry-run

# 写入 data/auto-imported-results.js + data/import-logs/
node scripts/import-official-results.mjs \
  --url https://waseda-ac.jp/competition/detail/973 \
  --apply

# 回滚某次导入
node scripts/revert-official-import.mjs --run run-…

# 世界田联：仅校验现有快照，不爬取
node scripts/refresh-world-rankings.mjs
```

允许主机：`waseda-ac.jp`、`www.hakone-ekiden.jp` / `hakone-ekiden.jp`。

## 管理页

后台新增「导入记录」页签，读取 `data/import-logs/index.json`。  
数据库页签在执行 `sql/optional-official-import-log.sql` 之前会显示未启用。

## 世界田联

v1 **不**自动刷新周排名（无明确再分发许可 / 无公开 API）。继续维护 `data/world-ranking-snapshot.js` 并外链官方页。

## 待你批准后才能做的事

1. 在生产项目执行 `sql/optional-official-import-log.sql`
2. （可选）再打开把导入结果写入 `wsd_public_content` 的发布开关——当前代码**没有**打开该开关
