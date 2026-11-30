-- Bakeri Community: badges, streaks, notifications and direct messages.
-- Badges + streaks are computed server-side (security definer); users can't award themselves anything.
begin;

-- ─────────────────────────────────────────────────────────────
-- Activity days → streaks (a day counts if you post, comment, vote or save a recipe; Toronto time)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.community_activity_days (
  user_id uuid not null references auth.users on delete cascade,
  day     date not null,
  primary key (user_id, day)
);
alter table public.community_activity_days enable row level security;
drop policy if exists activity_read_own on public.community_activity_days;
create policy activity_read_own on public.community_activity_days for select to authenticated using (user_id = auth.uid());

create or replace function public.community_today() returns date
language sql stable as $$ select (now() at time zone 'America/Toronto')::date $$;

create or replace function public.community_streak(p_user uuid, out current_streak int, out best_streak int)
language sql stable security definer set search_path = public as $$
  with d as (
    select day, day - (row_number() over (order by day))::int as grp
      from community_activity_days where user_id = p_user
  ), runs as (select max(day) as last_day, count(*)::int as n from d group by grp)
  select coalesce((select n from runs where last_day >= community_today() - 1 order by last_day desc limit 1), 0),
         coalesce((select max(n) from runs), 0)
$$;
revoke all on function public.community_streak(uuid) from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- Badges
-- ─────────────────────────────────────────────────────────────
create table if not exists public.community_badges (
  user_id    uuid not null references auth.users on delete cascade,
  badge      text not null check (badge ~ '^[a-z0-9_]{2,40}$'),
  awarded_at timestamptz not null default now(),
  primary key (user_id, badge)
);
alter table public.community_badges enable row level security;
drop policy if exists badges_read on public.community_badges;
create policy badges_read on public.community_badges for select using (true);
-- no insert/update/delete policies: only the definer functions below award badges.

