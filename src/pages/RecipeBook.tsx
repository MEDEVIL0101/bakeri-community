import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { fetchBook, fetchBookRecipe, fmtAmount, recipeImage, removeFromBook, type BookRecipe } from '../lib/recipes';
import { MAIN_SITE } from '../lib/supabase';
import { Empty, Spinner } from '../components/bits';
import { RecipeView } from '../components/Recipe';
import { RightRail, useToast } from '../components/Shell';
import { IBack } from '../components/icons';

function BookNote() {
  return (
    <div className="rail-card about-card">
      <h3>Your recipe book</h3>
      <p>Recipes you save here are yours to keep, even if the original post is edited or deleted.</p>
      <p>Open a Bakeri shop and the same recipes are already in your dashboard and the iPhone app, with costing and scaling.</p>
      <a className="btn btn-outline btn-block" href={`${MAIN_SITE}/app/signup`}>Open a Bakeri shop</a>
    </div>
  );
}

export function RecipeBookPage() {
  const { user, ready } = useAuth();
  const [list, setList] = useState<BookRecipe[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (user) fetchBook(user.id).then(setList).catch((e) => setError(e.message)); }, [user]);
  if (!ready) return <Spinner />;
  if (!user) return <Navigate to="/" replace />;
  return (
    <div className="page-cols">
      <div className="main-col">
        <h1 className="page-title">My recipe book</h1>
        {error && <div className="error">{error}</div>}
        {!list && !error && <Spinner />}
        {list?.length === 0 && (
          <Empty emoji="📖" title="No recipes yet">
            <p>Tap “Save to my recipe book” on any recipe post and it lands here.</p>
            <Link className="btn" to="/c/recipe-sharing">Browse recipes</Link>
          </Empty>
        )}
        <div className="book-list">
          {list?.map((r) => (
            <Link key={r.id} to={`/recipes/${r.id}`} className="book-item">
              <span className="book-emoji" aria-hidden>{r.tags?.includes('community') ? '🧺' : '📖'}</span>
              <span className="book-text">
                <strong>{r.name}</strong>
                <span className="muted small">
                  {r.yield_quantity ? `Makes ${fmtAmount(r.yield_quantity)} ${r.yield_unit}` : ''}
                  {r.tags?.includes('community') ? ' · from the community' : ''}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </div>
      <RightRail><BookNote /></RightRail>
    </div>
  );
}

export function BookRecipePage() {
  const { id = '' } = useParams();
  const { user, ready } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [r, setR] = useState<BookRecipe | null | undefined>(undefined);
  const [img, setImg] = useState<string | null>(null);
  useEffect(() => {
    if (!user) return;
    fetchBookRecipe(id).then((x) => { setR(x); if (x) recipeImage(x).then(setImg); }).catch(() => setR(null));
  }, [id, user]);
  if (!ready) return <Spinner />;
  if (!user) return <Navigate to="/" replace />;
  if (r === undefined) return <Spinner />;
  if (r === null) return <Empty emoji="🫥" title="That recipe isn’t in your book"><Link to="/recipes">Back to your recipe book</Link></Empty>;
  return (
    <div className="page-cols">
      <div className="main-col">
        <div className="post-meta">
          <button className="icon-btn back" onClick={() => nav('/recipes')} aria-label="Back to recipe book"><IBack /></button>
          <Link to="/recipes" className="meta-group">My recipe book</Link>
        </div>
        {img && <img className="book-photo" src={img} alt="" />}
        <RecipeView recipe={r} />
        <div className="book-actions">
          <button className="btn btn-ghost btn-sm" onClick={() => window.print()}>Print</button>
          <button className="btn btn-ghost btn-sm danger-text" onClick={async () => {
            if (!confirm(`Remove “${r.name}” from your recipe book? This also removes it from your Bakeri app.`)) return;
            await removeFromBook(r.id); toast('Removed'); nav('/recipes');
          }}>Remove from recipe book</button>
        </div>
      </div>
      <RightRail><BookNote /></RightRail>
    </div>
  );
}
