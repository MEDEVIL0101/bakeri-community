/** Demo mode: ?demo=1 turns it on (remembered in this browser), ?demo=0 turns it off. */
const KEY = 'bakeri-community-demo';
function read(): boolean {
  try {
    const q = new URLSearchParams(window.location.search).get('demo');
    if (q === '1') localStorage.setItem(KEY, '1');
    if (q === '0') localStorage.removeItem(KEY);
    if (q !== null) {
      const u = new URL(window.location.href); u.searchParams.delete('demo');
      window.history.replaceState(null, '', u.pathname + u.search + u.hash);
    }
    return localStorage.getItem(KEY) === '1';
  } catch { return false; }
}
export const DEMO = read();
export function exitDemo() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  window.location.href = '/';
}
