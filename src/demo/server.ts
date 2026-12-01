/**
 * DEMO MODE backend: answers the app's Supabase requests from in-memory sample data.
 * Nothing leaves the browser. Writes (posting, voting, messaging, mod actions) change
 * the in-memory copy only, so the demo feels alive until the page is reloaded.
 */
import {
  ago, bans, byHandle, comments, conversations, GROUPS, joined, ME, MEMBERS, messages, moderators, modLog, notifications,
  reports, threads, uid, votes, type DemoComment, type DemoMember, type DemoThread,
} from './data';

type Row = Record<string, unknown>;
const nowIso = () => new Date().toISOString();
const D = 24 * 60 * 60 * 1000;

// ── Derived lookups ─────────────────────────────────────────────────────
const member = (id: string | null | undefined) => MEMBERS.find((x) => x.user_id === id);
const group = (id: string | null | undefined) => GROUPS.find((x) => x.id === id);
const groupBySlug = (s: string | null | undefined) => GROUPS.find((x) => x.slug === s);
/** Same rule as production: Bakeri accounts (shops / team) show a name; forum-only accounts show u/handle. */
const nameOf = (mm?: DemoMember) => (mm?.shop ? mm.shop.name : mm && (mm.role ? mm.display_name : null)) ?? null;
const isModOf = (userId: string | undefined, groupId: string | null | undefined) =>
  moderators.some((d) => d.user_id === userId && (d.group_id === null || d.group_id === groupId));
const meIsMod = (gid: string | null | undefined) => isModOf(ME.user_id, gid);

const blocks: Row[] = [];
const saves: Row[] = [];
const recipes: Row[] = [];
const recipeIngredients: Row[] = [];
const profiles = () => MEMBERS.filter((x) => x.shop || x.role).map((x) => ({
  id: x.user_id, profile_slug: x.shop?.slug ?? null, business_name: x.shop?.name ?? null, user_name: x.display_name, community_handle: x.handle,
}));
const memberRow = (x: DemoMember) => ({ user_id: x.user_id, handle: x.handle, display_name: x.display_name, bio: x.bio, avatar_url: x.avatar_url, created_at: x.created_at });

// Seed the recipe book with one saved community recipe so it isn't empty.
(function seedBook() {
  const t = threads.find((x) => x.recipe && x.title.startsWith('My mother’s lemon loaf'));
  if (t) saveRecipe(t.id);
})();

function saveRecipe(threadId: string): string {
  const existing = saves.find((s) => s.thread_id === threadId && s.user_id === ME.user_id);
  if (existing) return existing.recipe_id as string;
  const t = threads.find((x) => x.id === threadId)!;
  const r = t.recipe!;
  const id = uid('k');
  const author = member(t.author_id);
  recipes.push({
    id, user_id: ME.user_id, name: r.name, yield_quantity: r.yield_quantity, yield_unit: r.yield_unit, prep_time_minutes: r.prep_time_minutes,
    bake_time_minutes: r.bake_time_minutes, instructions: r.instructions,
    notes: `${r.notes}\n\nFrom Bakeri Community, shared by u/${author?.handle}: https://community.bakeriapp.com/c/${group(t.group_id)?.slug}/${t.id}`.trim(),
    tags: ['community'], has_image: false, updated_at: nowIso(), deleted_at: null,
  });
  r.ingredients.forEach((i, k) => recipeIngredients.push({ ...i, recipe_id: id, sort_order: k, deleted_at: null }));
  saves.push({ user_id: ME.user_id, thread_id: threadId, recipe_id: id });
  t.save_count += 1;
  return id;
}

// ── Tables (PostgREST emulation) ───────────────────────────────────────
function table(name: string): Row[] | null {
  switch (name) {
    case 'community_groups': return GROUPS as unknown as Row[];
    case 'community_members': return MEMBERS.map(memberRow);
    case 'community_group_members': return joined as Row[];
    case 'profiles': return profiles();
    case 'community_votes': return votes as Row[];
    case 'community_threads': return threads as unknown as Row[];
    case 'community_comments': return comments as unknown as Row[];
    case 'community_reports': return reports as Row[];
    case 'community_blocks': return blocks;
    case 'community_messages': return messages as Row[];
    case 'community_recipe_saves': return saves;
    case 'recipes': return recipes;
    case 'recipe_ingredients': return recipeIngredients;
    default: return null;
  }
}

