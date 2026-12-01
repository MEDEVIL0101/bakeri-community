export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = s / 60; if (m < 60) return `${Math.floor(m)} min. ago`;
  const h = m / 60; if (h < 24) return `${Math.floor(h)} hr. ago`;
  const d = h / 24; if (d < 30) return `${Math.floor(d)}d ago`;
  const mo = d / 30; if (mo < 12) return `${Math.floor(mo)}mo ago`;
  return `${Math.floor(mo / 12)}y ago`;
}

export const compact = (n: number) =>
  Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '')}k` : String(n);

export const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'post';

// Emoji + tint per community, keyed by slug (falls back by keyword).
const ICONS: [RegExp, string][] = [
  [/cake/, '🎂'], [/sourdough/, '🍞'], [/bread/, '🥖'], [/pastry|viennois/, '🥐'], [/cookie|biscuit/, '🍪'],
  [/donut|fried/, '🍩'], [/chocolate|confection/, '🍫'], [/gluten/, '🌾'], [/business/, '📈'], [/pricing|orders/, '💸'],
  [/show-your/, '📸'], [/^help/, '🙋'], [/equipment|tools/, '🥄'], [/recipe/, '📖'], [/cottage|licens/, '📋'],
];
const TINTS = ['#fde3ea', '#e0f6f4', '#f1e4f3', '#e6eefc', '#fbf1d8'];

const customEmoji = new Map<string, string>();
/** Communities can set their own emoji (mod tools); that wins over the slug guess. */
export function setGroupEmojis(groups: { slug: string; emoji?: string | null }[]) {
  for (const g of groups) { if (g.emoji) customEmoji.set(g.slug, g.emoji); else customEmoji.delete(g.slug); }
}
export function groupIcon(slug: string): { emoji: string; tint: string } {
  const emoji = customEmoji.get(slug) ?? ICONS.find(([re]) => re.test(slug))?.[1] ?? '🧁';
  let h = 0; for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { emoji, tint: TINTS[h % TINTS.length] };
}

export function avatarTint(seed: string): string {
  const colors = ['#ff6b8b', '#bc7bbd', '#4fc7bf', '#5f92e6', '#c9a24a', '#3f9f6b'];
  let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return colors[h % colors.length];
}

const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g;
/** Splits text into plain strings and URLs, so links can be rendered without dangerouslySetInnerHTML. */
export function linkify(text: string): { text: string; href?: string }[] {
  const out: { text: string; href?: string }[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[0], href: m[0] });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

const RECENT_KEY = 'bc.recent';
export type RecentPost = { id: string; title: string; group: string; score: number; comments: number; at: string };
export function readRecent(): RecentPost[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; }
}
export function pushRecent(p: RecentPost) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([p, ...readRecent().filter((r) => r.id !== p.id)].slice(0, 5))); } catch { /* private mode */ }
}
export function clearRecent() { try { localStorage.removeItem(RECENT_KEY); } catch { /* ignore */ } }
