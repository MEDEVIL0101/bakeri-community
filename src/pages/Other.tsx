import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { createPost, fetchMemberByHandle, fetchShop, updateMember, uploadPhoto, type Member } from '../lib/api';
import { passwordRules, useAuth } from '../lib/auth';
import { compact } from '../lib/format';
import { shopURL, supabase } from '../lib/supabase';
import { Avatar, Empty, GroupIcon, Spinner } from '../components/bits';
import { postPath } from '../components/PostCard';
import { RightRail } from '../components/Shell';
import { IClose, IImage, IMail, IStore } from '../components/icons';
import { BadgeMedal } from '../components/Badge';
import { BADGES, badgeDef } from '../lib/badges';
import { fetchMemberStats, isBlocked, setBlocked, type MemberStats } from '../lib/social';
import { useToast } from '../components/Shell';
import { useGroups } from '../components/useGroups';
import { FeedList, useFeed } from './Feed';
import { RecipeEditor } from '../components/Recipe';
import { cleanRecipe, emptyRecipe, fetchBook, fetchBookRecipe, toSnap, type BookRecipe, type RecipeSnap } from '../lib/recipes';

export function ProfilePage() {
  const { handle = '' } = useParams();
  const { member: me, setMember, requireMember } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [stats, setStats] = useState<MemberStats | null>(null);
  const [blocked, setBlockedState] = useState(false);
  const [member, setProfile] = useState<Member | null | undefined>(undefined);
  const [shop, setShop] = useState<{ slug: string; name: string } | null>(null);
  const [editing, setEditing] = useState(false);
  const feed = useFeed({ sort: 'new', author: handle.toLowerCase() });

  useEffect(() => {
    setProfile(undefined); setShop(null); setStats(null);
    fetchMemberByHandle(handle).then((m) => { setProfile(m); if (m) fetchShop(m.user_id).then(setShop).catch(() => {}); }).catch(() => setProfile(null));
    fetchMemberStats(handle.toLowerCase()).then(setStats).catch(() => {});
  }, [handle]);
  useEffect(() => {
    if (me && member && me.user_id !== member.user_id) isBlocked(me.user_id, member.user_id).then(setBlockedState).catch(() => {});
  }, [me?.user_id, member?.user_id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (stats && window.location.hash === '#badges') document.getElementById('badges')?.scrollIntoView({ behavior: 'smooth' });
  }, [stats]);

  if (member === undefined) return <Spinner />;
  if (member === null) return <Empty emoji="🫥" title={`u/${handle} doesn’t exist`}><Link to="/">Back home</Link></Empty>;
  const isMe = me?.user_id === member.user_id;
  const name = (shop?.name || member.display_name || '').trim();

  return (
    <div className="page-cols">
      <div className="main-col">
        <div className="profile-head">
          <Avatar handle={member.handle} url={member.avatar_url} size={72} />
          <div>
            <h1>{name || `u/${member.handle}`}</h1>
            <p className="muted">u/{member.handle}{stats && stats.current_streak > 0 && <span className="streak-inline"> · 🔥 {stats.current_streak}-day streak</span>}</p>
          </div>
        </div>
        {member.bio && <p className="profile-bio">{member.bio}</p>}
        {editing && isMe && (
          <ProfileEdit member={member} onDone={(m) => { if (m) { setProfile(m); setMember(m); } setEditing(false); }} />
        )}
        {stats && <TrophyCase earned={stats.badges} isMe={isMe} />}
        <h2 className="section-title">Posts</h2>
        <FeedList feed={feed} empty={<Empty emoji="📝" title="No posts yet" />} />
      </div>
      <RightRail>
        <div className="rail-card about-card">
          <h3>{name || `u/${member.handle}`}</h3>
          <div className="stats stats-4">
            <div className="stat"><strong>{compact(stats?.karma ?? 0)}</strong><span className="muted small">Karma</span></div>
            <div className="stat"><strong>{compact(stats?.posts ?? 0)}</strong><span className="muted small">Posts</span></div>
            <div className="stat"><strong>{compact(stats?.comments ?? 0)}</strong><span className="muted small">Comments</span></div>
            <div className="stat"><strong>{stats?.current_streak ? `🔥 ${stats.current_streak}` : '—'}</strong><span className="muted small" title={stats?.best_streak ? `Best: ${stats.best_streak} days` : undefined}>Day streak</span></div>
            <div className="stat"><strong>{stats?.badges.length ?? 0}</strong><span className="muted small">Badges</span></div>
            <div className="stat"><strong>{new Date(member.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</strong><span className="muted small">Joined</span></div>
          </div>
          {!isMe && !blocked && <button className="btn btn-block" onClick={() => requireMember('Sign up free to message other bakers.', () => nav(`/message/${member.handle}`))}><IMail size={18} /> Message</button>}
          {shop && <a className="btn btn-block shop-btn" href={shopURL(shop.slug)} target="_blank" rel="noreferrer"><IStore size={18} /> Visit {shop.name}</a>}
          {isMe && !editing && <button className="btn btn-outline btn-block" onClick={() => setEditing(true)}>Edit profile</button>}
          {isMe && !shop && <a className="link-btn small" href="https://bakeriapp.com/app/signup">Selling your bakes? Open a free Bakeri shop</a>}
          {!isMe && me && (
            <button className="link-btn small muted" onClick={async () => {
              try { await setBlocked(me.user_id, member.user_id, !blocked); setBlockedState(!blocked); toast(blocked ? 'Unblocked' : 'Blocked. They can’t message you or notify you.'); }
              catch (e) { toast((e as Error).message); }
            }}>{blocked ? 'Unblock' : 'Block'} u/{member.handle}</button>
          )}
        </div>
      </RightRail>
    </div>
  );
}

function TrophyCase({ earned, isMe }: { earned: MemberStats['badges']; isMe: boolean }) {
  const [all, setAll] = useState(false);
  const have = new Set(earned.map((b) => b.badge));
  // Newest first, then the highest tier.
  const mine = [...earned].sort((a, b) => b.awarded_at.localeCompare(a.awarded_at) || badgeDef(b.badge).tier - badgeDef(a.badge).tier);
  const locked = BADGES.filter((b) => !have.has(b.id));
  return (
    <section className="trophy-case" id="badges">
      <div className="trophy-head">
        <h2 className="section-title">Badges <span className="muted">{earned.length}</span></h2>
        <button className="link-btn blue small" onClick={() => setAll((v) => !v)}>{all ? "Show less" : isMe ? `See all ${BADGES.length}` : "Details"}</button>
      </div>
      {earned.length === 0 && !all && <p className="muted small">{isMe ? 'Post, comment and vote to earn your first badge.' : 'No badges yet.'}</p>}
      <div className={`medal-grid ${all ? 'full' : ''}`}>
        {mine.map((b) => {
          const d = badgeDef(b.badge);
          return (
            <div key={b.badge} className="medal-cell" title={d.description}>
              <BadgeMedal id={b.badge} size={all ? 60 : 48} />
              <strong className="small">{d.name}</strong>
              <span className="muted tiny">{d.description}</span>
            </div>
          );
        })}
        {all && isMe && locked.map((d) => (
          <div key={d.id} className="medal-cell locked" title={d.description}>
            <BadgeMedal id={d.id} size={60} locked />
            <strong className="small">{d.name}</strong>
            <span className="muted tiny">{d.description}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function ProfileEdit({ member, onDone }: { member: Member; onDone: (m: Member | null) => void }) {
  const [name, setName] = useState(member.display_name ?? '');
  const [bio, setBio] = useState(member.bio ?? '');
  const [avatar, setAvatar] = useState(member.avatar_url);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form className="card stack" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null);
      try { onDone(await updateMember(member.user_id, { display_name: name.trim() || null, bio: bio.trim() || null, avatar_url: avatar })); }
      catch (err) { setError((err as Error).message); setBusy(false); }
    }}>
      <div className="avatar-edit">
        <Avatar handle={member.handle} url={avatar} size={56} />
        <label className="btn btn-outline btn-sm">
          Change photo
          <input type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return;
            setBusy(true);
            try { setAvatar(await uploadPhoto(member.user_id, f)); } catch (err) { setError((err as Error).message); }
            setBusy(false);
          }} />
        </label>
      </div>
      <label className="field"><span>Display name</span><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field"><span>About you</span><textarea value={bio} maxLength={280} rows={3} onChange={(e) => setBio(e.target.value)} placeholder="What do you bake? Where?" /></label>
      {error && <div className="error">{error}</div>}
      <div className="composer-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDone(null)}>Cancel</button>
        <button className="btn btn-sm" disabled={busy}>Save</button>
      </div>
    </form>
  );
}

export function SubmitPage() {
  const { user, member, ready, memberReady } = useAuth();
  const groups = useGroups();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [groupSlug, setGroupSlug] = useState(params.get('c') ?? (params.get('type') === 'recipe' ? 'recipe-sharing' : ''));
  const [kind, setKind] = useState<'post' | 'recipe'>(params.get('type') === 'recipe' ? 'recipe' : 'post');
  const [recipe, setRecipe] = useState<RecipeSnap>(emptyRecipe);
  const [book, setBook] = useState<BookRecipe[]>([]);
  useEffect(() => { if (user) fetchBook(user.id).then(setBook).catch(() => {}); }, [user]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!ready || (user && !memberReady)) return <Spinner />;
  if (!user || !member) return <Navigate to="/" replace />;
  const group = groups.find((g) => g.slug === groupSlug);

  async function addPhotos(files: FileList | null) {
    if (!files) return;
    setUploading(true); setError(null);
    try {
      for (const f of Array.from(files).slice(0, 4 - photos.length)) {
        const url = await uploadPhoto(user!.id, f);
        setPhotos((p) => [...p, url]);
      }
    } catch (e) { setError((e as Error).message); }
    setUploading(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!group) { setError('Choose a community to post in.'); return; }
    const snap = kind === 'recipe' ? cleanRecipe(recipe) : null;
    if (snap && !snap.ingredients.length) { setError('Add at least one ingredient.'); return; }
    if (snap && !snap.name) snap.name = title.trim();
    setBusy(true); setError(null);
    try {
      const id = await createPost(user!.id, group.id, title, body, photos, snap);
      nav(postPath({ id, title, group_slug: group.slug }));
    } catch (err) {
      const m = (err as Error).message;
      setError(m.includes('row-level') ? 'You’ve posted a lot this hour. Please try again a little later.' : m);
      setBusy(false);
    }
  }

  return (
    <div className="page-cols">
      <div className="main-col">
        <h1 className="page-title">Create post</h1>
        <div className="tabs kind-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={kind === 'post'} className={kind === 'post' ? 'on' : ''} onClick={() => setKind('post')}>Post</button>
          <button type="button" role="tab" aria-selected={kind === 'recipe'} className={kind === 'recipe' ? 'on' : ''}
            onClick={() => { setKind('recipe'); if (!groupSlug) setGroupSlug('recipe-sharing'); }}>Recipe</button>
        </div>
        <form className="stack submit-form" onSubmit={submit}>
          <label className="group-select">
            {group ? <GroupIcon slug={group.slug} size={28} /> : <span className="group-icon blank" />}
            <select value={groupSlug} onChange={(e) => setGroupSlug(e.target.value)} required aria-label="Community">
              <option value="">Select a community</option>
              {groups.map((g) => <option key={g.id} value={g.slug}>c/{g.slug}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Title <em className="muted">{title.length}/300</em></span>
            <input className="title-input" required maxLength={300} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'recipe' ? 'e.g. My go-to brown butter cookies' : 'What do you want to talk about?'} />
          </label>
          <label className="field">
            <span>{kind === 'recipe' ? 'Intro' : 'Body'} <em className="muted">(optional)</em></span>
            <textarea rows={kind === 'recipe' ? 3 : 8} maxLength={10000} value={body} onChange={(e) => setBody(e.target.value)}
              placeholder={kind === 'recipe' ? 'The story behind it, or what makes it work…' : 'Add details, ask a question, share what happened…'} />
          </label>
          {kind === 'recipe' && (
            <RecipeEditor value={recipe} onChange={setRecipe} bookPicker={book.length > 0 && (
              <label className="field"><span>Start from my recipe book <em className="muted">(optional)</em></span>
                <select defaultValue="" onChange={async (e) => {
                  const r = e.target.value && await fetchBookRecipe(e.target.value);
                  if (r) { setRecipe(toSnap(r)); if (!title.trim()) setTitle(r.name); }
                }}>
                  <option value="">Choose a recipe…</option>
                  {book.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
            )} />
          )}
          <div className="photo-picker">
            {photos.map((p) => (
              <div key={p} className="thumb"><img src={p} alt="" /><button type="button" onClick={() => setPhotos(photos.filter((x) => x !== p))} aria-label="Remove photo"><IClose size={14} /></button></div>
            ))}
            {photos.length < 4 && (
              <label className="thumb add">
                {uploading ? <Spinner /> : <><IImage /><span className="tiny">Add photos</span></>}
                <input type="file" accept="image/*" multiple hidden disabled={uploading} onChange={(e) => addPhotos(e.target.files)} />
              </label>
            )}
          </div>
          {error && <div className="error">{error}</div>}
          <div className="composer-actions">
            <button type="button" className="btn btn-ghost" onClick={() => nav(-1)}>Cancel</button>
            <button className="btn" disabled={busy || uploading || !title.trim() || !group}>{busy ? 'Posting…' : 'Post'}</button>
          </div>
        </form>
      </div>
      <RightRail>
        <div className="rail-card about-card">
          <h3>Posting tips</h3>
          <ul className="tips">
            <li>Asking about pricing? Share your area, size and what’s included.</li>
            <li>Show your bakes: photos get the most love.</li>
            <li>Be kind. Everyone here was a beginner once.</li>
          </ul>
        </div>
      </RightRail>
    </div>
  );
}

export function AuthCallback() {
  const { session, ready } = useAuth();
  const nav = useNavigate();
  const [waited, setWaited] = useState(false);
  useEffect(() => { const t = setTimeout(() => setWaited(true), 4000); return () => clearTimeout(t); }, []);
  useEffect(() => { if (session) nav('/', { replace: true }); }, [session, nav]);
  if (ready && waited && !session) return <Empty emoji="⏳" title="That link has expired">Log in again from the top of the page. <Link to="/">Back home</Link></Empty>;
  return <Spinner />;
}

export function ResetPassword() {
  const { session } = useAuth();
  const nav = useNavigate();
  const [pw, setPw] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!session) return <Spinner />;
  return (
    <div className="narrow card stack">
      <h1 className="page-title">Choose a new password</h1>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        if (!passwordRules(pw).every((r) => r.met)) { setError('Please choose a stronger password.'); return; }
        setBusy(true);
        const { error } = await supabase.auth.updateUser({ password: pw });
        setBusy(false);
        if (error) setError(error.message); else nav('/', { replace: true });
      }}>
        <label className="field"><span>New password</span><input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <ul className="pw-rules">{passwordRules(pw).map((r) => <li key={r.label} className={r.met ? 'met' : ''}>{r.met ? '✓' : '•'} {r.label}</li>)}</ul>
        {error && <div className="error">{error}</div>}
        <button className="btn btn-block" disabled={busy}>Save password</button>
      </form>
    </div>
  );
}

export function NotFound() {
  return <Empty emoji="🥨" title="Page not found"><Link to="/">Back to the community</Link></Empty>;
}

