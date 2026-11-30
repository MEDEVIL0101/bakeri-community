-- Bakeri accounts (have a profiles row) post under their shop name; forum-only accounts stay u/handle.
begin;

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
  score int, comment_count int, is_pinned bool, created_at timestamptz, edited_at timestamptz,
  recipe jsonb, save_count int
) language sql stable security invoker set search_path = public as $$
  select t.id, g.slug, g.name, t.author_id,
         coalesce(m.handle, nullif(p.community_handle, ''), 'baker'),
         case when p.id is not null then coalesce(nullif(p.business_name, ''), nullif(m.display_name, ''), nullif(p.user_name, '')) end,
         m.avatar_url,
         case when nullif(p.business_name, '') is not null then p.profile_slug end,
         nullif(p.business_name, ''),
         t.title, t.body, coalesce(t.photo_urls, case when t.photo_url is not null then array[t.photo_url] end),
         t.score, t.comment_count, t.is_pinned, t.created_at, t.edited_at,
         t.recipe, t.save_count
    from community_threads t
    join community_groups g on g.id = t.group_id
    left join community_members m on m.user_id = t.author_id
    left join profiles p on p.id = t.author_id
   where t.title <> ''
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

create or replace function public.community_comments_for(p_thread uuid)
returns table (
  id uuid, parent_id uuid, author_id uuid, author_handle text, author_name text, author_avatar text,
  shop_slug text, body text, score int, created_at timestamptz
) language sql stable security invoker set search_path = public as $$
  select c.id, c.parent_id, c.author_id,
         coalesce(m.handle, nullif(p.community_handle, ''), 'baker'),
         case when p.id is not null then coalesce(nullif(p.business_name, ''), nullif(m.display_name, ''), nullif(p.user_name, '')) end,
         m.avatar_url,
         case when nullif(p.business_name, '') is not null then p.profile_slug end,
         c.body, c.score, c.created_at
    from community_comments c
    left join community_members m on m.user_id = c.author_id
    left join profiles p on p.id = c.author_id
   where c.thread_id = p_thread
   order by c.score desc, c.created_at asc
$$;

commit;
