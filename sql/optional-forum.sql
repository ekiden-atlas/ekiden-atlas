-- =============================================================================
-- FINAL migration draft for the Atlas forum (交流区 / 交流スペース / 交流區).
--
-- NOT APPLIED. Do not run this against the shared Supabase project
-- oflrjljywtqpgrcetwob, and do not treat this file as a committed migration.
-- Apply only after the owner's explicit written approval, after reviewing
-- /workspace/ekiden-drafts/forum-NOTES.md (rollback, test plan, RPC list).
--
-- Owner decisions locked in this file:
--   * Name is a frontend concern: 交流区 / 交流スペース / 交流區.
--   * Guests and signed-in users can post, reply, and like. No login required.
--   * Posts and replies are published immediately. No pre-moderation queue.
--   * Moderation is reports + admin hide / unhide / pin / unpin / hard delete.
--   * Admin helper remains public.wsd_atlas_is_google_admin().
--   * Guest writes go only through SECURITY DEFINER RPCs, never table grants.
--
-- This script must not:
--   * drop or alter wsd_atlas_fan_posts / wsd_atlas_fan_profiles
--   * change wsd_community_admins or wsd_atlas_admins membership
--   * change Google OAuth settings
--   * rewrite policies on unrelated legacy tables
-- =============================================================================

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $guard$
begin
  if to_regprocedure('public.wsd_atlas_is_google_admin()') is null then
    raise exception 'wsd_atlas_is_google_admin() is missing' using errcode = '42501';
  end if;
  if to_regprocedure('extensions.digest(text,text)') is null then
    raise exception 'extensions.digest(text,text) is missing (pgcrypto)' using errcode = '42501';
  end if;
end;
$guard$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.wsd_atlas_forum_categories (
  id text primary key
    check (id in ('hak','izu','zen','athletes','chat','archive')),
  sort_order smallint not null,
  -- Labels live in the frontend i18n files (zh / ja / zh-Hant).
  retired boolean not null default false
);

insert into public.wsd_atlas_forum_categories(id,sort_order,retired) values
  ('hak',10,false),
  ('izu',20,false),
  ('zen',30,false),
  ('athletes',40,false),
  ('chat',50,false),
  ('archive',90,true);

create table public.wsd_atlas_forum_settings (
  key text primary key,
  value_int integer not null,
  check (
    (key = 'auto_hide_report_threshold' and value_int between 1 and 20)
    or (key = 'write_limit_10min' and value_int between 1 and 50)
    or (key = 'write_limit_hour' and value_int between 1 and 200)
    or (key = 'like_limit_10min' and value_int between 1 and 200)
    or (key = 'like_limit_hour' and value_int between 1 and 1000)
    or (key = 'report_limit_10min' and value_int between 1 and 50)
    or (key = 'report_limit_hour' and value_int between 1 and 200)
    or (key = 'edit_window_minutes' and value_int between 1 and 1440)
  )
);

insert into public.wsd_atlas_forum_settings(key,value_int) values
  ('auto_hide_report_threshold', 3),
  ('write_limit_10min', 5),
  ('write_limit_hour', 30),
  ('like_limit_10min', 30),
  ('like_limit_hour', 120),
  ('report_limit_10min', 5),
  ('report_limit_hour', 20),
  ('edit_window_minutes', 15);

create table public.wsd_atlas_forum_threads (
  id uuid primary key default gen_random_uuid(),
  category_id text not null references public.wsd_atlas_forum_categories(id),
  owner_id uuid references auth.users(id) on delete set null,
  guest_token_hash bytea,
  nickname text not null
    check (char_length(nickname) between 1 and 24 and nickname ~ '[^[:space:]]'),
  title text not null
    check (char_length(title) between 1 and 80 and title ~ '[^[:space:]]'),
  body text not null
    check (char_length(body) between 1 and 4000 and body ~ '[^[:space:]]'),
  status text not null default 'published'
    check (status in ('published','hidden')),
  hidden_reason text check (hidden_reason is null or hidden_reason in ('admin','reports')),
  pinned boolean not null default false,
  reply_count integer not null default 0 check (reply_count >= 0),
  like_count integer not null default 0 check (like_count >= 0),
  last_activity_at timestamptz not null default now(),
  athlete_key text check (athlete_key is null or char_length(athlete_key) between 1 and 80),
  ekiden_id text check (ekiden_id is null or ekiden_id in ('hak','izu','zen')),
  leg_no smallint check (leg_no is null or leg_no between 1 and 10),
  migrated_from_fan_post_id uuid unique
    references public.wsd_atlas_fan_posts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (owner_id is not null and guest_token_hash is null)
    or (owner_id is null and guest_token_hash is not null)
  )
);

create index wsd_atlas_forum_threads_feed_idx
  on public.wsd_atlas_forum_threads (status, pinned desc, last_activity_at desc, id desc);
create index wsd_atlas_forum_threads_popular_idx
  on public.wsd_atlas_forum_threads (status, like_count desc, last_activity_at desc);
create index wsd_atlas_forum_threads_category_idx
  on public.wsd_atlas_forum_threads (category_id, status, pinned desc, last_activity_at desc);
create index wsd_atlas_forum_threads_owner_idx
  on public.wsd_atlas_forum_threads (owner_id);
create index wsd_atlas_forum_threads_token_idx
  on public.wsd_atlas_forum_threads (guest_token_hash);

create table public.wsd_atlas_forum_replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.wsd_atlas_forum_threads(id) on delete cascade,
  -- Nested replies are deleted with their parent. Quote links are cleared.
  parent_id uuid references public.wsd_atlas_forum_replies(id) on delete cascade,
  quote_reply_id uuid references public.wsd_atlas_forum_replies(id) on delete set null,
  owner_id uuid references auth.users(id) on delete set null,
  guest_token_hash bytea,
  nickname text not null
    check (char_length(nickname) between 1 and 24 and nickname ~ '[^[:space:]]'),
  body text not null
    check (char_length(body) between 1 and 2000 and body ~ '[^[:space:]]'),
  status text not null default 'published'
    check (status in ('published','hidden')),
  hidden_reason text check (hidden_reason is null or hidden_reason in ('admin','reports')),
  like_count integer not null default 0 check (like_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (owner_id is not null and guest_token_hash is null)
    or (owner_id is null and guest_token_hash is not null)
  )
);

create index wsd_atlas_forum_replies_thread_idx
  on public.wsd_atlas_forum_replies (thread_id, created_at, id);
create index wsd_atlas_forum_replies_parent_idx
  on public.wsd_atlas_forum_replies (parent_id);
create index wsd_atlas_forum_replies_status_idx
  on public.wsd_atlas_forum_replies (status, created_at desc);
create index wsd_atlas_forum_replies_owner_idx
  on public.wsd_atlas_forum_replies (owner_id);
create index wsd_atlas_forum_replies_token_idx
  on public.wsd_atlas_forum_replies (guest_token_hash);