function parseFilters(params: URLSearchParams) {
  const skip = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);
  const fs: ((r: Row) => boolean)[] = [];
  params.forEach((raw, col) => {
    if (skip.has(col)) return;
    const dot = raw.indexOf('.');
    const op = raw.slice(0, dot), val = raw.slice(dot + 1);
    const cell = (r: Row) => r[col];
    if (op === 'eq') fs.push((r) => String(cell(r)) === val);
    else if (op === 'neq') fs.push((r) => String(cell(r)) !== val);
    else if (op === 'is') fs.push((r) => (val === 'null' ? cell(r) == null : String(cell(r)) === val));
    else if (op === 'in') { const set = new Set(val.replace(/^\(|\)$/g, '').split(',').map((s) => s.replace(/^"|"$/g, ''))); fs.push((r) => set.has(String(cell(r)))); }
    else if (op === 'gt') fs.push((r) => String(cell(r)) > val);
    else if (op === 'gte') fs.push((r) => String(cell(r)) >= val);
    else if (op === 'lt') fs.push((r) => String(cell(r)) < val);
  });
  return (r: Row) => fs.every((f) => f(r));
}

function sortRows(rows: Row[], order: string | null) {
  if (!order) return rows;
  const keys = order.split(',').map((o) => { const [c, dir] = o.split('.'); return { c, desc: dir === 'desc' }; });
  return [...rows].sort((a, b) => {
    for (const k of keys) {
      const x = a[k.c] as never, y = b[k.c] as never;
      if (x === y) continue;
      return (x > y ? 1 : -1) * (k.desc ? -1 : 1);
    }
    return 0;
  });
}

function applyVote(row: Row, delta: number) {
  const list = (row.target_type === 'thread' ? threads : comments) as (DemoThread | DemoComment)[];
  const t = list.find((x) => x.id === row.target_id);
  if (t) t.score += delta;
}

function rest(method: string, name: string, params: URLSearchParams, body: unknown, prefer: string): Row[] | null {
  const rows = table(name);
  if (!rows) return [];
  const match = parseFilters(params);
  if (method === 'GET' || method === 'HEAD') {
    let out = sortRows(rows.filter(match), params.get('order'));
    const off = Number(params.get('offset') ?? 0), lim = params.get('limit');
    out = out.slice(off, lim ? off + Number(lim) : undefined);
    return out;
  }
  if (method === 'POST') {
    const items = (Array.isArray(body) ? body : [body]) as Row[];
    const upsert = prefer.includes('resolution=');
    const out: Row[] = [];
    for (const it of items) {
      if (name === 'community_votes') {
        const prev = votes.find((v) => v.user_id === it.user_id && v.target_type === it.target_type && v.target_id === it.target_id);
        applyVote(it, Number(it.value) - (prev?.value ?? 0));
        if (prev) { prev.value = Number(it.value); out.push(prev as Row); continue; }
      }
      if (upsert && name === 'community_group_members' && joined.some((j) => j.group_id === it.group_id && j.user_id === it.user_id)) continue;
      const row: Row = { id: uid('w'), created_at: nowIso(), ...it };
      if (name === 'community_threads') Object.assign(row, { score: 1, comment_count: 0, is_pinned: false, is_locked: false, save_count: 0, edited_at: null, removed_at: null, removed_reason: null, photo_urls: it.photo_urls ?? null, recipe: it.recipe ?? null });
      if (name === 'community_comments') {
        Object.assign(row, { score: 1, removed_at: null, removed_reason: null });
        const t = threads.find((x) => x.id === it.thread_id); if (t) t.comment_count += 1;
      }
      rows.push(row);
      out.push(row);
    }
    return out;
  }
  if (method === 'PATCH') {
    const hit = rows.filter(match);
    hit.forEach((r) => Object.assign(r, body as Row));
    return hit;
  }
  if (method === 'DELETE') {
    const hit = rows.filter(match);
    for (const r of hit) {
      if (name === 'community_votes') applyVote(r, -Number(r.value));
      if (name === 'community_comments') { const t = threads.find((x) => x.id === r.thread_id); if (t) t.comment_count = Math.max(0, t.comment_count - 1); }
      rows.splice(rows.indexOf(r), 1);
    }
    return hit;
  }
  return [];
}

