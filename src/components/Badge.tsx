import { useId } from 'react';
import { badgeDef, TIER_COLORS } from '../lib/badges';

/** Fluted tart-tin outline: 18 scallops round a circle. */
function flutedPath(cx: number, cy: number, r: number, depth: number, n = 18) {
  const pts: string[] = [];
  const steps = n * 8;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const rr = r - depth * (1 - Math.abs(Math.cos((a * n) / 2)));
    pts.push(`${(cx + rr * Math.sin(a)).toFixed(2)},${(cy - rr * Math.cos(a)).toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
}
const OUTER = flutedPath(32, 32, 30, 3.2);

export function BadgeMedal({ id, size = 56, locked = false }: { id: string; size?: number; locked?: boolean }) {
  const def = badgeDef(id);
  const [light, dark, soft] = locked ? ['#eeeae3', '#cfc6b8', '#f6f1e6'] : TIER_COLORS[def.tier];
  const g = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={def.name} className={`medal ${locked ? 'locked' : ''}`}>
      <defs>
        <linearGradient id={`${g}o`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={light} /><stop offset="1" stopColor={dark} /></linearGradient>
        <radialGradient id={`${g}i`} cx=".35" cy=".3" r=".9"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor={soft} /></radialGradient>
      </defs>
      <path d={OUTER} fill={`url(#${g}o)`} />
      <circle cx="32" cy="32" r="21" fill={`url(#${g}i)`} stroke={dark} strokeOpacity=".35" strokeWidth="1" />
      <text x="32" y="33" textAnchor="middle" dominantBaseline="central" fontSize="22" style={locked ? { filter: 'grayscale(1)', opacity: 0.45 } : undefined}>{def.emoji}</text>
      {def.tier >= 4 && !locked && <path d="M46 9l1.6 3.4 3.4 1.6-3.4 1.6L46 19l-1.6-3.4-3.4-1.6 3.4-1.6z" fill="#fff" opacity=".9" />}
    </svg>
  );
}

export function StreakPill({ days }: { days: number }) {
  if (days < 1) return null;
  return <span className="streak-pill" title={`${days}-day streak`}>🔥 {days}</span>;
}