create table public.wsd_atlas_forum_likes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  guest_token_hash bytea,
  thread_id uuid references public.wsd_atlas_forum_threads(id) on delete cascade,
  reply_id uuid references public.wsd_atlas_forum_replies(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (
    (thread_id is not null and reply_id is null)
    or (thread_id is null and reply_id is not null)
  ),
  check (
    (owner_id is not null and guest_token_hash is null)
    or (owner_id is null and guest_token_hash is not null)
  )
);

create unique index wsd_atlas_forum_likes_user_thread_uniq
  on public.wsd_atlas_forum_likes (owner_id, thread_id)
  where owner_id is not null and thread_id is not null;
create unique index wsd_atlas_forum_likes_user_reply_uniq
  on public.wsd_atlas_forum_likes (owner_id, reply_id)
  where owner_id is not null and reply_id is not null;
create unique index wsd_atlas_forum_likes_guest_thread_uniq
  on public.wsd_atlas_forum_likes (guest_token_hash, thread_id)
  where guest_token_hash is not null and thread_id is not null;
create unique index wsd_atlas_forum_likes_guest_reply_uniq
  on public.wsd_atlas_forum_likes (guest_token_hash, reply_id)
  where guest_token_hash is not null and reply_id is not null;

create table public.wsd_atlas_forum_reports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  guest_token_hash bytea,
  thread_id uuid references public.wsd_atlas_forum_threads(id) on delete cascade,
  reply_id uuid references public.wsd_atlas_forum_replies(id) on delete cascade,
  reason text not null
    check (char_length(reason) between 1 and 500 and reason ~ '[^[:space:]]'),
  status text not null default 'open' check (status in ('open','reviewed','dismissed')),
  created_at timestamptz not null default now(),
  check (
    (thread_id is not null and reply_id is null)
    or (thread_id is null and reply_id is not null)
  ),
  check (
    (owner_id is not null and guest_token_hash is null)
    or (owner_id is null and guest_token_hash is not null)
  )
);

create unique index wsd_atlas_forum_reports_user_thread_uniq
  on public.wsd_atlas_forum_reports (owner_id, thread_id)
  where owner_id is not null and thread_id is not null;
create unique index wsd_atlas_forum_reports_user_reply_uniq
  on public.wsd_atlas_forum_reports (owner_id, reply_id)
  where owner_id is not null and reply_id is not null;
create unique index wsd_atlas_forum_reports_guest_thread_uniq
  on public.wsd_atlas_forum_reports (guest_token_hash, thread_id)
  where guest_token_hash is not null and thread_id is not null;
create unique index wsd_atlas_forum_reports_guest_reply_uniq
  on public.wsd_atlas_forum_reports (guest_token_hash, reply_id)
  where guest_token_hash is not null and reply_id is not null;
create index wsd_atlas_forum_reports_open_idx
  on public.wsd_atlas_forum_reports (status, created_at desc);
create index wsd_atlas_forum_reports_thread_idx
  on public.wsd_atlas_forum_reports (thread_id, status);
create index wsd_atlas_forum_reports_reply_idx
  on public.wsd_atlas_forum_reports (reply_id, status);

create table public.wsd_atlas_forum_rate_events (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('write','like','report')),
  actor_hash bytea not null,
  ip_hash bytea,
  created_at timestamptz not null default now()
);

create index wsd_atlas_forum_rate_actor_idx
  on public.wsd_atlas_forum_rate_events (kind, actor_hash, created_at desc);
create index wsd_atlas_forum_rate_ip_idx
  on public.wsd_atlas_forum_rate_events (kind, ip_hash, created_at desc);

create table public.wsd_atlas_forum_moderation_log (
  id uuid primary key default gen_random_uuid(),
  action text not null
    check (action in ('hide','unhide','pin','unpin','delete','auto_hide')),
  item_type text not null check (item_type in ('thread','reply')),
  item_id uuid not null,
  admin_user_id uuid references auth.users(id) on delete set null,
  admin_email text,
  reason text check (reason is null or char_length(reason) <= 500),
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);

create index wsd_atlas_forum_moderation_log_feed_idx
  on public.wsd_atlas_forum_moderation_log (created_at desc, id desc);
create index wsd_atlas_forum_moderation_log_action_idx
  on public.wsd_atlas_forum_moderation_log (action, created_at desc);
create index wsd_atlas_forum_moderation_log_item_idx
  on public.wsd_atlas_forum_moderation_log (item_type, item_id, created_at desc);

-- ---------------------------------------------------------------------------
-- RLS and grants: no direct writes for anon / authenticated.
-- Public SELECT is only the safe columns of visible (published) rows.
-- Admins may SELECT hidden thread/reply rows of those same columns.
-- Reports, likes, rate events, settings, and the moderation log have no
-- client table grants; they are reached only through RPCs.
-- ---------------------------------------------------------------------------

alter table public.wsd_atlas_forum_categories enable row level security;
alter table public.wsd_atlas_forum_settings enable row level security;
alter table public.wsd_atlas_forum_threads enable row level security;
alter table public.wsd_atlas_forum_replies enable row level security;
alter table public.wsd_atlas_forum_likes enable row level security;
alter table public.wsd_atlas_forum_reports enable row level security;
alter table public.wsd_atlas_forum_rate_events enable row level security;
alter table public.wsd_atlas_forum_moderation_log enable row level security;

revoke all on
  public.wsd_atlas_forum_categories,
  public.wsd_atlas_forum_settings,
  public.wsd_atlas_forum_threads,
  public.wsd_atlas_forum_replies,
  public.wsd_atlas_forum_likes,
  public.wsd_atlas_forum_reports,
  public.wsd_atlas_forum_rate_events,
  public.wsd_atlas_forum_moderation_log
from public, anon, authenticated;

grant select on public.wsd_atlas_forum_categories to anon, authenticated;

grant select (
  id, category_id, nickname, title, body, status, hidden_reason, pinned,
  reply_count, like_count, last_activity_at,
  athlete_key, ekiden_id, leg_no, created_at, updated_at
) on public.wsd_atlas_forum_threads to anon, authenticated;

grant select (
  id, thread_id, parent_id, quote_reply_id, nickname, body,
  status, hidden_reason, like_count, created_at, updated_at
) on public.wsd_atlas_forum_replies to anon, authenticated;

create policy forum_category_read on public.wsd_atlas_forum_categories
  for select to anon, authenticated using (true);

create policy forum_thread_public on public.wsd_atlas_forum_threads
  for select to anon, authenticated
  using (status = 'published');

create policy forum_thread_admin_read on public.wsd_atlas_forum_threads
  for select to authenticated
  using ((select public.wsd_atlas_is_google_admin()));

create policy forum_reply_public on public.wsd_atlas_forum_replies
  for select to anon, authenticated
  using (
    status = 'published'
    and exists (
      select 1 from public.wsd_atlas_forum_threads t
      where t.id = thread_id and t.status = 'published'
    )
  );