-- ─────────────────────────────────────────────────────────────
-- Blocks (stop DMs + reply notifications from someone)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.community_blocks (
  blocker_id uuid not null references auth.users on delete cascade,
  blocked_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.community_blocks enable row level security;
drop policy if exists blocks_own on public.community_blocks;
create policy blocks_own on public.community_blocks for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

create or replace function public.community_is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from community_blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;
revoke all on function public.community_is_blocked(uuid, uuid) from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- Notifications (replies + badges)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.community_notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  kind       text not null check (kind in ('reply_post', 'reply_comment', 'badge')),
  actor_id   uuid references auth.users on delete cascade,
  thread_id  uuid references public.community_threads on delete cascade,
  comment_id uuid references public.community_comments on delete cascade,
  badge      text,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index if not exists community_notifications_user on public.community_notifications (user_id, created_at desc);
alter table public.community_notifications enable row level security;
drop policy if exists notifications_read_own on public.community_notifications;
create policy notifications_read_own on public.community_notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists notifications_delete_own on public.community_notifications;
create policy notifications_delete_own on public.community_notifications for delete to authenticated using (user_id = auth.uid());

create or replace function public.community_award(p_user uuid, p_badge text) returns void
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into community_badges (user_id, badge) values (p_user, p_badge) on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then
    insert into community_notifications (user_id, kind, badge) values (p_user, 'badge', p_badge);
  end if;
end $$;
revoke all on function public.community_award(uuid, text) from public, anon, authenticated;

-- Evaluates every badge for one user. Thresholds must match src/lib/badges.ts.
create or replace function public.community_check_badges(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  posts int; comments int; upvotes int; karma int; recipes int; saves int; photos int;
  top_comment int; streak int; best int; joined timestamptz; shop boolean;
  t int;
begin
  if p_user is null or not exists (select 1 from community_members where user_id = p_user) then return; end if;

  select count(*) filter (where title <> ''),
         count(*) filter (where title <> '' and recipe is not null),
         count(*) filter (where title <> '' and coalesce(array_length(photo_urls, 1), 0) > 0),
         coalesce(sum(score), 0), coalesce(sum(save_count), 0)
    into posts, recipes, photos, karma, saves
    from community_threads where author_id = p_user;
  select count(*), coalesce(max(score), 0), karma + coalesce(sum(score), 0)
    into comments, top_comment, karma
    from community_comments where author_id = p_user;
  select count(*) into upvotes from community_votes where user_id = p_user and value = 1;
  select s.current_streak, s.best_streak into streak, best from community_streak(p_user) s;
  select created_at into joined from community_members where user_id = p_user;
  select exists (select 1 from profiles where id = p_user and coalesce(business_name, '') <> '') into shop;

  if joined < timestamptz '2027-03-01 00:00-05' then perform community_award(p_user, 'founding_member'); end if;
  if shop then perform community_award(p_user, 'bakeri_shop'); end if;

  foreach t in array array[1, 10, 50, 200] loop
    if posts >= t then perform community_award(p_user, 'posts_' || t); end if; end loop;
  foreach t in array array[1, 25, 100, 500] loop
    if comments >= t then perform community_award(p_user, 'comments_' || t); end if; end loop;
  foreach t in array array[10, 100, 500, 2000] loop
    if upvotes >= t then perform community_award(p_user, 'upvotes_' || t); end if; end loop;
  foreach t in array array[10, 100, 1000, 5000] loop
    if karma >= t then perform community_award(p_user, 'karma_' || t); end if; end loop;
  foreach t in array array[1, 10, 25] loop
    if recipes >= t then perform community_award(p_user, 'recipes_' || t); end if; end loop;
  foreach t in array array[10, 100, 1000] loop
    if saves >= t then perform community_award(p_user, 'saved_' || t); end if; end loop;
  foreach t in array array[10, 50] loop
    if photos >= t then perform community_award(p_user, 'photos_' || t); end if; end loop;
  if top_comment >= 10 then perform community_award(p_user, 'top_comment'); end if;
  foreach t in array array[3, 7, 30, 100, 365] loop
    if best >= t then perform community_award(p_user, 'streak_' || t); end if; end loop;
end $$;
revoke all on function public.community_check_badges(uuid) from public, anon, authenticated;

create or replace function public.community_touch(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  insert into community_activity_days (user_id, day) values (p_user, community_today()) on conflict do nothing;
end $$;
revoke all on function public.community_touch(uuid) from public, anon, authenticated;

-- Activity triggers. Failures here never block the post/comment/vote itself.
create or replace function public.fn_community_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; parent_author uuid; thread_author uuid;
begin
  begin
    if tg_table_name = 'community_threads' then
      if new.title <> '' then
        perform community_touch(new.author_id);
        perform community_check_badges(new.author_id);
      end if;

    elsif tg_table_name = 'community_comments' then
      perform community_touch(new.author_id);
      perform community_check_badges(new.author_id);
      select author_id into thread_author from community_threads where id = new.thread_id;
      if new.parent_id is not null then
        select author_id into parent_author from community_comments where id = new.parent_id;
      end if;
      if parent_author is not null and parent_author <> new.author_id
         and not community_is_blocked(parent_author, new.author_id) then
        insert into community_notifications (user_id, kind, actor_id, thread_id, comment_id)
        values (parent_author, 'reply_comment', new.author_id, new.thread_id, new.id);
      end if;
      if thread_author is not null and thread_author <> new.author_id
         and thread_author is distinct from parent_author
         and not community_is_blocked(thread_author, new.author_id) then
        insert into community_notifications (user_id, kind, actor_id, thread_id, comment_id)
        values (thread_author, 'reply_post', new.author_id, new.thread_id, new.id);
      end if;

    elsif tg_table_name = 'community_votes' then
      perform community_touch(new.user_id);
      perform community_check_badges(new.user_id);
      if new.target_type = 'thread' then
        select author_id into owner from community_threads where id = new.target_id;
      else
        select author_id into owner from community_comments where id = new.target_id;
      end if;
      if owner is distinct from new.user_id then perform community_check_badges(owner); end if;

    elsif tg_table_name = 'community_recipe_saves' then
      perform community_touch(new.user_id);
      select author_id into owner from community_threads where id = new.thread_id;
      if owner is distinct from new.user_id then perform community_check_badges(owner); end if;

    elsif tg_table_name = 'community_members' then
      perform community_check_badges(new.user_id);
    end if;
  exception when others then
    raise warning 'community activity trigger failed: %', sqlerrm;
  end;
  return null;
end $$;

-- "z" prefix: runs after the existing score/count triggers on the same tables.
drop trigger if exists trg_community_z_activity on public.community_threads;
create trigger trg_community_z_activity after insert on public.community_threads for each row execute function public.fn_community_activity();
drop trigger if exists trg_community_z_activity on public.community_comments;
create trigger trg_community_z_activity after insert on public.community_comments for each row execute function public.fn_community_activity();
drop trigger if exists trg_community_z_activity on public.community_votes;
create trigger trg_community_z_activity after insert or update on public.community_votes for each row execute function public.fn_community_activity();
drop trigger if exists trg_community_z_activity on public.community_recipe_saves;
create trigger trg_community_z_activity after insert on public.community_recipe_saves for each row execute function public.fn_community_activity();
drop trigger if exists trg_community_z_activity on public.community_members;
create trigger trg_community_z_activity after insert on public.community_members for each row execute function public.fn_community_activity();

-- Public profile stats (counts, karma, streak, badges) for one handle.
create or replace function public.community_member_stats(p_handle text)
returns table (posts int, comments int, karma int, current_streak int, best_streak int, badges jsonb)
language sql stable security definer set search_path = public as $$
  with m as (select user_id from community_members where handle = lower(p_handle))
  select
    (select count(*)::int from community_threads t, m where t.author_id = m.user_id and t.title <> ''),
    (select count(*)::int from community_comments c, m where c.author_id = m.user_id),
    (select (coalesce((select sum(score) from community_threads t where t.author_id = m.user_id), 0)
           + coalesce((select sum(score) from community_comments c where c.author_id = m.user_id), 0))::int from m),
    s.current_streak, s.best_streak,
    coalesce((select jsonb_agg(jsonb_build_object('badge', b.badge, 'awarded_at', b.awarded_at) order by b.awarded_at)
                from community_badges b, m where b.user_id = m.user_id), '[]'::jsonb)
  from m, lateral community_streak(m.user_id) s
$$;
grant execute on function public.community_member_stats(text) to anon, authenticated;

create or replace function public.community_my_streak(out current_streak int, out best_streak int)
language sql stable security definer set search_path = public as $$
  select s.current_streak, s.best_streak from community_streak(auth.uid()) s
$$;
revoke all on function public.community_my_streak() from public, anon;
grant execute on function public.community_my_streak() to authenticated;

create or replace function public.community_mark_notifications_read(p_ids uuid[] default null) returns void
language sql security definer set search_path = public as $$
  update community_notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids))
$$;
revoke all on function public.community_mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.community_mark_notifications_read(uuid[]) to authenticated;

create or replace function public.community_notifications_list(p_limit int default 50)
returns table (id uuid, kind text, badge text, created_at timestamptz, read_at timestamptz,
               actor_handle text, actor_name text, thread_id uuid, thread_title text, group_slug text,
               comment_id uuid, snippet text)
language sql stable security invoker set search_path = public as $$
  select n.id, n.kind, n.badge, n.created_at, n.read_at,
         m.handle, case when p.id is not null then coalesce(nullif(p.business_name, ''), nullif(m.display_name, ''), nullif(p.user_name, '')) end,
         n.thread_id, t.title, g.slug, n.comment_id, left(c.body, 200)
    from community_notifications n
    left join community_members m on m.user_id = n.actor_id
    left join profiles p on p.id = n.actor_id
    left join community_threads t on t.id = n.thread_id
    left join community_groups g on g.id = t.group_id
    left join community_comments c on c.id = n.comment_id
   where n.user_id = auth.uid()
   order by n.created_at desc
   limit least(greatest(p_limit, 1), 100)
$$;
grant execute on function public.community_notifications_list(int) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Direct messages
-- ─────────────────────────────────────────────────────────────
create table if not exists public.community_conversations (
  id              uuid primary key default gen_random_uuid(),
  user_a          uuid not null references auth.users on delete cascade,
  user_b          uuid not null references auth.users on delete cascade,
  created_by      uuid not null references auth.users on delete cascade,
  created_at      timestamptz not null default now(),
  last_message_at timestamptz,
  last_read_a     timestamptz,
  last_read_b     timestamptz,
  check (user_a < user_b),
  unique (user_a, user_b)
);
alter table public.community_conversations enable row level security;
drop policy if exists conversations_read_own on public.community_conversations;
create policy conversations_read_own on public.community_conversations for select to authenticated
  using (auth.uid() in (user_a, user_b));

create table if not exists public.community_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.community_conversations on delete cascade,
  sender_id       uuid not null references auth.users on delete cascade,
  body            text not null check (char_length(body) between 1 and 4000),
  created_at      timestamptz not null default now()
);
create index if not exists community_messages_convo on public.community_messages (conversation_id, created_at);
create index if not exists community_messages_sender on public.community_messages (sender_id, created_at desc);
alter table public.community_messages enable row level security;
drop policy if exists messages_read_own on public.community_messages;
create policy messages_read_own on public.community_messages for select to authenticated
  using (exists (select 1 from community_conversations c where c.id = conversation_id and auth.uid() in (c.user_a, c.user_b)));
