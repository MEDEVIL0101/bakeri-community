import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { MAIN_SITE } from '../lib/supabase';
import { clearRecent, compact, readRecent, type RecentPost } from '../lib/format';
import { AuthModal, HandleModal } from './AuthModals';
import { Avatar, GroupIcon } from './bits';
import { IBell, IChat, IChevron, IClose, ICompass, IFlame, IHome, IMenu, IPlus, ISearch, ISpark, IShield, IStore, ITrophy, IUser } from './icons';
import { fetchMyStreak, fetchNotices, fetchUnread, type Unread } from '../lib/social';
import { badgeDef } from '../lib/badges';
import { useGroups } from './useGroups';
import { DEMO, exitDemo } from '../demo/flag';

const ToastCtx = createContext<(m: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

type InboxState = { unread: Unread; streak: number; refresh: () => void };
const InboxCtx = createContext<InboxState>({ unread: { messages: 0, notifications: 0 }, streak: 0, refresh: () => {} });
export const useInbox = () => useContext(InboxCtx);

const TOASTED_KEY = 'bakeri-community-badge-toasts';
function toastedIds(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(TOASTED_KEY) ?? '[]')); } catch { return new Set(); }
}
function rememberToasted(ids: Set<string>) {
  try { localStorage.setItem(TOASTED_KEY, JSON.stringify([...ids].slice(-200))); } catch { /* private mode */ }
}

/** Polls unread counts + streak; pops a toast when a new badge lands. */
function useInboxState(toast: (m: string) => void): InboxState {
  const { user, member } = useAuth();
  const [unread, setUnread] = useState<Unread>({ messages: 0, notifications: 0 });
  const [streak, setStreak] = useState(0);
  const lastNotices = useRef(0);
  const uid = user && member ? user.id : null;

  const refresh = useCallback(() => {
    if (!uid) return;
    fetchUnread().then((u) => {
      setUnread(u);
      if (u.notifications > lastNotices.current) {
        fetchNotices().then((list) => {
          const seen = toastedIds();
          const fresh = list.filter((n) => n.kind === 'badge' && !n.read_at && n.badge && !seen.has(n.id));
          if (fresh.length) {
            const b = badgeDef(fresh[0].badge!);
            toast(fresh.length > 1 ? `🏅 ${fresh.length} new badges, including ${b.name}` : `🏅 New badge: ${b.name}`);
            fresh.forEach((n) => seen.add(n.id)); rememberToasted(seen);
          }
        }).catch(() => {});
      }
      lastNotices.current = u.notifications;
    }).catch(() => {});
    fetchMyStreak().then((s) => setStreak(s?.current_streak ?? 0)).catch(() => {});
  }, [uid, toast]);

  useEffect(() => {
    if (!uid) { setUnread({ messages: 0, notifications: 0 }); setStreak(0); lastNotices.current = 0; return; }
    refresh();
    const t = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 30000);
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, [uid, refresh]);

  return useMemo(() => ({ unread, streak, refresh }), [unread, streak, refresh]);
}

export function Shell() {
  const [navOpen, setNavOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const loc = useLocation();
  useEffect(() => { setNavOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3200); return () => clearTimeout(t); }, [toast]);
  const inbox = useInboxState(setToast);
  // Activity (posting, voting…) can earn a badge or extend a streak: re-check shortly after each page change.
  useEffect(() => { const t = setTimeout(inbox.refresh, 1500); return () => clearTimeout(t); }, [loc.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <ToastCtx.Provider value={setToast}>
    <InboxCtx.Provider value={inbox}>
      <TopBar onMenu={() => setNavOpen((o) => !o)} navOpen={navOpen} />
      <div className="frame">
        <aside className={`leftnav ${navOpen ? 'open' : ''}`}><LeftNav /></aside>
        {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} />}
        <main className="content"><Outlet /></main>
      </div>
      <AuthModal />
      <HandleModal />
      {toast && <div className="toast" role="status">{toast}</div>}
      {DEMO && (
        <div className="demo-pill" role="note">
          <strong>Demo</strong> <span className="demo-text">Sample content, nothing is saved</span>
          <button onClick={exitDemo}>Exit</button>
        </div>
      )}
    </InboxCtx.Provider>
    </ToastCtx.Provider>
  );
}

