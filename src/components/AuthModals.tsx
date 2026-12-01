import { useEffect, useState, type FormEvent } from 'react';
import { friendlyAuthError, passwordRules, useAuth } from '../lib/auth';
import { createMember, fetchShop, handleAvailable, HANDLE_RE } from '../lib/api';
import { siteURL, supabase } from '../lib/supabase';
import { IClose } from './icons';

export function Modal({ onClose, children, label }: { onClose?: () => void; children: React.ReactNode; label: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="modal-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={label}>
        {onClose && <button className="icon-btn modal-close" onClick={onClose} aria-label="Close"><IClose /></button>}
        {children}
      </div>
    </div>
  );
}

const cleanHandle = (s: string) => s.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);

function useHandleCheck(handle: string) {
  const [state, setState] = useState<'idle' | 'checking' | 'ok' | 'taken' | 'invalid'>('idle');
  useEffect(() => {
    if (!handle) { setState('idle'); return; }
    if (!HANDLE_RE.test(handle)) { setState('invalid'); return; }
    setState('checking');
    const t = setTimeout(() => handleAvailable(handle).then((ok) => setState(ok ? 'ok' : 'taken')).catch(() => setState('idle')), 350);
    return () => clearTimeout(t);
  }, [handle]);
  return state;
}

function HandleHint({ state }: { state: ReturnType<typeof useHandleCheck> }) {
  const text = { idle: '3–20 letters, numbers or underscores.', checking: 'Checking…', ok: 'Available', taken: 'That username is taken.', invalid: '3–20 letters, numbers or underscores.' }[state];
  return <p className={`hint ${state === 'ok' ? 'good' : state === 'taken' ? 'bad' : ''}`}>{text}</p>;
}

export function AuthModal() {
  const { authMode, authReason, openAuth, closeAuth } = useAuth();
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const handleState = useHandleCheck(authMode === 'signup' ? handle : '');

  useEffect(() => { setError(null); setSent(null); }, [authMode]);
  if (!authMode) return null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (authMode === 'signup') {
      if (handleState !== 'ok') { setError('Please choose an available username.'); return; }
      if (!passwordRules(password).every((r) => r.met)) { setError('Please choose a stronger password.'); return; }
      setBusy(true);
      const first = name.trim().split(/\s+/)[0] ?? '';
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(), password,
        options: {
          emailRedirectTo: siteURL('auth/callback'),
          // signup_source marks forum-only accounts so vendor sign-up stats and CRM can tell them apart.
          data: { full_name: name.trim(), first_name: first, community_handle: handle, signup_source: 'community' },
        },
      });
      setBusy(false);
      if (error) { setError(friendlyAuthError(error.message)); return; }
      if (!data.session && data.user?.identities?.length === 0) { setError('An account with this email already exists. Log in instead.'); return; }
      if (!data.session) { setSent(email.trim()); return; }
      closeAuth();
    } else if (authMode === 'login') {
      setBusy(true);
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      setBusy(false);
      if (error) { setError(friendlyAuthError(error.message)); return; }
      closeAuth();
    } else {
      setBusy(true);
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: siteURL('auth/reset') });
      setBusy(false);
      if (error) { setError(friendlyAuthError(error.message)); return; }
      setSent(email.trim());
    }
  }

  if (sent) {
    return (
      <Modal onClose={closeAuth} label="Check your email">
        <div className="modal-emoji">📬</div>
        <h2>Check your email</h2>
        <p className="muted">
          {authMode === 'forgot'
            ? <>We sent a reset link to <strong>{sent}</strong>.</>
            : <>We sent a confirmation link to <strong>{sent}</strong>. Open it and you’re in.</>}
        </p>
        <p className="muted small">Can’t find it? Check spam or promotions.</p>
        <button className="btn btn-block" onClick={closeAuth}>Done</button>
      </Modal>
    );
  }

  const title = authMode === 'signup' ? 'Join the conversation' : authMode === 'login' ? 'Log in' : 'Reset your password';
  return (
    <Modal onClose={closeAuth} label={title}>
      <img src="/favicon.png" alt="" className="modal-mark" />
      <h2>{title}</h2>
      <p className="muted">
        {authMode === 'signup'
          ? (authReason ?? 'A free account lets you post, comment, vote and join communities.')
          : authMode === 'login' ? 'Use your Bakeri account. Shop owners can use the same login.'
          : 'Enter your email and we’ll send you a link.'}
      </p>
      <form className="stack" onSubmit={submit} method="post" action="/login" id="bakeri-auth-form">
        {authMode === 'signup' && (
          <>
            <label className="field"><span>Your name</span>
              <input required name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
            </label>
            <label className="field"><span>Username</span>
              <div className="prefix-input"><em>u/</em>
                <input required name="forum_handle" autoComplete="off" data-1p-ignore data-lpignore="true" value={handle} onChange={(e) => setHandle(cleanHandle(e.target.value))} />
              </div>
              <HandleHint state={handleState} />
            </label>
          </>
        )}
        <label className="field"><span>Email</span>
          <input type="email" required name="email" id="email" autoComplete="username email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {authMode !== 'forgot' && (
          <label className="field"><span>Password</span>
            <input type="password" required name="password" id="password" autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {authMode === 'signup' && password && (
          <ul className="pw-rules">{passwordRules(password).map((r) => <li key={r.label} className={r.met ? 'met' : ''}>{r.met ? '✓' : '•'} {r.label}</li>)}</ul>
        )}
        {authMode === 'login' && <button type="button" className="link-btn small" onClick={() => openAuth('forgot')}>Forgot password?</button>}
        {error && <div className="error">{error}</div>}
        <button className="btn btn-block" disabled={busy}>
          {busy ? 'One moment…' : authMode === 'signup' ? 'Create free account' : authMode === 'login' ? 'Log in' : 'Send reset link'}
        </button>
      </form>
      <p className="small center modal-foot">
        {authMode === 'signup'
          ? <>Already have an account? <button className="link-btn" onClick={() => openAuth('login')}>Log in</button></>
          : <>New here? <button className="link-btn" onClick={() => openAuth('signup')}>Create a free account</button></>}
      </p>
      {authMode === 'signup' && (
        <p className="tiny muted center">
          By joining you agree to the <a href="https://bakeriapp.com/terms-of-service.html" target="_blank" rel="noreferrer">Terms</a> and{' '}
          <a href="https://bakeriapp.com/privacy-policy.html" target="_blank" rel="noreferrer">Privacy Policy</a>.
        </p>
      )}
    </Modal>
  );
}

