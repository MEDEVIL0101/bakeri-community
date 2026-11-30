import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Sort } from '../lib/api';
import { useAuth } from '../lib/auth';
import { compact } from '../lib/format';
import { Empty, GroupIcon, Spinner } from '../components/bits';
import { RightRail } from '../components/Shell';
import { IPlus } from '../components/icons';
import { useGroups } from '../components/useGroups';
import { FeedList, useFeed } from './Feed';

export function CommunityPage() {
  const { slug = '' } = useParams();
  const groups = useGroups();
  const group = groups.find((g) => g.slug === slug);
  const { joined, toggleJoin, requireMember } = useAuth();
  const nav = useNavigate();
  const [sort, setSort] = useState<Sort>('hot');
  const feed = useFeed({ sort, group: slug });

  if (!groups.length) return <Spinner />;
  if (!group) return <Empty emoji="🤷" title="Community not found"><Link to="/communities">See all communities</Link></Empty>;
  const isJoined = joined.has(group.id);
  const create = () => requireMember(`Sign up to post in c/${group.slug}.`, () => nav(`/submit?c=${group.slug}`));

  return (
    <>
      <div className="community-head">
        <div className="community-banner" />
        <div className="community-id">
          <GroupIcon slug={group.slug} size={84} />
          <h1>c/{group.slug}</h1>
          <span className="grow" />
          <button className="btn btn-outline" onClick={create}><IPlus size={18} /> Create post</button>
          <button className={`btn ${isJoined ? 'btn-outline' : ''}`} onClick={() => toggleJoin(group.id)}>{isJoined ? 'Joined' : 'Join'}</button>
        </div>
      </div>
      <div className="page-cols">
        <div className="main-col">
          <div className="tabs" role="tablist">
            {(['hot', 'new', 'top'] as Sort[]).map((s) => (
              <button key={s} role="tab" aria-selected={sort === s} className={sort === s ? 'on' : ''} onClick={() => setSort(s)}>
                {s[0].toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
          <FeedList feed={feed} showGroup={false} empty={
            <Empty emoji="🥣" title={`No posts in c/${group.slug} yet`}>
              <p>Start the first conversation.</p>
              <button className="btn" onClick={create}>Create post</button>
            </Empty>
          } />
        </div>
        <RightRail>
          <div className="rail-card about-card">
            <h3>{group.name}</h3>
            <p>{group.description}</p>
            <div className="stat"><strong>{compact(group.member_count)}</strong><span className="muted small">{group.member_count === 1 ? 'member' : 'members'}</span></div>
            <button className="btn btn-block" onClick={create}>Create post</button>
          </div>
        </RightRail>
      </div>
    </>
  );
}

export function ExplorePage() {
  const groups = useGroups();
  const { joined, toggleJoin } = useAuth();
  return (
    <div className="page-cols">
      <div className="main-col wide">
        <h1 className="page-title">Explore communities</h1>
        {!groups.length && <Spinner />}
        <div className="group-grid">
          {groups.map((g) => (
            <div key={g.id} className="group-card">
              <Link to={`/c/${g.slug}`} className="group-card-link">
                <GroupIcon slug={g.slug} size={44} />
                <div>
                  <strong>c/{g.slug}</strong>
                  <span className="muted tiny">{compact(g.member_count)} {g.member_count === 1 ? 'member' : 'members'}</span>
                </div>
              </Link>
              <p className="small">{g.description}</p>
              <button className={`btn btn-sm ${joined.has(g.id) ? 'btn-outline' : ''}`} onClick={() => toggleJoin(g.id)}>{joined.has(g.id) ? 'Joined' : 'Join'}</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
