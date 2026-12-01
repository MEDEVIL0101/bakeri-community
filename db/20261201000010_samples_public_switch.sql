-- Switch: show team sample content to everyone (pre-launch testing with the team).
-- Samples always keep their SAMPLE label in the UI. Turn off (or clear samples) before launch.
begin;

create table if not exists public.community_settings (
  key        text primary key,
  value      jsonb not null,
  updated_by uuid references auth.users on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.community_settings enable row level security;
drop policy if exists settings_read on public.community_settings;
create policy settings_read on public.community_settings for select using (true);
drop policy if exists mfa_required on public.community_settings;
create policy mfa_required on public.community_settings as restrictive for all to authenticated using ((select public.mfa_satisfied()));

create or replace function public.community_samples_public() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (value)::text = 'true' from community_settings where key = 'samples_public'), false)
$$;
grant execute on function public.community_samples_public() to anon, authenticated;

create or replace function public.community_admin_set_samples_public(p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not community_is_admin(auth.uid()) then raise exception 'Admins only.'; end if;
  insert into community_settings (key, value, updated_by, updated_at) values ('samples_public', to_jsonb(p_on), auth.uid(), now())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  perform community_mod_note(case when p_on then 'samples_public_on' else 'samples_public_off' end, null, null, null, null, null);
end $$;
revoke all on function public.community_admin_set_samples_public(boolean) from public, anon;
grant execute on function public.community_admin_set_samples_public(boolean) to authenticated;


create or replace function public.community_feed(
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
     and (not t.is_sample or community_samples_public() or community_is_mod(auth.uid(), t.group_id))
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


create or replace function public.community_comments_for(p_thread uuid)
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
     and (not c.is_sample or me.is_mod or community_samples_public())
     and (not (select is_sample from th) or me.is_mod or community_samples_public())
   order by c.score desc, c.created_at asc
$$;
grant execute on function public.community_comments_for(uuid) to anon, authenticated;

-- On now, per Harvey (team-only link, pre-launch).
insert into community_settings (key, value) values ('samples_public', 'true'::jsonb)
on conflict (key) do update set value = excluded.value, updated_at = now();

commit;
