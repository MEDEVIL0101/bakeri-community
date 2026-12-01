import { supabase } from './supabase';
import type { RecipeSnap } from './recipes';

export type Group = {
  id: string; name: string; slug: string; description: string; icon_name: string;
  is_featured: boolean; member_count: number; created_at: string; emoji?: string | null;
  sort_order?: number; is_listed?: boolean;
};

export type Post = {
  id: string; group_slug: string; group_name: string; author_id: string; author_handle: string;
  author_name: string | null; author_avatar: string | null; shop_slug: string | null; shop_name: string | null;
  title: string; body: string; photo_urls: string[] | null; score: number; comment_count: number;
  is_pinned: boolean; created_at: string; edited_at: string | null;
  recipe: RecipeSnap | null; save_count: number;
  is_locked?: boolean; author_is_mod?: boolean; removed?: boolean; is_sample?: boolean;
};

export type Comment = {
  id: string; parent_id: string | null; author_id: string; author_handle: string; author_name: string | null;
  author_avatar: string | null; shop_slug: string | null; body: string; score: number; created_at: string;
  author_is_mod?: boolean; removed?: boolean; removed_reason?: string | null; is_sample?: boolean;
};

export type Member = { user_id: string; handle: string; display_name: string | null; bio: string | null; avatar_url: string | null; created_at: string };

export type Sort = 'hot' | 'new' | 'top';
export type TargetType = 'thread' | 'comment';

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

let groupsCache: Promise<Group[]> | null = null;
export function fetchGroups(): Promise<Group[]> {
  groupsCache ??= (async () =>
    check(await supabase
      .from('community_groups')
      .select('id,name,slug,description,icon_name,is_featured,member_count,created_at,emoji,sort_order,is_listed')
      .eq('is_listed', true)
      .order('is_featured', { ascending: false })
      .order('sort_order')
      .order('name')) as Group[])();
  groupsCache.catch(() => { groupsCache = null; });
  return groupsCache;
}

export async function fetchFeed(opts: {
  sort?: Sort; group?: string | null; author?: string | null; search?: string | null; groups?: string[]; limit?: number; offset?: number;
}): Promise<Post[]> {
  const rows = check(await supabase.rpc('community_feed', {
    p_sort: opts.sort ?? 'hot',
    p_group: opts.group ?? null,
    p_author: opts.author ?? null,
    p_search: opts.search?.trim() || null,
    p_limit: opts.limit ?? 25,
    p_offset: opts.offset ?? 0,
  })) as Post[];
  return opts.groups ? rows.filter((p) => opts.groups!.includes(p.group_slug)) : rows;
}

export async function fetchPost(id: string): Promise<Post | null> {
  const rows = check(await supabase.rpc('community_feed', { p_id: id, p_limit: 1 })) as Post[];
  return rows[0] ?? null;
}

export async function fetchComments(threadId: string): Promise<Comment[]> {
  return check(await supabase.rpc('community_comments_for', { p_thread: threadId })) as Comment[];
}

export async function fetchMyVotes(userId: string, type: TargetType, ids: string[]): Promise<Record<string, number>> {
  if (!ids.length) return {};
  const rows = check(await supabase.from('community_votes').select('target_id,value')
    .eq('user_id', userId).eq('target_type', type).in('target_id', ids)) as { target_id: string; value: number }[];
  return Object.fromEntries(rows.map((r) => [r.target_id, r.value]));
}

export async function castVote(userId: string, type: TargetType, id: string, value: -1 | 0 | 1) {
  if (value === 0) {
    check(await supabase.from('community_votes').delete().match({ user_id: userId, target_type: type, target_id: id }));
  } else {
    check(await supabase.from('community_votes').upsert(
      { user_id: userId, target_type: type, target_id: id, value },
      { onConflict: 'user_id,target_type,target_id' },
    ));
  }
}

export async function createPost(userId: string, groupId: string, title: string, body: string, photoUrls: string[], recipe: RecipeSnap | null = null): Promise<string> {
  const row = check(await supabase.from('community_threads').insert({
    author_id: userId, group_id: groupId, title: title.trim(), body: body.trim(),
    photo_urls: photoUrls, post_type: recipe ? 'recipe' : photoUrls.length ? 'image_post' : 'thread', recipe,
  }).select('id').single()) as { id: string };
  return row.id;
}