// ── RPCs ────────────────────────────────────────────────────────────────
function postRow(t: DemoThread) {
  const a = member(t.author_id); const gg = group(t.group_id)!;
  return {
    id: t.id, group_slug: gg.slug, group_name: gg.name, author_id: t.author_id, author_handle: a?.handle ?? 'baker', author_name: nameOf(a),
    author_avatar: null, shop_slug: a?.shop?.slug ?? null, shop_name: a?.shop?.name ?? null, title: t.title, body: t.body, photo_urls: t.photo_urls,
    score: t.score, comment_count: t.comment_count, is_pinned: t.is_pinned, created_at: t.created_at, edited_at: t.edited_at, recipe: t.recipe,
    save_count: t.save_count, is_locked: t.is_locked, author_is_mod: isModOf(t.author_id, t.group_id), removed: !!t.removed_at,
  };
}
const ts = (s: string) => new Date(s).getTime();

function feed(a: Row) {
  let list = threads.filter((t) => t.title);
  if (a.p_id) return list.filter((t) => t.id === a.p_id && (!t.removed_at || meIsMod(t.group_id))).map(postRow);
  list = list.filter((t) => !t.removed_at);
  if (a.p_group) { const gg = groupBySlug(a.p_group as string); list = list.filter((t) => t.group_id === gg?.id); }
  if (a.p_author) { const mm = byHandle(a.p_author as string); list = list.filter((t) => t.author_id === mm?.user_id); }
  if (a.p_search) { const q = String(a.p_search).toLowerCase(); list = list.filter((t) => (t.title + ' ' + t.body + ' ' + (t.recipe?.name ?? '')).toLowerCase().includes(q)); }
  const hot = (t: DemoThread) => { const s = t.score + t.comment_count; return Math.sign(s) * Math.log10(Math.max(Math.abs(s), 1)) + ts(t.created_at) / 1000 / 45000; };
  const key = a.p_sort === 'new' ? (t: DemoThread) => ts(t.created_at) : a.p_sort === 'top' ? (t: DemoThread) => t.score : hot;
  list.sort((x, y) => (a.p_group ? Number(y.is_pinned) - Number(x.is_pinned) : 0) || key(y) - key(x));
  const off = Number(a.p_offset ?? 0), lim = Number(a.p_limit ?? 25);
  return list.slice(off, off + lim).map(postRow);
}

function commentsFor(threadId: string) {
  const t = threads.find((x) => x.id === threadId);
  const mod = meIsMod(t?.group_id);
  return comments.filter((c) => c.thread_id === threadId).map((c) => {
    const a = member(c.author_id); const show = !c.removed_at || mod;
    return {
      id: c.id, parent_id: c.parent_id, author_id: show ? c.author_id : null, author_handle: show ? a?.handle ?? 'baker' : 'removed',
      author_name: show ? nameOf(a) : null, author_avatar: null, shop_slug: show ? a?.shop?.slug ?? null : null, body: show ? c.body : '',
      score: c.score, created_at: c.created_at, author_is_mod: isModOf(c.author_id, t?.group_id), removed: !!c.removed_at, removed_reason: mod ? c.removed_reason : null,
    };
  }).sort((x, y) => y.score - x.score || ts(x.created_at) - ts(y.created_at));
}

function inbox() {
  return conversations.map((c) => {
    const otherId = c.user_a === ME.user_id ? c.user_b : c.user_a; const o = member(otherId);
    const last = messages.filter((x) => x.conversation_id === c.id).sort((a, b) => ts(b.created_at) - ts(a.created_at))[0];
    return {
      id: c.id, other_id: otherId, other_handle: o?.handle ?? null, other_name: nameOf(o), other_avatar: null, last_body: last?.body ?? null,
      last_sender: last?.sender_id ?? null, last_message_at: last?.created_at ?? c.created_at,
      unread: !!last && last.sender_id !== ME.user_id && (!c.last_read_me || ts(last.created_at) > ts(c.last_read_me)),
      blocked: blocks.some((b) => b.blocker_id === ME.user_id && b.blocked_id === otherId),
    };
  }).sort((a, b) => ts(b.last_message_at) - ts(a.last_message_at));
}

