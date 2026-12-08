# EKIDEN ATLAS 混合架构悬浮 AI 资料助手

EKIDEN ATLAS 的悬浮 AI 资料助手采用 **「本地公开事实检索优先 + 可选无状态 HTTPS 代理增强」** 的混合架构。未配置外部代理时，全部问答在浏览器本地基于本站公开事实数据即时作答，不产生任何第三方 AI API 请求；配置代理后，若代理限流、超时或异常，会自动无感降级回本地直答。

## 架构与边界

1. **只读公开数据，物理隔离 4 位仅管理员可见的 2027 新生**：
   - `js/ai-assistant-core.js` 与 `js/ai-assistant.js` 仅读取公开模块（`js/data.js`、`data/club-diaries.js`、`data/competition-schedule.js`、`data/ekiden-courses.js`、`data/roster.js` 等），**不导入 `js/admin-recruits.js`**，**不查询 `wsd_atlas_recruit_drafts`**，**不读取 DOM 中的私有新生数据**。
   - 公开页面上下文感知仅在 `#athletes?name=...` 与三大驿传页面生效；当 URL 包含 `?recruit=` 时，上下文解析器 `resolvePublicContext()` 直接返回 `null`。
2. **不改动生产 Supabase 与现有 GitHub Actions 工作流**：
   - 无任何数据库表结构、RLS、权限或管理员记录修改。
   - 不改动 `.github/workflows/*.yml`。
3. **懒加载拆分，不影响首屏**：
   - `js/app.js` 仅在用户点击右下角悬浮按钮 `#ai-fab` 时通过动态 `import('./ai-assistant.js')` 加载独立 chunk（`dist/js/ai-assistant-<hash>.js`）。
4. **版权与榜单口径约束**：
   - 部员日记仅提供经官方名册或日志确认为 **長距離ブロック** 的日期、作者与官网外链，绝不复制日志标题或正文。
   - 严格区分 5 种榜单口径，绝不混用或推定未核实排名：
     1. **PB 快照**（基于站点静态快照，非官方队内排名）
     2. **学校纪录**（早稻田大学学校纪录）
     3. **早稻田长距离历代榜**（仅收录长距离项目）
     4. **2026 日本学生年榜**（特定日期赛季年榜快照，非日本学生历代榜）
     5. **World Athletics 积分排名**（按积分计算，非 PB 排名）

## 支持的检索能力

- **简繁日异体字、假名与「々」叠字符匹配**：例如 `铃木` / `鈴木` / `すずき` / `スズキ`、`佐佐木哲` ↔ `佐々木 哲`、`山崎一吹` ↔ `山﨑 一吹`、`大迫杰` ↔ `大迫 傑`。
- **同姓严格消歧**：提问 `铃木` / `鈴木` / `すずき` 时逐位列出 `鈴木 琉胤`、`鈴木 翔瑛`、`鈴木 勇飛` 等人并附一键切换按钮，绝不混淆 PB 或赛果；同样适用于 `山口`、`増子`、`佐々木` 等同姓选手。
- **选手档案与双人对比**：PB 快照、近期公开赛果、三大驿传出战履历与区间荣誉、口径分离的榜单位置、官方长距离日志链接，以及双人对比（如 `鈴木琉胤 vs 増子陽太`）。
- **三大驿传按年份/届数与区间查询**：如 `2026 箱根 4区`、`2026 全日本`、`2026 出云 3区`、`箱根 5区 区间纪录`。
- **近期赛程与官方长距离日志**：检索 `data/competition-schedule.js` 与 `data/club-diaries.js`。

## 可选：部署无状态 Cloudflare Worker 代理

如果不希望引入外部模型费用或依赖，**无需任何部署**，保持 `js/config.js` 中的 `AI_ASSISTANT_ENDPOINT = ''` 即可使用完整本地直答。

若希望启用大模型自然语言润色（仅基于前端检索好的公开事实 JSON 回答），可按以下步骤部署 `workers/ai-assistant/`：

