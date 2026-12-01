-- Community sidebar stats: members, posts, and distinct bakers who posted or commented in the last 7 days.
begin;
create or replace function public.community_group_stats(p_slug text)
returns table (members int, posts int, active_week int)
language sql stable security invoker set search_path = public as $$
  with g as (select id, member_count from community_groups where slug = p_slug)
  select g.member_count,
         (select count(*)::int from community_threads t where t.group_id = g.id and t.title <> ''),
         (select count(distinct a)::int from (
            select t.author_id a from community_threads t where t.group_id = g.id and t.title <> '' and t.created_at > now() - interval '7 days'
            union all
            select c.author_id from community_comments c join community_threads t on t.id = c.thread_id
             where t.group_id = g.id and c.created_at > now() - interval '7 days') x)
    from g
$$;
grant execute on function public.community_group_stats(text) to anon, authenticated;
commit;
