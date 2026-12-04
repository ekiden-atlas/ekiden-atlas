-- Apply after optional-atlas-reviewer-role.sql and optional-submission-source.sql.
begin;
set local lock_timeout = '5s';

-- Keep the deployed approval function for normal results. Fail closed if this
-- database has a different publication trigger than the reviewer migration.
do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.wsd_atlas_result_submissions'::regclass
      and tgname = 'publish_submission' and tgenabled = 'O'
      and tgfoid = 'atlas_review.publish_submission()'::regprocedure
  ) then raise exception 'Unexpected result publication trigger'; end if;
end;
$$;

alter table public.wsd_atlas_result_submissions
  add column removal_reason text,
  add column removal_confirmed boolean not null default false,
  alter column mark drop not null,
  drop constraint wsd_atlas_published_submission_requires_source,
  add constraint wsd_atlas_result_submission_kind check (
    (removal_reason is null and mark is not null and (status <> 'published' or source_url is not null))
    or (removal_reason is not null and target_key is not null and mark is null
        and length(btrim(removal_reason, E' \t\r\n')) between 1 and 1000)
  );
grant select (removal_reason), insert (removal_reason) on public.wsd_atlas_result_submissions to authenticated;

-- Static results may have no existing content row or source URL. A tombstone
-- can omit the source, but publishing or restoring active content still needs one.
alter table public.wsd_public_content
  alter column source_url drop not null,
  add constraint atlas_active_content_requires_source check (is_deleted or source_url is not null);

create function atlas_review.review_result_removal()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  affected integer;
begin
  if tg_relid <> 'public.wsd_atlas_result_submissions'::regclass
     or old.status <> 'pending' or old.removal_reason is null
     or not public.wsd_atlas_can_review() then
    raise exception 'Review not authorized' using errcode = '42501';
  end if;
  if new.status = 'published' then
    if not new.removal_confirmed or not public.wsd_atlas_is_google_admin() then
      raise exception 'Removal requires a content administrator' using errcode = '42501';
    end if;
    if new.expected_version is null then
      insert into public.wsd_public_content (kind, record_key, payload, is_deleted)
        values ('result', old.target_key, jsonb_build_object('id', old.target_key), true)
        on conflict (kind, record_key) do nothing;
    else
      update public.wsd_public_content set is_deleted = true
        where kind = 'result' and record_key = old.target_key and not is_deleted
          and updated_at = new.expected_version;
    end if;
    get diagnostics affected = row_count;
    if affected <> 1 then
      raise exception 'The public result changed. Refresh and review again.' using errcode = '40001';
    end if;
  end if;
  new.reviewed_by := auth.uid();
  new.reviewed_at := now();
  return new;
end;
$$;
revoke all on function atlas_review.review_result_removal() from public, anon, authenticated;

drop trigger publish_submission on public.wsd_atlas_result_submissions;
create trigger publish_submission before update of status on public.wsd_atlas_result_submissions
  for each row when (old.removal_reason is null and new.status in ('published','rejected'))
  execute function atlas_review.publish_submission();
create trigger publish_result_removal before update of status on public.wsd_atlas_result_submissions
  for each row when (old.removal_reason is not null and new.status in ('published','rejected'))
  execute function atlas_review.review_result_removal();

create function public.wsd_atlas_approve_result_removal(
  p_id uuid, p_revision uuid, p_expected_version timestamptz
)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.wsd_atlas_is_google_admin() then
    raise exception 'Removal requires a content administrator' using errcode = '42501';
  end if;
  update public.wsd_atlas_result_submissions
    set status = 'published', expected_version = p_expected_version, removal_confirmed = true
    where id = p_id and revision = p_revision and status = 'pending' and removal_reason is not null;
  if not found then
    raise exception 'The request changed. Refresh and review again.' using errcode = '40001';
  end if;
  return true;
end;
$$;
revoke all on function public.wsd_atlas_approve_result_removal(uuid, uuid, timestamptz) from public, anon;
grant execute on function public.wsd_atlas_approve_result_removal(uuid, uuid, timestamptz) to authenticated;

create function public.wsd_atlas_result_removals_ready()
returns boolean language sql stable security invoker set search_path = '' as $$ select true $$;
revoke all on function public.wsd_atlas_result_removals_ready() from public;
grant execute on function public.wsd_atlas_result_removals_ready() to anon, authenticated;
notify pgrst, 'reload schema';
commit;
