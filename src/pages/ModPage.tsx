import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { timeAgo } from '../lib/format';
import {
  clearSamples, fetchAllGroups, fetchBans, sampleCount, samplesPublic, setSamplesPublic, fetchModLog, fetchQueue, fetchTeam, firstReportId, modBan, modLiftBan, modRemove, modResolveReport,
  REMOVE_REASONS, setModerator, upsertGroup, verb, type BanRow, type GroupRow, type LogEntry, type QueueItem, type TeamRow,
} from '../lib/mod';
import { Empty, GroupIcon, ModTag, Spinner } from '../components/bits';
import { postPath } from '../components/PostCard';
import { useToast } from '../components/Shell';
import { MUTE_DURATIONS, ReasonModal } from '../components/ReasonModal';
import { reloadGroups, useGroups } from '../components/useGroups';
import { Modal } from '../components/AuthModals';

type Tab = 'queue' | 'bans' | 'log' | 'communities' | 'team';

export function ModPage() {
  const { user, ready, mod, memberReady } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'queue';
  if (!ready || !memberReady) return <Spinner />;
  const isMod = mod.is_admin || mod.site_wide || mod.group_ids.length > 0;
  if (!user || !isMod) return <Empty emoji="🛡️" title="Moderators only">This page is for the Bakeri Community team. <Link to="/">Back home</Link></Empty>;
  const tabs: { id: Tab; label: string; admin?: boolean }[] = [
    { id: 'queue', label: 'Queue' }, { id: 'bans', label: 'Mutes & bans' }, { id: 'log', label: 'Mod log' },
    { id: 'communities', label: 'Communities', admin: true }, { id: 'team', label: 'Team', admin: true },
  ];
  return (
    <div className="narrow-col mod-page">
      <div className="mod-title">
        <h1 className="page-title">Mod tools</h1>
        <span className="mod-role">{mod.is_admin ? 'Admin' : mod.site_wide ? 'Site moderator' : 'Community moderator'}</span>
      </div>
      <div className="tabs scroll-tabs" role="tablist">
        {tabs.filter((t) => !t.admin || mod.is_admin).map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setParams(t.id === 'queue' ? {} : { tab: t.id })}>
            {t.label}{t.id === 'queue' && mod.open_reports > 0 && <span className="count">{mod.open_reports}</span>}
          </button>
        ))}
      </div>
      {tab === 'queue' && <Queue />}
      {tab === 'bans' && <Bans />}
      {tab === 'log' && <Log />}
      {tab === 'communities' && mod.is_admin && <Communities />}
      {tab === 'team' && mod.is_admin && <Team />}
    </div>
  );
}

