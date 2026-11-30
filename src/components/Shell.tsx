import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { MAIN_SITE } from '../lib/supabase';
import { clearRecent, compact, readRecent, type RecentPost } from '../lib/format';
import { AuthModal, HandleModal } from './AuthModals';
import { Avatar, GroupIcon } from './bits';
import { IChevron, IClose, ICompass, IFlame, IHome, IMenu, IPlus, ISearch, ISpark, IStore, ITrophy, IUser } from './icons';
import { useGroups } from './useGroups';

const ToastCtx = createContext<(m: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function Shell() {
  const [navOpen, setNavOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const loc = useLocation();
  useEffect(() => { setNavOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2200); return () => clearTimeout(t); }, [toast]);

  return (
    <ToastCtx.Provider value={setToast}>
      <TopBar onMenu={() => setNavOpen((o) => !o)} navOpen={navOpen} />
      <div className="frame">
        <aside className={`leftnav ${navOpen ? 'open' : ''}`}><LeftNav /></aside>
        {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} />}
        <main className="content"><Outlet /></main>
      </div>
      <AuthModal />
      <HandleModal />
      {toast && <div className="toast" role="status">{toast}</div>}
    </ToastCtx.Provider>
  );
}

function TopBar({ onMenu, navOpen }: { onMenu: () => void; navOpen: boolean }) {
  const { user, member, openAuth, requireMember } = useAuth();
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
        <button className="create-btn" onClick={() => requireMember('Sign up to start a post.', () => nav('/submit'))}>
          <IPlus size={20} /> <span>Create</span>
        </button>
        {user ? <UserMenu /> : (
          <>
            <button className="btn btn-ghost login-btn" onClick={() => openAuth('login')}>Log in</button>
            <button className="btn" onClick={() => openAuth('signup')}>Sign up</button>
          </>
        )}
      </div>
    </header>
  );
}

function UserMenu() {
  const { member, user, signOut } = useAuth();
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
      </button>
      {open && (
        <div className="menu" onClick={() => setOpen(false)}>
          {member && <Link to={`/u/${member.handle}`} className="menu-item"><IUser size={18} /> View profile <span className="muted small">u/{member.handle}</span></Link>}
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
  const { joined, user } = useAuth();
  const mine = groups.filter((g) => joined.has(g.id));
  const others = groups.filter((g) => !joined.has(g.id));
  return (
    <nav className="nav">
      <NavLink to="/" end className="nav-item"><IHome /> Home</NavLink>
      <NavLink to="/popular" className="nav-item"><IFlame /> Popular</NavLink>
      <NavLink to="/new" className="nav-item"><ISpark /> New</NavLink>
      <NavLink to="/top" className="nav-item"><ITrophy /> Top</NavLink>
      <NavLink to="/communities" className="nav-item"><ICompass /> Explore</NavLink>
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
export function RightRail({ children }: { children?: ReactNode }) {
  const [recent, setRecent] = useState<RecentPost[]>(readRecent);
  const { user, openAuth } = useAuth();
  return (
    <aside className="rail">
      {children}
      {!user && (
        <div className="rail-card join-card">
          <h3>New to Bakeri Community?</h3>
          <p>Home bakers swapping pricing, recipes, customer stories and what came out of the oven this week.</p>
          <button className="btn btn-block" onClick={() => openAuth('signup')}>Create a free account</button>
          <button className="btn btn-ghost btn-block" onClick={() => openAuth('login')}>Log in</button>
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
