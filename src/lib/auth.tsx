import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { setSsoOptOut, trySso } from './sso';
import { fetchModStatus, NO_MOD, type ModStatus } from './mod';
import { createMember, fetchJoined, fetchMember, handleAvailable, HANDLE_RE, setJoined, type Member } from './api';

export type AuthMode = 'signup' | 'login' | 'forgot';

type Ctx = {
  ready: boolean;
  session: Session | null;
  user: User | null;
  member: Member | null;
  /** False while the signed-in user's forum profile is still loading. */
  memberReady: boolean;
  setMember: (m: Member | null) => void;
  joined: Set<string>;
  toggleJoin: (groupId: string) => Promise<void>;
  /** Auth modal state. */
  authMode: AuthMode | null;
  authReason: string | null;
  openAuth: (mode?: AuthMode, reason?: string) => void;
  closeAuth: () => void;
  /** True when the forum username step is showing (signed in, no member row yet). */
  needsHandle: boolean;
  dismissHandle: () => void;
  /** Run `fn` only for a signed-in member; otherwise prompt sign-up / username. */
  requireMember: (reason: string, fn: (user: User, member: Member) => void) => void;
  signOut: () => Promise<void>;
  mod: ModStatus;
  /** True for site admins/mods, or mods of this community. */
  isModOf: (groupId: string | null | undefined) => boolean;
  refreshMod: () => void;
};

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [memberLoaded, setMemberLoaded] = useState(false);
  const [joined, setJoinedState] = useState<Set<string>>(new Set());
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [authReason, setAuthReason] = useState<string | null>(null);
  const [handleDismissed, setHandleDismissed] = useState(false);
  const [mod, setMod] = useState<ModStatus>(NO_MOD);

  useEffect(() => {
    // Signed in on bakeriapp.com? Then sign in here too before we call auth "ready".
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      if (!data.session) await trySso().catch(() => false);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      setSession(s);
      if (e === 'SIGNED_IN') setSsoOptOut(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const user = session?.user ?? null;
  const uid = user?.id ?? null;

  // Load (or create from sign-up metadata) the forum profile.
  useEffect(() => {
    let cancelled = false;
    setMemberLoaded(false);
    if (!uid || !user) { setMember(null); setJoinedState(new Set()); setMemberLoaded(true); return; }
    (async () => {
      let m = await fetchMember(uid).catch(() => null);
      const wanted = String(user.user_metadata?.community_handle ?? '').toLowerCase();
      if (!m && HANDLE_RE.test(wanted) && (await handleAvailable(wanted).catch(() => false))) {
        m = await createMember(uid, wanted, (user.user_metadata?.full_name as string) ?? null).catch(() => null);
      }
      // Bakeri shop accounts skip the username step: they post under their shop name.
      if (!m) m = await memberFromShop(uid).catch(() => null);
      const j = await fetchJoined(uid).catch(() => []);
      if (!cancelled) { setMember(m); setJoinedState(new Set(j)); setMemberLoaded(true); }
    })();
    return () => { cancelled = true; };
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshMod = useCallback(() => {
    if (!uid) { setMod(NO_MOD); return; }
    fetchModStatus().then(setMod).catch(() => setMod(NO_MOD));
  }, [uid]);
  useEffect(() => { refreshMod(); }, [refreshMod, member?.user_id]);
  const isModOf = useCallback((gid: string | null | undefined) =>
    mod.site_wide || mod.is_admin || (!!gid && mod.group_ids.includes(gid)), [mod]);

  const openAuth = useCallback((mode: AuthMode = 'signup', reason?: string) => {
    setAuthMode(mode); setAuthReason(reason ?? null);
  }, []);

  const requireMember = useCallback((reason: string, fn: (user: User, member: Member) => void) => {
    if (!user) { openAuth('signup', reason); return; }
    if (!member) { setHandleDismissed(false); return; }
    fn(user, member);
  }, [user, member, openAuth]);

  const toggleJoin = useCallback(async (groupId: string) => {
    if (!uid) { openAuth('signup', 'Sign up to join communities and follow what they post.'); return; }
    const join = !joined.has(groupId);
    setJoinedState((s) => { const n = new Set(s); join ? n.add(groupId) : n.delete(groupId); return n; });
    try { await setJoined(uid, groupId, join); } catch {
      setJoinedState((s) => { const n = new Set(s); join ? n.delete(groupId) : n.add(groupId); return n; });
    }
  }, [uid, joined, openAuth]);

  const value = useMemo<Ctx>(() => ({
    ready, session, user, member, memberReady: memberLoaded, setMember, joined, toggleJoin,
    authMode, authReason, openAuth, closeAuth: () => setAuthMode(null),
    needsHandle: !!user && memberLoaded && !member && !handleDismissed,
    dismissHandle: () => setHandleDismissed(true),
    requireMember,
    signOut: async () => { setSsoOptOut(true); await supabase.auth.signOut({ scope: 'local' }); },
    mod, isModOf, refreshMod,
  }), [mod, isModOf, refreshMod, ready, session, user, member, joined, toggleJoin, authMode, authReason, openAuth, memberLoaded, handleDismissed, requireMember]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): Ctx {
  const c = useContext(AuthCtx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}

/** Creates the forum profile for an existing Bakeri account from its shop (name + handle from the shop link). */
async function memberFromShop(uid: string): Promise<Member | null> {
  const { data: p } = await supabase.from('profiles').select('business_name, user_name, profile_slug').eq('id', uid).maybeSingle();
  if (!p) return null;
  const name = (p.business_name || p.user_name || '').trim();
  let base = String(p.profile_slug || name).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20);
  if (base.length < 3) base = (base + '_bakes').slice(0, 20);
  for (let i = 0; i < 6; i++) {
    const suffix = i === 0 ? '' : String(i + 1);
    const h = base.slice(0, 20 - suffix.length) + suffix;
    if (HANDLE_RE.test(h) && (await handleAvailable(h))) return createMember(uid, h, name || null);
  }
  return null;
}

export function passwordRules(pw: string) {
  return [
    { label: 'At least 12 characters', met: pw.length >= 12 },
    { label: 'An uppercase letter', met: /[A-Z]/.test(pw) },
    { label: 'A lowercase letter', met: /[a-z]/.test(pw) },
    { label: 'A number', met: /[0-9]/.test(pw) },
  ];
}

export function friendlyAuthError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes('invalid login')) return 'That email and password don’t match.';
  if (m.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox for the link.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many attempts. Please wait a minute and try again.';
  if (m.includes('already')) return 'An account with this email already exists. Log in instead.';
  return msg;
}