// ── Queue ─────────────────────────────────────────────────────────────
function Queue() {
  const toast = useToast();
  const { refreshMod } = useAuth();
  const [status, setStatus] = useState<'open' | 'all'>('open');
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const [dialog, setDialog] = useState<null | { kind: 'remove' | 'mute'; item: QueueItem }>(null);
  const load = () => fetchQueue(status).then(setItems).catch(() => setItems([]));
  useEffect(() => { setItems(null); load(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  const after = async (msg: string) => { toast(msg); await load(); refreshMod(); };
  const resolve = async (it: QueueItem, s: 'dismissed' | 'open') => {
    try { const rid = await firstReportId(it.target_type, it.target_id); if (rid) await modResolveReport(rid, s); await after(s === 'open' ? 'Reopened' : 'Dismissed. No action taken.'); }
    catch (e) { toast((e as Error).message); }
  };

  return (
    <>
      <div className="seg">
        <button className={status === 'open' ? 'on' : ''} onClick={() => setStatus('open')}>Needs review</button>
        <button className={status === 'all' ? 'on' : ''} onClick={() => setStatus('all')}>All reports</button>
      </div>
      {!items ? <Spinner /> : items.length === 0 ? (
        <Empty emoji="✨" title="All clear">{status === 'open' ? 'Nothing waiting for review.' : 'No reports yet.'}</Empty>
      ) : (
        <ul className="queue">
          {items.map((it) => {
            const link = it.thread_id && it.group_slug ? `${postPath({ id: it.thread_id, title: it.thread_title ?? '', group_slug: it.group_slug })}${it.target_type === 'comment' ? `#c-${it.target_id}` : ''}` : null;
            return (
              <li key={it.target_type + it.target_id} className={`queue-item ${it.status !== 'open' ? 'done' : ''}`}>
                <div className="queue-meta">
                  <span className={`kind ${it.target_type}`}>{it.target_type === 'thread' ? 'Post' : it.target_type === 'comment' ? 'Comment' : it.target_type === 'member' ? 'Member' : 'Message'}</span>
                  {it.group_slug && <span className="muted small"><GroupIcon slug={it.group_slug} size={18} /> c/{it.group_slug}</span>}
                  <span className="grow" />
                  <span className="report-count">{it.report_count} {it.report_count === 1 ? 'report' : 'reports'}</span>
                  <span className="muted tiny">{timeAgo(it.last_reported)}</span>
                </div>
                {it.target_type === 'comment' && it.thread_title && <p className="muted small">On “{it.thread_title}”</p>}
                {it.target_type === 'thread' && it.thread_title && <p className="queue-title">{it.thread_title}</p>}
                {it.body && <p className={`queue-body clamp3 ${it.removed ? 'struck' : ''}`}>{it.body}</p>}
                <p className="small">{it.target_type === 'member' ? 'Reported member ' : 'by '}{it.author_handle ? <Link to={`/u/${it.author_handle}`} className="strong">{it.author_name || `u/${it.author_handle}`}</Link> : 'unknown'}
                  {it.removed && <span className="removed-tag">Removed</span>}
                  {it.status !== 'open' && <span className="status-tag">{it.status === 'actioned' ? 'Actioned' : 'Dismissed'}</span>}
                </p>
                <div className="chips">{it.reasons.map((r, i) => <span key={i} className="chip static">{r}</span>)}</div>
                <div className="queue-actions">
                  {link && <Link to={link} className="btn btn-ghost btn-sm">View in context</Link>}
                  {it.status === 'open' ? (
                    <>
                      {(it.target_type === 'thread' || it.target_type === 'comment') && !it.removed &&
                        <button className="btn btn-danger btn-sm" onClick={() => setDialog({ kind: 'remove', item: it })}>Remove</button>}
                      {it.author_handle && <button className="btn btn-outline btn-sm" onClick={() => setDialog({ kind: 'mute', item: it })}>Mute author</button>}
                      <button className="btn btn-outline btn-sm" onClick={() => resolve(it, 'dismissed')}>Dismiss</button>
                    </>
                  ) : <button className="btn btn-ghost btn-sm" onClick={() => resolve(it, 'open')}>Reopen</button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {dialog?.kind === 'remove' && (
        <ReasonModal title={dialog.item.target_type === 'thread' ? 'Remove post' : 'Remove comment'} intro="Removes it for everyone but moderators and closes these reports."
          reasons={REMOVE_REASONS} confirmLabel="Remove" danger onClose={() => setDialog(null)}
          onConfirm={async ({ reason }) => { await modRemove(dialog.item.target_type as 'thread' | 'comment', dialog.item.target_id, reason); await after('Removed'); }} />
      )}
      {dialog?.kind === 'mute' && dialog.item.author_handle && (
        <ReasonModal title={`Mute u/${dialog.item.author_handle}`} intro={dialog.item.group_slug ? `Mutes them in c/${dialog.item.group_slug}. Use Mutes & bans for the whole forum.` : undefined}
          reasons={REMOVE_REASONS} durations={MUTE_DURATIONS} confirmLabel="Mute" danger onClose={() => setDialog(null)}
          onConfirm={async ({ reason, days }) => { await modBan(dialog.item.author_handle!, dialog.item.group_slug, 'mute', days, reason); await after(`u/${dialog.item.author_handle} is muted`); }} />
      )}
    </>
  );
}

// ── Mutes & bans ──────────────────────────────────────────────────────
function Bans() {
  const toast = useToast();
  const { mod } = useAuth();
  const groups = useGroups();
  const [rows, setRows] = useState<BanRow[] | null>(null);
  const [handle, setHandle] = useState('');
  const [scope, setScope] = useState<string>(mod.site_wide || mod.is_admin ? '' : (groups.find((g) => mod.group_ids.includes(g.id))?.slug ?? ''));
  const [kind, setKind] = useState<'mute' | 'ban'>('mute');
  const [days, setDays] = useState<number | null>(3);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => fetchBans().then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      await modBan(handle.replace(/^u\//, '').trim(), scope || null, kind, kind === 'ban' ? null : days, reason);
      toast(`u/${handle.replace(/^u\//, '')} ${kind === 'ban' ? 'is banned' : 'is muted'}`);
      setHandle(''); setReason(''); await load();
    } catch (err) { toast((err as Error).message); }
    setBusy(false);
  }

  return (
    <>
      <form className="card stack mod-form" onSubmit={submit}>
        <h3>Mute or ban someone</h3>
        <p className="muted small"><strong>Mute</strong>: can read, can’t post or comment until it ends. <strong>Ban</strong>: same, permanently, and can’t send messages.</p>
        <div className="row2">
          <label className="field"><span>Username</span>
            <div className="prefix-input"><em>u/</em><input required value={handle} onChange={(e) => setHandle(e.target.value.toLowerCase())} placeholder="username" /></div>
          </label>
          <label className="field"><span>Where</span>
            <select value={scope} onChange={(e) => setScope(e.target.value)}>
              {(mod.site_wide || mod.is_admin) && <option value="">Whole forum</option>}
              {groups.filter((g) => mod.site_wide || mod.is_admin || mod.group_ids.includes(g.id)).map((g) => <option key={g.id} value={g.slug}>c/{g.slug}</option>)}
            </select>
          </label>
        </div>
        <div className="row2">
          <label className="field"><span>Action</span>
            <select value={kind} onChange={(e) => setKind(e.target.value as 'mute' | 'ban')}><option value="mute">Mute</option><option value="ban">Ban</option></select>
          </label>
          {kind === 'mute' && (
            <label className="field"><span>Length</span>
              <select value={days ?? ''} onChange={(e) => setDays(e.target.value ? Number(e.target.value) : null)}>
                {MUTE_DURATIONS.map((d) => <option key={d.label} value={d.days ?? ''}>{d.label}</option>)}
              </select>
            </label>
          )}
        </div>
        <label className="field"><span>Reason <em className="muted">(they’ll see this)</em></span>
          <input required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Repeated spam links" />
        </label>
        <div className="composer-actions"><button className="btn btn-danger" disabled={busy || !handle.trim() || !reason.trim()}>{kind === 'ban' ? 'Ban' : 'Mute'}</button></div>
      </form>
      <h2 className="section-title">Active</h2>
      {!rows ? <Spinner /> : rows.length === 0 ? <p className="muted">Nobody is muted or banned.</p> : (
        <ul className="plain-list">
          {rows.map((b) => (
            <li key={b.id} className="ban-row">
              <div>
                <p><Link to={`/u/${b.handle}`} className="strong">u/{b.handle}</Link> <span className={`kind ${b.kind}`}>{b.kind === 'ban' ? 'Banned' : 'Muted'}</span> <span className="muted small">{b.group_slug ? `in c/${b.group_slug}` : 'everywhere'}</span></p>
                <p className="muted small">{b.reason} · {b.expires_at ? `until ${new Date(b.expires_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : 'permanent'} · by u/{b.by_handle ?? '?'} {timeAgo(b.created_at)}</p>
              </div>
              <button className="btn btn-outline btn-sm" onClick={async () => { try { await modLiftBan(b.id); toast('Lifted'); await load(); } catch (e) { toast((e as Error).message); } }}>Lift</button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ── Log ───────────────────────────────────────────────────────────────
function Log() {
  const [rows, setRows] = useState<LogEntry[] | null>(null);
  useEffect(() => { fetchModLog().then(setRows).catch(() => setRows([])); }, []);
  if (!rows) return <Spinner />;
  if (!rows.length) return <Empty emoji="📜" title="No mod actions yet">Everything the team does here is recorded.</Empty>;
  return (
    <ul className="plain-list mod-log">
      {rows.map((l) => (
        <li key={l.id}>
          <p>
            <strong>u/{l.actor_handle ?? 'system'}</strong> {verb(l.action)}{' '}
            {l.target_type === 'thread' ? 'a post' : l.target_type === 'comment' ? 'a comment' : l.target_type === 'group' ? '' : ''}
            {l.subject_handle && l.target_type !== 'group' && <> {l.target_type === 'member' ? '' : 'by '}<Link to={`/u/${l.subject_handle}`}>u/{l.subject_handle}</Link></>}
            {l.group_slug && <> in <Link to={`/c/${l.group_slug}`}>c/{l.group_slug}</Link></>}
          </p>
          <p className="muted small">{l.reason ? `${l.reason} · ` : ''}{timeAgo(l.created_at)}</p>
        </li>
      ))}
    </ul>
  );
}

// ── Communities (admins) ─────────────────────────────────────────────
type Draft = { id: string | null; name: string; slug: string; description: string; emoji: string; sort_order: number; is_listed: boolean };
const slugify = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

function Communities() {
  const toast = useToast();
  const [rows, setRows] = useState<GroupRow[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [samples, setSamples] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [isPublic, setIsPublic] = useState(false);
  const load = () => fetchAllGroups().then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); sampleCount().then(setSamples).catch(() => {}); samplesPublic().then(setIsPublic).catch(() => {}); }, []);
  return (
    <>
      {samples > 0 && (
        <div className="card sample-card">
          <div>
            <h3>Sample content <span className="sample-tag">SAMPLE</span></h3>
            <p className="muted small">{samples} sample posts with comments. Always labelled SAMPLE, and they don’t count toward stats, karma or badges.</p>
            <label className="check-field sample-toggle">
              <input type="checkbox" checked={isPublic} onChange={async (e) => {
                const on = e.target.checked;
                try { await setSamplesPublic(on); setIsPublic(on); toast(on ? 'Everyone can see sample content' : 'Sample content is team-only again'); } catch (err) { toast((err as Error).message); }
              }} />
              <span>Show to everyone <em className="muted">(turn off before launch)</em></span>
            </label>
          </div>
          {confirming ? (
            <div className="queue-actions">
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirming(false)}>Keep</button>
              <button className="btn btn-danger btn-sm" onClick={async () => {
                try { const n = await clearSamples(); toast(`Removed ${n} sample posts`); setSamples(0); } catch (e) { toast((e as Error).message); }
                setConfirming(false);
              }}>Yes, remove all</button>
            </div>
          ) : <button className="btn btn-outline btn-sm" onClick={() => setConfirming(true)}>Remove sample content</button>}
        </div>
      )}
      <div className="row-between">
        <p className="muted small">Order is lowest first. Hidden communities keep their posts but disappear from lists.</p>
        <button className="btn btn-sm" onClick={() => setDraft({ id: null, name: '', slug: '', description: '', emoji: '', sort_order: ((rows?.[rows.length - 1]?.sort_order ?? 0) + 10), is_listed: true })}>New community</button>
      </div>
      {!rows ? <Spinner /> : (
        <ul className="plain-list group-admin">
          {rows.map((g) => (
            <li key={g.id} className={g.is_listed ? '' : 'hidden-row'}>
              <span className="muted tiny order">{g.sort_order}</span>
              <GroupIcon slug={g.slug} size={34} />
              <div className="grow">
                <p><strong>{g.name}</strong> <span className="muted small">c/{g.slug}</span>{!g.is_listed && <span className="status-tag">Hidden</span>}</p>
                <p className="muted small clamp1">{g.description || 'No description'}</p>
              </div>
              <button className="btn btn-outline btn-sm" onClick={() => setDraft({ id: g.id, name: g.name, slug: g.slug, description: g.description ?? '', emoji: g.emoji ?? '', sort_order: g.sort_order, is_listed: g.is_listed })}>Edit</button>
            </li>
          ))}
        </ul>
      )}
      {draft && (
        <Modal label={draft.id ? 'Edit community' : 'New community'} onClose={() => setDraft(null)}>
          <form className="stack" onSubmit={async (e) => {
            e.preventDefault();
            try { await upsertGroup(draft); toast(draft.id ? 'Saved' : `c/${draft.slug} is live`); setDraft(null); await load(); reloadGroups(); }
            catch (err) { toast((err as Error).message); }
          }}>
            <h2>{draft.id ? 'Edit community' : 'New community'}</h2>
            <div className="row2 emoji-row">
              <label className="field emoji-field"><span>Icon</span>
                <input value={draft.emoji} maxLength={4} onChange={(e) => setDraft({ ...draft, emoji: e.target.value })} placeholder="🎂" />
              </label>
              <label className="field"><span>Name</span>
                <input required maxLength={60} value={draft.name} placeholder="Wedding Cakes"
                  onChange={(e) => setDraft({ ...draft, name: e.target.value, slug: draft.id ? draft.slug : slugify(e.target.value) })} />
              </label>
            </div>
            <label className="field"><span>Link</span>
              <div className="prefix-input"><em>c/</em><input required value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: slugify(e.target.value) })} /></div>
              {draft.id && <em className="muted tiny">Changing the link breaks old links to this community.</em>}
            </label>
            <label className="field"><span>Description</span>
              <textarea rows={3} maxLength={500} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="What belongs here, in a sentence or two." />
            </label>
            <div className="row2">
              <label className="field"><span>Order</span><input type="number" value={draft.sort_order} onChange={(e) => setDraft({ ...draft, sort_order: Number(e.target.value) || 0 })} /></label>
              <label className="field check-field"><input type="checkbox" checked={draft.is_listed} onChange={(e) => setDraft({ ...draft, is_listed: e.target.checked })} /> <span>Show in lists</span></label>
            </div>
            <div className="composer-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)}>Cancel</button>
              <button className="btn" disabled={!draft.name.trim() || !draft.slug}>{draft.id ? 'Save' : 'Create community'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

// ── Team (admins) ─────────────────────────────────────────────────────
function Team() {
  const toast = useToast();
  const { member } = useAuth();
  const groups = useGroups();
  const [rows, setRows] = useState<TeamRow[] | null>(null);
  const [handle, setHandle] = useState('');
  const [role, setRole] = useState<'admin' | 'site' | 'group'>('site');
  const [slug, setSlug] = useState('');
  const load = () => fetchTeam().then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);
  const act = async (fn: () => Promise<void>, msg: string) => { try { await fn(); toast(msg); await load(); } catch (e) { toast((e as Error).message); } };
  return (
    <>
      <form className="card stack mod-form" onSubmit={(e) => {
        e.preventDefault();
        const h = handle.replace(/^u\//, '').trim();
        act(() => setModerator(h, role === 'group' ? slug : null, role === 'admin' ? 'admin' : 'mod', true), `u/${h} added`).then(() => setHandle(''));
      }}>
        <h3>Add a moderator</h3>
        <p className="muted small"><strong>Admin</strong>: everything, including communities and the team. <strong>Site moderator</strong>: moderates every community. <strong>Community moderator</strong>: one community, for volunteers.</p>
        <div className="row2">
          <label className="field"><span>Username</span>
            <div className="prefix-input"><em>u/</em><input required value={handle} onChange={(e) => setHandle(e.target.value.toLowerCase())} /></div>
          </label>
          <label className="field"><span>Role</span>
            <select value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
              <option value="site">Site moderator</option><option value="group">Community moderator</option><option value="admin">Admin</option>
            </select>
          </label>
        </div>
        {role === 'group' && (
          <label className="field"><span>Community</span>
            <select required value={slug} onChange={(e) => setSlug(e.target.value)}>
              <option value="">Choose…</option>
              {groups.map((g) => <option key={g.id} value={g.slug}>c/{g.slug}</option>)}
            </select>
          </label>
        )}
        <div className="composer-actions"><button className="btn" disabled={!handle.trim() || (role === 'group' && !slug)}>Add</button></div>
      </form>
      <h2 className="section-title">Moderators</h2>
      {!rows ? <Spinner /> : rows.length === 0 ? <p className="muted">No moderators yet.</p> : (
        <ul className="plain-list">
          {rows.map((t) => (
            <li key={t.handle + (t.group_slug ?? '')} className="ban-row">
              <div>
                <p><Link to={`/u/${t.handle}`} className="strong">{t.name || `u/${t.handle}`}</Link> <ModTag /></p>
                <p className="muted small">{t.role === 'admin' ? 'Admin' : t.group_slug ? `Moderator of c/${t.group_slug}` : 'Site moderator'} · u/{t.handle} · since {new Date(t.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</p>
              </div>
              {t.handle !== member?.handle && <button className="btn btn-outline btn-sm" onClick={() => act(() => setModerator(t.handle, t.group_slug, t.role, false), 'Removed from the team')}>Remove</button>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
