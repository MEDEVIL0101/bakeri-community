-- Bakeri Community (community.bakeriapp.com) — forum v2 on the old community_* tables.
-- Adds: group slugs/order, forum usernames, up/down votes + score, reports,
-- and read RPCs for the feed and comments. Safe to re-run.

begin;

-- ── Communities ──────────────────────────────────────────────────────────
alter table public.community_groups add column if not exists slug text;
alter table public.community_groups add column if not exists sort_order int not null default 100;
alter table public.community_groups add column if not exists is_listed bool not null default true;

update public.community_groups
   set slug = trim(both '-' from lower(regexp_replace(replace(name, '&', 'and'), '[^a-zA-Z0-9]+', '-', 'g')))
 where slug is null;

create unique index if not exists community_groups_slug_key on public.community_groups (slug);

insert into public.community_groups (name, description, icon_name, is_featured, slug)
select v.name, v.description, v.icon, v.featured, v.slug
  from (values
    ('Show Your Bakes', 'Post what came out of the oven this week. Wins, fails, all of it.', 'camera.fill', true, 'show-your-bakes'),
    ('Cottage Food & Licensing', 'Home-kitchen rules, permits, labels and insurance, by province and state.', 'doc.text.fill', true, 'cottage-food-and-licensing')
  ) as v(name, description, icon, featured, slug)
 where not exists (select 1 from public.community_groups g where g.slug = v.slug);

-- Anyone could create communities through the old app's policy; the team curates them now.
drop policy if exists groups_insert on public.community_groups;

-- ── Forum usernames ──────────────────────────────────────────────────────
create table if not exists public.community_members (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  handle       text not null check (handle ~ '^[a-z0-9_]{3,20}$'),
  display_name text check (char_length(display_name) <= 40),
  bio          text check (char_length(bio) <= 280),
  avatar_url   text,
  created_at   timestamptz not null default now()
);
create unique index if not exists community_members_handle_key on public.community_members (handle);
alter table public.community_members enable row level security;

drop policy if exists members_read on public.community_members;
create policy members_read on public.community_members for select using (true);
drop policy if exists members_insert_own on public.community_members;
create policy members_insert_own on public.community_members for insert to authenticated with check (user_id = auth.uid());
drop policy if exists members_update_own on public.community_members;
create policy members_update_own on public.community_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── Votes + score ────────────────────────────────────────────────────────
alter table public.community_threads  add column if not exists score int not null default 0;
alter table public.community_comments add column if not exists score int not null default 0;

create table if not exists public.community_votes (
  user_id     uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('thread', 'comment')),
  target_id   uuid not null,
  value       smallint not null check (value in (-1, 1)),
  created_at  timestamptz not null default now(),
  primary key (user_id, target_type, target_id)
);
create index if not exists community_votes_target on public.community_votes (target_type, target_id);
alter table public.community_votes enable row level security;

drop policy if exists votes_read_own on public.community_votes;
create policy votes_read_own on public.community_votes for select to authenticated using (user_id = auth.uid());
drop policy if exists votes_insert_own on public.community_votes;
create policy votes_insert_own on public.community_votes for insert to authenticated
  with check (user_id = auth.uid() and (
    select count(*) from public.community_votes v
     where v.user_id = auth.uid() and v.created_at > now() - interval '1 hour') < 300);
drop policy if exists votes_update_own on public.community_votes;
create policy votes_update_own on public.community_votes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists votes_delete_own on public.community_votes;
create policy votes_delete_own on public.community_votes for delete to authenticated using (user_id = auth.uid());

create or replace function public.fn_community_vote_score()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  d int := coalesce(case when tg_op <> 'DELETE' then new.value end, 0)
         - coalesce(case when tg_op <> 'INSERT' then old.value end, 0);
  t text := coalesce(new.target_type, old.target_type);
  i uuid := coalesce(new.target_id, old.target_id);
begin
  if d = 0 then return null; end if;
  if t = 'thread' then
    update public.community_threads set score = score + d where id = i;
  else
    update public.community_comments set score = score + d where id = i;
  end if;
  return null;
end $$;

drop trigger if exists trg_community_vote_score on public.community_votes;
create trigger trg_community_vote_score after insert or update or delete on public.community_votes
  for each row execute function public.fn_community_vote_score();

-- Authors can't set their own score/counters on insert or edit.
create or replace function public.fn_community_thread_guard()
returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() = 1 and current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.score := 0; new.comment_count := 0; new.like_count := 0; new.view_count := 0; new.is_pinned := false;
    else
      new.score := old.score; new.comment_count := old.comment_count; new.like_count := old.like_count;
      new.view_count := old.view_count; new.is_pinned := old.is_pinned; new.author_id := old.author_id;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_community_thread_guard on public.community_threads;
