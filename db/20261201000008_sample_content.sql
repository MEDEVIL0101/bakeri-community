-- Sample content: a team-only preview of the forum filled out.
-- Rows flagged is_sample are visible ONLY to moderators/admins, carry a display-only
-- sample_author, are tagged "Sample" in the UI, never earn badges/karma/streaks/notifications,
-- and are excluded from all stats. Remove everything with community_admin_clear_samples().
begin;

alter table public.community_threads
  add column if not exists is_sample boolean not null default false,
  add column if not exists sample_author jsonb;
alter table public.community_comments
  add column if not exists is_sample boolean not null default false,
  add column if not exists sample_author jsonb;
create index if not exists community_threads_sample on public.community_threads (is_sample) where is_sample;

-- Members can never create or edit sample flags.
create or replace function public.fn_community_thread_guard()
returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() = 1 and current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.score := 0; new.comment_count := 0; new.like_count := 0; new.view_count := 0; new.is_pinned := false; new.save_count := 0;
      new.removed_at := null; new.removed_by := null; new.removed_reason := null; new.is_locked := false;
      new.is_sample := false; new.sample_author := null;
    else
      new.score := old.score; new.comment_count := old.comment_count; new.like_count := old.like_count;
      new.view_count := old.view_count; new.is_pinned := old.is_pinned; new.author_id := old.author_id;
      new.save_count := old.save_count;
      new.removed_at := old.removed_at; new.removed_by := old.removed_by; new.removed_reason := old.removed_reason;
      new.is_locked := old.is_locked; new.is_sample := old.is_sample; new.sample_author := old.sample_author;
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
      new.is_sample := false; new.sample_author := null;
    else
      new.removed_at := old.removed_at; new.removed_by := old.removed_by; new.removed_reason := old.removed_reason;
      new.is_sample := old.is_sample; new.sample_author := old.sample_author;
    end if;
  end if;
  return new;
end $$;

CREATE OR REPLACE FUNCTION public.fn_community_activity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare owner uuid; parent_author uuid; thread_author uuid;
begin
  -- Sample content (team-only preview) never earns badges, streaks or notifications.
  if tg_table_name in ('community_threads', 'community_comments') then
    if new.is_sample then return null; end if;
  end if;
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
end $function$;

