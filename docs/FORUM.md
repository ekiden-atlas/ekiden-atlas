# 交流区

公开地址是 `/forum/`，单条话题是 `/forum/<话题 id>`。刷新话题页时，GitHub Pages 会落到 `404.html`，再由前端根据路径打开该话题。哈希地址 `#forum`、`#forum/<话题 id>` 仍然可用。旧地址 `#fans` 会转到交流区，`#fans?review` 会转到交流区的管理视图（`admin=threads`）。

简体中文称「交流区」，日文称「交流スペース」，繁体中文称「交流區」。游客和已登录用户都可以发帖、回复和点赞，内容立即公开，没有先审后发。管理操作沿用 `wsd_atlas_is_google_admin()`，并在数据库函数里再次检查。

前端在 `js/forum.js`（#284，合并提交 `74f5b408`）。旧的 `fan-board.js` 已移除。路径地址见 #285（`95634cce`）。站点由 GitHub Actions 发布到 GitHub Pages，2026-12-05 已在线上确认 `/forum/` 与 `/forum/<uuid>` 刷新可打开。

## 数据库

共享项目 `oflrjljywtqpgrcetwob` 上已经应用：

- `atlas_forum_v1`（版本 `20261204082935`）：交流区表、函数、默认设置和 RLS。仓库里的 `sql/optional-forum.sql` 是这次迁移的内容副本；文件开头若仍写「未应用」，以本文为准。GitHub Actions 不会执行数据库迁移。
- `atlas_forum_drop_old_fan_posts`（版本 `20261204085331`，2026-12-04 应用）：已删除旧表 `wsd_atlas_fan_posts` 及其 4 个旧函数。`wsd_atlas_fan_profiles` 仍保留，结构未改。话题表上的 `migrated_from_fan_post_id` 列还在，指向旧表的外键已去掉。

## 读写与管理

发帖、回复、点赞、举报、15 分钟内的作者修改和删除，以及管理员的隐藏、置顶、硬删除、举报列表和管理日志，都走 SECURITY DEFINER RPC。`anon` / `authenticated` 对论坛表没有 INSERT / UPDATE / DELETE 授权。列表和正文用已授权列直接读取已公开行，不要选择 `owner_id` 或 `guest_token_hash`。

硬删除会先把正文快照（话题含全部回复，回复含子回复）写入 `wsd_atlas_forum_moderation_log`，再删掉线上行；点赞和举报随外键级联删除，日志保留。作者自己在 15 分钟内删除不会留下快照。若已有别人的回复或子回复，禁止自删。

举报达到默认 3 个不同身份的 open 记录后会自动隐藏，并在管理日志记一条 `auto_hide`。管理员取消隐藏时，会把该条上仍为 open 的举报标成 reviewed。

分类只能是 `hak` / `izu` / `zen` / `athletes` / `chat`。另有已停用的 `archive` 分类，供旧留言迁移使用；应用时旧板是 0 条，没有可迁移内容。

游客须传 `guest_token`（前端存在 localStorage 的随机串，至少 32 个字母或数字，最长 128）。已登录时身份以 `auth.uid()` 为准，token 会被忽略。

错误码：`42501` 未授权，`22023` 参数不合法或超过 15 分钟编辑窗，`54000` 触发频率限制，`23505` 已经举报过。

### 公开 RPC（授权给 `anon` 和 `authenticated`）

1. `wsd_atlas_submit_forum_thread(public_name text, thread_title text, thread_body text, thread_category text, guest_token text default null, mention_athlete text default null, mention_ekiden text default null, mention_leg smallint default null) returns uuid`
   分类只能是 `hak` / `izu` / `zen` / `athletes` / `chat`。署名 1–24 字，标题 1–80 字，正文 1–4000 字。立即公开，返回新话题 id。

2. `wsd_atlas_submit_forum_reply(public_name text, target_thread uuid, reply_body text, guest_token text default null, reply_parent uuid default null, reply_quote uuid default null) returns uuid`
   正文 1–2000 字。只能回复已公开的话题。

3. `wsd_atlas_toggle_forum_like(guest_token text default null, target_thread uuid default null, target_reply uuid default null) returns boolean`
   `target_thread` 和 `target_reply` 必须恰好一个非空。返回 `true` 表示现在是已赞，`false` 表示已取消。只能给已公开的内容点赞。

4. `wsd_atlas_submit_forum_report(report_reason text, guest_token text default null, target_thread uuid default null, target_reply uuid default null) returns uuid`
   理由 1–500 字。同一身份对同一条只能报一次。可能触发自动隐藏；前端应重新拉取该条状态。

5. `wsd_atlas_edit_forum_thread(target uuid, thread_title text, thread_body text, guest_token text default null, thread_category text default null, mention_athlete text default null, mention_ekiden text default null, mention_leg smallint default null) returns void`
   仅作者本人，且须在创建后 15 分钟内。分类不能改成 `archive`。

6. `wsd_atlas_edit_forum_reply(target uuid, reply_body text, guest_token text default null) returns void`
   同样限作者、15 分钟。

7. `wsd_atlas_delete_forum_thread(target uuid, guest_token text default null) returns void`
   限作者、15 分钟，且没有别人的回复。自己的回复会随话题一起删掉。没有管理快照。