create policy forum_reply_admin_read on public.wsd_atlas_forum_replies
  for select to authenticated
  using ((select public.wsd_atlas_is_google_admin()));

-- ---------------------------------------------------------------------------
-- Internal helpers and triggers (no client EXECUTE grant)
-- ---------------------------------------------------------------------------

create function public.wsd_atlas_forum_reply_guard()
returns trigger language plpgsql security invoker set search_path = '' as $function$
declare
  parent_parent uuid;
  parent_thread uuid;
begin
  if new.parent_id is not null then
    select r.parent_id, r.thread_id into parent_parent, parent_thread
    from public.wsd_atlas_forum_replies r where r.id = new.parent_id;
    if parent_thread is null or parent_thread is distinct from new.thread_id then
      raise exception 'parent reply must belong to the same thread' using errcode = '23514';
    end if;
    if parent_parent is not null then
      raise exception 'replies may nest only one level' using errcode = '23514';
    end if;
  end if;
  if new.quote_reply_id is not null then
    if not exists (
      select 1 from public.wsd_atlas_forum_replies r
      where r.id = new.quote_reply_id and r.thread_id = new.thread_id
    ) then
      raise exception 'quoted reply must belong to the same thread' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$function$;
revoke all on function public.wsd_atlas_forum_reply_guard() from public, anon, authenticated;
create trigger wsd_atlas_forum_reply_guard
  before insert or update of parent_id, quote_reply_id, thread_id
  on public.wsd_atlas_forum_replies
  for each row execute function public.wsd_atlas_forum_reply_guard();

create function public.wsd_atlas_forum_touch_thread()
returns trigger language plpgsql security invoker set search_path = '' as $function$
begin
  if tg_op = 'INSERT' and new.status = 'published' then
    update public.wsd_atlas_forum_threads
      set reply_count = reply_count + 1,
          last_activity_at = greatest(last_activity_at, new.created_at)
      where id = new.thread_id;
  elsif tg_op = 'UPDATE' and old.status is distinct from new.status then
    update public.wsd_atlas_forum_threads
      set reply_count = reply_count
          + case when new.status = 'published' then 1 else 0 end
          - case when old.status = 'published' then 1 else 0 end,
          last_activity_at = case
            when new.status = 'published' then greatest(last_activity_at, new.created_at)
            else last_activity_at
          end
      where id = new.thread_id;
  elsif tg_op = 'DELETE' and old.status = 'published' then
    update public.wsd_atlas_forum_threads
      set reply_count = greatest(reply_count - 1, 0)
      where id = old.thread_id;
  end if;
  return null;
end;
$function$;
revoke all on function public.wsd_atlas_forum_touch_thread() from public, anon, authenticated;
create trigger wsd_atlas_forum_touch_thread
  after insert or update of status or delete
  on public.wsd_atlas_forum_replies
  for each row execute function public.wsd_atlas_forum_touch_thread();

create function public.wsd_atlas_forum_touch_likes()
returns trigger language plpgsql security invoker set search_path = '' as $function$
begin
  if tg_op = 'INSERT' then
    if new.thread_id is not null then
      update public.wsd_atlas_forum_threads
        set like_count = like_count + 1 where id = new.thread_id;
    else
      update public.wsd_atlas_forum_replies
        set like_count = like_count + 1 where id = new.reply_id;
    end if;
    return new;
  end if;
  if old.thread_id is not null then
    update public.wsd_atlas_forum_threads
      set like_count = greatest(like_count - 1, 0) where id = old.thread_id;
  else
    update public.wsd_atlas_forum_replies
      set like_count = greatest(like_count - 1, 0) where id = old.reply_id;
  end if;
  return old;
end;
$function$;
revoke all on function public.wsd_atlas_forum_touch_likes() from public, anon, authenticated;
create trigger wsd_atlas_forum_touch_likes
  after insert or delete on public.wsd_atlas_forum_likes
  for each row execute function public.wsd_atlas_forum_touch_likes();

-- Prefer cf-connecting-ip on hosted Supabase: the edge sets it and a
-- client-supplied value is rejected. Do not use the first hop of
-- x-forwarded-for; callers can prepend an address. If the header is
-- missing (local or self-hosted without that header), return null and
-- skip the IP half of the rate limit, relying on the guest token or
-- signed-in user id instead.
create function public.wsd_atlas_forum_request_ip()
returns text language plpgsql stable security invoker set search_path = '' as $function$
declare
  headers jsonb;
  ip text;
begin
  begin
    headers := current_setting('request.headers', true)::jsonb;
  exception when others then
    return null;
  end;
  if headers is null then
    return null;
  end if;
  ip := nullif(btrim(coalesce(headers->>'cf-connecting-ip','')), '');
  if ip is null then
    return null;
  end if;
  if char_length(ip) between 2 and 45 and ip ~ '^[0-9a-fA-F.:]+$' then
    return ip;
  end if;
  return null;
end;
$function$;
revoke all on function public.wsd_atlas_forum_request_ip() from public, anon, authenticated;

create function public.wsd_atlas_forum_hash_text(p_kind text, p_value text)
returns bytea language sql immutable security invoker set search_path = '' as $function$
  select extensions.digest('atlas-forum-v1|' || p_kind || '|' || p_value, 'sha256');
$function$;
revoke all on function public.wsd_atlas_forum_hash_text(text,text) from public, anon, authenticated;

create function public.wsd_atlas_forum_guest_token_hash(p_token text)
returns bytea language plpgsql stable security invoker set search_path = '' as $function$
begin
  if p_token is null
     or p_token !~ '^[A-Za-z0-9-]{32,128}$'
     or char_length(replace(p_token, '-', '')) < 32 then
    raise exception 'Invalid guest token' using errcode = '22023';
  end if;
  return public.wsd_atlas_forum_hash_text('guest', p_token);
end;
$function$;
revoke all on function public.wsd_atlas_forum_guest_token_hash(text) from public, anon, authenticated;

create function public.wsd_atlas_forum_setting(p_key text, p_default integer)
returns integer language sql stable security definer set search_path = '' as $function$
  select coalesce(
    (select s.value_int from public.wsd_atlas_forum_settings s where s.key = p_key),
    p_default
  );
$function$;
revoke all on function public.wsd_atlas_forum_setting(text,integer) from public, anon, authenticated;

create function public.wsd_atlas_forum_assert_rate(p_kind text, p_actor_hash bytea)
returns void language plpgsql security definer set search_path = '' as $function$
declare
  v_ip text := public.wsd_atlas_forum_request_ip();
  v_ip_hash bytea;
  n10 integer;
  n60 integer;
  lim10 integer;
  lim60 integer;
