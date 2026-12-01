-- Bakeri Community: moderation.
-- Roles: site admins (all communities + manage communities/team), site mods (all communities),
-- community mods (one community). Every mod action goes through a security-definer RPC and is logged.
begin;

-- ─────────────────────────────────────────────────────────────
-- Roles
-- ─────────────────────────────────────────────────────────────
create table if not exists public.community_moderators (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  group_id   uuid references public.community_groups on delete cascade,   -- null = site-wide
  role       text not null default 'mod' check (role in ('admin', 'mod')),
  added_by   uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  check (role = 'mod' or group_id is null)
);
create unique index if not exists community_moderators_uniq on public.community_moderators (user_id, coalesce(group_id, '00000000-0000-0000-0000-000000000000'::uuid));
alter table public.community_moderators enable row level security;
drop policy if exists moderators_read on public.community_moderators;
create policy moderators_read on public.community_moderators for select using (true);

create or replace function public.community_is_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from community_moderators where user_id = p_user and role = 'admin')
$$;
create or replace function public.community_is_mod(p_user uuid, p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from community_moderators
                  where user_id = p_user and (group_id is null or group_id = p_group))
$$;
grant execute on function public.community_is_admin(uuid) to anon, authenticated;
grant execute on function public.community_is_mod(uuid, uuid) to anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- Content state
-- ─────────────────────────────────────────────────────────────
alter table public.community_threads
  add column if not exists removed_at     timestamptz,
  add column if not exists removed_by     uuid references auth.users on delete set null,
  add column if not exists removed_reason text,
  add column if not exists is_locked      boolean not null default false;
alter table public.community_comments
  add column if not exists removed_at     timestamptz,
  add column if not exists removed_by     uuid references auth.users on delete set null,
  add column if not exists removed_reason text;
alter table public.community_groups
  add column if not exists emoji text check (emoji is null or char_length(emoji) <= 16);

-- Authors can't touch moderation columns.
create or replace function public.fn_community_thread_guard()
returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() = 1 and current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.score := 0; new.comment_count := 0; new.like_count := 0; new.view_count := 0; new.is_pinned := false; new.save_count := 0;
      new.removed_at := null; new.removed_by := null; new.removed_reason := null; new.is_locked := false;
    else
      new.score := old.score; new.comment_count := old.comment_count; new.like_count := old.like_count;
      new.view_count := old.view_count; new.is_pinned := old.is_pinned; new.author_id := old.author_id;
      new.save_count := old.save_count;
      new.removed_at := old.removed_at; new.removed_by := old.removed_by; new.removed_reason := old.removed_reason;
      new.is_locked := old.is_locked;
    end if;
  end if;
  return new;
end $$;

create or replace function public.fn_community_comment_mod_guard()
returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() = 1 and current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.removed_at := null; new.removed_by := null; new.removed_reason := null;
    else
      new.removed_at := old.removed_at; new.removed_by := old.removed_by; new.removed_reason := old.removed_reason;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_community_comment_mod_guard on public.community_comments;
create trigger trg_community_comment_mod_guard before insert or update on public.community_comments
  for each row execute function public.fn_community_comment_mod_guard();

-- ─────────────────────────────────────────────────────────────
-- Mutes / bans
-- ─────────────────────────────────────────────────────────────
create table if not exists public.community_bans (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  group_id   uuid references public.community_groups on delete cascade,  -- null = whole forum
  kind       text not null check (kind in ('mute', 'ban')),
  reason     text not null check (char_length(reason) between 1 and 500),
  expires_at timestamptz,                                                 -- null = permanent
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  lifted_at  timestamptz,
  lifted_by  uuid references auth.users on delete set null
);
create index if not exists community_bans_user on public.community_bans (user_id);
alter table public.community_bans enable row level security;
drop policy if exists bans_read on public.community_bans;
create policy bans_read on public.community_bans for select to authenticated
  using (user_id = auth.uid() or public.community_is_mod(auth.uid(), group_id));

create or replace function public.community_active_ban(p_user uuid, p_group uuid)
returns public.community_bans language sql stable security definer set search_path = public as $$
  select * from community_bans
   where user_id = p_user and lifted_at is null
     and (expires_at is null or expires_at > now())
     and (group_id is null or group_id = p_group)
   order by (kind = 'ban') desc, expires_at desc nulls first
   limit 1
$$;
revoke all on function public.community_active_ban(uuid, uuid) from public, anon, authenticated;