create trigger trg_community_thread_guard before insert or update on public.community_threads
  for each row execute function public.fn_community_thread_guard();

create or replace function public.fn_community_comment_guard()
returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() = 1 and current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then new.score := 0; new.like_count := 0;
    else new.score := old.score; new.like_count := old.like_count; new.author_id := old.author_id; new.thread_id := old.thread_id;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_community_comment_guard on public.community_comments;
create trigger trg_community_comment_guard before insert or update on public.community_comments
  for each row execute function public.fn_community_comment_guard();

-- The old counters ran as the commenter, so RLS silently blocked them on other people's threads.
alter function public.fn_community_thread_comment_count() security definer set search_path = public;
alter function public.fn_community_group_member_count()  security definer set search_path = public;
update public.community_threads t set comment_count = (select count(*) from public.community_comments c where c.thread_id = t.id);
update public.community_groups g set member_count = (select count(*) from public.community_group_members m where m.group_id = g.id);

-- Comment edits (own).
drop policy if exists comments_update_own on public.community_comments;
create policy comments_update_own on public.community_comments for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());

-- Length limits (existing rows already fit).
alter table public.community_threads  drop constraint if exists community_threads_len;
alter table public.community_threads  add  constraint community_threads_len  check (char_length(title) <= 300 and char_length(body) <= 40000);
alter table public.community_comments drop constraint if exists community_comments_len;
alter table public.community_comments add  constraint community_comments_len check (char_length(body) between 1 and 10000);

-- ── Reports ──────────────────────────────────────────────────────────────
create table if not exists public.community_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('thread', 'comment', 'member')),
  target_id   uuid not null,
  reason      text not null check (char_length(reason) between 1 and 500),
  created_at  timestamptz not null default now()
);
alter table public.community_reports enable row level security;
drop policy if exists reports_insert_own on public.community_reports;
create policy reports_insert_own on public.community_reports for insert to authenticated
  with check (reporter_id = auth.uid() and (
    select count(*) from public.community_reports r
     where r.reporter_id = auth.uid() and r.created_at > now() - interval '1 hour') < 20);

-- ── Read RPCs ────────────────────────────────────────────────────────────
drop function if exists public.community_feed(text, text, text, text, int, int);
create or replace function public.community_feed(
  p_sort   text default 'hot',
  p_group  text default null,
  p_author text default null,
  p_search text default null,
  p_limit  int  default 25,
  p_offset int  default 0,
  p_id     uuid default null
) returns table (
  id uuid, group_slug text, group_name text, author_id uuid, author_handle text, author_name text,
  author_avatar text, shop_slug text, shop_name text, title text, body text, photo_urls text[],
  score int, comment_count int, is_pinned bool, created_at timestamptz, edited_at timestamptz
) language sql stable security invoker set search_path = public as $$
  select t.id, g.slug, g.name, t.author_id,
         coalesce(m.handle, nullif(p.community_handle, ''), 'baker'),
         coalesce(nullif(m.display_name, ''), nullif(p.user_name, '')),
         m.avatar_url,
         case when nullif(p.business_name, '') is not null then p.profile_slug end,
         nullif(p.business_name, ''),
         t.title, t.body, coalesce(t.photo_urls, case when t.photo_url is not null then array[t.photo_url] end),
         t.score, t.comment_count, t.is_pinned, t.created_at, t.edited_at
    from community_threads t
    join community_groups g on g.id = t.group_id
    left join community_members m on m.user_id = t.author_id
    left join profiles p on p.id = t.author_id
   where t.title <> ''
     and (p_id is null or t.id = p_id)
     and (p_group  is null or g.slug = p_group)
     and (p_author is null or m.handle = p_author)
     and (p_search is null or t.title ilike '%' || p_search || '%' or t.body ilike '%' || p_search || '%')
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

create or replace function public.community_comments_for(p_thread uuid)
returns table (
  id uuid, parent_id uuid, author_id uuid, author_handle text, author_name text, author_avatar text,
  shop_slug text, body text, score int, created_at timestamptz
) language sql stable security invoker set search_path = public as $$
  select c.id, c.parent_id, c.author_id,
         coalesce(m.handle, nullif(p.community_handle, ''), 'baker'),
         coalesce(nullif(m.display_name, ''), nullif(p.user_name, '')),
         m.avatar_url,
         case when nullif(p.business_name, '') is not null then p.profile_slug end,
         c.body, c.score, c.created_at
    from community_comments c
    left join community_members m on m.user_id = c.author_id
    left join profiles p on p.id = c.author_id
   where c.thread_id = p_thread
   order by c.score desc, c.created_at asc
$$;

grant execute on function public.community_feed(text, text, text, text, int, int, uuid) to anon, authenticated;
grant execute on function public.community_comments_for(uuid) to anon, authenticated;

commit;