function queue(status: string) {
  const groups = new Map<string, typeof reports>();
  for (const r of reports) if (status === 'all' || r.status === status) {
    const k = r.target_type + ':' + r.target_id; groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  return [...groups.values()].map((rs) => {
    const r = rs[0];
    const t = r.target_type === 'thread' ? threads.find((x) => x.id === r.target_id) : undefined;
    const c = r.target_type === 'comment' ? comments.find((x) => x.id === r.target_id) : undefined;
    const th = t ?? (c && threads.find((x) => x.id === c.thread_id));
    const a = member(t?.author_id ?? c?.author_id ?? (r.target_type === 'member' ? r.target_id : null));
    return {
      target_type: r.target_type, target_id: r.target_id, report_count: rs.length, reasons: rs.map((x) => x.reason).slice(0, 5),
      first_reported: rs.map((x) => x.created_at).sort()[0], last_reported: rs.map((x) => x.created_at).sort().slice(-1)[0],
      status: rs.some((x) => x.status === 'open') ? 'open' : rs[0].status, thread_id: th?.id ?? null, thread_title: th?.title ?? null,
      group_slug: th ? group(th.group_id)?.slug ?? null : null, body: t ? t.body : c?.body ?? '', author_handle: a?.handle ?? null,
      author_name: nameOf(a), removed: !!(t?.removed_at || c?.removed_at),
    };
  }).sort((x, y) => y.report_count - x.report_count || ts(y.last_reported!) - ts(x.last_reported!));
}
const openReports = () => new Set(reports.filter((r) => r.status === 'open').map((r) => r.target_type + r.target_id)).size;

function log(action: string, type: string | null, target: string | null, gid: string | null, subject: string | null, reason: string | null) {
  modLog.unshift({ id: uid('l'), actor_id: ME.user_id, action, target_type: type, target_id: target, group_id: gid, subject_id: subject, reason, created_at: nowIso() });
}
const fail = (message: string) => { throw Object.assign(new Error(message), { demo: true }); };

function rpc(fn: string, a: Row): unknown {
  switch (fn) {
    case 'community_feed': return feed(a);
    case 'community_comments_for': return commentsFor(a.p_thread as string);
    case 'community_group_stats': {
      const gg = groupBySlug(a.p_slug as string); if (!gg) return [];
      const week = Date.now() - 7 * D;
      const gThreads = threads.filter((t) => t.group_id === gg.id && !t.removed_at);
      const active = new Set([...gThreads.filter((t) => ts(t.created_at) > week).map((t) => t.author_id),
        ...comments.filter((c) => gThreads.some((t) => t.id === c.thread_id) && ts(c.created_at) > week).map((c) => c.author_id)]);
      return [{ members: gg.member_count, posts: gThreads.length, active_week: active.size }];
    }
    case 'community_member_stats': {
      const mm = byHandle(a.p_handle as string); if (!mm) return [];
      return [{
        posts: threads.filter((t) => t.author_id === mm.user_id && !t.removed_at).length,
        comments: comments.filter((c) => c.author_id === mm.user_id && !c.removed_at).length,
        karma: mm.stats.karma, current_streak: mm.stats.streak, best_streak: mm.stats.best,
        badges: mm.stats.badges.map((b, i) => ({ badge: b, awarded_at: new Date(ts(mm.created_at) + i * 2.5 * D).toISOString() })),
      }];
    }
    case 'community_my_streak': return [{ current_streak: ME.stats.streak, best_streak: ME.stats.best }];
    case 'community_unread': return [{ messages: inbox().filter((c) => c.unread && !c.blocked).length, notifications: notifications.filter((n) => !n.read_at).length }];
    case 'community_notifications_list':
      return notifications.map((n) => {
        const actor = 'actor' in n ? byHandle(n.actor as string) : undefined;
        const t = 'thread' in n ? threads.find((x) => x.title.startsWith(n.thread as string)) : undefined;
        return {
          id: n.id, kind: n.kind, badge: n.badge, created_at: n.created_at, read_at: n.read_at, actor_handle: actor?.handle ?? null, actor_name: nameOf(actor),
          thread_id: t?.id ?? null, thread_title: t?.title ?? null, group_slug: t ? group(t.group_id)?.slug : null,
          comment_id: 'comment' in n ? (n.comment as DemoComment)?.id ?? null : null, snippet: 'comment' in n ? (n.comment as DemoComment)?.body ?? null : null,
        };
      });
    case 'community_mark_notifications_read':
      notifications.forEach((n) => { if (!a.p_ids || (a.p_ids as string[]).includes(n.id)) n.read_at = n.read_at ?? nowIso(); }); return null;
    case 'community_inbox': return inbox();
    case 'community_start_conversation': {
      const o = byHandle(String(a.p_handle).toLowerCase()); if (!o) fail('That user doesn’t exist.'); if (o.user_id === ME.user_id) fail('You can’t message yourself.');
      const c = conversations.find((x) => x.user_b === o.user_id || x.user_a === o.user_id);
      if (c) return c.id;
      const id = uid('v'); conversations.push({ id, user_a: ME.user_id, user_b: o.user_id, created_by: ME.user_id, created_at: nowIso(), last_message_at: nowIso(), last_read_me: nowIso() }); return id;
    }
    case 'community_send_message': {
      const msg = { id: uid('s'), conversation_id: a.p_conversation as string, sender_id: ME.user_id, body: String(a.p_body).trim(), created_at: nowIso() };
      messages.push(msg);
      const c = conversations.find((x) => x.id === a.p_conversation); if (c) { c.last_message_at = msg.created_at; c.last_read_me = msg.created_at; }
      return [msg];
    }
    case 'community_mark_conversation_read': { const c = conversations.find((x) => x.id === a.p_conversation); if (c) c.last_read_me = nowIso(); return null; }
    case 'community_save_recipe': return saveRecipe(a.p_thread as string);
    case 'community_my_mod_status': return [{ is_admin: true, site_wide: true, group_ids: [], open_reports: openReports() }];
    case 'community_mod_queue': return queue(String(a.p_status ?? 'open'));
    case 'community_mod_log_list':
      return modLog.map((l) => ({ ...l, actor_handle: member(l.actor_id)?.handle ?? null, subject_handle: member(l.subject_id)?.handle ?? null, group_slug: group(l.group_id)?.slug ?? null }));
    case 'community_mod_bans':
      return bans.filter((b) => !b.lifted_at).map((b) => ({ ...b, handle: member(b.user_id)?.handle, group_slug: group(b.group_id)?.slug ?? null, by_handle: member(b.created_by)?.handle }));
    case 'community_mod_team':
      return moderators.map((d) => { const mm = member(d.user_id)!; return { handle: mm.handle, name: nameOf(mm) ?? mm.display_name, role: d.role, group_slug: group(d.group_id)?.slug ?? null, created_at: d.created_at }; });
    case 'community_mod_remove': {
      const remove = a.p_remove !== false;
      const item = (a.p_type === 'thread' ? threads : comments) as (DemoThread | DemoComment)[];
      const x = item.find((y) => y.id === a.p_id); if (!x) fail('Not found.');
      x!.removed_at = remove ? nowIso() : null; x!.removed_reason = remove ? (a.p_reason as string) || null : null;
      if (a.p_type === 'comment') { const t = threads.find((y) => y.id === (x as DemoComment).thread_id); if (t) t.comment_count += remove ? -1 : 1; }
      if (remove) reports.forEach((r) => { if (r.target_id === a.p_id && r.status === 'open') r.status = 'actioned'; });
      const gid = a.p_type === 'thread' ? (x as DemoThread).group_id : threads.find((y) => y.id === (x as DemoComment).thread_id)?.group_id ?? null;
      log(remove ? 'remove' : 'restore', a.p_type as string, a.p_id as string, gid, x!.author_id, (a.p_reason as string) || null); return null;
    }
    case 'community_mod_set_flag': {
      const t = threads.find((y) => y.id === a.p_thread)!;
      if (a.p_flag === 'pinned') t.is_pinned = !!a.p_on; else t.is_locked = !!a.p_on;
      log(a.p_on ? String(a.p_flag) : 'un' + a.p_flag, 'thread', t.id, t.group_id, t.author_id, null); return null;
    }
    case 'community_mod_ban': {
      const mm = byHandle(String(a.p_handle).toLowerCase()); if (!mm) fail(`No member called u/${a.p_handle}.`);
      if (moderators.some((d) => d.user_id === mm.user_id)) fail('You can’t mute or ban a moderator.');
      const gid = groupBySlug(a.p_group_slug as string)?.id ?? null; const days = a.p_days as number | null;
      const id = uid('b');
      bans.unshift({ id, user_id: mm.user_id, group_id: gid, kind: String(a.p_kind), reason: String(a.p_reason), expires_at: days ? new Date(Date.now() + days * D).toISOString() : null, created_by: ME.user_id, created_at: nowIso(), lifted_at: null });
      log(String(a.p_kind), 'member', mm.user_id, gid, mm.user_id, String(a.p_reason) + (days ? ` (${days} days)` : '')); return id;
    }
    case 'community_mod_lift_ban': { const b = bans.find((x) => x.id === a.p_ban); if (b) { b.lifted_at = nowIso(); log('lift_' + b.kind, 'member', b.user_id, b.group_id, b.user_id, null); } return null; }
    case 'community_mod_resolve_report': {
      const r = reports.find((x) => x.id === a.p_report); if (!r) fail('Not found.');
      reports.forEach((x) => { if (x.target_id === r!.target_id) x.status = String(a.p_status); });
      log('report_' + a.p_status, r!.target_type, r!.target_id, null, null, null); return null;
    }
    case 'community_admin_upsert_group': {
      const fields = { name: String(a.p_name).trim(), slug: String(a.p_slug), description: String(a.p_description ?? ''), emoji: (a.p_emoji as string) || null, sort_order: Number(a.p_sort ?? 100), is_listed: a.p_listed !== false };
      if (GROUPS.some((x) => x.slug === fields.slug && x.id !== a.p_id)) fail('That link is already taken.');
      if (a.p_id) { const gg = group(a.p_id as string)!; Object.assign(gg, fields); log('edit_community', 'group', gg.id, gg.id, null, fields.name); return gg.id; }
      const id = uid('g'); GROUPS.push({ id, icon_name: '', is_featured: false, member_count: 1, created_at: nowIso(), ...fields }); log('create_community', 'group', id, id, null, fields.name); return id;
    }
    case 'community_admin_set_moderator': {
      const mm = byHandle(String(a.p_handle).toLowerCase()); if (!mm) fail(`No member called u/${a.p_handle}.`);
      const gid = groupBySlug(a.p_group_slug as string)?.id ?? null;
      const i = moderators.findIndex((d) => d.user_id === mm.user_id && d.group_id === gid);
      if (i >= 0) moderators.splice(i, 1);
      if (a.p_add) moderators.push({ user_id: mm.user_id, group_id: gid, role: String(a.p_role), created_at: nowIso() });
      log(a.p_add ? 'add_' + a.p_role : 'remove_mod', 'member', mm.user_id, gid, mm.user_id, null); return null;
    }
    default: return [];
  }
}

// ── Auth ────────────────────────────────────────────────────────────────
export function demoSession() {
  const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const exp = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
  const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ME.user_id, role: 'authenticated', exp, aal: 'aal1', email: 'demo@bakeri.invalid' })}.demo`;
  return {
    access_token: jwt, refresh_token: 'demo', token_type: 'bearer', expires_in: 30 * 24 * 3600, expires_at: exp,
    user: { id: ME.user_id, aud: 'authenticated', role: 'authenticated', email: 'demo@bakeri.invalid', user_metadata: { community_handle: ME.handle }, app_metadata: {}, created_at: ME.created_at },
  };
}

// ── fetch() ─────────────────────────────────────────────────────────────
const json = (body: unknown, status = 200) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const demoFetch: typeof fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
  const method = (init?.method ?? 'GET').toUpperCase();
  const headers = new Headers(init?.headers);
  let body: unknown = undefined;
  if (typeof init?.body === 'string' && init.body) { try { body = JSON.parse(init.body); } catch { body = init.body; } }
  await new Promise((r) => setTimeout(r, 60 + Math.random() * 120));   // feel like a network
  const path = url.pathname;
  try {
    if (path.startsWith('/auth/v1/')) {
      if (path.endsWith('/user')) return json(demoSession().user);
      if (path.endsWith('/token')) return json(demoSession());
      if (path.endsWith('/logout')) return new Response(null, { status: 204 });
      return json({});
    }
    if (path.startsWith('/storage/v1/')) return json({ error: 'Demo mode', message: 'Photos aren’t available in demo mode' }, 400);
    if (path.startsWith('/functions/v1/')) return json({ none: true });
    const rpcName = path.match(/\/rest\/v1\/rpc\/(\w+)/)?.[1];
    if (rpcName) {
      const out = rpc(rpcName, (body ?? {}) as Row);
      return out === null ? new Response(null, { status: 204 }) : json(out);
    }
    const tableName = path.match(/\/rest\/v1\/(\w+)/)?.[1];
    if (tableName) {
      const rows = rest(method, tableName, url.searchParams, body, headers.get('Prefer') ?? '') ?? [];
      const wantsObject = (headers.get('Accept') ?? '').includes('vnd.pgrst.object');
      if (wantsObject) return rows.length ? json(rows[0]) : json({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: 'The result contains 0 rows' }, 406);
      if (method !== 'GET' && !(headers.get('Prefer') ?? '').includes('return=representation')) return new Response(null, { status: method === 'POST' ? 201 : 204 });
      return json(rows);
    }
    return json({});
  } catch (e) {
    return json({ message: (e as Error).message, code: 'P0001' }, 400);
  }
};

export { ago };
