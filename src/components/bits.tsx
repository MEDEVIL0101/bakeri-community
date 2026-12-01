import { useState } from 'react';
import { Link } from 'react-router-dom';
import { avatarTint, compact, groupIcon, linkify } from '../lib/format';
import { IDown, IUp } from './icons';

export function GroupIcon({ slug, size = 24 }: { slug: string; size?: number }) {
  const { emoji, tint } = groupIcon(slug);
  return <span className="group-icon" style={{ width: size, height: size, background: tint, fontSize: size * 0.56 }} aria-hidden>{emoji}</span>;
}

export function Avatar({ handle, url, size = 24 }: { handle: string; url?: string | null; size?: number }) {
  if (url) return <img className="avatar" src={url} alt="" style={{ width: size, height: size }} />;
  return (
    <span className="avatar" style={{ width: size, height: size, background: avatarTint(handle), fontSize: size * 0.46 }} aria-hidden>
      {handle.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function VoteBar({ score, mine, onVote, size = 'md' }: {
  score: number; mine: number; onVote: (v: -1 | 0 | 1) => void; size?: 'sm' | 'md';
}) {
  return (
    <div className={`vote ${mine === 1 ? 'up' : mine === -1 ? 'down' : ''} ${size}`}>
      <button aria-label="Upvote" aria-pressed={mine === 1} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onVote(mine === 1 ? 0 : 1); }}><IUp size={size === 'sm' ? 16 : 18} /></button>
      <span>{compact(score)}</span>
      <button aria-label="Downvote" aria-pressed={mine === -1} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onVote(mine === -1 ? 0 : -1); }}><IDown size={size === 'sm' ? 16 : 18} /></button>
    </div>
  );
}

export function RichText({ text, clamp }: { text: string; clamp?: boolean }) {
  return (
    <div className={`rich ${clamp ? 'clamp' : ''}`}>
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i}>
          {linkify(para).map((part, j) =>
            part.href
              ? <a key={j} href={part.href} target="_blank" rel="noreferrer nofollow ugc" onClick={(e) => e.stopPropagation()}>{part.text}</a>
              : <span key={j}>{part.text}</span>)}
        </p>
      ))}
    </div>
  );
}

export function Photos({ urls }: { urls: string[] }) {
  const [i, setI] = useState(0);
  if (!urls.length) return null;
  return (
    <div className="photos">
      <div className="photos-blur" style={{ backgroundImage: `url("${urls[i]}")` }} />
      <img src={urls[i]} alt="" loading="lazy" />
      {urls.length > 1 && (
        <>
          <button className="photo-nav prev" disabled={i === 0} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setI(i - 1); }} aria-label="Previous photo">‹</button>
          <button className="photo-nav next" disabled={i === urls.length - 1} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setI(i + 1); }} aria-label="Next photo">›</button>
          <div className="photo-dots">{urls.map((_, k) => <span key={k} className={k === i ? 'on' : ''} />)}</div>
        </>
      )}
    </div>
  );
}

export function Empty({ emoji, title, children }: { emoji: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-emoji">{emoji}</div>
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function Spinner() { return <div className="spinner" role="status" aria-label="Loading" />; }

/** Bakeri shops post under their shop name; forum-only accounts show u/handle. */
export function UserLink({ handle, name, className, isMod, sample }: { handle: string; name?: string | null; className?: string; isMod?: boolean; sample?: boolean }) {
  return (
    <>
      {sample
        ? <span className={className ?? 'user-link'}>{name || `u/${handle}`}</span>
        : <Link className={className ?? 'user-link'} to={`/u/${handle}`} onClick={(e) => e.stopPropagation()}>{name || `u/${handle}`}</Link>}
      {isMod && <ModTag />}
      {sample && <SampleTag />}
    </>
  );
}

export function ModTag() {
  return (
    <span className="mod-tag" title="Bakeri Community moderator">
      <svg width="11" height="11" viewBox="0 0 24 24" aria-hidden><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Z" fill="currentColor" /></svg>
      MOD
    </span>
  );
}

/** Team-only preview content. Real members never see it. */
export function SampleTag() {
  return <span className="sample-tag" title="Sample content for testing, removed before launch">SAMPLE</span>;
}
