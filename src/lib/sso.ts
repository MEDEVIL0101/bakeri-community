import { supabase } from './supabase';
import { DEMO } from '../demo/flag';

/**
 * Sign in automatically when the visitor is already signed in on bakeriapp.com.
 * Loads bakeriapp.com/community-sso.html in a hidden iframe; it returns a single-use
 * token (or "none"), which we redeem for this site's own session.
 */
const MAIN_ORIGIN = 'https://bakeriapp.com';
const SSO_PAGE = `${MAIN_ORIGIN}/community-sso.html`;
const OPT_OUT_KEY = 'bakeri-community-sso-off';

/** After an explicit "Log out" here, don't sign straight back in from Bakeri. */
export function setSsoOptOut(off: boolean) {
  try { off ? localStorage.setItem(OPT_OUT_KEY, '1') : localStorage.removeItem(OPT_OUT_KEY); } catch { /* private mode */ }
}
function optedOut() {
  try { return localStorage.getItem(OPT_OUT_KEY) === '1'; } catch { return false; }
}

export function trySso(timeoutMs = 5000): Promise<boolean> {
  if (DEMO || window.location.origin !== 'https://community.bakeriapp.com' || optedOut()) return Promise.resolve(false);
  return new Promise((resolve) => {
    const nonce = crypto.randomUUID();
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.title = 'Bakeri sign-in';
    let finished = false;
    const done = (ok: boolean) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      iframe.remove();
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), timeoutMs);
    function onMessage(e: MessageEvent) {
      if (e.origin !== MAIN_ORIGIN || e.source !== iframe.contentWindow) return;
      const d = e.data as { type?: string; nonce?: string; token_hash?: string };
      if (d?.type === 'bakeri-sso-ready') {
        iframe.contentWindow?.postMessage({ type: 'bakeri-sso-request', nonce }, MAIN_ORIGIN);
      } else if (d?.type === 'bakeri-sso' && d.nonce === nonce) {
        if (!d.token_hash) return done(false);
        supabase.auth.verifyOtp({ token_hash: d.token_hash, type: 'magiclink' })
          .then(({ error }) => done(!error)).catch(() => done(false));
      }
    }
    window.addEventListener('message', onMessage);
    iframe.src = SSO_PAGE;
    document.body.appendChild(iframe);
  });
}