export async function updatePost(id: string, title: string, body: string) {
  check(await supabase.from('community_threads')
    .update({ title: title.trim(), body: body.trim(), is_edited: true, edited_at: new Date().toISOString() }).eq('id', id));
}

export async function deletePost(id: string) {
  check(await supabase.from('community_threads').delete().eq('id', id));
}

export async function createComment(userId: string, threadId: string, parentId: string | null, body: string) {
  check(await supabase.from('community_comments').insert({ author_id: userId, thread_id: threadId, parent_id: parentId, body: body.trim() }));
}

export async function updateComment(id: string, body: string) {
  check(await supabase.from('community_comments').update({ body: body.trim() }).eq('id', id));
}

export async function deleteComment(id: string) {
  check(await supabase.from('community_comments').delete().eq('id', id));
}

export async function fetchJoined(userId: string): Promise<string[]> {
  const rows = check(await supabase.from('community_group_members').select('group_id').eq('user_id', userId)) as { group_id: string }[];
  return rows.map((r) => r.group_id);
}

export async function setJoined(userId: string, groupId: string, join: boolean) {
  if (join) check(await supabase.from('community_group_members').upsert({ user_id: userId, group_id: groupId }, { onConflict: 'group_id,user_id', ignoreDuplicates: true }));
  else check(await supabase.from('community_group_members').delete().match({ user_id: userId, group_id: groupId }));
}

export async function fetchMember(userId: string): Promise<Member | null> {
  return check(await supabase.from('community_members').select('*').eq('user_id', userId).maybeSingle()) as Member | null;
}

export async function fetchMemberByHandle(handle: string): Promise<Member | null> {
  return check(await supabase.from('community_members').select('*').eq('handle', handle.toLowerCase()).maybeSingle()) as Member | null;
}

export async function fetchShop(userId: string): Promise<{ slug: string; name: string } | null> {
  const row = check(await supabase.from('profiles').select('profile_slug,business_name').eq('id', userId).maybeSingle()) as
    { profile_slug: string | null; business_name: string | null } | null;
  return row?.profile_slug && row.business_name ? { slug: row.profile_slug, name: row.business_name } : null;
}

export const HANDLE_RE = /^[a-z0-9_]{3,20}$/;

export async function handleAvailable(handle: string): Promise<boolean> {
  const rows = check(await supabase.from('community_members').select('user_id').eq('handle', handle).limit(1)) as unknown[];
  return rows.length === 0;
}

export async function createMember(userId: string, handle: string, displayName: string | null): Promise<Member> {
  return check(await supabase.from('community_members')
    .insert({ user_id: userId, handle, display_name: displayName?.trim() || null }).select('*').single()) as Member;
}

export async function updateMember(userId: string, patch: Partial<Pick<Member, 'display_name' | 'bio' | 'avatar_url'>>): Promise<Member> {
  return check(await supabase.from('community_members').update(patch).eq('user_id', userId).select('*').single()) as Member;
}

export function resetGroupsCache() { groupsCache = null; }

export async function report(targetType: 'thread' | 'comment' | 'member' | 'message', targetId: string, reason: string) {
  const { data } = await supabase.auth.getUser();
  check(await supabase.from('community_reports').insert({ reporter_id: data.user?.id, target_type: targetType, target_id: targetId, reason }));
}

/** Shrinks a photo to ≤1600px JPEG and uploads it to community-images/{UID}/… (uppercase folder, per storage policy). */
export async function uploadPhoto(userId: string, file: File): Promise<string> {
  const blob = await downscale(file, 1600);
  const path = `${userId.toUpperCase()}/${crypto.randomUUID().toUpperCase()}.jpg`;
  check(await supabase.storage.from('community-images').upload(path, blob, { contentType: 'image/jpeg', upsert: false }));
  return supabase.storage.from('community-images').getPublicUrl(path).data.publicUrl;
}

async function downscale(file: File, max: number): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read that photo.'))), 'image/jpeg', 0.85));
}

export type GroupStats = { members: number; posts: number; active_week: number };
export async function fetchGroupStats(slug: string): Promise<GroupStats | null> {
  const rows = check(await supabase.rpc('community_group_stats', { p_slug: slug })) as GroupStats[];
  return rows[0] ?? null;
}