-- Posting rules: no posting while muted/banned; no comments on locked or removed posts.
create or replace function public.fn_community_enforce()
returns trigger language plpgsql security definer set search_path = public as $$
declare b community_bans; th community_threads; gid uuid;
begin
  -- Only end-user writes (service/admin writes have no end-user JWT role).
  if coalesce(auth.role(), '') not in ('authenticated', 'anon') then return new; end if;
  if tg_table_name = 'community_comments' then
    select * into th from community_threads where id = new.thread_id;
    gid := th.group_id;
    if th.removed_at is not null then raise exception 'This post was removed.'; end if;
    if th.is_locked and not community_is_mod(new.author_id, gid) then raise exception 'This post is locked. New comments are off.'; end if;
  else
    gid := new.group_id;
  end if;
  b := community_active_ban(new.author_id, gid);
  if b.id is not null then
    raise exception '%', case when b.expires_at is null
      then 'You can’t post here. Reason: ' || b.reason
      else 'You’re muted until ' || to_char(b.expires_at at time zone 'America/Toronto', 'Mon DD, HH12:MI AM') || '. Reason: ' || b.reason end;
  end if;
  return new;
end $$;
drop trigger if exists trg_community_enforce on public.community_threads;
create trigger trg_community_enforce before insert on public.community_threads for each row execute function public.fn_community_enforce();
drop trigger if exists trg_community_enforce on public.community_comments;
create trigger trg_community_enforce before insert on public.community_comments for each row execute function public.fn_community_enforce();

-- ─────────────────────────────────────────────────────────────
-- Reports + log
-- ─────────────────────────────────────────────────────────────
alter table public.community_reports
  add column if not exists status      text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  add column if not exists resolved_by uuid references auth.users on delete set null,
  add column if not exists resolved_at timestamptz;
drop policy if exists reports_read_mods on public.community_reports;
create policy reports_read_mods on public.community_reports for select to authenticated
  using (exists (select 1 from community_moderators where user_id = auth.uid()));

create table if not exists public.community_mod_log (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid references auth.users on delete set null,
  action      text not null,
  target_type text,
  target_id   uuid,
  group_id    uuid references public.community_groups on delete set null,
  subject_id  uuid references auth.users on delete set null,   -- the member affected
  reason      text,
  created_at  timestamptz not null default now()
);
create index if not exists community_mod_log_time on public.community_mod_log (created_at desc);
alter table public.community_mod_log enable row level security;
drop policy if exists mod_log_read on public.community_mod_log;
create policy mod_log_read on public.community_mod_log for select to authenticated
  using (exists (select 1 from community_moderators where user_id = auth.uid()));

create or replace function public.community_mod_note(p_action text, p_type text, p_target uuid, p_group uuid, p_subject uuid, p_reason text)
returns void language sql security definer set search_path = public as $$
  insert into community_mod_log (actor_id, action, target_type, target_id, group_id, subject_id, reason)
  values (auth.uid(), p_action, p_type, p_target, p_group, p_subject, nullif(btrim(coalesce(p_reason, '')), ''))
$$;
revoke all on function public.community_mod_note(text, text, uuid, uuid, uuid, text) from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- Mod actions
-- ─────────────────────────────────────────────────────────────
create or replace function public.community_mod_target(p_type text, p_id uuid, out group_id uuid, out author_id uuid, out thread_id uuid)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_type = 'thread' then
    select t.group_id, t.author_id, t.id into group_id, author_id, thread_id from community_threads t where t.id = p_id;
  elsif p_type = 'comment' then
    select t.group_id, c.author_id, t.id into group_id, author_id, thread_id
      from community_comments c join community_threads t on t.id = c.thread_id where c.id = p_id;
  end if;
  if thread_id is null then raise exception 'Not found.'; end if;
  if not community_is_mod(auth.uid(), group_id) then raise exception 'Moderators only.'; end if;
end $$;
revoke all on function public.community_mod_target(text, uuid) from public, anon, authenticated;