### 1. 选择模型提供方（支持保留智谱，并新增 Google Gemini 免费层与自动故障切换）

`workers/ai-assistant/worker.js` 同时支持两套配置，可**单用任意一个**，也可以**同时配置两个实现自动容灾切换**（例如智谱免费池报 429「用量太大」时，自动切换到 Google Gemini 免费层，两者都不可用再降级回本地直答）：

- **Google Gemini 免费层（新增）**：通过 `GEMINI_API_KEY`（在 [Google AI Studio](https://aistudio.google.com/apikey) 免费申请，无需绑卡）启用，默认调用 `https://generativelanguage.googleapis.com/v1beta/openai` + `gemini-2.5-flash-lite`。
  - 对于 `gemini-2.5-*` 模型，Worker 自动附带 `reasoning_effort: "none"`，避免思考过程占用 `max_tokens` 导致回答截断。
  - 若新账号在 AI Studio 控制台看到更新的免费 Flash-Lite 模型 ID，直接修改 `wrangler.toml` 中的 `GEMINI_MODEL` 即可。
  - Google Gemini 免费层仅适合发送**公开资料**；本站助手已物理隔离 4 位仅管理员可见的 2027 新生，不会发送任何非公开或个人数据。
- **智谱 GLM / DeepSeek / OpenAI（保留原有兼容）**：通过 `AI_API_KEY` + `AI_BASE_URL` + `AI_MODEL` 启用。

| 提供方 | 配置变量 | 端点 / 示例模型 |
| --- | --- | --- |
| 智谱 GLM（原配置保留） | `AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL` | `https://open.bigmodel.cn/api/paas/v4` · `glm-4-flash` |
| **Google Gemini 免费层（新增）** | `GEMINI_API_KEY` / `GEMINI_BASE_URL` / `GEMINI_MODEL` | `https://generativelanguage.googleapis.com/v1beta/openai` · `gemini-2.5-flash-lite` |
| DeepSeek | `AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL` | `https://api.deepseek.com/v1` · `deepseek-chat` |
| OpenAI | `AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL` | `https://api.openai.com/v1` · `gpt-4o-mini` |

### 2. 配置密钥并部署 Worker

```bash
cd workers/ai-assistant

# 仅启用 Google Gemini 免费层：
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy

# 或者同时保留智谱 + 叠加 Gemini 免费层自动切换（任一触发 429 自动切到另一个）：
npx wrangler secret put AI_API_KEY
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy

# 如果希望优先走 Gemini，可在 wrangler.toml 设置 AI_PRIMARY_PROVIDER = "gemini"
# 或部署独立环境：npx wrangler deploy --env gemini
```

> 安全提示：切勿将任何 API Key、`service_role` 或 `sb_secret_*` 写入 `wrangler.toml`、`js/config.js` 或仓库历史。Worker 仅使用 Cloudflare 加密 Secret（`GEMINI_API_KEY` / `AI_API_KEY`）。

### 3. 在前端启用（可选）

部署完成后，将 Worker 的 `https://...workers.dev` 地址填入 `js/config.js`：

```js
export const AI_ASSISTANT_ENDPOINT = 'https://ekiden-atlas-ai-assistant.<your-subdomain>.workers.dev';
```

### 代理安全防护清单

- **Origin 白名单**：默认仅允许 `https://ekiden-atlas.github.io`，拒绝其他来源与无 `Origin` 的跨站请求（返回 `403`）。
- **单 IP 限流**：默认每 60 秒 12 次请求，超限返回 `429` + `Retry-After`，前端自动降级回本地直答。可在 Cloudflare Dashboard 叠加 WAF Rate Limiting 规则实现全局限流。
- **请求体体积限制**：默认最大 `16384` 字节（16 KB），单条问题截断至 300 字符、事实包上限 10,000 字符，超限返回 `413`。
- **防幻觉 System Prompt**：强制模型仅依据随请求发送的公开事实 JSON 作答，禁止编造未收录数据、禁止混淆同姓选手、禁止混用榜单口径、禁止复述日记正文。
