import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchGroupStats, type Group, type GroupStats } from '../lib/api';
import { useAuth } from '../lib/auth';
import { compact } from '../lib/format';
import { IBook, ICake, IChevron, IGlobe } from './icons';

/** House rules, shown on every community until communities get their own. */
export const COMMUNITY_RULES: { title: string; detail: string }[] = [
  { title: 'Be kind and constructive', detail: 'Critique the bake, not the baker. Everyone started somewhere.' },
  { title: 'No spam or repeated self-promotion', detail: 'Your shop link lives on your profile. Promo posts belong in threads that ask for them.' },
  { title: 'Credit recipes', detail: 'If a recipe isn’t yours, say where it came from.' },
  { title: 'Food safety first', detail: 'Don’t give advice that could make someone sick. For cottage food rules, link your source.' },
  { title: 'Keep it on topic', detail: 'Post in the community that fits, so the right bakers see it.' },
];

/** Right-column card for a community (Reddit-style "about" panel). */
export function CommunityAbout({ group, showJoin = true }: { group: Group; showJoin?: boolean }) {
  const { joined, toggleJoin } = useAuth();
  const [stats, setStats] = useState<GroupStats | null>(null);
  const [more, setMore] = useState(false);
  const [openRule, setOpenRule] = useState<number | null>(null);
  const isJoined = joined.has(group.id);
  const long = (group.description ?? '').length > 120;

  useEffect(() => { setStats(null); fetchGroupStats(group.slug).then(setStats).catch(() => {}); }, [group.slug]);

  return (
    <div className="rail-card community-about">
      <div className="ca-top">
        <Link to={`/c/${group.slug}`} className="ca-slug">c/{group.slug}</Link>
        {showJoin && (
          <button className={`btn btn-sm ${isJoined ? 'btn-outline' : ''}`} onClick={() => toggleJoin(group.id)}>{isJoined ? 'Joined' : 'Join'}</button>
        )}
      </div>
      <div>
        <strong className="ca-name">{group.name}</strong>
        {group.description && <p className={`ca-desc ${long && !more ? 'clamp3' : ''}`}>{group.description}</p>}
        {long && <button className="ca-more" onClick={() => setMore((m) => !m)}>{more ? 'Show less' : 'Show more'}</button>}
      </div>
      <ul className="ca-facts">
        {group.created_at && <li><ICake size={17} /> Created {new Date(group.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</li>}
        <li><IGlobe size={17} /> Public · anyone can read</li>
      </ul>
      <a className="btn btn-ghost btn-block btn-sm ca-guide" href="#rules" onClick={(e) => { e.preventDefault(); setOpenRule(0); document.getElementById('rules')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }}>
        <IBook size={17} /> Community guide
      </a>
      <div className="ca-stats">
        <div><strong>{compact(stats?.members ?? group.member_count ?? 0)}</strong><span>Members</span></div>
        <div><strong>{compact(stats?.posts ?? 0)}</strong><span>Posts</span></div>
        <div><strong>{compact(stats?.active_week ?? 0)}</strong><span>Bakers active this week</span></div>
      </div>
      <div className="ca-section" id="rules">
        <h4>Community rules</h4>
        <ol className="ca-rules">
          {COMMUNITY_RULES.map((r, i) => (
            <li key={r.title} className={openRule === i ? 'open' : ''}>
              <button onClick={() => setOpenRule(openRule === i ? null : i)} aria-expanded={openRule === i}>
                <span className="ca-n">{i + 1}</span><span className="grow">{r.title}</span><IChevron size={16} />
              </button>
              {openRule === i && <p>{r.detail}</p>}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
