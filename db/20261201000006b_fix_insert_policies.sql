-- FIX: every community insert was failing with "infinite recursion detected in policy".
-- The hourly rate limits counted rows of the same table inside that table's own policy.
-- Count through a security-definer function instead (same limits).
begin;

create or replace function public.community_recent_count(p_table text, p_user uuid, p_window interval default interval '1 hour')
returns int language plpgsql stable security definer set search_path = public as $$
declare n int;
begin
  case p_table
    when 'threads'  then select count(*) into n from community_threads  where author_id   = p_user and created_at > now() - p_window;
    when 'comments' then select count(*) into n from community_comments where author_id   = p_user and created_at > now() - p_window;
    when 'votes'    then select count(*) into n from community_votes    where user_id     = p_user and created_at > now() - p_window;
    when 'reports'  then select count(*) into n from community_reports  where reporter_id = p_user and created_at > now() - p_window;
    when 'likes'    then select count(*) into n from community_likes    where user_id     = p_user and created_at > now() - p_window;
    else raise exception 'unknown table';
  end case;
  return n;
end $$;
revoke all on function public.community_recent_count(text, uuid, interval) from public, anon;
grant execute on function public.community_recent_count(text, uuid, interval) to authenticated;

drop policy if exists threads_insert on public.community_threads;
create policy threads_insert on public.community_threads for insert to authenticated
  with check (auth.uid() = author_id and public.community_recent_count('threads', auth.uid()) < 20);

drop policy if exists comments_insert on public.community_comments;
create policy comments_insert on public.community_comments for insert to authenticated
  with check (auth.uid() = author_id and public.community_recent_count('comments', auth.uid()) < 60);

drop policy if exists votes_insert_own on public.community_votes;
create policy votes_insert_own on public.community_votes for insert to authenticated
  with check (user_id = auth.uid() and public.community_recent_count('votes', auth.uid()) < 300);

drop policy if exists reports_insert_own on public.community_reports;
create policy reports_insert_own on public.community_reports for insert to authenticated
  with check (reporter_id = auth.uid() and public.community_recent_count('reports', auth.uid()) < 20);

drop policy if exists likes_insert on public.community_likes;
create policy likes_insert on public.community_likes for insert to authenticated
  with check (auth.uid() = user_id and public.community_recent_count('likes', auth.uid()) < 200);

commit;
