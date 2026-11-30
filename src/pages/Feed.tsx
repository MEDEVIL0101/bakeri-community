import { useCallback, useEffect, useState } from 'react';
import { fetchFeed, type Post, type Sort } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useVotes } from '../lib/useVotes';
import { PostCard } from '../components/PostCard';
import { RightRail, useToast } from '../components/Shell';
import { Empty, Spinner } from '../components/bits';
import { useGroups } from '../components/useGroups';

const PAGE = 25;

/** Loads a feed page-by-page. `key` changes reset it. */
export function useFeed(opts: { sort: Sort; group?: string | null; author?: string | null; search?: string | null; followingSlugs?: string[] | null }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(opts);

  const load = useCallback(async (offset: number) => {
    setLoading(true); setError(null);
    try {
      const following = opts.followingSlugs;
      const rows = await fetchFeed({ sort: opts.sort, group: opts.group, author: opts.author, search: opts.search, limit: following ? 50 : PAGE, offset, groups: following ?? undefined });
      setPosts((p) => (offset ? [...p, ...rows.filter((r) => !p.some((x) => x.id === r.id))] : rows));
      setDone(following ? true : rows.length < PAGE);
    } catch (e) { setError((e as Error).message); }
    setLoading(false);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setPosts([]); setDone(false); load(0); }, [load]);
  return { posts, setPosts, loading, done, error, more: () => load(posts.length) };
}

export function FeedList({ feed, showGroup = true, empty }: { feed: ReturnType<typeof useFeed>; showGroup?: boolean; empty: React.ReactNode }) {
  const { mine, vote } = useVotes('thread', feed.posts, feed.setPosts);
  const toast = useToast();
  return (
    <div className="feed">
      {feed.posts.map((p) => <PostCard key={p.id} post={p} mine={mine[p.id] ?? 0} onVote={(v) => vote(p.id, v)} showGroup={showGroup} onToast={toast} />)}
      {feed.loading && <Spinner />}
      {feed.error && <div className="error">Couldn’t load posts. {feed.error}</div>}
      {!feed.loading && !feed.error && feed.posts.length === 0 && empty}
      {!feed.loading && !feed.done && feed.posts.length > 0 && <button className="btn btn-ghost btn-block more" onClick={feed.more}>Show more</button>}
    </div>
  );
}

const TABS: { sort: Sort | 'following'; label: string }[] = [
  { sort: 'hot', label: 'Hot' }, { sort: 'new', label: 'New' }, { sort: 'top', label: 'Top' }, { sort: 'following', label: 'Following' },
];

export function HomePage({ initial = 'hot' }: { initial?: Sort }) {
  const { user, joined, openAuth } = useAuth();
  const groups = useGroups();
  const [tab, setTab] = useState<Sort | 'following'>(initial);
  useEffect(() => setTab(initial), [initial]);
  const followingSlugs = tab === 'following' ? groups.filter((g) => joined.has(g.id)).map((g) => g.slug) : null;
  const feed = useFeed({ sort: tab === 'following' ? 'new' : tab, followingSlugs });

  return (
    <div className="page-cols">
      <div className="main-col">
        {!user && (
          <div className="welcome">
            <div>
              <h1>Where home bakers talk shop.</h1>
              <p>Pricing help, cottage food rules, tricky customers and this week’s bakes. Read freely. Join to post and comment.</p>
            </div>
            <button className="btn" onClick={() => openAuth('signup')}>Join free</button>
          </div>
        )}
        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.sort} role="tab" aria-selected={tab === t.sort} className={tab === t.sort ? 'on' : ''}
              onClick={() => (t.sort === 'following' && !user ? openAuth('signup', 'Sign up to follow communities and see their posts here.') : setTab(t.sort))}>
              {t.label}
            </button>
          ))}
        </div>
        <FeedList feed={feed} empty={
          tab === 'following'
            ? <Empty emoji="🧺" title="Nothing here yet">Join a few communities and their posts will show up here.</Empty>
            : <Empty emoji="🥣" title="No posts yet">Be the first to start a conversation.</Empty>
        } />
      </div>
      <RightRail hideJoin={!user} />
    </div>
  );
}

export function SearchPage({ q }: { q: string }) {
  const feed = useFeed({ sort: 'top', search: q });
  return (
    <div className="page-cols">
      <div className="main-col">
        <h1 className="page-title">Results for “{q}”</h1>
        <FeedList feed={feed} empty={<Empty emoji="🔍" title="No matching posts">Try different words, or start a post about it.</Empty>} />
      </div>
      <RightRail />
    </div>
  );
}
