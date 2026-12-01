import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  createComment, deleteComment, deletePost, fetchComments, fetchPost, report, updateComment, updatePost,
  type Comment, type Post,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { pushRecent, timeAgo } from '../lib/format';
import { shopURL } from '../lib/supabase';
import { useVotes } from '../lib/useVotes';
import { Avatar, Empty, GroupIcon, Photos, RichText, Spinner, UserLink, VoteBar } from '../components/bits';
import { postPath, sharePost } from '../components/PostCard';
import { RightRail, useToast } from '../components/Shell';
import { IBack, IChevron, IComment, IDots, ISearch, IShare, IStore } from '../components/icons';
import { CommunityAbout } from '../components/CommunityAbout';
import { MUTE_DURATIONS, ReasonModal } from '../components/ReasonModal';
import { modBan, modRemove, modSetFlag, REMOVE_REASONS, REPORT_REASONS } from '../lib/mod';
import { useGroups } from '../components/useGroups';
import { RecipeView, SaveRecipeButton } from '../components/Recipe';
import { fetchSavedThreads, saveToBook } from '../lib/recipes';

function OwnerMenu({ items }: { items: { label: string; onClick: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  if (!items.length) return null;
  return (
    <div className="owner-menu" ref={ref}>
      <button className="icon-btn" onClick={() => setOpen((o) => !o)} aria-label="More options"><IDots /></button>
      {open && (
        <div className="menu right">
          {items.map((it) => <button key={it.label} className={`menu-item ${it.danger ? 'danger' : ''}`} onClick={() => { setOpen(false); it.onClick(); }}>{it.label}</button>)}
        </div>
      )}
    </div>
  );
}

function Composer({ placeholder, initial = '', submitLabel = 'Comment', onSubmit, onCancel, autoFocus }: {
  placeholder: string; initial?: string; submitLabel?: string; onSubmit: (body: string) => Promise<void>; onCancel?: () => void; autoFocus?: boolean;
}) {
  const [body, setBody] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form className="composer" onSubmit={async (e) => {
      e.preventDefault();
      if (!body.trim()) return;
      setBusy(true); setError(null);
      try { await onSubmit(body); setBody(''); } catch (err) { setError((err as Error).message.includes('row-level') ? 'You’re posting a lot. Take a short break and try again.' : (err as Error).message); }
      setBusy(false);
    }}>
      <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={placeholder} rows={3} maxLength={10000} autoFocus={autoFocus} />
      {error && <div className="error">{error}</div>}
      <div className="composer-actions">
        {onCancel && <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>}
        <button className="btn btn-sm" disabled={busy || !body.trim()}>{busy ? 'Posting…' : submitLabel}</button>
      </div>
    </form>
  );
}

export function PostPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const groups = useGroups();
  const { user, requireMember, isModOf, refreshMod } = useAuth();
  const [dialog, setDialog] = useState<null | { kind: 'remove' | 'mute' | 'report'; type: 'thread' | 'comment'; id: string; handle?: string }>(null);
  const [composing, setComposing] = useState(false);
  const [sort, setSort] = useState<CommentSort>('best');
  const [query, setQuery] = useState('');
  const [post, setPost] = useState<Post | null | undefined>(undefined);
  const [comments, setComments] = useState<Comment[]>([]);
  const [editing, setEditing] = useState(false);
  const [savedRecipe, setSavedRecipe] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const posts = useMemo(() => (post ? [post] : []), [post]);
  const setPosts = useCallback((fn: (p: Post[]) => Post[]) => setPost((p) => (p ? fn([p])[0] : p)), []);
  const postVotes = useVotes('thread', posts, setPosts);
  const commentVotes = useVotes('comment', comments, setComments as (fn: (p: Comment[]) => Comment[]) => void);

  const reloadComments = useCallback(() => fetchComments(id).then(setComments).catch(() => {}), [id]);
  useEffect(() => {
    const h = window.location.hash;
    if (h.startsWith('#c-') && comments.length) {
      const el = document.getElementById(h.slice(1));
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('flash-comment'); }
    }
  }, [comments.length]);
  useEffect(() => {
    setPost(undefined);
    fetchPost(id).then((p) => {
      setPost(p);
      if (p) pushRecent({ id: p.id, title: p.title, group: p.group_slug, score: p.score, comments: p.comment_count, at: postPath(p) });
    }).catch(() => setPost(null));
    reloadComments();
  }, [id, reloadComments]);

  const hasRecipe = !!post?.recipe;
  useEffect(() => {
    setSavedRecipe(null);
    if (user && hasRecipe) fetchSavedThreads(user.id, [id]).then((m) => setSavedRecipe(m[id] ?? null)).catch(() => {});
  }, [user, id, hasRecipe]);

  useEffect(() => { if (post) document.title = `${post.title} : c/${post.group_slug}`; return () => { document.title = 'Bakeri Community'; }; }, [post]);

  if (post === undefined) return <Spinner />;
  if (post === null) return <Empty emoji="🫥" title="This post isn’t here">It may have been deleted. <Link to="/">Back home</Link></Empty>;

  const group = groups.find((g) => g.slug === post.group_slug);
  const isMine = user?.id === post.author_id;
  const addComment = (parentId: string | null) => async (body: string) => {
    await new Promise<void>((resolve, reject) => requireMember('Sign up to join the conversation.', (u) =>
      createComment(u.id, post.id, parentId, body).then(resolve, reject)));
    setPost({ ...post, comment_count: post.comment_count + 1 });
    await reloadComments();
  };

  const reportItem = (type: 'thread' | 'comment', targetId: string) =>
    requireMember('Sign up to report posts.', () => setDialog({ kind: 'report', type, id: targetId }));

  const isMod = isModOf(group?.id);
  const locked = !!post.is_locked;
  const canComment = !locked || isMod;
  const reloadPost = () => fetchPost(id).then((p) => p && setPost(p)).catch(() => {});
  const modAct = async (fn: () => Promise<void>, msg: string) => {
    try { await fn(); toast(msg); await Promise.all([reloadPost(), reloadComments()]); refreshMod(); }
    catch (e) { toast((e as Error).message); }
  };
  const modItems = (type: 'thread' | 'comment', targetId: string, removed: boolean | undefined, handle: string | null, authorIsMod?: boolean, sampleItem?: boolean) => isMod ? [
    ...(type === 'thread' ? [
      { label: post.is_pinned ? 'Unpin post' : 'Pin post', onClick: () => modAct(() => modSetFlag(post.id, 'pinned', !post.is_pinned), post.is_pinned ? 'Unpinned' : 'Pinned to the top of the community') },
      { label: locked ? 'Unlock comments' : 'Lock comments', onClick: () => modAct(() => modSetFlag(post.id, 'locked', !locked), locked ? 'Comments unlocked' : 'Comments locked') },
    ] : []),
    removed
      ? { label: type === 'thread' ? 'Restore post' : 'Restore comment', onClick: () => modAct(() => modRemove(type, targetId, '', false), 'Restored') }
      : { label: type === 'thread' ? 'Remove post' : 'Remove comment', danger: true, onClick: () => setDialog({ kind: 'remove', type, id: targetId }) },
    ...(handle && !authorIsMod && handle !== 'removed' && !sampleItem ? [{ label: `Mute u/${handle}`, danger: true, onClick: () => setDialog({ kind: 'mute', type, id: targetId, handle }) }] : []),
  ] : [];

  return (
    <div className="page-cols">
      <div className="main-col">
        <article className="post-full">
          <header className="post-meta">
            <button className="icon-btn back" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} aria-label="Back"><IBack /></button>
            <GroupIcon slug={post.group_slug} size={32} />
            <div className="meta-stack">
              <span><Link to={`/c/${post.group_slug}`} className="meta-group strong">c/{post.group_slug}</Link> <span className="dot">•</span> <span className="muted">{timeAgo(post.created_at)}</span>{post.edited_at && <span className="muted"> (edited)</span>}</span>
              <span className="small"><UserLink handle={post.author_handle} name={post.author_name} isMod={post.author_is_mod} sample={post.is_sample} />{post.shop_slug && <> · <a className="shop-link" href={shopURL(post.shop_slug)} target="_blank" rel="noreferrer"><IStore size={14} /> Visit shop</a></>}</span>
            </div>
            <span className="grow" />
            <OwnerMenu items={[
              ...(isMine ? [
                { label: 'Edit post', onClick: () => setEditing(true) },
                { label: 'Delete post', danger: true, onClick: async () => { if (confirm('Delete this post?')) { await deletePost(post.id); nav(`/c/${post.group_slug}`); } } },
              ] : [{ label: 'Report', onClick: () => reportItem('thread', post.id) }]),
              ...modItems('thread', post.id, post.removed, isMine ? null : post.author_handle, post.author_is_mod, post.is_sample),
            ]} />
          </header>
          {post.is_sample && (
            <div className="mod-banner sample">
              <strong>Sample post.</strong> Only moderators can see it. Remove all samples from Mod tools → Communities.
            </div>
          )}
          {post.removed && (
            <div className="mod-banner danger">
              <strong>Removed by moderators.</strong> Only moderators can see this post.
              <button className="link-btn" onClick={() => modAct(() => modRemove('thread', post.id, '', false), 'Post restored')}>Restore</button>
            </div>
          )}
          {editing ? (
            <EditPost post={post} onDone={(p) => { if (p) setPost(p); setEditing(false); }} />
          ) : (
            <>
              <h1 className="post-h1">{post.title}</h1>
              {(post.recipe || post.is_pinned || locked) && (
                <div className="flairs">
                  {post.is_pinned && <span className="flair pin">Pinned</span>}
                  {locked && <span className="flair lock">🔒 Locked</span>}
                  {post.recipe && <span className="flair recipe">Recipe</span>}
                </div>
              )}
              {post.photo_urls?.length ? <Photos urls={post.photo_urls} /> : null}
              {post.body && <RichText text={post.body} />}
              {post.recipe && (
                <RecipeView recipe={post.recipe} action={
                  <SaveRecipeButton saved={savedRecipe} busy={saving} count={post.save_count} onSave={() =>
                    requireMember('Sign up free to save recipes to your own recipe book.', async (u) => {
                      setSaving(true);
                      try {
                        const rid = await saveToBook(u.id, post.id, post.photo_urls?.[0] ?? null);
                        setSavedRecipe(rid);
                        setPost((p) => (p ? { ...p, save_count: p.save_count + (savedRecipe ? 0 : 1) } : p));
                        toast('Saved to your recipe book');
                      } catch (e) { toast((e as Error).message); }
                      setSaving(false);
                    })} />
                } />
              )}
            </>
          )}
          <footer className="post-actions">
            <VoteBar score={post.score} mine={postVotes.mine[post.id] ?? 0} onVote={(v) => postVotes.vote(post.id, v)} />
            <span className="action-pill static"><IComment size={18} /> {post.comment_count}</span>
            <button className="action-pill" onClick={async () => { if ((await sharePost(post)) === 'copied') toast('Link copied'); }}><IShare size={18} /> Share</button>
          </footer>
        </article>

        <section className="comments">
          {locked && (
            <div className="mod-banner">
              🔒 <span><strong>Comments are locked.</strong> The moderators turned off new comments on this post.</span>
            </div>
          )}
          {!canComment ? null : composing ? (
            <Composer placeholder="Join the conversation" autoFocus onCancel={() => setComposing(false)}
              onSubmit={async (b) => { await addComment(null)(b); setComposing(false); }} />
          ) : (
            <button className="join-convo" onClick={() => requireMember('Sign up to comment. It’s free.', () => setComposing(true))}>Join the conversation</button>
          )}
          {comments.length > 0 && (
            <div className="comment-tools">
              <SortMenu value={sort} onChange={setSort} />
              <label className="comment-search">
                <ISearch size={16} />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search comments" aria-label="Search comments" />
              </label>
            </div>
          )}
          {comments.length === 0 && <p className="muted center no-comments">No comments yet. Be the first to share your thoughts.</p>}
          {query.trim() && (() => {
            const q = query.trim().toLowerCase();
            const n = comments.filter((c) => c.body.toLowerCase().includes(q) || (c.author_name ?? c.author_handle).toLowerCase().includes(q)).length;
            return <p className="muted small search-note">{n ? `${n} ${n === 1 ? 'comment matches' : 'comments match'} “${query.trim()}”` : `No comments match “${query.trim()}”`} · <button className="link-btn" onClick={() => setQuery('')}>Clear</button></p>;
          })()}
          <CommentTree
            sort={sort} query={query.trim().toLowerCase()}
            comments={comments} parentId={null} depth={0} me={user?.id ?? null}
            mine={commentVotes.mine} onVote={commentVotes.vote}
            onReply={addComment}
            onEdit={async (c, body) => { await updateComment(c.id, body); await reloadComments(); }}
            onDelete={async (c) => { if (confirm('Delete this comment? Replies to it will be removed too.')) { await deleteComment(c.id); setPost({ ...post, comment_count: Math.max(0, post.comment_count - 1) }); await reloadComments(); } }}
            onReport={(c) => reportItem('comment', c.id)}
            canReply={canComment} isMod={isMod} opId={post.author_id} opHandle={post.is_sample ? post.author_handle : undefined}
            modItems={(c) => modItems('comment', c.id, c.removed, c.author_id === user?.id ? null : c.author_handle, c.author_is_mod, c.is_sample)}
          />
        </section>
      </div>
      <RightRail>
        {group && <CommunityAbout group={group} />}
      </RightRail>
      {dialog?.kind === 'report' && (
        <ReasonModal title={dialog.type === 'thread' ? 'Report post' : 'Report comment'} intro="Reports go to the Bakeri Community team. The author won’t see who reported it."
          reasons={REPORT_REASONS} confirmLabel="Send report" onClose={() => setDialog(null)}
          onConfirm={async ({ reason }) => { await report(dialog.type, dialog.id, reason); toast('Thanks, the team will take a look.'); }} />
      )}
      {dialog?.kind === 'remove' && (
        <ReasonModal title={dialog.type === 'thread' ? 'Remove post' : 'Remove comment'} intro="It disappears for everyone but moderators. You can restore it later."
          reasons={REMOVE_REASONS} confirmLabel="Remove" danger onClose={() => setDialog(null)}
          onConfirm={async ({ reason }) => { await modAct(() => modRemove(dialog.type, dialog.id, reason), 'Removed'); }} />
      )}
      {dialog?.kind === 'mute' && dialog.handle && (
        <ReasonModal title={`Mute u/${dialog.handle}`} intro={`They can still read c/${post.group_slug}, but can’t post or comment there until the mute ends.`}
          reasons={REMOVE_REASONS} durations={MUTE_DURATIONS} confirmLabel="Mute" danger onClose={() => setDialog(null)}
          onConfirm={async ({ reason, days }) => { await modBan(dialog.handle!, post.group_slug, 'mute', days, reason); toast(`u/${dialog.handle} is muted`); }} />
      )}
    </div>
  );
}