function TopBar({ onMenu, navOpen }: { onMenu: () => void; navOpen: boolean }) {
  const { user, requireMember } = useAuth();
  const { unread } = useInbox();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => { setQ(params.get('q') ?? ''); }, [params]);

  function search(e: FormEvent) {
    e.preventDefault();
    if (q.trim()) { nav(`/search?q=${encodeURIComponent(q.trim())}`); setSearchOpen(false); }
  }

  return (
    <header className="topbar">
      <button className="icon-btn menu-btn" onClick={onMenu} aria-label={navOpen ? 'Close menu' : 'Open menu'}>{navOpen ? <IClose /> : <IMenu />}</button>
      <Link to="/" className="brand" aria-label="Bakeri Community home">
        <span className="brand-stack">
          <img src="/wordmark.png" alt="Bakeri" />
          <span className="brand-line">The sweetest community online.</span>
        </span>
      </Link>
      <form className={`search ${searchOpen ? 'open' : ''}`} onSubmit={search} role="search">
        <ISearch size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Bakeri Community" aria-label="Search" />
      </form>
      <div className="top-actions">
        <button className="icon-btn search-toggle" onClick={() => setSearchOpen((o) => !o)} aria-label="Search"><ISearch /></button>
        {user && <HeaderIcon to="/messages" label="Messages" count={unread.messages}><IChat size={23} /></HeaderIcon>}
        <button className="create-btn" onClick={() => requireMember('Sign up to start a post.', () => nav('/submit'))}>
          <IPlus size={20} /> <span>Create</span>
        </button>
        {user && <HeaderIcon to="/notifications" label="Notifications" count={unread.notifications}><IBell size={23} /></HeaderIcon>}
        {user ? <UserMenu /> : <GuestMenu />}
      </div>
    </header>
  );
}

function HeaderIcon({ to, label, count, children }: { to: string; label: string; count: number; children: ReactNode }) {
  return (
    <NavLink to={to} className="icon-btn inbox-btn" aria-label={count ? `${label}, ${count} unread` : label} title={label}>
      {children}
      {count > 0 && <span className="inbox-count">{count > 99 ? '99+' : count}</span>}
    </NavLink>
  );
}

function useDismiss(): [boolean, (v: boolean | ((o: boolean) => boolean)) => void, RefObject<HTMLDivElement>] {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  return [open, setOpen, ref];
}