-- writes only via community_send_message.

create or replace function public.community_start_conversation(p_handle text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid; a uuid; b uuid; cid uuid;
begin
  if me is null or not exists (select 1 from community_members where user_id = me) then
    raise exception 'Pick a username before messaging.';
  end if;
  select user_id into them from community_members where handle = lower(p_handle);
  if them is null then raise exception 'That user doesn’t exist.'; end if;
  if them = me then raise exception 'You can’t message yourself.'; end if;
  if community_is_blocked(me, them) then raise exception 'You can’t message this user.'; end if;
  a := least(me, them); b := greatest(me, them);
  select id into cid from community_conversations where user_a = a and user_b = b;
  if cid is not null then return cid; end if;
  if (select count(*) from community_conversations where created_by = me and created_at > now() - interval '1 day') >= 20 then
    raise exception 'You’ve started a lot of new conversations today. Try again tomorrow.';
  end if;
  insert into community_conversations (user_a, user_b, created_by) values (a, b, me) returning id into cid;
  return cid;
end $$;
revoke all on function public.community_start_conversation(text) from public, anon;
grant execute on function public.community_start_conversation(text) to authenticated;

create or replace function public.community_send_message(p_conversation uuid, p_body text)
returns setof public.community_messages
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c community_conversations; body text := btrim(coalesce(p_body, ''));
begin
  select * into c from community_conversations where id = p_conversation and me in (user_a, user_b);
  if c.id is null then raise exception 'Conversation not found.'; end if;
  if community_is_blocked(c.user_a, c.user_b) then raise exception 'You can’t message this user.'; end if;
  if char_length(body) < 1 or char_length(body) > 4000 then raise exception 'Messages must be 1–4000 characters.'; end if;
  if (select count(*) from community_messages where sender_id = me and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Slow down a little — try again in a minute.';
  end if;
  -- First message to someone who never replied: max 1 until they answer (stops cold-message spam).
  if c.created_by = me and not exists (select 1 from community_messages where conversation_id = c.id and sender_id <> me)
     and (select count(*) from community_messages where conversation_id = c.id) >= 3 then
    raise exception 'Wait for a reply before sending more.';
  end if;
  update community_conversations
     set last_message_at = now(),
         last_read_a = case when user_a = me then now() else last_read_a end,
         last_read_b = case when user_b = me then now() else last_read_b end
   where id = c.id;
  return query insert into community_messages (conversation_id, sender_id, body) values (c.id, me, body) returning *;
end $$;
revoke all on function public.community_send_message(uuid, text) from public, anon;
grant execute on function public.community_send_message(uuid, text) to authenticated;

create or replace function public.community_mark_conversation_read(p_conversation uuid) returns void
language sql security definer set search_path = public as $$
  update community_conversations
     set last_read_a = case when user_a = auth.uid() then now() else last_read_a end,
         last_read_b = case when user_b = auth.uid() then now() else last_read_b end
   where id = p_conversation and auth.uid() in (user_a, user_b)
$$;
revoke all on function public.community_mark_conversation_read(uuid) from public, anon;
grant execute on function public.community_mark_conversation_read(uuid) to authenticated;

create or replace function public.community_inbox()
returns table (id uuid, other_id uuid, other_handle text, other_name text, other_avatar text,
               last_body text, last_sender uuid, last_message_at timestamptz, unread boolean, blocked boolean)
language sql stable security invoker set search_path = public as $$
  select c.id, o.uid, m.handle,
         case when p.id is not null then coalesce(nullif(p.business_name, ''), nullif(m.display_name, ''), nullif(p.user_name, '')) end,
         m.avatar_url, lm.body, lm.sender_id, coalesce(c.last_message_at, c.created_at),
         lm.sender_id is not null and lm.sender_id <> auth.uid()
           and lm.created_at > coalesce(case when c.user_a = auth.uid() then c.last_read_a else c.last_read_b end, '-infinity'),
         exists (select 1 from community_blocks bl where bl.blocker_id = auth.uid() and bl.blocked_id = o.uid)
    from community_conversations c
    cross join lateral (select case when c.user_a = auth.uid() then c.user_b else c.user_a end as uid) o
    left join community_members m on m.user_id = o.uid
    left join profiles p on p.id = o.uid
    left join lateral (select body, sender_id, created_at from community_messages
                        where conversation_id = c.id order by created_at desc limit 1) lm on true
   where auth.uid() in (c.user_a, c.user_b)
     and (lm.sender_id is not null or c.created_by = auth.uid())
   order by coalesce(c.last_message_at, c.created_at) desc
   limit 100
$$;
grant execute on function public.community_inbox() to authenticated;

create or replace function public.community_unread(out messages int, out notifications int)
language sql stable security invoker set search_path = public as $$
  select (select count(*)::int from community_inbox() i where i.unread and not i.blocked),
         (select count(*)::int from community_notifications where user_id = auth.uid() and read_at is null)
$$;
grant execute on function public.community_unread() to authenticated;

-- Reports can now target messages.
alter table public.community_reports drop constraint if exists community_reports_target_type_check;
alter table public.community_reports add constraint community_reports_target_type_check
  check (target_type in ('thread', 'comment', 'member', 'message'));

-- MFA rule, same as the rest of the schema.
do $$ declare t text; begin
  foreach t in array array['community_activity_days','community_badges','community_blocks','community_notifications',
                           'community_conversations','community_messages'] loop
    execute format('drop policy if exists mfa_required on public.%I', t);
    execute format('create policy mfa_required on public.%I as restrictive for all to authenticated using ((select public.mfa_satisfied()))', t);
  end loop;
end $$;

-- Backfill streak days from existing activity, then award badges to existing members (no notifications for backfill).
insert into community_activity_days (user_id, day)
select author_id, (created_at at time zone 'America/Toronto')::date from community_threads where title <> ''
union select author_id, (created_at at time zone 'America/Toronto')::date from community_comments
union select user_id, (created_at at time zone 'America/Toronto')::date from community_votes
on conflict do nothing;
select community_check_badges(user_id) from community_members;
delete from community_notifications where kind = 'badge';

commit;
