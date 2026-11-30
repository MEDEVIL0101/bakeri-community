import { supabase } from './supabase';

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export type MemberStats = {
  posts: number; comments: number; karma: number; current_streak: number; best_streak: number;
  badges: { badge: string; awarded_at: string }[];
};
export async function fetchMemberStats(handle: string): Promise<MemberStats | null> {
  const rows = check(await supabase.rpc('community_member_stats', { p_handle: handle })) as MemberStats[];
  return rows[0] ?? null;
}

export async function fetchMyStreak(): Promise<{ current_streak: number; best_streak: number }> {
  const rows = check(await supabase.rpc('community_my_streak')) as { current_streak: number; best_streak: number }[] | { current_streak: number; best_streak: number };
  return Array.isArray(rows) ? rows[0] : rows;
}

export type Unread = { messages: number; notifications: number };
export async function fetchUnread(): Promise<Unread> {
  const r = check(await supabase.rpc('community_unread')) as Unread[] | Unread;
  return (Array.isArray(r) ? r[0] : r) ?? { messages: 0, notifications: 0 };
}

export type Notice = {
  id: string; kind: 'reply_post' | 'reply_comment' | 'badge'; badge: string | null; created_at: string; read_at: string | null;
  actor_handle: string | null; actor_name: string | null; thread_id: string | null; thread_title: string | null;
  group_slug: string | null; comment_id: string | null; snippet: string | null;
};
export async function fetchNotices(): Promise<Notice[]> {
  return check(await supabase.rpc('community_notifications_list', { p_limit: 60 })) as Notice[];
}
export async function markNoticesRead(ids: string[] | null = null) {
  check(await supabase.rpc('community_mark_notifications_read', { p_ids: ids }));
}

export type Conversation = {
  id: string; other_id: string; other_handle: string | null; other_name: string | null; other_avatar: string | null;
  last_body: string | null; last_sender: string | null; last_message_at: string; unread: boolean; blocked: boolean;
};
export async function fetchInbox(): Promise<Conversation[]> {
  return check(await supabase.rpc('community_inbox')) as Conversation[];
}

export type Message = { id: string; conversation_id: string; sender_id: string; body: string; created_at: string };
export async function fetchMessages(conversationId: string): Promise<Message[]> {
  return check(await supabase.from('community_messages').select('*').eq('conversation_id', conversationId)
    .order('created_at', { ascending: false }).limit(200)).reverse() as Message[];
}
export async function startConversation(handle: string): Promise<string> {
  return check(await supabase.rpc('community_start_conversation', { p_handle: handle })) as string;
}
export async function sendMessage(conversationId: string, body: string): Promise<Message> {
  const rows = check(await supabase.rpc('community_send_message', { p_conversation: conversationId, p_body: body })) as Message[];
  return rows[0];
}
export async function markConversationRead(conversationId: string) {
  check(await supabase.rpc('community_mark_conversation_read', { p_conversation: conversationId }));
}

export async function isBlocked(me: string, them: string): Promise<boolean> {
  const rows = check(await supabase.from('community_blocks').select('blocked_id').eq('blocker_id', me).eq('blocked_id', them)) as unknown[];
  return rows.length > 0;
}
export async function setBlocked(me: string, them: string, block: boolean) {
  if (block) check(await supabase.from('community_blocks').upsert({ blocker_id: me, blocked_id: them }));
  else check(await supabase.from('community_blocks').delete().eq('blocker_id', me).eq('blocked_id', them));
}