begin
  if p_kind = 'write' then
    lim10 := public.wsd_atlas_forum_setting('write_limit_10min', 5);
    lim60 := public.wsd_atlas_forum_setting('write_limit_hour', 30);
  elsif p_kind = 'like' then
    lim10 := public.wsd_atlas_forum_setting('like_limit_10min', 30);
    lim60 := public.wsd_atlas_forum_setting('like_limit_hour', 120);
  elsif p_kind = 'report' then
    lim10 := public.wsd_atlas_forum_setting('report_limit_10min', 5);
    lim60 := public.wsd_atlas_forum_setting('report_limit_hour', 20);
  else
    raise exception 'Invalid rate kind' using errcode = '22023';
  end if;

  if v_ip is not null then
    v_ip_hash := public.wsd_atlas_forum_hash_text('ip', v_ip);
  end if;

  delete from public.wsd_atlas_forum_rate_events
    where created_at < now() - interval '2 days';

  insert into public.wsd_atlas_forum_rate_events(kind, actor_hash, ip_hash)
    values (p_kind, p_actor_hash, v_ip_hash);

  select count(*) into n10 from public.wsd_atlas_forum_rate_events e
    where e.kind = p_kind and e.actor_hash = p_actor_hash
      and e.created_at > now() - interval '10 minutes';
  select count(*) into n60 from public.wsd_atlas_forum_rate_events e
    where e.kind = p_kind and e.actor_hash = p_actor_hash
      and e.created_at > now() - interval '1 hour';
  if n10 > lim10 or n60 > lim60 then
    raise exception 'Too many requests, please wait' using errcode = '54000';
  end if;

  if v_ip_hash is not null then
    select count(*) into n10 from public.wsd_atlas_forum_rate_events e
      where e.kind = p_kind and e.ip_hash = v_ip_hash
        and e.created_at > now() - interval '10 minutes';
    select count(*) into n60 from public.wsd_atlas_forum_rate_events e
      where e.kind = p_kind and e.ip_hash = v_ip_hash
        and e.created_at > now() - interval '1 hour';
    if n10 > lim10 or n60 > lim60 then
      raise exception 'Too many requests, please wait' using errcode = '54000';
    end if;
  end if;
end;
$function$;
revoke all on function public.wsd_atlas_forum_assert_rate(text,bytea) from public, anon, authenticated;

-- Actor identity: a signed-in user is keyed by auth.uid(). A guest must
-- pass a client-generated token (stored in localStorage by the frontend).
create function public.wsd_atlas_forum_actor(p_guest_token text)
returns table(owner_id uuid, token_hash bytea, actor_hash bytea)
language plpgsql stable security invoker set search_path = '' as $function$
declare
  v_uid uuid := auth.uid();
  v_hash bytea;
begin
  if v_uid is not null then
    owner_id := v_uid;
    token_hash := null;
    actor_hash := public.wsd_atlas_forum_hash_text('user', v_uid::text);
    return next;
    return;
  end if;
  v_hash := public.wsd_atlas_forum_guest_token_hash(p_guest_token);
  owner_id := null;
  token_hash := v_hash;
  actor_hash := v_hash;
  return next;
end;
$function$;
revoke all on function public.wsd_atlas_forum_actor(text) from public, anon, authenticated;

create function public.wsd_atlas_forum_assert_own_recent(
  p_guest_token text,
  p_owner_id uuid,
  p_token_hash bytea,
  p_created_at timestamptz
) returns void language plpgsql stable security invoker set search_path = '' as $function$
declare
  actor record;
  window_mins integer;
begin
  select * into actor from public.wsd_atlas_forum_actor(p_guest_token);
  if actor.owner_id is not null then
    if p_owner_id is distinct from actor.owner_id then
      raise exception 'not authorized' using errcode = '42501';
    end if;
  else
    if p_token_hash is distinct from actor.token_hash then
      raise exception 'not authorized' using errcode = '42501';
    end if;
  end if;
  window_mins := public.wsd_atlas_forum_setting('edit_window_minutes', 15);
  if now() > p_created_at + make_interval(mins => window_mins) then
    raise exception 'Edit window has expired' using errcode = '22023';
  end if;
end;
$function$;
revoke all on function public.wsd_atlas_forum_assert_own_recent(text,uuid,bytea,timestamptz)
  from public, anon, authenticated;

create function public.wsd_atlas_forum_require_admin()
returns void language plpgsql stable security invoker set search_path = '' as $function$
begin
  if not public.wsd_atlas_is_google_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
end;
$function$;
revoke all on function public.wsd_atlas_forum_require_admin() from public, anon, authenticated;

create function public.wsd_atlas_forum_admin_email()
returns text language sql stable security definer set search_path = '' as $function$
  select u.email
  from auth.users u
  where u.id = (select auth.uid());
$function$;
revoke all on function public.wsd_atlas_forum_admin_email() from public, anon, authenticated;

create function public.wsd_atlas_forum_write_moderation_log(
  p_action text,
  p_item_type text,
  p_item_id uuid,
  p_reason text,
  p_snapshot jsonb,
  p_as_admin boolean
) returns void language plpgsql security definer set search_path = '' as $function$
begin
  insert into public.wsd_atlas_forum_moderation_log(
    action, item_type, item_id, admin_user_id, admin_email, reason, snapshot
  ) values (
    p_action,
    p_item_type,
    p_item_id,
    case when p_as_admin then auth.uid() else null end,
    case when p_as_admin then public.wsd_atlas_forum_admin_email() else null end,
    nullif(trim(coalesce(p_reason,'')), ''),
    coalesce(p_snapshot, '{}'::jsonb)
  );
end;
$function$;
revoke all on function public.wsd_atlas_forum_write_moderation_log(text,text,uuid,text,jsonb,boolean)
  from public, anon, authenticated;

