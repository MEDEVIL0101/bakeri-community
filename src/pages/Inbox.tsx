import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { report } from '../lib/api';
import { timeAgo } from '../lib/format';
import { badgeDef } from '../lib/badges';
import {
  fetchInbox, fetchMessages, fetchNotices, isBlocked, markConversationRead, markNoticesRead, sendMessage, setBlocked,
  startConversation, type Conversation, type Message, type Notice,
} from '../lib/social';
import { Avatar, Empty, Spinner } from '../components/bits';
import { BadgeMedal } from '../components/Badge';
import { postPath } from '../components/PostCard';
import { useInbox, useToast } from '../components/Shell';
import { IBack, IDots, ISend } from '../components/icons';

const nameOf = (c: { other_name: string | null; other_handle: string | null }) => c.other_name || (c.other_handle ? `u/${c.other_handle}` : 'Deleted user');

function SignedOut() {
  const { openAuth } = useAuth();
  return (
    <Empty emoji="📬" title="Your inbox lives here">
      <p className="muted">Log in to see replies, badges and messages from other bakers.</p>
      <div className="row-gap"><button className="btn" onClick={() => openAuth('signup')}>Sign up free</button><button className="btn btn-ghost" onClick={() => openAuth('login')}>Log in</button></div>
    </Empty>
  );
}

export function InboxPage({ tab: forced }: { tab?: 'notifications' | 'messages' }) {
  const { user, ready } = useAuth();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const tab = forced ?? (params.get('tab') === 'messages' ? 'messages' : 'notifications');
  const { unread, refresh } = useInbox();
  if (!ready) return <Spinner />;
  if (!user) return <SignedOut />;
  return (
    <div className="narrow-col">
      <div className="inbox-title">
        <h1 className="page-title">{tab === 'messages' ? 'Messages' : 'Notifications'}</h1>
        {tab === 'notifications' && unread.notifications > 0 && (
          <button className="link-btn strong-link" onClick={() => markNoticesRead().then(() => { refresh(); window.dispatchEvent(new Event('notices-read')); })}>Mark all as read</button>
        )}
      </div>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'notifications'} className={tab === 'notifications' ? 'on' : ''} onClick={() => nav('/notifications')}>
          Notifications {unread.notifications > 0 && <span className="count">{unread.notifications}</span>}
        </button>
        <button role="tab" aria-selected={tab === 'messages'} className={tab === 'messages' ? 'on' : ''} onClick={() => nav('/messages')}>
          Messages {unread.messages > 0 && <span className="count">{unread.messages}</span>}
        </button>
      </div>
      {tab === 'notifications' ? <Notifications /> : <Conversations />}
    </div>
  );
}

