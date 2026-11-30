-- Recipe posts: a post can carry a frozen recipe snapshot in the app's own recipe
-- format; any signed-in member can save it into their recipe book (the same
-- recipes / recipe_ingredients tables the iPhone app and web dashboard use).

begin;

-- ── Snapshot on the post ─────────────────────────────────────────────────
alter table public.community_threads add column if not exists recipe jsonb;
alter table public.community_threads add column if not exists save_count int not null default 0;

alter table public.community_threads drop constraint if exists community_threads_post_type_check;
alter table public.community_threads add constraint community_threads_post_type_check
  check (post_type = any (array['thread', 'image_post', 'recipe']));

alter table public.community_threads drop constraint if exists community_threads_recipe_shape;
alter table public.community_threads add constraint community_threads_recipe_shape check (
  recipe is null or (
    jsonb_typeof(recipe) = 'object'
    and jsonb_typeof(recipe -> 'ingredients') = 'array'
    and jsonb_array_length(recipe -> 'ingredients') between 1 and 100
    and pg_column_size(recipe) < 64000
  )
);

-- save_count is maintained by the save function only.
create or replace function public.fn_community_thread_guard()
returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() = 1 and current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.score := 0; new.comment_count := 0; new.like_count := 0; new.view_count := 0; new.is_pinned := false; new.save_count := 0;
    else
      new.score := old.score; new.comment_count := old.comment_count; new.like_count := old.like_count;
      new.view_count := old.view_count; new.is_pinned := old.is_pinned; new.author_id := old.author_id;
      new.save_count := old.save_count;
    end if;
  end if;
  return new;
end $$;

-- ── Saves ────────────────────────────────────────────────────────────────
create table if not exists public.community_recipe_saves (
  user_id    uuid not null references auth.users(id) on delete cascade,
  thread_id  uuid not null references public.community_threads(id) on delete cascade,
  recipe_id  uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, thread_id)
);
alter table public.community_recipe_saves enable row level security;
drop policy if exists recipe_saves_read_own on public.community_recipe_saves;
create policy recipe_saves_read_own on public.community_recipe_saves for select to authenticated using (user_id = auth.uid());

-- Lenient JSON readers (the snapshot is client-written).
create or replace function public.cj_num(j jsonb, k text, d float8)
returns float8 language sql immutable as $$
  select case when jsonb_typeof(j -> k) = 'number' then (j ->> k)::float8 else d end
$$;
create or replace function public.cj_txt(j jsonb, k text, d text, maxlen int)
returns text language sql immutable as $$
  select left(coalesce(case when jsonb_typeof(j -> k) = 'string' then nullif(trim(j ->> k), '') end, d), maxlen)
$$;

-- Copies a post's recipe into the caller's recipe book. Saving again returns the
-- same recipe unless they deleted it, in which case it is copied fresh.
create or replace function public.community_save_recipe(p_thread uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_existing uuid;
  v_id uuid := gen_random_uuid();
  v_ts timestamptz := now();
  t record;
  r jsonb;
  ing jsonb;
  n int := 0;
begin
  if v_uid is null then raise exception 'Sign in to save recipes'; end if;

  select s.recipe_id into v_existing from community_recipe_saves s where s.user_id = v_uid and s.thread_id = p_thread;
  if v_existing is not null and exists (select 1 from recipes where id = v_existing and user_id = v_uid and deleted_at is null) then
    return v_existing;
  end if;

  if (select count(*) from community_recipe_saves s where s.user_id = v_uid and s.created_at > now() - interval '1 hour') >= 100 then
    raise exception 'You''ve saved a lot of recipes this hour. Try again a little later.';
  end if;

  select th.id, th.title, th.recipe, g.slug, coalesce(m.handle, 'baker') as handle
    into t
    from community_threads th
    join community_groups g on g.id = th.group_id
    left join community_members m on m.user_id = th.author_id
   where th.id = p_thread;
  if t.id is null or t.recipe is null then raise exception 'That post doesn''t have a recipe.'; end if;
  r := t.recipe;

  insert into recipes (id, user_id, name, yield_quantity, yield_unit, prep_time_minutes, bake_time_minutes,
                       instructions, notes, tags, created_at, updated_at)
  values (
    v_id, v_uid,
    cj_txt(r, 'name', left(t.title, 120), 120),
    greatest(cj_num(r, 'yield_quantity', 1), 0),
    cj_txt(r, 'yield_unit', 'pieces', 40),
    greatest(cj_num(r, 'prep_time_minutes', 0), 0)::int,
    greatest(cj_num(r, 'bake_time_minutes', 0), 0)::int,
    cj_txt(r, 'instructions', '', 20000),
    concat_ws(E'\n\n',
      cj_txt(r, 'notes', null, 4000),
      'From Bakeri Community, shared by u/' || t.handle || ': https://community.bakeriapp.com/c/' || t.slug || '/' || t.id),
    array['community'],
    v_ts, v_ts);

  for ing in select value from jsonb_array_elements(r -> 'ingredients') loop
    continue when cj_txt(ing, 'name', null, 120) is null;
    insert into recipe_ingredients (id, user_id, recipe_id, name, volume_amount, volume_unit, grams_per_cup, notes, sort_order, updated_at)
    values (gen_random_uuid(), v_uid, v_id,
            cj_txt(ing, 'name', null, 120),
            greatest(cj_num(ing, 'volume_amount', 0), 0),
            cj_txt(ing, 'volume_unit', 'cup', 12),
            greatest(cj_num(ing, 'grams_per_cup', 0), 0),
            coalesce(cj_txt(ing, 'notes', null, 200), ''),
            n, v_ts);
    n := n + 1;
  end loop;

  insert into community_recipe_saves (user_id, thread_id, recipe_id) values (v_uid, p_thread, v_id)
    on conflict (user_id, thread_id) do update set recipe_id = excluded.recipe_id, created_at = now();
  if v_existing is null then
    update community_threads set save_count = save_count + 1 where id = p_thread;
  end if;
  return v_id;
end $$;

revoke all on function public.community_save_recipe(uuid) from public, anon;
grant execute on function public.community_save_recipe(uuid) to authenticated;

-- ── Feed returns the recipe + save count ─────────────────────────────────
drop function if exists public.community_feed(text, text, text, text, int, int, uuid);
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
         coalesce(nullif(m.display_name, ''), nullif(p.user_name, '')),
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

commit;