CREATE OR REPLACE FUNCTION public.community_check_badges(p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    from community_threads where author_id = p_user and not is_sample;
  select count(*), coalesce(max(score), 0), karma + coalesce(sum(score), 0)
    into comments, top_comment, karma
    from community_comments where author_id = p_user and not is_sample;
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
end $function$;

CREATE OR REPLACE FUNCTION public.community_member_stats(p_handle text)
 RETURNS TABLE(posts integer, comments integer, karma integer, current_streak integer, best_streak integer, badges jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with m as (select user_id from community_members where handle = lower(p_handle))
  select
    (select count(*)::int from community_threads t, m where t.author_id = m.user_id and t.title <> '' and not t.is_sample),
    (select count(*)::int from community_comments c, m where c.author_id = m.user_id and not c.is_sample),
    (select (coalesce((select sum(score) from community_threads t where t.author_id = m.user_id and not t.is_sample), 0)
           + coalesce((select sum(score) from community_comments c where c.author_id = m.user_id and not c.is_sample), 0))::int from m),
    s.current_streak, s.best_streak,
    coalesce((select jsonb_agg(jsonb_build_object('badge', b.badge, 'awarded_at', b.awarded_at) order by b.awarded_at)
                from community_badges b, m where b.user_id = m.user_id), '[]'::jsonb)
  from m, lateral community_streak(m.user_id) s
$function$;

CREATE OR REPLACE FUNCTION public.community_group_stats(p_slug text)
 RETURNS TABLE(members integer, posts integer, active_week integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with g as (select id, member_count from community_groups where slug = p_slug)
  select g.member_count,
         (select count(*)::int from community_threads t where t.group_id = g.id and t.title <> '' and not t.is_sample),
         (select count(distinct a)::int from (
            select t.author_id a from community_threads t where t.group_id = g.id and t.title <> '' and not t.is_sample and t.created_at > now() - interval '7 days'
            union all
            select c.author_id from community_comments c join community_threads t on t.id = c.thread_id
             where t.group_id = g.id and not c.is_sample and c.created_at > now() - interval '7 days') x)
    from g
$function$;

-- Feed: samples only for moderators; display the sample author.
drop function if exists public.community_feed(text, text, text, text, int, int, uuid);
create function public.community_feed(
  p_sort text default 'hot', p_group text default null, p_author text default null, p_search text default null,
  p_limit int default 25, p_offset int default 0, p_id uuid default null
) returns table (
  id uuid, group_slug text, group_name text, author_id uuid, author_handle text, author_name text,
  author_avatar text, shop_slug text, shop_name text, title text, body text, photo_urls text[],
  score int, comment_count int, is_pinned bool, created_at timestamptz, edited_at timestamptz,
  recipe jsonb, save_count int, is_locked bool, author_is_mod bool, removed bool, is_sample bool
) language sql stable security invoker set search_path = public as $$
  select t.id, g.slug, g.name, case when t.is_sample then null else t.author_id end,
         case when t.is_sample then t.sample_author ->> 'handle' else coalesce(m.handle, nullif(p.community_handle, ''), 'baker') end,
         case when t.is_sample then t.sample_author ->> 'name'
              when p.id is not null then coalesce(nullif(p.business_name, ''), nullif(m.display_name, ''), nullif(p.user_name, '')) end,
         case when t.is_sample then null else m.avatar_url end,
         case when t.is_sample then null when nullif(p.business_name, '') is not null then p.profile_slug end,
         case when t.is_sample then t.sample_author ->> 'shop_name' else nullif(p.business_name, '') end,
         t.title, t.body, coalesce(t.photo_urls, case when t.photo_url is not null then array[t.photo_url] end),
         t.score, t.comment_count, t.is_pinned, t.created_at, t.edited_at,
         t.recipe, t.save_count, t.is_locked,
         case when t.is_sample then coalesce((t.sample_author ->> 'is_team')::boolean, false) else community_is_mod(t.author_id, t.group_id) end,
         t.removed_at is not null, t.is_sample
    from community_threads t
    join community_groups g on g.id = t.group_id
    left join community_members m on m.user_id = t.author_id
    left join profiles p on p.id = t.author_id
   where t.title <> ''
     and (not t.is_sample or community_is_mod(auth.uid(), t.group_id))
     and (t.removed_at is null or (p_id is not null and community_is_mod(auth.uid(), t.group_id)))
     and (p_id is null or t.id = p_id)
     and (p_group  is null or g.slug = p_group)
     and (p_author is null or (case when t.is_sample then t.sample_author ->> 'handle' else m.handle end) = p_author)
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
  shop_slug text, body text, score int, created_at timestamptz, author_is_mod bool, removed bool, removed_reason text, is_sample bool
) language sql stable security invoker set search_path = public as $$
  with th as (select group_id, is_sample from community_threads where id = p_thread),
       me as (select community_is_mod(auth.uid(), (select group_id from th)) as is_mod)
  select c.id, c.parent_id,
         case when c.is_sample then null when c.removed_at is null or me.is_mod then c.author_id end,
         case when c.removed_at is not null and not me.is_mod then 'removed'
              when c.is_sample then c.sample_author ->> 'handle'
              else coalesce(m.handle, nullif(p.community_handle, ''), 'baker') end,
         case when c.removed_at is not null and not me.is_mod then null
              when c.is_sample then c.sample_author ->> 'name'
              when p.id is not null then coalesce(nullif(p.business_name, ''), nullif(m.display_name, ''), nullif(p.user_name, '')) end,
         case when c.is_sample or (c.removed_at is not null and not me.is_mod) then null else m.avatar_url end,
         case when c.is_sample or (c.removed_at is not null and not me.is_mod) then null
              when nullif(p.business_name, '') is not null then p.profile_slug end,
         case when c.removed_at is null or me.is_mod then c.body else '' end,
         c.score, c.created_at,
         case when c.is_sample then coalesce((c.sample_author ->> 'is_team')::boolean, false) else community_is_mod(c.author_id, (select group_id from th)) end,
         c.removed_at is not null,
         case when me.is_mod then c.removed_reason end,
         c.is_sample
    from community_comments c
    cross join me
    left join community_members m on m.user_id = c.author_id
    left join profiles p on p.id = c.author_id
   where c.thread_id = p_thread
     and (not c.is_sample or me.is_mod)
     and (not (select is_sample from th) or me.is_mod)
   order by c.score desc, c.created_at asc
$$;
grant execute on function public.community_comments_for(uuid) to anon, authenticated;

-- One click removes every sample post, comment, vote and report.
create or replace function public.community_admin_clear_samples() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not community_is_admin(auth.uid()) then raise exception 'Admins only.'; end if;
  delete from community_votes v using community_threads t where v.target_type = 'thread' and v.target_id = t.id and t.is_sample;
  delete from community_votes v using community_comments c where v.target_type = 'comment' and v.target_id = c.id and c.is_sample;
  delete from community_reports r using community_threads t where r.target_type = 'thread' and r.target_id = t.id and t.is_sample;
  delete from community_reports r using community_comments c where r.target_type = 'comment' and r.target_id = c.id and c.is_sample;
  delete from community_recipe_saves s using community_threads t where s.thread_id = t.id and t.is_sample;
  delete from community_comments where is_sample;
  delete from community_threads where is_sample;
  get diagnostics n = row_count;
  perform community_mod_note('clear_samples', null, null, null, null, n || ' sample posts');
  return n;
end $$;
revoke all on function public.community_admin_clear_samples() from public, anon;
grant execute on function public.community_admin_clear_samples() to authenticated;

create or replace function public.community_sample_count() returns int
language sql stable security definer set search_path = public as $$
  select case when community_is_admin(auth.uid()) then (select count(*)::int from community_threads where is_sample) else 0 end
$$;
grant execute on function public.community_sample_count() to authenticated;

commit;