create or replace function public.community_mod_remove(p_type text, p_id uuid, p_reason text, p_remove boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare t record;
begin
  select * into t from community_mod_target(p_type, p_id);
  if p_type = 'thread' then
    update community_threads set removed_at = case when p_remove then now() end,
           removed_by = case when p_remove then auth.uid() end,
           removed_reason = case when p_remove then nullif(btrim(p_reason), '') end
     where id = p_id;
  else
    update community_comments set removed_at = case when p_remove then now() end,
           removed_by = case when p_remove then auth.uid() end,
           removed_reason = case when p_remove then nullif(btrim(p_reason), '') end
     where id = p_id;
  end if;
  if p_remove then
    update community_reports set status = 'actioned', resolved_by = auth.uid(), resolved_at = now()
     where target_type = p_type and target_id = p_id and status = 'open';
  end if;
  perform community_mod_note(case when p_remove then 'remove' else 'restore' end, p_type, p_id, t.group_id, t.author_id, p_reason);
end $$;

create or replace function public.community_mod_set_flag(p_thread uuid, p_flag text, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare t record;
begin
  select * into t from community_mod_target('thread', p_thread);
  if p_flag = 'pinned' then update community_threads set is_pinned = p_on where id = p_thread;
  elsif p_flag = 'locked' then update community_threads set is_locked = p_on where id = p_thread;
  else raise exception 'Unknown flag.'; end if;
  perform community_mod_note(case when p_on then p_flag else 'un' || p_flag end, 'thread', p_thread, t.group_id, t.author_id, null);
end $$;

create or replace function public.community_mod_ban(p_handle text, p_group_slug text, p_kind text, p_days int, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid; gid uuid; bid uuid;
begin
  select user_id into uid from community_members where handle = lower(p_handle);
  if uid is null then raise exception 'No member called u/%.', p_handle; end if;
  if p_group_slug is not null then select id into gid from community_groups where slug = p_group_slug; end if;
  if not community_is_mod(auth.uid(), gid) then raise exception 'Moderators only.'; end if;
  if gid is null and not exists (select 1 from community_moderators where user_id = auth.uid() and group_id is null) then
    raise exception 'Only site moderators can act across the whole forum.';
  end if;
  if exists (select 1 from community_moderators where user_id = uid) then raise exception 'You can’t mute or ban a moderator.'; end if;
  if p_kind not in ('mute', 'ban') then raise exception 'Unknown action.'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 1 then raise exception 'Add a reason.'; end if;
  insert into community_bans (user_id, group_id, kind, reason, expires_at, created_by)
  values (uid, gid, p_kind, btrim(p_reason), case when p_days is null or p_days <= 0 then null else now() + make_interval(days => p_days) end, auth.uid())
  returning id into bid;
  perform community_mod_note(p_kind, 'member', uid, gid, uid, p_reason || coalesce(' (' || p_days || ' days)', ''));
  return bid;
end $$;

create or replace function public.community_mod_lift_ban(p_ban uuid)
returns void language plpgsql security definer set search_path = public as $$
declare b community_bans;
begin
  select * into b from community_bans where id = p_ban;
  if b.id is null or not community_is_mod(auth.uid(), b.group_id) then raise exception 'Not found.'; end if;
  update community_bans set lifted_at = now(), lifted_by = auth.uid() where id = p_ban;
  perform community_mod_note('lift_' || b.kind, 'member', b.user_id, b.group_id, b.user_id, null);
end $$;

create or replace function public.community_mod_resolve_report(p_report uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare r community_reports; gid uuid;
begin
  select * into r from community_reports where id = p_report;
  if r.id is null then raise exception 'Not found.'; end if;
  if r.target_type in ('thread', 'comment') then
    select (community_mod_target(r.target_type, r.target_id)).group_id into gid;
  elsif not exists (select 1 from community_moderators where user_id = auth.uid() and group_id is null) then
    raise exception 'Site moderators only.';
  end if;
  if p_status not in ('actioned', 'dismissed', 'open') then raise exception 'Unknown status.'; end if;
  update community_reports set status = p_status,
         resolved_by = case when p_status = 'open' then null else auth.uid() end,
         resolved_at = case when p_status = 'open' then null else now() end
   where target_type = r.target_type and target_id = r.target_id and status <> p_status;
  perform community_mod_note('report_' || p_status, r.target_type, r.target_id, gid, null, null);
end $$;

-- Admin: communities + team.
create or replace function public.community_admin_upsert_group(
  p_id uuid, p_name text, p_slug text, p_description text, p_emoji text, p_sort int, p_listed boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  if not community_is_admin(auth.uid()) then raise exception 'Admins only.'; end if;
  if p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_slug) > 40 then raise exception 'Link must be lowercase words joined by dashes.'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 60 then raise exception 'Name must be 2–60 characters.'; end if;
  if p_id is null then
    insert into community_groups (name, slug, description, emoji, sort_order, is_listed, is_featured, member_count, created_by_user_id, icon_name)
    values (btrim(p_name), p_slug, btrim(coalesce(p_description, '')), nullif(btrim(coalesce(p_emoji, '')), ''), coalesce(p_sort, 100), coalesce(p_listed, true), false, 0, auth.uid(), 'bubble.left.fill')
    returning id into gid;
    perform community_mod_note('create_community', 'group', gid, gid, null, p_name);
  else
    update community_groups set name = btrim(p_name), slug = p_slug, description = btrim(coalesce(p_description, '')),
           emoji = nullif(btrim(coalesce(p_emoji, '')), ''), sort_order = coalesce(p_sort, sort_order), is_listed = coalesce(p_listed, is_listed)
     where id = p_id returning id into gid;
    if gid is null then raise exception 'Not found.'; end if;
    perform community_mod_note('edit_community', 'group', gid, gid, null, p_name);
  end if;
  return gid;
exception when unique_violation then
  raise exception 'That link is already taken.';
end $$;

create or replace function public.community_admin_set_moderator(p_handle text, p_group_slug text, p_role text, p_add boolean)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid; gid uuid;
begin
  if not community_is_admin(auth.uid()) then raise exception 'Admins only.'; end if;
  select user_id into uid from community_members where handle = lower(p_handle);
  if uid is null then raise exception 'No member called u/%.', p_handle; end if;
  if p_group_slug is not null then
    select id into gid from community_groups where slug = p_group_slug;
    if gid is null then raise exception 'No community c/%.', p_group_slug; end if;
  end if;
  if p_add then
    if p_role not in ('admin', 'mod') or (p_role = 'admin' and gid is not null) then raise exception 'Admins are always site-wide.'; end if;
    delete from community_moderators where user_id = uid and group_id is not distinct from gid;
    insert into community_moderators (user_id, group_id, role, added_by) values (uid, gid, p_role, auth.uid());
  else
    if uid = auth.uid() and gid is null then raise exception 'You can’t remove yourself.'; end if;
    delete from community_moderators where user_id = uid and group_id is not distinct from gid;
  end if;
  perform community_mod_note(case when p_add then 'add_' || p_role else 'remove_mod' end, 'member', uid, gid, uid, null);
end $$;

-- ─────────────────────────────────────────────────────────────
-- Reads for the mod screens
-- ─────────────────────────────────────────────────────────────
create or replace function public.community_my_mod_status()
returns table (is_admin boolean, site_wide boolean, group_ids uuid[], open_reports int)
language sql stable security definer set search_path = public as $$
  select community_is_admin(auth.uid()),
         exists (select 1 from community_moderators where user_id = auth.uid() and group_id is null),
         coalesce((select array_agg(group_id) from community_moderators where user_id = auth.uid() and group_id is not null), '{}'),
         case when exists (select 1 from community_moderators where user_id = auth.uid())
              then (select count(distinct (target_type, target_id))::int from community_reports where status = 'open') else 0 end
$$;
grant execute on function public.community_my_mod_status() to authenticated;

create or replace function public.community_mod_queue(p_status text default 'open')
returns table (target_type text, target_id uuid, report_count int, reasons text[], first_reported timestamptz, last_reported timestamptz,
               status text, thread_id uuid, thread_title text, group_slug text, body text,
               author_handle text, author_name text, removed boolean)
language sql stable security definer set search_path = public as $$
  with r as (
    select target_type, target_id, count(*)::int n, array_agg(reason order by created_at desc) reasons,
           min(created_at) f, max(created_at) l, max(status) st
      from community_reports
     where (p_status = 'all' or status = p_status)
     group by target_type, target_id
  )
  select r.target_type, r.target_id, r.n, r.reasons[1:5], r.f, r.l, r.st,
         coalesce(t.id, ct.id), coalesce(t.title, ct.title), g.slug,
         coalesce(case when r.target_type = 'thread' then t.body end, c.body, ''),
         m.handle,
         case when p.id is not null then coalesce(nullif(p.business_name, ''), nullif(m.display_name, ''), nullif(p.user_name, '')) end,
         coalesce(t.removed_at, c.removed_at) is not null
    from r
    left join community_threads t on r.target_type = 'thread' and t.id = r.target_id
    left join community_comments c on r.target_type = 'comment' and c.id = r.target_id
    left join community_threads ct on ct.id = c.thread_id
    left join community_groups g on g.id = coalesce(t.group_id, ct.group_id)
    left join community_members m on m.user_id = coalesce(t.author_id, c.author_id,
                                                         case when r.target_type = 'member' then r.target_id end)
    left join profiles p on p.id = m.user_id
   where exists (select 1 from community_moderators where user_id = auth.uid())
     and (g.id is null or community_is_mod(auth.uid(), g.id))
   order by r.n desc, r.l desc
   limit 100
$$;
grant execute on function public.community_mod_queue(text) to authenticated;

create or replace function public.community_mod_log_list(p_limit int default 100)
returns table (id uuid, action text, target_type text, target_id uuid, reason text, created_at timestamptz,
               actor_handle text, subject_handle text, group_slug text)
language sql stable security definer set search_path = public as $$
  select l.id, l.action, l.target_type, l.target_id, l.reason, l.created_at, a.handle, s.handle, g.slug
    from community_mod_log l
    left join community_members a on a.user_id = l.actor_id
    left join community_members s on s.user_id = l.subject_id
    left join community_groups g on g.id = l.group_id
   where exists (select 1 from community_moderators where user_id = auth.uid())
   order by l.created_at desc
   limit least(greatest(p_limit, 1), 300)
$$;
grant execute on function public.community_mod_log_list(int) to authenticated;

create or replace function public.community_mod_bans()
returns table (id uuid, handle text, kind text, reason text, expires_at timestamptz, created_at timestamptz, group_slug text, by_handle text)
language sql stable security definer set search_path = public as $$
  select b.id, m.handle, b.kind, b.reason, b.expires_at, b.created_at, g.slug, a.handle
    from community_bans b
    left join community_members m on m.user_id = b.user_id
    left join community_members a on a.user_id = b.created_by
    left join community_groups g on g.id = b.group_id
   where b.lifted_at is null and (b.expires_at is null or b.expires_at > now())
     and community_is_mod(auth.uid(), b.group_id)
   order by b.created_at desc
$$;
grant execute on function public.community_mod_bans() to authenticated;

create or replace function public.community_mod_team()
returns table (handle text, name text, role text, group_slug text, created_at timestamptz)
language sql stable security invoker set search_path = public as $$
  select m.handle,
         case when p.id is not null then coalesce(nullif(p.business_name, ''), nullif(m.display_name, ''), nullif(p.user_name, '')) end,
         d.role, g.slug, d.created_at
    from community_moderators d
    join community_members m on m.user_id = d.user_id
    left join profiles p on p.id = d.user_id
    left join community_groups g on g.id = d.group_id
   order by (d.role = 'admin') desc, d.group_id nulls first, d.created_at
$$;
grant execute on function public.community_mod_team() to anon, authenticated;

do $$ declare f text; begin
  foreach f in array array[
    'community_mod_remove(text,uuid,text,boolean)', 'community_mod_set_flag(uuid,text,boolean)',
    'community_mod_ban(text,text,text,int,text)', 'community_mod_lift_ban(uuid)', 'community_mod_resolve_report(uuid,text)',
    'community_admin_upsert_group(uuid,text,text,text,text,int,boolean)', 'community_admin_set_moderator(text,text,text,boolean)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Public reads: hide removed posts, mark mods, show removed comments as placeholders
-- ─────────────────────────────────────────────────────────────
drop function if exists public.community_feed(text, text, text, text, int, int, uuid);
create function public.community_feed(
  p_sort text default 'hot', p_group text default null, p_author text default null, p_search text default null,
  p_limit int default 25, p_offset int default 0, p_id uuid default null
) returns table (
  id uuid, group_slug text, group_name text, author_id uuid, author_handle text, author_name text,
  author_avatar text, shop_slug text, shop_name text, title text, body text, photo_urls text[],
  score int, comment_count int, is_pinned bool, created_at timestamptz, edited_at timestamptz,
  recipe jsonb, save_count int, is_locked bool, author_is_mod bool, removed bool
) language sql stable security invoker set search_path = public as $$
  select t.id, g.slug, g.name, t.author_id,
         coalesce(m.handle, nullif(p.community_handle, ''), 'baker'),
         case when p.id is not null then coalesce(nullif(p.business_name, ''), nullif(m.display_name, ''), nullif(p.user_name, '')) end,
         m.avatar_url,
         case when nullif(p.business_name, '') is not null then p.profile_slug end,
         nullif(p.business_name, ''),
         t.title, t.body, coalesce(t.photo_urls, case when t.photo_url is not null then array[t.photo_url] end),
         t.score, t.comment_count, t.is_pinned, t.created_at, t.edited_at,
         t.recipe, t.save_count, t.is_locked,
         community_is_mod(t.author_id, t.group_id),
         t.removed_at is not null
    from community_threads t
    join community_groups g on g.id = t.group_id
    left join community_members m on m.user_id = t.author_id
    left join profiles p on p.id = t.author_id
   where t.title <> ''
     and (t.removed_at is null or (p_id is not null and community_is_mod(auth.uid(), t.group_id)))
     and (p_id is null or t.id = p_id)
     and (p_group  is null or g.slug = p_group)
     and (p_author is null or m.handle = p_author)
     and (p_search is null or t.title ilike '%' || p_search || '%' or t.body ilike '%' || p_search || '%'
          or t.recipe ->> 'name' ilike '%' || p_search || '%')
   order by
     (p_group is not null and t.is_pinned) desc,
     case p_sort
       when 'new' then extract(epoch from t.created_at)
       when 'top' then t.score::float8
       else sign(t.score + t.comment_count) * log(greatest(abs(t.score + t.comment_count), 1))
            + extract(epoch from t.created_at) / 45000.0
     end desc,
     t.created_at desc
   limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)
$$;
grant execute on function public.community_feed(text, text, text, text, int, int, uuid) to anon, authenticated;

drop function if exists public.community_comments_for(uuid);
create function public.community_comments_for(p_thread uuid)
returns table (
  id uuid, parent_id uuid, author_id uuid, author_handle text, author_name text, author_avatar text,
  shop_slug text, body text, score int, created_at timestamptz, author_is_mod bool, removed bool, removed_reason text
) language sql stable security invoker set search_path = public as $$
  with th as (select group_id from community_threads where id = p_thread),
       me as (select community_is_mod(auth.uid(), (select group_id from th)) as is_mod)
  select c.id, c.parent_id,
         case when c.removed_at is null or me.is_mod then c.author_id end,
         case when c.removed_at is null or me.is_mod then coalesce(m.handle, nullif(p.community_handle, ''), 'baker') else 'removed' end,
         case when c.removed_at is null or me.is_mod then
           case when p.id is not null then coalesce(nullif(p.business_name, ''), nullif(m.display_name, ''), nullif(p.user_name, '')) end end,
         case when c.removed_at is null or me.is_mod then m.avatar_url end,
         case when (c.removed_at is null or me.is_mod) and nullif(p.business_name, '') is not null then p.profile_slug end,
         case when c.removed_at is null or me.is_mod then c.body else '' end,
         c.score, c.created_at,
         community_is_mod(c.author_id, (select group_id from th)),
         c.removed_at is not null,
         case when me.is_mod then c.removed_reason end
    from community_comments c
    cross join me
    left join community_members m on m.user_id = c.author_id
    left join profiles p on p.id = c.author_id
   where c.thread_id = p_thread
   order by c.score desc, c.created_at asc
$$;
grant execute on function public.community_comments_for(uuid) to anon, authenticated;

-- Banned members can't start or send DMs.
create or replace function public.fn_community_dm_ban() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid := case when tg_table_name = 'community_messages' then new.sender_id else new.created_by end;
begin
  if exists (select 1 from community_bans where user_id = who and group_id is null and kind = 'ban'
               and lifted_at is null and (expires_at is null or expires_at > now())) then
    raise exception 'Your account can’t send messages right now.';
  end if;
  return new;
end $$;
drop trigger if exists trg_community_dm_ban on public.community_messages;
create trigger trg_community_dm_ban before insert on public.community_messages for each row execute function public.fn_community_dm_ban();
drop trigger if exists trg_community_dm_ban on public.community_conversations;
create trigger trg_community_dm_ban before insert on public.community_conversations for each row execute function public.fn_community_dm_ban();

-- MFA rule on new tables.
do $$ declare t text; begin
  foreach t in array array['community_moderators','community_bans','community_mod_log'] loop
    execute format('drop policy if exists mfa_required on public.%I', t);
    execute format('create policy mfa_required on public.%I as restrictive for all to authenticated using ((select public.mfa_satisfied()))', t);
  end loop;
end $$;

-- First admin: Harvey.
insert into community_moderators (user_id, group_id, role)
select id, null, 'admin' from auth.users where email = 'harveycmedcalf@gmail.com'
on conflict do nothing;

commit;