create function public.wsd_atlas_forum_thread_snapshot(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $function$
  select jsonb_build_object(
    'thread', to_jsonb(t) - 'guest_token_hash',
    'replies', coalesce((
      select jsonb_agg(to_jsonb(r) - 'guest_token_hash' order by r.created_at, r.id)
      from public.wsd_atlas_forum_replies r
      where r.thread_id = t.id
    ), '[]'::jsonb)
  )
  from public.wsd_atlas_forum_threads t
  where t.id = p_id;
$function$;
revoke all on function public.wsd_atlas_forum_thread_snapshot(uuid) from public, anon, authenticated;

create function public.wsd_atlas_forum_reply_snapshot(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $function$
  select jsonb_build_object(
    'reply', to_jsonb(r) - 'guest_token_hash',
    'child_replies', coalesce((
      select jsonb_agg(to_jsonb(c) - 'guest_token_hash' order by c.created_at, c.id)
      from public.wsd_atlas_forum_replies c
      where c.parent_id = r.id
    ), '[]'::jsonb)
  )
  from public.wsd_atlas_forum_replies r
  where r.id = p_id;
$function$;
revoke all on function public.wsd_atlas_forum_reply_snapshot(uuid) from public, anon, authenticated;

create function public.wsd_atlas_forum_maybe_autohide(p_thread uuid, p_reply uuid)
returns void language plpgsql security definer set search_path = '' as $function$
declare
  n integer;
  threshold integer := public.wsd_atlas_forum_setting('auto_hide_report_threshold', 3);
  snap jsonb;
begin
  if p_thread is not null then
    select count(*) into n
    from public.wsd_atlas_forum_reports r
    where r.thread_id = p_thread and r.status = 'open';
    if n >= threshold then
      update public.wsd_atlas_forum_threads
        set status = 'hidden', hidden_reason = 'reports'
        where id = p_thread and status = 'published';
      if found then
        snap := public.wsd_atlas_forum_thread_snapshot(p_thread);
        perform public.wsd_atlas_forum_write_moderation_log(
          'auto_hide', 'thread', p_thread,
          'Reached report threshold', snap, false
        );
      end if;
    end if;
  elsif p_reply is not null then
    select count(*) into n
    from public.wsd_atlas_forum_reports r
    where r.reply_id = p_reply and r.status = 'open';
    if n >= threshold then
      update public.wsd_atlas_forum_replies
        set status = 'hidden', hidden_reason = 'reports'
        where id = p_reply and status = 'published';
      if found then
        snap := public.wsd_atlas_forum_reply_snapshot(p_reply);
        perform public.wsd_atlas_forum_write_moderation_log(
          'auto_hide', 'reply', p_reply,
          'Reached report threshold', snap, false
        );
      end if;
    end if;
  end if;
end;
$function$;
revoke all on function public.wsd_atlas_forum_maybe_autohide(uuid,uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Public RPCs (anon + authenticated)
-- ---------------------------------------------------------------------------

create function public.wsd_atlas_submit_forum_thread(
  public_name text,
  thread_title text,
  thread_body text,
  thread_category text,
  guest_token text default null,
  mention_athlete text default null,
  mention_ekiden text default null,
  mention_leg smallint default null
) returns uuid language plpgsql security definer set search_path = '' as $function$
declare
  actor record;
  new_id uuid;
  name text := trim(public_name);
begin
  select * into actor from public.wsd_atlas_forum_actor(guest_token);
  perform public.wsd_atlas_forum_assert_rate('write', actor.actor_hash);
  if name is null or char_length(name) not between 1 and 24 or name !~ '[^[:space:]]'
     or thread_title is null or char_length(trim(thread_title)) not between 1 and 80
     or thread_body is null or char_length(trim(thread_body)) not between 1 and 4000
     or thread_category not in ('hak','izu','zen','athletes','chat') then
    raise exception 'Invalid thread' using errcode = '22023';
  end if;
  if mention_ekiden is not null and mention_ekiden not in ('hak','izu','zen') then
    raise exception 'Invalid mention' using errcode = '22023';
  end if;
  if actor.owner_id is not null then
    insert into public.wsd_atlas_fan_profiles(owner_id, nickname)
      values (actor.owner_id, name)
      on conflict (owner_id) do update set nickname = excluded.nickname;
  end if;
  insert into public.wsd_atlas_forum_threads(
    category_id, owner_id, guest_token_hash, nickname, title, body, status,
    athlete_key, ekiden_id, leg_no, last_activity_at
  ) values (
    thread_category, actor.owner_id, actor.token_hash, name,
    trim(thread_title), trim(thread_body), 'published',
    nullif(trim(coalesce(mention_athlete,'')), ''),
    mention_ekiden, mention_leg, now()
  ) returning id into new_id;
  return new_id;
end;
$function$;
revoke all on function public.wsd_atlas_submit_forum_thread(text,text,text,text,text,text,text,smallint)
  from public, anon, authenticated;
grant execute on function public.wsd_atlas_submit_forum_thread(text,text,text,text,text,text,text,smallint)
  to anon, authenticated;

create function public.wsd_atlas_submit_forum_reply(
  public_name text,
  target_thread uuid,
  reply_body text,
  guest_token text default null,
  reply_parent uuid default null,
  reply_quote uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $function$
declare
  actor record;
  new_id uuid;
  name text := trim(public_name);
begin
  select * into actor from public.wsd_atlas_forum_actor(guest_token);
  perform public.wsd_atlas_forum_assert_rate('write', actor.actor_hash);
  if name is null or char_length(name) not between 1 and 24 or name !~ '[^[:space:]]'
     or reply_body is null or char_length(trim(reply_body)) not between 1 and 2000
     or not exists (
       select 1 from public.wsd_atlas_forum_threads t
       where t.id = target_thread and t.status = 'published'
     ) then
    raise exception 'Invalid reply' using errcode = '22023';
  end if;
  if actor.owner_id is not null then
    insert into public.wsd_atlas_fan_profiles(owner_id, nickname)
      values (actor.owner_id, name)
      on conflict (owner_id) do update set nickname = excluded.nickname;
  end if;
  insert into public.wsd_atlas_forum_replies(
    thread_id, parent_id, quote_reply_id, owner_id, guest_token_hash,
    nickname, body, status
  ) values (
    target_thread, reply_parent, reply_quote, actor.owner_id, actor.token_hash,
    name, trim(reply_body), 'published'
  ) returning id into new_id;
  return new_id;
end;
$function$;
revoke all on function public.wsd_atlas_submit_forum_reply(text,uuid,text,text,uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.wsd_atlas_submit_forum_reply(text,uuid,text,text,uuid,uuid)
  to anon, authenticated;

create function public.wsd_atlas_toggle_forum_like(
  guest_token text default null,
  target_thread uuid default null,
  target_reply uuid default null
) returns boolean language plpgsql security definer set search_path = '' as $function$
declare
  actor record;
begin
  select * into actor from public.wsd_atlas_forum_actor(guest_token);
  if (target_thread is null) = (target_reply is null) then
    raise exception 'Like must target a thread or a reply' using errcode = '22023';
  end if;
  if target_thread is not null then
    if not exists (
      select 1 from public.wsd_atlas_forum_threads t
      where t.id = target_thread and t.status = 'published'
    ) then
      raise exception 'Invalid like target' using errcode = '22023';
    end if;
    if actor.owner_id is not null then
      delete from public.wsd_atlas_forum_likes
        where owner_id = actor.owner_id and thread_id = target_thread;
    else
      delete from public.wsd_atlas_forum_likes
        where guest_token_hash = actor.token_hash and thread_id = target_thread;
    end if;
    if found then
      return false;
    end if;
  else
    if not exists (
      select 1 from public.wsd_atlas_forum_replies r
      join public.wsd_atlas_forum_threads t on t.id = r.thread_id
      where r.id = target_reply and r.status = 'published' and t.status = 'published'
    ) then
      raise exception 'Invalid like target' using errcode = '22023';
    end if;
    if actor.owner_id is not null then
      delete from public.wsd_atlas_forum_likes
        where owner_id = actor.owner_id and reply_id = target_reply;
    else
      delete from public.wsd_atlas_forum_likes
        where guest_token_hash = actor.token_hash and reply_id = target_reply;
    end if;
    if found then
      return false;
    end if;
  end if;
  perform public.wsd_atlas_forum_assert_rate('like', actor.actor_hash);
  begin
    insert into public.wsd_atlas_forum_likes(owner_id, guest_token_hash, thread_id, reply_id)
      values (actor.owner_id, actor.token_hash, target_thread, target_reply);
  exception when unique_violation then
    return true;
  end;
  return true;
end;
$function$;
revoke all on function public.wsd_atlas_toggle_forum_like(text,uuid,uuid) from public, anon, authenticated;
grant execute on function public.wsd_atlas_toggle_forum_like(text,uuid,uuid) to anon, authenticated;

create function public.wsd_atlas_submit_forum_report(
  report_reason text,
  guest_token text default null,
  target_thread uuid default null,
  target_reply uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $function$
declare
  actor record;
  new_id uuid;
begin
  select * into actor from public.wsd_atlas_forum_actor(guest_token);
  perform public.wsd_atlas_forum_assert_rate('report', actor.actor_hash);
  if (target_thread is null) = (target_reply is null)
     or report_reason is null
     or char_length(trim(report_reason)) not between 1 and 500
     or trim(report_reason) !~ '[^[:space:]]' then
    raise exception 'Invalid report' using errcode = '22023';
  end if;
  if target_thread is not null and not exists (
    select 1 from public.wsd_atlas_forum_threads t where t.id = target_thread
  ) then
    raise exception 'Invalid report target' using errcode = '22023';
  end if;
  if target_reply is not null and not exists (
    select 1 from public.wsd_atlas_forum_replies r where r.id = target_reply
  ) then
    raise exception 'Invalid report target' using errcode = '22023';
  end if;
  begin
    insert into public.wsd_atlas_forum_reports(
      owner_id, guest_token_hash, thread_id, reply_id, reason
    ) values (
      actor.owner_id, actor.token_hash, target_thread, target_reply, trim(report_reason)
    ) returning id into new_id;
  exception when unique_violation then
    raise exception 'Already reported' using errcode = '23505';
  end;
  perform public.wsd_atlas_forum_maybe_autohide(target_thread, target_reply);
  return new_id;
end;
$function$;
revoke all on function public.wsd_atlas_submit_forum_report(text,text,uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.wsd_atlas_submit_forum_report(text,text,uuid,uuid)
  to anon, authenticated;

create function public.wsd_atlas_edit_forum_thread(
  target uuid,
  thread_title text,
  thread_body text,
  guest_token text default null,
  thread_category text default null,
  mention_athlete text default null,
  mention_ekiden text default null,
  mention_leg smallint default null
) returns void language plpgsql security definer set search_path = '' as $function$
declare
  row_thread public.wsd_atlas_forum_threads%rowtype;
  new_category text;
begin
  select * into row_thread from public.wsd_atlas_forum_threads t where t.id = target;
  if not found then
    raise exception 'Thread not found' using errcode = '22023';
  end if;
  perform public.wsd_atlas_forum_assert_own_recent(
    guest_token, row_thread.owner_id, row_thread.guest_token_hash, row_thread.created_at
  );
  if thread_title is null or char_length(trim(thread_title)) not between 1 and 80
     or thread_body is null or char_length(trim(thread_body)) not between 1 and 4000 then
    raise exception 'Invalid thread' using errcode = '22023';
  end if;
  new_category := coalesce(thread_category, row_thread.category_id);
  if new_category not in ('hak','izu','zen','athletes','chat') then
    raise exception 'Invalid thread' using errcode = '22023';
  end if;
  if mention_ekiden is not null and mention_ekiden not in ('hak','izu','zen') then
    raise exception 'Invalid mention' using errcode = '22023';
  end if;
  update public.wsd_atlas_forum_threads
    set title = trim(thread_title),
        body = trim(thread_body),
        category_id = new_category,
        athlete_key = case
          when mention_athlete is null then athlete_key
          else nullif(trim(mention_athlete), '')
        end,
        ekiden_id = case when mention_ekiden is null then ekiden_id else mention_ekiden end,
        leg_no = case when mention_leg is null then leg_no else mention_leg end,
        updated_at = now()
    where id = target;
end;
$function$;
revoke all on function public.wsd_atlas_edit_forum_thread(uuid,text,text,text,text,text,text,smallint)
  from public, anon, authenticated;
grant execute on function public.wsd_atlas_edit_forum_thread(uuid,text,text,text,text,text,text,smallint)
  to anon, authenticated;

create function public.wsd_atlas_edit_forum_reply(
  target uuid,
  reply_body text,
  guest_token text default null
) returns void language plpgsql security definer set search_path = '' as $function$
declare
  row_reply public.wsd_atlas_forum_replies%rowtype;
begin
  select * into row_reply from public.wsd_atlas_forum_replies r where r.id = target;
  if not found then
    raise exception 'Reply not found' using errcode = '22023';
  end if;
  perform public.wsd_atlas_forum_assert_own_recent(
    guest_token, row_reply.owner_id, row_reply.guest_token_hash, row_reply.created_at
  );
  if reply_body is null or char_length(trim(reply_body)) not between 1 and 2000 then
    raise exception 'Invalid reply' using errcode = '22023';
  end if;
  update public.wsd_atlas_forum_replies
    set body = trim(reply_body), updated_at = now()
    where id = target;
end;
$function$;
revoke all on function public.wsd_atlas_edit_forum_reply(uuid,text,text)
  from public, anon, authenticated;
grant execute on function public.wsd_atlas_edit_forum_reply(uuid,text,text)
  to anon, authenticated;

create function public.wsd_atlas_delete_forum_thread(
  target uuid,
  guest_token text default null
) returns void language plpgsql security definer set search_path = '' as $function$
declare
  row_thread public.wsd_atlas_forum_threads%rowtype;
  others integer;
begin
  select * into row_thread from public.wsd_atlas_forum_threads t where t.id = target;
  if not found then
    raise exception 'Thread not found' using errcode = '22023';
  end if;
  perform public.wsd_atlas_forum_assert_own_recent(
    guest_token, row_thread.owner_id, row_thread.guest_token_hash, row_thread.created_at
  );
  select count(*) into others
  from public.wsd_atlas_forum_replies r
  where r.thread_id = target
    and (
      (row_thread.owner_id is not null and r.owner_id is distinct from row_thread.owner_id)
      or (row_thread.guest_token_hash is not null
          and r.guest_token_hash is distinct from row_thread.guest_token_hash)
    );
  if others > 0 then
    raise exception 'Thread has replies from other people' using errcode = '22023';
  end if;
  delete from public.wsd_atlas_forum_threads where id = target;
end;
$function$;
revoke all on function public.wsd_atlas_delete_forum_thread(uuid,text) from public, anon, authenticated;
grant execute on function public.wsd_atlas_delete_forum_thread(uuid,text) to anon, authenticated;

create function public.wsd_atlas_delete_forum_reply(
  target uuid,
  guest_token text default null
) returns void language plpgsql security definer set search_path = '' as $function$
declare
  row_reply public.wsd_atlas_forum_replies%rowtype;
begin
  select * into row_reply from public.wsd_atlas_forum_replies r where r.id = target;
  if not found then
    raise exception 'Reply not found' using errcode = '22023';
  end if;
  perform public.wsd_atlas_forum_assert_own_recent(
    guest_token, row_reply.owner_id, row_reply.guest_token_hash, row_reply.created_at
  );
  -- Refuse if someone else has nested under this reply. Own child
  -- replies are removed with the parent (ON DELETE CASCADE).
  if exists (
    select 1 from public.wsd_atlas_forum_replies r
    where r.parent_id = target
      and (
        (row_reply.owner_id is not null and r.owner_id is distinct from row_reply.owner_id)
        or (row_reply.guest_token_hash is not null
            and r.guest_token_hash is distinct from row_reply.guest_token_hash)
      )
  ) then
    raise exception 'Reply has replies from other people' using errcode = '22023';
  end if;
  delete from public.wsd_atlas_forum_replies where id = target;
end;
$function$;
revoke all on function public.wsd_atlas_delete_forum_reply(uuid,text) from public, anon, authenticated;
grant execute on function public.wsd_atlas_delete_forum_reply(uuid,text) to anon, authenticated;

create function public.wsd_atlas_forum_liked_ids(
  guest_token text default null,
  thread_ids uuid[] default '{}',
  reply_ids uuid[] default '{}'
) returns table(thread_id uuid, reply_id uuid)
language plpgsql stable security definer set search_path = '' as $function$
declare
  actor record;
begin
  select * into actor from public.wsd_atlas_forum_actor(guest_token);
  return query
  select l.thread_id, l.reply_id
  from public.wsd_atlas_forum_likes l
  where (
      (actor.owner_id is not null and l.owner_id = actor.owner_id)
      or (actor.token_hash is not null and l.guest_token_hash = actor.token_hash)
    )
    and (
      (l.thread_id is not null and l.thread_id = any(coalesce(thread_ids, '{}')))
      or (l.reply_id is not null and l.reply_id = any(coalesce(reply_ids, '{}')))
    );
end;
$function$;
revoke all on function public.wsd_atlas_forum_liked_ids(text,uuid[],uuid[]) from public, anon, authenticated;
grant execute on function public.wsd_atlas_forum_liked_ids(text,uuid[],uuid[]) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Admin RPCs (authenticated, gated by wsd_atlas_is_google_admin())
-- ---------------------------------------------------------------------------

create function public.wsd_atlas_moderate_forum_thread(
  target uuid,
  new_status text default null,
  make_pinned boolean default null,
  reason text default null
) returns void language plpgsql security definer set search_path = '' as $function$
declare
  row_thread public.wsd_atlas_forum_threads%rowtype;
  snap jsonb;
begin
  perform public.wsd_atlas_forum_require_admin();
  if new_status is null and make_pinned is null then
    raise exception 'Nothing to change' using errcode = '22023';
  end if;
  if new_status is not null and new_status not in ('published','hidden') then
    raise exception 'Invalid status' using errcode = '22023';
  end if;
  select * into row_thread from public.wsd_atlas_forum_threads t where t.id = target;
  if not found then
    raise exception 'Thread not found' using errcode = '22023';
  end if;
  update public.wsd_atlas_forum_threads
    set status = coalesce(new_status, status),
        hidden_reason = case
          when new_status = 'hidden' then 'admin'
          when new_status = 'published' then null
          else hidden_reason
        end,
        pinned = coalesce(make_pinned, pinned)
    where id = target;
  if new_status = 'published' then
    update public.wsd_atlas_forum_reports
      set status = 'reviewed'
      where thread_id = target and status = 'open';
  end if;
  snap := public.wsd_atlas_forum_thread_snapshot(target);
  if new_status is not null and new_status is distinct from row_thread.status then
    perform public.wsd_atlas_forum_write_moderation_log(
      case when new_status = 'hidden' then 'hide' else 'unhide' end,
      'thread', target, reason, snap, true
    );
  end if;
  if make_pinned is not null and make_pinned is distinct from row_thread.pinned then
    perform public.wsd_atlas_forum_write_moderation_log(
      case when make_pinned then 'pin' else 'unpin' end,
      'thread', target, reason, snap, true
    );
  end if;
end;
$function$;
revoke all on function public.wsd_atlas_moderate_forum_thread(uuid,text,boolean,text)
  from public, anon, authenticated;
grant execute on function public.wsd_atlas_moderate_forum_thread(uuid,text,boolean,text)
  to authenticated;

create function public.wsd_atlas_moderate_forum_reply(
  target uuid,
  new_status text,
  reason text default null
) returns void language plpgsql security definer set search_path = '' as $function$
declare
  row_reply public.wsd_atlas_forum_replies%rowtype;
  snap jsonb;
begin
  perform public.wsd_atlas_forum_require_admin();
  if new_status not in ('published','hidden') then
    raise exception 'Invalid status' using errcode = '22023';
  end if;
  select * into row_reply from public.wsd_atlas_forum_replies r where r.id = target;
  if not found then
    raise exception 'Reply not found' using errcode = '22023';
  end if;
  update public.wsd_atlas_forum_replies
    set status = new_status,
        hidden_reason = case
          when new_status = 'hidden' then 'admin'
          else null
        end
    where id = target;
  if new_status = 'published' then
    update public.wsd_atlas_forum_reports
      set status = 'reviewed'
      where reply_id = target and status = 'open';
  end if;
  if new_status is distinct from row_reply.status then
    snap := public.wsd_atlas_forum_reply_snapshot(target);
    perform public.wsd_atlas_forum_write_moderation_log(
      case when new_status = 'hidden' then 'hide' else 'unhide' end,
      'reply', target, reason, snap, true
    );
  end if;
end;
$function$;
revoke all on function public.wsd_atlas_moderate_forum_reply(uuid,text,text)
  from public, anon, authenticated;
grant execute on function public.wsd_atlas_moderate_forum_reply(uuid,text,text)
  to authenticated;

create function public.wsd_atlas_admin_delete_forum_thread(
  target uuid,
  reason text default null
) returns void language plpgsql security definer set search_path = '' as $function$
declare
  snap jsonb;
begin
  perform public.wsd_atlas_forum_require_admin();
  snap := public.wsd_atlas_forum_thread_snapshot(target);
  if snap is null then
    raise exception 'Thread not found' using errcode = '22023';
  end if;
  perform public.wsd_atlas_forum_write_moderation_log(
    'delete', 'thread', target, reason, snap, true
  );
  -- Cascades to replies, likes, and reports. The log row is kept.
  delete from public.wsd_atlas_forum_threads where id = target;
end;
$function$;
revoke all on function public.wsd_atlas_admin_delete_forum_thread(uuid,text)
  from public, anon, authenticated;
grant execute on function public.wsd_atlas_admin_delete_forum_thread(uuid,text)
  to authenticated;

create function public.wsd_atlas_admin_delete_forum_reply(
  target uuid,
  reason text default null
) returns void language plpgsql security definer set search_path = '' as $function$
declare
  snap jsonb;
begin
  perform public.wsd_atlas_forum_require_admin();
  snap := public.wsd_atlas_forum_reply_snapshot(target);
  if snap is null then
    raise exception 'Reply not found' using errcode = '22023';
  end if;
  perform public.wsd_atlas_forum_write_moderation_log(
    'delete', 'reply', target, reason, snap, true
  );
  -- Cascades to nested child replies, likes, and reports.
  delete from public.wsd_atlas_forum_replies where id = target;
end;
$function$;
revoke all on function public.wsd_atlas_admin_delete_forum_reply(uuid,text)
  from public, anon, authenticated;
grant execute on function public.wsd_atlas_admin_delete_forum_reply(uuid,text)
  to authenticated;

create function public.wsd_atlas_admin_list_forum_moderation_log(
  page_size integer default 20,
  page_offset integer default 0,
  filter_action text default null,
  filter_item_type text default null
) returns table(
  id uuid,
  action text,
  item_type text,
  item_id uuid,
  admin_user_id uuid,
  admin_email text,
  reason text,
  snapshot jsonb,
  created_at timestamptz,
  total_count bigint
) language plpgsql stable security definer set search_path = '' as $function$
declare
  lim integer := least(greatest(coalesce(page_size, 20), 1), 50);
  off integer := greatest(coalesce(page_offset, 0), 0);
begin
  perform public.wsd_atlas_forum_require_admin();
  if filter_action is not null
     and filter_action not in ('hide','unhide','pin','unpin','delete','auto_hide') then
    raise exception 'Invalid action filter' using errcode = '22023';
  end if;
  if filter_item_type is not null and filter_item_type not in ('thread','reply') then
    raise exception 'Invalid item type filter' using errcode = '22023';
  end if;
  return query
  select
    l.id, l.action, l.item_type, l.item_id,
    l.admin_user_id, l.admin_email, l.reason, l.snapshot, l.created_at,
    count(*) over() as total_count
  from public.wsd_atlas_forum_moderation_log l
  where (filter_action is null or l.action = filter_action)
    and (filter_item_type is null or l.item_type = filter_item_type)
  order by l.created_at desc, l.id desc
  limit lim offset off;
end;
$function$;
revoke all on function public.wsd_atlas_admin_list_forum_moderation_log(integer,integer,text,text)
  from public, anon, authenticated;
grant execute on function public.wsd_atlas_admin_list_forum_moderation_log(integer,integer,text,text)
  to authenticated;

create function public.wsd_atlas_admin_list_forum_reports(
  page_size integer default 20,
  page_offset integer default 0,
  filter_status text default 'open'
) returns table(
  id uuid,
  thread_id uuid,
  reply_id uuid,
  reason text,
  status text,
  created_at timestamptz,
  has_account boolean,
  total_count bigint
) language plpgsql stable security definer set search_path = '' as $function$
declare
  lim integer := least(greatest(coalesce(page_size, 20), 1), 50);
  off integer := greatest(coalesce(page_offset, 0), 0);
begin
  perform public.wsd_atlas_forum_require_admin();
  if filter_status is not null
     and filter_status not in ('open','reviewed','dismissed') then
    raise exception 'Invalid status filter' using errcode = '22023';
  end if;
  return query
  select
    r.id, r.thread_id, r.reply_id, r.reason, r.status, r.created_at,
    (r.owner_id is not null) as has_account,
    count(*) over() as total_count
  from public.wsd_atlas_forum_reports r
  where (filter_status is null or r.status = filter_status)
  order by r.created_at desc, r.id desc
  limit lim offset off;
end;
$function$;
revoke all on function public.wsd_atlas_admin_list_forum_reports(integer,integer,text)
  from public, anon, authenticated;
grant execute on function public.wsd_atlas_admin_list_forum_reports(integer,integer,text)
  to authenticated;

create function public.wsd_atlas_admin_list_forum_settings()
returns table(key text, value_int integer)
language plpgsql stable security definer set search_path = '' as $function$
begin
  perform public.wsd_atlas_forum_require_admin();
  return query
  select s.key, s.value_int
  from public.wsd_atlas_forum_settings s
  order by s.key;
end;
$function$;
revoke all on function public.wsd_atlas_admin_list_forum_settings() from public, anon, authenticated;
grant execute on function public.wsd_atlas_admin_list_forum_settings() to authenticated;

create function public.wsd_atlas_admin_set_forum_setting(setting_key text, setting_value integer)
returns void language plpgsql security definer set search_path = '' as $function$
begin
  perform public.wsd_atlas_forum_require_admin();
  update public.wsd_atlas_forum_settings
    set value_int = setting_value
    where key = setting_key;
  if not found then
    raise exception 'Unknown setting' using errcode = '22023';
  end if;
end;
$function$;
revoke all on function public.wsd_atlas_admin_set_forum_setting(text,integer)
  from public, anon, authenticated;
grant execute on function public.wsd_atlas_admin_set_forum_setting(text,integer)
  to authenticated;

-- Copy any existing fan-board messages into the archive category.
-- As of 2026-12-04 the live tables have 0 posts, so this is a no-op today.
-- pending rows are published (this forum has no pre-moderation queue).
-- Old tables are left in place and unchanged.
insert into public.wsd_atlas_forum_threads(
  category_id, owner_id, guest_token_hash, nickname, title, body, status,
  hidden_reason, pinned, last_activity_at, migrated_from_fan_post_id,
  created_at, updated_at
)
select
  'archive',
  p.owner_id,
  -- Guest fan posts have no token; they cannot be edited through the
  -- 15-minute guest window. A distinct placeholder hash is stored so the
  -- owner/token check constraint is satisfied, and it will not match any
  -- real client token.
  case
    when p.owner_id is null
    then public.wsd_atlas_forum_hash_text('migrated-guest', p.id::text)
    else null
  end,
  p.nickname,
  left(trim(p.message), 40),
  p.message,
  case when p.status = 'hidden' then 'hidden' else 'published' end,
  case when p.status = 'hidden' then 'admin' else null end,
  false,
  p.created_at,
  p.id,
  p.created_at,
  p.created_at
from public.wsd_atlas_fan_posts p
where not exists (
  select 1 from public.wsd_atlas_forum_threads t
  where t.migrated_from_fan_post_id = p.id
);

notify pgrst, 'reload schema';
commit;