8. `wsd_atlas_delete_forum_reply(target uuid, guest_token text default null) returns void`
   限作者、15 分钟，且没有别人的子回复。自己的子回复会级联删除。没有管理快照。

9. `wsd_atlas_forum_liked_ids(guest_token text default null, thread_ids uuid[] default '{}', reply_ids uuid[] default '{}') returns table(thread_id uuid, reply_id uuid)`
   返回当前身份在给定 id 里已经点过赞的项。客户端对 likes 表没有 SELECT。

公开可读列：

- 话题：`id, category_id, nickname, title, body, status, hidden_reason, pinned, reply_count, like_count, last_activity_at, athlete_key, ekiden_id, leg_no, created_at, updated_at`
- 回复：`id, thread_id, parent_id, quote_reply_id, nickname, body, status, hidden_reason, like_count, created_at, updated_at`
- 分类：整表

### 管理 RPC（只授权给 `authenticated`，函数内再检查 `wsd_atlas_is_google_admin()`）

管理员也可以用上面的表 SELECT：额外的 RLS 允许看到隐藏行。举报、设置和审计日志没有表授权，必须走 RPC。

10. `wsd_atlas_moderate_forum_thread(target uuid, new_status text default null, make_pinned boolean default null, reason text default null) returns void`
    `new_status` 为 `published` 或 `hidden`，可与 `make_pinned` 同时传。取消隐藏时会把该话题上 open 的举报标为 reviewed。

11. `wsd_atlas_moderate_forum_reply(target uuid, new_status text, reason text default null) returns void`
    `new_status` 为 `published` 或 `hidden`。

12. `wsd_atlas_admin_delete_forum_thread(target uuid, reason text default null) returns void`
    先把话题及全部回复的快照写入日志，再硬删除话题；回复、赞、举报级联删除，日志保留。

13. `wsd_atlas_admin_delete_forum_reply(target uuid, reason text default null) returns void`
    先快照该回复及其子回复，再硬删除；子回复、赞、举报级联删除，日志保留。

14. `wsd_atlas_admin_list_forum_moderation_log(page_size integer default 20, page_offset integer default 0, filter_action text default null, filter_item_type text default null) returns table(id uuid, action text, item_type text, item_id uuid, admin_user_id uuid, admin_email text, reason text, snapshot jsonb, created_at timestamptz, total_count bigint)`
    `page_size` 限制在 1–50。`filter_action`：`hide` / `unhide` / `pin` / `unpin` / `delete` / `auto_hide`。`filter_item_type`：`thread` / `reply`。快照里不含游客 token，但含 `owner_id` 和正文，仅供后台展示。

15. `wsd_atlas_admin_list_forum_reports(page_size integer default 20, page_offset integer default 0, filter_status text default 'open') returns table(id uuid, thread_id uuid, reply_id uuid, reason text, status text, created_at timestamptz, has_account boolean, total_count bigint)`
    `filter_status`：`open` / `reviewed` / `dismissed`。不返回举报人 id 或 token。

16. `wsd_atlas_admin_list_forum_settings() returns table(key text, value_int integer)`

17. `wsd_atlas_admin_set_forum_setting(setting_key text, setting_value integer) returns void`
    只能改已有键，数值范围由设置表的 check 约束限制。

## 防刷限制

默认值写在 `wsd_atlas_forum_settings`，管理员可用 RPC 调整：

| 键 | 默认 | 含义 |
| --- | --- | --- |
| `write_limit_10min` | 5 | 每个身份或每个 IP，10 分钟内最多 5 次发帖或回复 |
| `write_limit_hour` | 30 | 每个身份或每个 IP，1 小时内最多 30 次发帖或回复 |
| `like_limit_10min` | 30 | 点赞（取消赞不计入） |
| `like_limit_hour` | 120 | 点赞 |
| `report_limit_10min` | 5 | 举报 |
| `report_limit_hour` | 20 | 举报 |
| `auto_hide_report_threshold` | 3 | 多少个不同身份的 open 举报后自动隐藏 |
| `edit_window_minutes` | 15 | 作者可编辑 / 自删的时间 |

计数维度是「游客 token 或登录用户 id」，以及（在能取到请求 IP 时）「请求 IP」。任一维度超过上限都会被拒。被拒绝的请求会回滚，不计入限额。

## 回滚

回滚交流区会删掉论坛的表、函数和管理日志，**无法恢复已发布的内容和快照**。执行前需要备份，并且需要站长确认，不要自动执行。`wsd_atlas_fan_posts` 已经删除，回滚后不会自动恢复旧留言板；前端也已经改为交流区，回滚数据库后页面会报错，需要另外处理入口。

要撤销 `atlas_forum_v1`，在确认备份后删除这些表（及其函数）：`wsd_atlas_forum_moderation_log`、`wsd_atlas_forum_rate_events`、`wsd_atlas_forum_reports`、`wsd_atlas_forum_likes`、`wsd_atlas_forum_replies`、`wsd_atlas_forum_threads`、`wsd_atlas_forum_settings`、`wsd_atlas_forum_categories`。不要删除仍保留的 `wsd_atlas_fan_profiles`。