/** Signed in but no forum username yet (e.g. a shop owner's first visit). */
export function HandleModal() {
  const { user, needsHandle, dismissHandle, setMember } = useAuth();
  const [handle, setHandle] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const state = useHandleCheck(handle);

  useEffect(() => {
    if (!needsHandle || !user) return;
    const meta = user.user_metadata ?? {};
    setName((meta.full_name as string) ?? '');
    const wanted = cleanHandle(String(meta.community_handle ?? ''));
    if (wanted) { setHandle(wanted); return; }
    fetchShop(user.id).then((s) => { if (s) setHandle(cleanHandle(s.slug.replace(/-/g, '_'))); }).catch(() => {});
  }, [needsHandle, user]);

  if (!needsHandle || !user) return null;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (state !== 'ok') { setError('Please choose an available username.'); return; }
    setBusy(true); setError(null);
    try { setMember(await createMember(user!.id, handle, name)); }
    catch (err) { setError((err as Error).message.includes('duplicate') ? 'That username was just taken.' : (err as Error).message); }
    setBusy(false);
  }

  return (
    <Modal onClose={dismissHandle} label="Pick a username">
      <div className="modal-emoji">👋</div>
      <h2>Pick your username</h2>
      <p className="muted">This is how you’ll show up in Bakeri Community.</p>
      <form className="stack" onSubmit={save}>
        <label className="field"><span>Username</span>
          <div className="prefix-input"><em>u/</em><input autoFocus value={handle} onChange={(e) => setHandle(cleanHandle(e.target.value))} /></div>
          <HandleHint state={state} />
        </label>
        <label className="field"><span>Display name <em className="muted">(optional)</em></span>
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </label>
        {error && <div className="error">{error}</div>}
        <button className="btn btn-block" disabled={busy}>{busy ? 'Saving…' : 'Continue'}</button>
      </form>
    </Modal>
  );
}
