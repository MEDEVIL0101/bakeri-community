import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { densityFor, fmtAmount, fmtMinutes, steps, VOLUME_UNITS, YIELD_UNITS, type RecipeIngredient, type RecipeSnap } from '../lib/recipes';
import { IClose, IPlus } from './icons';

/** Read-only recipe, laid out like a recipe card. `action` sits in the header (e.g. Save). */
export function RecipeView({ recipe, action, scaleable = true }: { recipe: RecipeSnap; action?: React.ReactNode; scaleable?: boolean }) {
  const [scale, setScale] = useState(1);
  const meta = [
    recipe.yield_quantity ? `Makes ${fmtAmount(recipe.yield_quantity * scale)} ${recipe.yield_unit}` : null,
    recipe.prep_time_minutes ? `Prep ${fmtMinutes(recipe.prep_time_minutes)}` : null,
    recipe.bake_time_minutes ? `Bake ${fmtMinutes(recipe.bake_time_minutes)}` : null,
  ].filter(Boolean);
  const method = steps(recipe.instructions);
  return (
    <section className="recipe">
      <header className="recipe-head">
        <div>
          <span className="recipe-kicker">Recipe</span>
          <h2>{recipe.name}</h2>
          {meta.length > 0 && <p className="recipe-meta">{meta.join(' · ')}</p>}
        </div>
        {action}
      </header>
      <div className="recipe-cols">
        <div>
          <div className="recipe-sub">
            <h3>Ingredients</h3>
            {scaleable && (
              <div className="scale" role="group" aria-label="Scale recipe">
                {[0.5, 1, 2, 3].map((s) => <button key={s} className={scale === s ? 'on' : ''} onClick={() => setScale(s)}>{s === 0.5 ? '½×' : `${s}×`}</button>)}
              </div>
            )}
          </div>
          <ul className="ingredients">
            {recipe.ingredients.map((i, k) => (
              <li key={k}>
                <span className="amt">{fmtAmount(i.volume_amount * scale)} {i.volume_unit === 'none' ? '' : i.volume_unit}</span>
                <span>{i.name}{i.notes ? <em className="muted">, {i.notes}</em> : null}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          {method.length > 0 && (
            <>
              <h3>Method</h3>
              <ol className="method">{method.map((s, k) => <li key={k}>{s}</li>)}</ol>
            </>
          )}
          {recipe.notes && <><h3>Notes</h3><p className="recipe-notes">{recipe.notes}</p></>}
        </div>
      </div>
    </section>
  );
}

/** Recipe form in the app's format. */
export function RecipeEditor({ value, onChange, bookPicker }: { value: RecipeSnap; onChange: (r: RecipeSnap) => void; bookPicker?: React.ReactNode }) {
  const set = <K extends keyof RecipeSnap>(k: K, v: RecipeSnap[K]) => onChange({ ...value, [k]: v });
  const setIng = (idx: number, patch: Partial<RecipeIngredient>) =>
    set('ingredients', value.ingredients.map((i, k) => (k === idx ? { ...i, ...patch } : i)));

  return (
    <div className="recipe-editor stack">
      {bookPicker}
      <label className="field"><span>Recipe name <em className="muted">(defaults to the title)</em></span>
        <input maxLength={120} value={value.name} onChange={(e) => set('name', e.target.value)} placeholder="Brown butter chocolate chip cookies" />
      </label>
      <div className="row3">
        <label className="field"><span>Makes</span>
          <div className="pair">
            <input type="number" min={0} step="any" value={value.yield_quantity || ''} onChange={(e) => set('yield_quantity', Number(e.target.value) || 0)} />
            <select value={value.yield_unit} onChange={(e) => set('yield_unit', e.target.value)}>
              {(YIELD_UNITS.includes(value.yield_unit) ? YIELD_UNITS : [value.yield_unit, ...YIELD_UNITS]).map((u) => <option key={u}>{u}</option>)}
            </select>
          </div>
        </label>
        <label className="field"><span>Prep (min)</span>
          <input type="number" min={0} value={value.prep_time_minutes || ''} onChange={(e) => set('prep_time_minutes', Math.max(0, Math.round(Number(e.target.value) || 0)))} />
        </label>
        <label className="field"><span>Bake (min)</span>
          <input type="number" min={0} value={value.bake_time_minutes || ''} onChange={(e) => set('bake_time_minutes', Math.max(0, Math.round(Number(e.target.value) || 0)))} />
        </label>
      </div>

      <div className="field"><span>Ingredients</span>
        <div className="ing-rows">
          {value.ingredients.map((i, k) => (
            <div key={k} className="ing-row">
              <input className="ing-amt" type="number" min={0} step="any" aria-label="Amount" value={i.volume_amount || ''} onChange={(e) => setIng(k, { volume_amount: Number(e.target.value) || 0 })} />
              <select className="ing-unit" aria-label="Unit" value={i.volume_unit} onChange={(e) => setIng(k, { volume_unit: e.target.value })}>
                {VOLUME_UNITS.map((u) => <option key={u} value={u}>{u === 'none' ? '—' : u}</option>)}
              </select>
              <input className="ing-name" aria-label="Ingredient" placeholder="Ingredient" value={i.name} maxLength={120}
                onChange={(e) => setIng(k, { name: e.target.value, grams_per_cup: densityFor(e.target.value) })} />
              <button type="button" className="icon-btn" aria-label="Remove ingredient" disabled={value.ingredients.length === 1}
                onClick={() => set('ingredients', value.ingredients.filter((_, x) => x !== k))}><IClose size={16} /></button>
            </div>
          ))}
        </div>
        {value.ingredients.length < 100 && (
          <button type="button" className="btn btn-ghost btn-sm add-ing"
            onClick={() => set('ingredients', [...value.ingredients, { name: '', volume_amount: 1, volume_unit: 'cup', grams_per_cup: 120, notes: '' }])}>
            <IPlus size={16} /> Add ingredient
          </button>
        )}
      </div>

      <label className="field"><span>Method <em className="muted">one step per line</em></span>
        <textarea rows={7} maxLength={20000} value={value.instructions} onChange={(e) => set('instructions', e.target.value)}
          placeholder={'Brown the butter and let it cool.\nWhisk in the sugars…'} />
      </label>
      <label className="field"><span>Notes <em className="muted">(optional)</em></span>
        <textarea rows={3} maxLength={4000} value={value.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Tips, swaps, storage…" />
      </label>
    </div>
  );
}

export function SaveRecipeButton({ saved, busy, onSave, count }: { saved: string | null; busy: boolean; onSave: () => void; count: number }) {
  const [flash, setFlash] = useState(false);
  useEffect(() => { if (saved) { setFlash(true); const t = setTimeout(() => setFlash(false), 1600); return () => clearTimeout(t); } }, [saved]);
  if (saved) {
    return (
      <div className="save-wrap">
        <Link to={`/recipes/${saved}`} className={`btn btn-outline save-btn ${flash ? 'flash' : ''}`}>✓ In your recipe book</Link>
        {count > 0 && <span className="muted tiny">{count} {count === 1 ? 'save' : 'saves'}</span>}
      </div>
    );
  }
  return (
    <div className="save-wrap">
      <button className="btn save-btn" onClick={onSave} disabled={busy}>{busy ? 'Saving…' : 'Save to my recipe book'}</button>
      {count > 0 && <span className="muted tiny">{count} {count === 1 ? 'save' : 'saves'}</span>}
    </div>
  );
}
