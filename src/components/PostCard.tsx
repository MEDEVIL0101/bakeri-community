import { Link, useNavigate } from 'react-router-dom';
import type { Post } from '../lib/api';
import { compact, slugify, timeAgo } from '../lib/format';
import { useAuth } from '../lib/auth';
import { Avatar, GroupIcon, Photos, RichText, SampleTag, UserLink, VoteBar } from './bits';
import { IComment, IShare, IStore } from './icons';
import { useGroups } from './useGroups';
import { fmtAmount } from '../lib/recipes';

export const postPath = (p: Pick<Post, 'id' | 'title' | 'group_slug'>) => `/c/${p.group_slug}/${p.id}/${slugify(p.title)}`;

export async function sharePost(p: Post) {
  const url = `${window.location.origin}${postPath(p)}`;
  try {
    if (navigator.share) { await navigator.share({ title: p.title, url }); return 'shared'; }
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch { return null; }
}

export function PostCard({ post, mine, onVote, showGroup = true, onToast }: {
  post: Post; mine: number; onVote: (v: -1 | 0 | 1) => void; showGroup?: boolean; onToast?: (m: string) => void;
}) {
  const nav = useNavigate();
  const { joined, toggleJoin } = useAuth();
  const groups = useGroups();
  const group = groups.find((g) => g.slug === post.group_slug);
  const isJoined = group ? joined.has(group.id) : false;

  return (
    <article className="post-card" onClick={() => nav(postPath(post))}>
      <header className="post-meta">
        {showGroup ? (
          <>
            <Link to={`/c/${post.group_slug}`} className="meta-group" onClick={(e) => e.stopPropagation()}>
              <GroupIcon slug={post.group_slug} /> c/{post.group_slug}
            </Link>
            <span className="dot">•</span><span className="muted">{timeAgo(post.created_at)}</span>
            {post.is_sample && <SampleTag />}
          </>
        ) : (
          <>
            <Avatar handle={post.author_handle} url={post.author_avatar} />
            <UserLink handle={post.author_handle} name={post.author_name} isMod={post.author_is_mod} sample={post.is_sample} />
            <span className="dot">•</span><span className="muted">{timeAgo(post.created_at)}</span>
          </>
        )}
        {post.is_pinned && !showGroup && <span className="pill pin">Pinned</span>}
        <span className="grow" />
        {showGroup && group && !isJoined && (
          <button className="btn btn-sm" onClick={(e) => { e.stopPropagation(); toggleJoin(group.id); }}>Join</button>
        )}
      </header>
      <Link to={postPath(post)} className="post-title" onClick={(e) => e.stopPropagation()}><h2>{post.title}</h2></Link>
      {post.recipe && (
        <div className="recipe-chip">
          <span className="pill recipe-pill">Recipe</span>
          <span className="muted small">
            {post.recipe.ingredients.length} ingredients
            {post.recipe.yield_quantity ? ` · makes ${fmtAmount(post.recipe.yield_quantity)} ${post.recipe.yield_unit}` : ''}
            {post.save_count ? ` · saved ${compact(post.save_count)}×` : ''}
          </span>
        </div>
      )}
      {post.photo_urls?.length ? <Photos urls={post.photo_urls} /> : post.body ? <RichText text={post.body} clamp /> : null}
      <footer className="post-actions">
        <VoteBar score={post.score} mine={mine} onVote={onVote} />
        <Link to={postPath(post)} className="action-pill" onClick={(e) => e.stopPropagation()}><IComment size={18} /> {compact(post.comment_count)}</Link>
        <button className="action-pill" onClick={async (e) => { e.stopPropagation(); const r = await sharePost(post); if (r === 'copied') onToast?.('Link copied'); }}><IShare size={18} /> Share</button>
        {post.shop_slug && showGroup && (
          <a className="action-pill shop" href={`https://bakeriapp.com/${post.shop_slug}/`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
            <IStore size={17} /> {post.shop_name}
          </a>
        )}
      </footer>
    </article>
  );
}