function EditPost({ post, onDone }: { post: Post; onDone: (p: Post | null) => void }) {
  const [title, setTitle] = useState(post.title);
  const [body, setBody] = useState(post.body);
  const [busy, setBusy] = useState(false);
  return (
    <form className="stack edit-post" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      try { await updatePost(post.id, title, body); onDone({ ...post, title: title.trim(), body: body.trim(), edited_at: new Date().toISOString() }); }
      catch { setBusy(false); }
    }}>
      <input className="title-input" value={title} maxLength={300} required onChange={(e) => setTitle(e.target.value)} />
      <textarea value={body} rows={8} maxLength={10000} onChange={(e) => setBody(e.target.value)} />
      <div className="composer-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDone(null)}>Cancel</button>
        <button className="btn btn-sm" disabled={busy || !title.trim()}>Save</button>
      </div>
    </form>
  );
}

type CommentSort = 'best' | 'top' | 'new' | 'old';
const SORTS: { id: CommentSort; label: string }[] = [
  { id: 'best', label: 'Best' }, { id: 'top', label: 'Top' }, { id: 'new', label: 'New' }, { id: 'old', label: 'Old' },
];

function SortMenu({ value, onChange }: { value: CommentSort; onChange: (s: CommentSort) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  return (
    <div className="sort-menu" ref={ref}>
      <span className="muted small">Sort by:</span>
      <button className="sort-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {SORTS.find((s) => s.id === value)?.label} <IChevron size={15} />
      </button>
      {open && (
        <div className="menu left">
          {SORTS.map((s) => <button key={s.id} className={`menu-item ${s.id === value ? 'on' : ''}`} onClick={() => { onChange(s.id); setOpen(false); }}>{s.label}</button>)}
        </div>
      )}
    </div>
  );
}

const ts = (c: Comment) => new Date(c.created_at).getTime();
/** Best = votes, with a small boost for recent comments so new replies get seen. */
function compareComments(sort: CommentSort) {
  return (a: Comment, b: Comment) => {
    if (sort === 'new') return ts(b) - ts(a);
    if (sort === 'old') return ts(a) - ts(b);
    if (sort === 'top') return b.score - a.score || ts(a) - ts(b);
    const hot = (c: Comment) => c.score + Math.max(0, 1 - (Date.now() - ts(c)) / (6 * 3600e3));
    return hot(b) - hot(a) || ts(a) - ts(b);
  };
}

type MenuItem = { label: string; onClick: () => void; danger?: boolean };
type TreeProps = {
  sort: CommentSort; query: string; canReply: boolean; opId: string | null; opHandle?: string; isMod: boolean; modItems: (c: Comment) => MenuItem[];
  comments: Comment[]; parentId: string | null; depth: number; me: string | null;
  mine: Record<string, number>; onVote: (id: string, v: -1 | 0 | 1) => void;
  onReply: (parentId: string | null) => (body: string) => Promise<void>;
  onEdit: (c: Comment, body: string) => Promise<void>;
  onDelete: (c: Comment) => void; onReport: (c: Comment) => void;
};

function CommentTree(props: TreeProps) {
  if (props.query) {
    // Searching: a flat list of matching comments, no threading.
    if (props.parentId !== null) return null;
    const hits = props.comments
      .filter((c) => c.body.toLowerCase().includes(props.query) || (c.author_name ?? c.author_handle).toLowerCase().includes(props.query))
      .sort(compareComments(props.sort));
    return hits.length ? <div className="comment-list">{hits.map((c) => <CommentItem key={c.id} c={c} {...props} />)}</div> : null;
  }
  const kids = props.comments.filter((c) => c.parent_id === props.parentId).sort(compareComments(props.sort));
  if (!kids.length) return null;
  return <div className={props.depth ? 'replies' : 'comment-list'}>{kids.map((c) => <CommentItem key={c.id} c={c} {...props} />)}</div>;
}

function CommentItem({ c, ...props }: TreeProps & { c: Comment }) {
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const { requireMember } = useAuth();
  const isMine = !!props.me && props.me === c.author_id;
  const hidden = c.removed && !props.isMod;   // members see a placeholder
  return (
    <div className={`comment ${c.removed ? 'is-removed' : ''}`} id={`c-${c.id}`}>
      <div className="comment-head">
        {hidden ? (
          <>
            <span className="avatar removed-avatar" style={{ width: 28, height: 28 }} aria-hidden>✕</span>
            <span className="muted strong">[removed]</span>
          </>
        ) : (
          <>
            <Avatar handle={c.author_handle} url={c.author_avatar} size={28} />
            <UserLink handle={c.author_handle} name={c.author_name} isMod={c.author_is_mod} sample={c.is_sample} className="user-link strong" />
            {((props.opId && c.author_id === props.opId) || (c.is_sample && props.opHandle && c.author_handle === props.opHandle)) && <span className="op-tag" title="Original poster">OP</span>}
            {c.shop_slug && <a className="shop-badge" href={shopURL(c.shop_slug)} target="_blank" rel="noreferrer" title="Has a Bakeri shop"><IStore size={13} /> Shop</a>}
          </>
        )}
        <span className="dot">•</span><span className="muted small">{timeAgo(c.created_at)}</span>
        {c.removed && props.isMod && <span className="removed-tag" title={c.removed_reason ?? undefined}>Removed{c.removed_reason ? ` · ${c.removed_reason}` : ''}</span>}
      </div>
      <div className="comment-body">
        <button className="thread-line" onClick={() => setCollapsed((v) => !v)} aria-label={collapsed ? 'Expand' : 'Collapse'} />
        <div className="comment-inner">
          {!collapsed && (
            <>
              {hidden ? <p className="removed-body">Removed by a moderator.</p>
                : editing
                  ? <Composer placeholder="" initial={c.body} submitLabel="Save" autoFocus onCancel={() => setEditing(false)} onSubmit={async (b) => { await props.onEdit(c, b); setEditing(false); }} />
                  : <RichText text={c.body} />}
              {!hidden && (
                <div className="comment-actions">
                  <VoteBar size="sm" score={c.score} mine={props.mine[c.id] ?? 0} onVote={(v) => props.onVote(c.id, v)} />
                  {props.depth < 6 && props.canReply && !c.removed && <button className="action-pill sm" onClick={() => requireMember('Sign up to reply.', () => setReplying(true))}><IComment size={16} /> Reply</button>}
                  <OwnerMenu items={[
                    ...(isMine ? [
                      { label: 'Edit', onClick: () => setEditing(true) },
                      { label: 'Delete', danger: true, onClick: () => props.onDelete(c) },
                    ] : [{ label: 'Report', onClick: () => props.onReport(c) }]),
                    ...props.modItems(c),
                  ]} />
                </div>
              )}
              {replying && <Composer placeholder={`Reply to ${c.author_name || `u/${c.author_handle}`}`} submitLabel="Reply" autoFocus onCancel={() => setReplying(false)} onSubmit={async (b) => { await props.onReply(c.id)(b); setReplying(false); }} />}
              <CommentTree {...props} parentId={c.id} depth={props.depth + 1} />
            </>
          )}
          {collapsed && <button className="link-btn small" onClick={() => setCollapsed(false)}>Show thread</button>}
        </div>
      </div>
    </div>
  );
}