/** Signed out: a single profile icon; Sign up / Log in live in its menu. */
function GuestMenu() {
  const { openAuth } = useAuth();
  const [open, setOpen, ref] = useDismiss();
  return (
    <div className="user-menu" ref={ref}>
      <button className="avatar-btn guest-btn" onClick={() => setOpen((o) => !o)} aria-label="Sign up or log in" aria-expanded={open}>
        <IUser size={20} />
      </button>
      {open && (
        <div className="menu guest-menu" onClick={() => setOpen(false)}>
          <p className="guest-menu-note small muted">Join free to post, comment, vote and save recipes.</p>
          <button className="btn btn-block" onClick={() => openAuth('signup')}>Sign up</button>
          <button className="menu-item center-item" onClick={() => openAuth('login')}>Log in</button>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { member, user, signOut } = useAuth();
  const { streak } = useInbox();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  const handle = member?.handle ?? user?.email?.split('@')[0] ?? 'me';
  return (
    <div className="user-menu" ref={ref}>
      <button className="avatar-btn" onClick={() => setOpen((o) => !o)} aria-label="Account menu" aria-expanded={open}>
        <Avatar handle={handle} url={member?.avatar_url} size={34} />
        {streak > 0 && <span className="avatar-streak" aria-label={`${streak}-day streak`}>🔥{streak}</span>}
      </button>
      {open && (
        <div className="menu" onClick={() => setOpen(false)}>
          {member && <Link to={`/u/${member.handle}`} className="menu-item"><IUser size={18} /> View profile <span className="muted small">u/{member.handle}</span></Link>}
          {member && <Link to={`/u/${member.handle}#badges`} className="menu-item"><span className="nav-emoji">🏅</span> Badges{streak > 0 && <span className="muted small">🔥 {streak}-day streak</span>}</Link>}
          <Link to="/messages" className="menu-item"><IChat size={18} /> Messages</Link>
          <Link to="/recipes" className="menu-item"><span className="nav-emoji">📖</span> My recipe book</Link>
          <a href={`${MAIN_SITE}/app/`} className="menu-item"><IStore size={18} /> Your Bakeri shop</a>
          <button className="menu-item" onClick={signOut}>Log out</button>
        </div>
      )}
    </div>
  );
}

function Section({ title, children, defaultOpen = true }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="nav-section">
      <button className="nav-section-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {title} <IChevron size={16} style={{ transform: open ? 'rotate(180deg)' : undefined }} />
      </button>
      {open && children}
    </section>
  );
}

function LeftNav() {
  const groups = useGroups();
  const { joined, user, mod } = useAuth();
  const isMod = mod.is_admin || mod.site_wide || mod.group_ids.length > 0;
  const mine = groups.filter((g) => joined.has(g.id));
  const others = groups.filter((g) => !joined.has(g.id));
  return (
    <nav className="nav">
      <NavLink to="/" end className="nav-item"><IHome /> Home</NavLink>
      <NavLink to="/popular" className="nav-item"><IFlame /> Popular</NavLink>
      <NavLink to="/new" className="nav-item"><ISpark /> New</NavLink>
      <NavLink to="/top" className="nav-item"><ITrophy /> Top</NavLink>
      <NavLink to="/communities" className="nav-item"><ICompass /> Explore</NavLink>
      {user && <NavLink to="/messages" className="nav-item"><IChat /> Messages</NavLink>}
      {isMod && (
        <NavLink to="/mod" className="nav-item"><IShield /> Mod tools{mod.open_reports > 0 && <span className="nav-count">{mod.open_reports}</span>}</NavLink>
      )}
      {user && <NavLink to="/recipes" className="nav-item"><span className="nav-emoji">📖</span> My recipe book</NavLink>}
      <hr />
      {user && mine.length > 0 && (
        <Section title="Your communities">
          {mine.map((g) => <NavLink key={g.id} to={`/c/${g.slug}`} className="nav-item"><GroupIcon slug={g.slug} size={30} /> <span className="nav-label">c/{g.slug}</span></NavLink>)}
        </Section>
      )}
      <Section title={user && mine.length ? 'More communities' : 'Communities'}>
        {others.map((g) => <NavLink key={g.id} to={`/c/${g.slug}`} className="nav-item"><GroupIcon slug={g.slug} size={30} /> <span className="nav-label">c/{g.slug}</span></NavLink>)}
      </Section>
      <hr />
      <Section title="Bakeri for bakers">
        <a href={`${MAIN_SITE}/app/signup`} className="nav-item"><IStore /> Open your shop</a>
        <a href={MAIN_SITE} className="nav-item"><span className="nav-emoji">🧁</span> About Bakeri</a>
      </Section>
      <p className="nav-foot tiny muted">
        <a href={`${MAIN_SITE}/terms-of-service.html`}>Terms</a> · <a href={`${MAIN_SITE}/privacy-policy.html`}>Privacy</a> · © 2026 Bakeri
      </p>
    </nav>
  );
}

/** Right-hand column: Bakeri card + recently viewed posts. */
export function RightRail({ children, hideJoin = false }: { children?: ReactNode; hideJoin?: boolean }) {
  const [recent, setRecent] = useState<RecentPost[]>(readRecent);
  const { user, openAuth } = useAuth();
  return (
    <aside className="rail">
      {children}
      {!user && !hideJoin && (
        <div className="rail-card join-card">
          <h3>New to Bakeri Community?</h3>
          <p>Home bakers swapping pricing, recipes, customer stories and what came out of the oven this week.</p>
          <button className="btn btn-block" onClick={() => openAuth('signup')}>Create a free account</button>
          <p className="small muted center">Already a member? <button className="link-btn" onClick={() => openAuth('login')}>Log in</button></p>
        </div>
      )}
      <a className="rail-card promo" href={`${MAIN_SITE}/`} target="_blank" rel="noreferrer">
        <span className="promo-kicker">From Bakeri</span>
        <strong>Sell from your link in bio.</strong>
        <span>Orders, deposits, pre-sales and a beautiful shop page, in one place.</span>
        <span className="promo-cta">See how it works</span>
      </a>
      {recent.length > 0 && (
        <div className="rail-card list-card">
          <div className="rail-head"><h4>Recent posts</h4><button className="link-btn blue" onClick={() => { clearRecent(); setRecent([]); }}>Clear</button></div>
          {recent.map((r) => (
            <Link key={r.id} to={r.at} className="recent">
              <span className="recent-group"><GroupIcon slug={r.group} size={20} /> c/{r.group}</span>
              <span className="recent-title">{r.title}</span>
              <span className="muted tiny">{compact(r.score)} votes · {compact(r.comments)} comments</span>
            </Link>
          ))}
        </div>
      )}
    </aside>
  );
}
