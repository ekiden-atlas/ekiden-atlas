# 新站部署：独立品牌网址，不使用个人 GitHub 用户名

**目标公开地址示例**：`https://ekiden-atlas.github.io/`。仅在名为 `ekiden-atlas` 的 GitHub Organization 已成功创建且相应仓库部署后成立，未预先保证此名称可用。

1. 在 GitHub 创建一个独立的 **Organization**，建议名称 `ekiden-atlas`，不需要转移或修改原来的个人仓库。如该名称已被占用，请选择其他不含真实姓名的组织名称。
2. 在组织内创建 **Public** 仓库，**仓库名需精确对应 `组织名.github.io`**，例如组织名 `ekiden-atlas` → 仓库 `ekiden-atlas.github.io`。这是组织根域名方式，不是项目子路径方式。
3. 将交付 ZIP 解压后的文件（不包括 ZIP 外层文件夹）上传到这个新仓库的根目录。务必保留 `.github/workflows/deploy.yml` 和 `.nojekyll`。
4. 前往 **Settings → Pages → Build and deployment → Source → GitHub Actions**，启用该模式；`main` 上的 workflow 会部署至该组织的 Pages 根地址，而不是个人账户地址。网站若已经在用 **Deploy from a branch**，不要在路径网址的拉取请求合并前切换，见下一节。
5. **可选：刷新历史档案**：GitHub → 新组织仓库 → Settings → Secrets and variables → Actions → New repository secret；Name 填 `SOURCE_RECORDS_URL`，Value 填原仓库 `waseda-records-data.js` 的 Raw HTTPS 地址。该 URL 不会写进新仓库文件，不会出现在访客浏览器网络请求中；Action 只提取客观的结构化数据后，生成新的 `data/official-records.json`。**不要将这个 URL 放进 README、前端配置或提交历史**。没有 Secret 时继续使用仓库内的历史快照。
6. 在 Actions 页面触发 `Deploy EKIDEN ATLAS (privacy-friendly)`，也可等 `main` 提交自动运行。必须在该工作流的部署结果里看到真实 Pages URL，不能仅根据格式推断网站已上线。
7. **Google 管理员登录**：Supabase Dashboard → Authentication → URL Configuration → Redirect URLs，在保留原站地址的情况下，**新增**实际网站地址，例如 `https://ekiden-atlas.github.io/`。需要 Google OAuth provider 已启用。不要覆盖原 Site URL。
8. 完整权限管理及审计功能仍需独立审阅 `sql/optional-managed-content.sql` 后决定是否执行。**目前未修改生产库**。原站读取新覆盖表的功能也仍需另行批准。

## 合并路径网址改动之后：把 Pages 改成 GitHub Actions

这一步由站长在合并对应拉取请求**之后**手动完成。拉取请求本身不会修改仓库的 Pages 发布源。

2026-12-04 查询到的当前设置仍是：

- **Settings → Pages → Build and deployment → Source** = **Deploy from a branch**
- Branch = `main`，folder = `/ (root)`
- API：`build_type: legacy`，`source.branch: main`，`source.path: /`

`main` 根目录没有 `forum/`、`ekiden/hak/` 这些目录。分支发布发出去的是仓库根，刷新 `/forum/` 或 `/ekiden/hak/` 会得到 GitHub Pages 的 404。构建产物 `dist/` 里才有这些 `index.html`，以及给 `/forum/<话题 uuid>` 用的 `404.html`。

仓库里的 `deploy.yml` 已经会在 `main` 上调用 `upload-pages-artifact` 和 `deploy-pages`。在发布源仍是分支时，GitHub 还会同时跑内置的 `pages-build-deployment`。两次发布后完成的那次会覆盖站点，所以路径网址可能一时能开、一时又 404。把 Source 改成 GitHub Actions 之后，只保留工作流产物这一条发布路径。

合并后请按这个顺序操作：

1. 打开 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。不要选 Deploy from a branch，也不要用 GitHub 建议的新 workflow 覆盖 `.github/workflows/deploy.yml`。
2. 权限已经写在工作流里，不需要把整个仓库的 Actions 令牌改成全局读写：
   - `contents: read`：检出代码。
   - `actions: write`：只在构建作业上，用来上传可下载的产物。
   - `pages: write`：构建作业上传 Pages 产物；部署作业发布站点。
   - `id-token: write`：只在部署作业上，给 `actions/deploy-pages` 申请 OIDC 令牌。
3. 部署环境名是 **`github-pages`**。第一次用 Actions 发布时 GitHub 会创建它。如果组织给这个环境加了保护规则，允许 `main` 向它部署。
4. 改完 Source 后，到 **Actions → Deploy EKIDEN ATLAS (privacy-friendly)**，对 `main` 重新运行。部署结果里要看到 `https://ekiden-atlas.github.io/`。
5. 拉取请求只跑构建作业：测试、生成 `dist/`、上传 Pages 产物和 `pages-artifact-listing`。它不会跑 `deploy-pages`。`actions/configure-pages` 固定 `enablement: false`，避免工作流擅自打开或改掉 Pages。

产物里的静态路由是目录下的真实 `index.html`（首页、选手、赛程、成绩、档案及子页、指南、交流区、投稿、粉丝旧址、隐私、条款、安全、管理、`ekiden/hak|izu|zen`，以及别名 `ekiden/`、`archive/ekiden/`、`history/`）。嵌套页面带 `<base href="/">`，所以从 `/ekiden/hak/` 打开时，`style.css` 和 `js/app.js` 仍指向站点根。课程 JSON 继续用模块里的 `base: '.'`，按 `import.meta.url` 解析，不跟文档地址走。`/forum/<uuid>` 没有对应文件，由根目录 `404.html` 作为单页回退。

## 关于隐私

- 新站的**公开 URL、页面链接、源代码和发布后的资源请求**均不再包含原 GitHub 用户名。
- 完整历史数据由 Action 使用私密仓库 Secret 获取，部署时只上传 `dist/` 静态内容；没有把原 URL 嵌进网页。
- 新建组织并不能保证完全匿名：组织公开成员、Git 提交作者、GitHub 账号关联和 Supabase 项目所有权仍可能暴露身份。请检查 Organization People/member visibility 和 Git 提交邮箱，优先使用 GitHub noreply 地址；原 GitHub 仓库仍然公开。
- 如果未来改用自定义域名，可在 Pages 的 Custom domain 选项绑定；这并不能自动隐藏 GitHub 的公开仓库归属。

## 网站实际 URL

仓库 `ekiden-atlas/ekiden-atlas.github.io` → `https://ekiden-atlas.github.io/`（仅示例；请用实际组织名替换）。

Issue #2 已检入可发布的历史快照。缺少 `SOURCE_RECORDS_URL` 时，构建直接使用该快照，档案的范围和审批说明见 [数据迁移记录](ISSUE-2-DATA-AUDIT.md)。

## Official result import

See `docs/OFFICIAL-RESULT-IMPORT.md`. Production Supabase import-log SQL is optional and must not be applied without approval.
