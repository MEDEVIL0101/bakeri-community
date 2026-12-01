import { supabase } from './supabase';

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}
const one = <T,>(r: T[] | T): T => (Array.isArray(r) ? r[0] : r);

export type ModStatus = { is_admin: boolean; site_wide: boolean; group_ids: string[]; open_reports: number };
export const NO_MOD: ModStatus = { is_admin: false, site_wide: false, group_ids: [], open_reports: 0 };
export async function fetchModStatus(): Promise<ModStatus> {
  return one(check(await supabase.rpc('community_my_mod_status')) as ModStatus[]) ?? NO_MOD;
}

export const REMOVE_REASONS = ['Spam', 'Rude or harassing', 'Unsafe food advice', 'Off topic', 'Duplicate post', 'Self-promotion'];
export const REPORT_REASONS = ['Spam', 'Rude or harassing', 'Unsafe food advice', 'Off topic', 'Self-promotion', 'Something else'];

export async function modRemove(type: 'thread' | 'comment', id: string, reason: string, remove = true) {
  check(await supabase.rpc('community_mod_remove', { p_type: type, p_id: id, p_reason: reason, p_remove: remove }));
}
export async function modSetFlag(threadId: string, flag: 'pinned' | 'locked', on: boolean) {
  check(await supabase.rpc('community_mod_set_flag', { p_thread: threadId, p_flag: flag, p_on: on }));
}
export async function modBan(handle: string, groupSlug: string | null, kind: 'mute' | 'ban', days: number | null, reason: string) {
  return check(await supabase.rpc('community_mod_ban', { p_handle: handle, p_group_slug: groupSlug, p_kind: kind, p_days: days, p_reason: reason })) as string;
}
export async function modLiftBan(id: string) { check(await supabase.rpc('community_mod_lift_ban', { p_ban: id })); }
export async function modResolveReport(reportTarget: string, status: 'actioned' | 'dismissed' | 'open') {
  check(await supabase.rpc('community_mod_resolve_report', { p_report: reportTarget, p_status: status }));
}

export type QueueItem = {
  target_type: 'thread' | 'comment' | 'member' | 'message'; target_id: string; report_count: number; reasons: string[];
  first_reported: string; last_reported: string; status: string; thread_id: string | null; thread_title: string | null;
  group_slug: string | null; body: string; author_handle: string | null; author_name: string | null; removed: boolean;
};
export async function fetchQueue(status: 'open' | 'all' = 'open'): Promise<QueueItem[]> {
  return check(await supabase.rpc('community_mod_queue', { p_status: status })) as QueueItem[];
}
/** One report id per target, so "dismiss" can act on the whole group. */
export async function firstReportId(type: string, targetId: string): Promise<string | null> {
  const rows = check(await supabase.from('community_reports').select('id').eq('target_type', type).eq('target_id', targetId).limit(1)) as { id: string }[];
  return rows[0]?.id ?? null;
}

export type LogEntry = { id: string; action: string; target_type: string | null; target_id: string | null; reason: string | null; created_at: string; actor_handle: string | null; subject_handle: string | null; group_slug: string | null };
export async function fetchModLog(): Promise<LogEntry[]> {
  return check(await supabase.rpc('community_mod_log_list', { p_limit: 150 })) as LogEntry[];
}

export type BanRow = { id: string; handle: string | null; kind: 'mute' | 'ban'; reason: string; expires_at: string | null; created_at: string; group_slug: string | null; by_handle: string | null };
export async function fetchBans(): Promise<BanRow[]> {
  return check(await supabase.rpc('community_mod_bans')) as BanRow[];
}

export type TeamRow = { handle: string; name: string | null; role: 'admin' | 'mod'; group_slug: string | null; created_at: string };
export async function fetchTeam(): Promise<TeamRow[]> {
  return check(await supabase.rpc('community_mod_team')) as TeamRow[];
}
export async function setModerator(handle: string, groupSlug: string | null, role: 'admin' | 'mod', add: boolean) {
  check(await supabase.rpc('community_admin_set_moderator', { p_handle: handle, p_group_slug: groupSlug, p_role: role, p_add: add }));
}

export type GroupRow = { id: string; name: string; slug: string; description: string; emoji: string | null; sort_order: number; is_listed: boolean; member_count: number };
export async function fetchAllGroups(): Promise<GroupRow[]> {
  return check(await supabase.from('community_groups').select('id,name,slug,description,emoji,sort_order,is_listed,member_count').order('sort_order').order('name')) as GroupRow[];
}
export async function upsertGroup(g: { id: string | null; name: string; slug: string; description: string; emoji: string; sort_order: number; is_listed: boolean }) {
  return check(await supabase.rpc('community_admin_upsert_group', {
    p_id: g.id, p_name: g.name, p_slug: g.slug, p_description: g.description, p_emoji: g.emoji, p_sort: g.sort_order, p_listed: g.is_listed,
  })) as string;
}

export async function sampleCount(): Promise<number> {
  return (check(await supabase.rpc('community_sample_count')) as number) ?? 0;
}
export async function samplesPublic(): Promise<boolean> {
  return !!check(await supabase.rpc('community_samples_public'));
}
export async function setSamplesPublic(on: boolean) {
  check(await supabase.rpc('community_admin_set_samples_public', { p_on: on }));
}
export async function clearSamples(): Promise<number> {
  return (check(await supabase.rpc('community_admin_clear_samples')) as number) ?? 0;
}

const VERBS: Record<string, string> = {
  clear_samples: 'removed sample content:',
  samples_public_on: 'showed sample content to everyone', samples_public_off: 'hid sample content from members',
  remove: 'removed', restore: 'restored', pinned: 'pinned', unpinned: 'unpinned', locked: 'locked', unlocked: 'unlocked',
  mute: 'muted', ban: 'banned', lift_mute: 'unmuted', lift_ban: 'unbanned', report_dismissed: 'dismissed reports on',
  report_actioned: 'actioned reports on', report_open: 'reopened reports on', create_community: 'created community',
  edit_community: 'edited community', add_admin: 'made admin', add_mod: 'made moderator', remove_mod: 'removed moderator',
};
export const verb = (a: string) => VERBS[a] ?? a.replace(/_/g, ' ');