function Notifications() {
  const { member } = useAuth();
  const { refresh } = useInbox();
  const [items, setItems] = useState<Notice[] | null>(null);
  useEffect(() => {
    let live = true;
    fetchNotices().then((n) => {
      if (!live) return;
      setItems(n);
      if (n.some((x) => !x.read_at)) setTimeout(() => markNoticesRead().then(refresh).catch(() => {}), 4000);
    }).catch(() => setItems([]));
    const onRead = () => setItems((xs) => xs?.map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() })) ?? xs);
    window.addEventListener('notices-read', onRead);
    return () => { live = false; window.removeEventListener('notices-read', onRead); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!items) return <Spinner />;
  if (!items.length) return <Empty emoji="🔔" title="Nothing yet">Replies to your posts and badges you earn will show up here.</Empty>;
  return (
    <ul className="notice-list">
      {items.map((n) => {
        if (n.kind === 'badge' && n.badge) {
          const b = badgeDef(n.badge);
          return (
            <li key={n.id} className={n.read_at ? '' : 'unread'}>
              <Link to={member ? `/u/${member.handle}#badges` : '/'} className="notice">
                <BadgeMedal id={n.badge} size={40} />
                <div><p><strong>You earned a badge: {b.name}</strong></p><p className="muted small">{b.description}</p></div>
                <span className="muted tiny">{timeAgo(n.created_at)}</span>
              </Link>
            </li>
          );
        }
        const who = n.actor_name || (n.actor_handle ? `u/${n.actor_handle}` : 'Someone');
        const to = n.thread_id && n.group_slug ? `${postPath({ id: n.thread_id, title: n.thread_title ?? '', group_slug: n.group_slug })}#c-${n.comment_id}` : '/';
        return (
          <li key={n.id} className={n.read_at ? '' : 'unread'}>
            <Link to={to} className="notice">
              <Avatar handle={n.actor_handle ?? '?'} size={40} />
              <div>
                <p><strong>{who}</strong> {n.kind === 'reply_post' ? 'commented on your post' : 'replied to your comment'}{n.thread_title ? <> in <strong>{n.thread_title}</strong></> : null}</p>
                {n.snippet && <p className="muted small clamp2">{n.snippet}</p>}
              </div>
              <span className="muted tiny">{timeAgo(n.created_at)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Conversations() {
  const [items, setItems] = useState<Conversation[] | null>(null);
  const { user } = useAuth();
  useEffect(() => { fetchInbox().then(setItems).catch(() => setItems([])); }, []);
  if (!items) return <Spinner />;
  if (!items.length) return <Empty emoji="💌" title="No messages yet">Tap <strong>Message</strong> on any baker’s profile to start a conversation.</Empty>;
  return (
    <ul className="convo-list">
      {items.map((c) => (
        <li key={c.id} className={c.unread && !c.blocked ? 'unread' : ''}>
          <Link to={`/inbox/${c.id}`} className="convo-row">
            <Avatar handle={c.other_handle ?? '?'} url={c.other_avatar} size={44} />
            <div className="convo-text">
              <div className="convo-top"><strong>{nameOf(c)}</strong><span className="muted tiny">{timeAgo(c.last_message_at)}</span></div>
              <p className="muted small clamp1">{c.blocked ? 'Blocked' : c.last_body ? `${c.last_sender === user?.id ? 'You: ' : ''}${c.last_body}` : 'No messages yet'}</p>
            </div>
            {c.unread && !c.blocked && <span className="unread-dot" aria-label="Unread" />}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ConversationPage() {
  const { id = '' } = useParams();
  const { user, ready } = useAuth();
  const { refresh } = useInbox();
  const toast = useToast();
  const nav = useNavigate();
  const [convo, setConvo] = useState<Conversation | null | undefined>(undefined);
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [blocked, setBlockedState] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const lastId = useRef<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let live = true;
    fetchInbox().then((all) => {
      const c = all.find((x) => x.id === id) ?? null;
      if (!live) return;
      setConvo(c);
      if (c) isBlocked(user.id, c.other_id).then((b) => live && setBlockedState(b)).catch(() => {});
    }).catch(() => setConvo(null));
    const load = () => fetchMessages(id).then((m) => {
      if (!live) return;
      setMsgs(m);
      const newest = m[m.length - 1]?.id ?? null;
      if (newest !== lastId.current) {
        lastId.current = newest;
        markConversationRead(id).then(refresh).catch(() => {});
      }
    }).catch(() => {});
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 5000);
    return () => { live = false; clearInterval(t); };
  }, [id, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);

  if (!ready) return <Spinner />;
  if (!user) return <SignedOut />;
  if (convo === undefined) return <Spinner />;
  if (convo === null) return <Empty emoji="🫥" title="Conversation not found"><Link to="/messages">Back to messages</Link></Empty>;

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true); setError(null);
    try { const m = await sendMessage(id, body); setMsgs((x) => [...x, m]); setDraft(''); lastId.current = m.id; }
    catch (err) { setError((err as Error).message); }
    setBusy(false);
  }

  async function toggleBlock() {
    if (!user || !convo) return;
    const next = !blocked;
    try { await setBlocked(user.id, convo.other_id, next); setBlockedState(next); toast(next ? 'Blocked. They can’t message you.' : 'Unblocked'); refresh(); }
    catch (err) { toast((err as Error).message); }
  }

  async function reportConvo() {
    const last = [...msgs].reverse().find((m) => m.sender_id !== user!.id);
    try { await report('message', last?.id ?? id, 'Reported conversation from inbox'); toast('Thanks — our team will take a look.'); }
    catch (err) { toast((err as Error).message); }
  }

  return (
    <div className="narrow-col chat">
      <header className="chat-head">
        <button className="icon-btn" onClick={() => nav('/messages')} aria-label="Back"><IBack /></button>
        <Avatar handle={convo.other_handle ?? '?'} url={convo.other_avatar} size={36} />
        <div className="grow">
          {convo.other_handle ? <Link to={`/u/${convo.other_handle}`} className="strong">{nameOf(convo)}</Link> : <strong>{nameOf(convo)}</strong>}
          {convo.other_name && convo.other_handle && <div className="muted tiny">u/{convo.other_handle}</div>}
        </div>
        <div className="owner-menu">
          <button className="icon-btn" onClick={() => setMenu((m) => !m)} aria-label="More"><IDots /></button>
          {menu && (
            <div className="menu right" onClick={() => setMenu(false)}>
              <button className="menu-item" onClick={toggleBlock}>{blocked ? 'Unblock' : 'Block'}</button>
              <button className="menu-item danger" onClick={reportConvo}>Report</button>
            </div>
          )}
        </div>
      </header>
      <div className="chat-body">
        {msgs.length === 0 && <p className="muted small center chat-hint">Say hi 👋 Keep it friendly. Messages are private between you two.</p>}
        {msgs.map((m, i) => {
          const mine = m.sender_id === user.id;
          const prev = msgs[i - 1];
          const gap = !prev || new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() > 30 * 60 * 1000;
          return (
            <div key={m.id}>
              {gap && <p className="chat-time tiny muted center">{new Date(m.created_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>}
              <div className={`bubble ${mine ? 'mine' : ''}`}>{m.body}</div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      {blocked ? (
        <p className="muted small center chat-blocked">You blocked this user. <button className="link-btn" onClick={toggleBlock}>Unblock</button></p>
      ) : (
        <form className="chat-compose" onSubmit={send}>
          {error && <div className="error small">{error}</div>}
          <div className="chat-row">
            <textarea rows={1} maxLength={4000} value={draft} placeholder="Message…" onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(e as unknown as FormEvent); } }} />
            <button className="btn send-btn" disabled={busy || !draft.trim()} aria-label="Send"><ISend size={18} /></button>
          </div>
        </form>
      )}
    </div>
  );
}

/** /message/:handle — opens (or creates) the conversation, then jumps to it. */
export function StartMessagePage() {
  const { handle = '' } = useParams();
  const { user, member, ready, memberReady, requireMember } = useAuth();
  const nav = useNavigate();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!ready || !memberReady) return;
    if (!user || !member) { requireMember('Sign up free to message other bakers.', () => {}); return; }
    startConversation(handle).then((cid) => nav(`/inbox/${cid}`, { replace: true })).catch((e) => setError((e as Error).message));
  }, [ready, memberReady, user?.id, member?.user_id, handle]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <Empty emoji="🙅" title={error}><Link to={`/u/${handle}`}>Back to profile</Link></Empty>;
  if (ready && memberReady && !user) return <SignedOut />;
  return <Spinner />;
}
