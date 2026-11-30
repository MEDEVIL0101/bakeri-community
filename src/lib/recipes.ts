import { supabase } from './supabase';
import { DENSITY_SEED } from './densitySeed';

/** Same fields as the app's recipes / recipe_ingredients rows. */
export type RecipeIngredient = { name: string; volume_amount: number; volume_unit: string; grams_per_cup: number; notes: string };
export type RecipeSnap = {
  name: string; yield_quantity: number; yield_unit: string; prep_time_minutes: number; bake_time_minutes: number;
  instructions: string; notes: string; ingredients: RecipeIngredient[];
};
export type BookRecipe = RecipeSnap & { id: string; user_id: string; tags: string[]; has_image: boolean; updated_at: string };

// Kept in step with the web app's recipe editor.
export const VOLUME_UNITS = ['cup', 'tbsp', 'tsp', 'fl oz', 'pt', 'qt', 'ml', 'L', 'g', 'kg', 'lb', 'pinch', 'none'];
export const YIELD_UNITS = ['servings', 'pieces', 'dozen', 'cookies', 'bars', 'brownies', 'shortbreads', 'biscotti', 'cakes', 'cupcakes', '6-inch cakes', '8-inch cakes', '9-inch cakes', '10-inch cakes', 'sheet cakes', 'bundt cakes', 'cheesecakes', 'cake pops', 'pies', '6-inch pies', '8-inch pies', '9-inch pies', '10-inch pies', 'mini pies', 'tarts', 'mini tarts', 'muffins', 'scones', 'croissants', 'donuts', 'eclairs', 'macarons', 'truffles', 'crepes', 'waffles', 'pancakes', 'loaves', 'rolls', 'buns', 'bagels', 'pretzels', 'biscuits', 'breadsticks'];

const DENSITIES = new Map(DENSITY_SEED.map(([n, g]) => [n.toLowerCase(), g]));
/** Grams per cup for an ingredient name: exact, then longest seed name inside it, then shortest containing it. */
export function densityFor(name: string): number {
  const k = name.trim().toLowerCase();
  if (!k) return 120;
  if (DENSITIES.has(k)) return DENSITIES.get(k)!;
  let inside: [string, number] | null = null;
  let around: [string, number] | null = null;
  for (const [n, g] of DENSITIES) {
    if (k.includes(n) && (!inside || n.length > inside[0].length)) inside = [n, g];
    if (n.includes(k) && (!around || n.length < around[0].length)) around = [n, g];
  }
  return (inside ?? around)?.[1] ?? 120;
}

export const emptyRecipe = (): RecipeSnap => ({
  name: '', yield_quantity: 12, yield_unit: 'pieces', prep_time_minutes: 0, bake_time_minutes: 0, instructions: '', notes: '',
  ingredients: [{ name: '', volume_amount: 1, volume_unit: 'cup', grams_per_cup: 120, notes: '' }],
});

export function cleanRecipe(r: RecipeSnap): RecipeSnap {
  return {
    ...r,
    name: r.name.trim(),
    instructions: r.instructions.trim(),
    notes: r.notes.trim(),
    ingredients: r.ingredients.filter((i) => i.name.trim()).map((i) => ({ ...i, name: i.name.trim(), notes: i.notes.trim() })),
  };
}

export function fmtAmount(n: number): string {
  if (!n) return '';
  const whole = Math.floor(n);
  const frac = n - whole;
  const fracs: [number, string][] = [[0.125, '⅛'], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']];
  const hit = fracs.find(([v]) => Math.abs(frac - v) < 0.02);
  if (hit) return `${whole || ''}${hit[1]}`;
  return String(Math.round(n * 100) / 100);
}

export const fmtMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);

export const steps = (instructions: string) =>
  instructions.split(/\n+/).map((s) => s.replace(/^\s*(\d+[.)]|[-•*])\s*/, '').trim()).filter(Boolean);

// ── Saving + the recipe book ─────────────────────────────────────────────

export async function fetchSavedThreads(userId: string, threadIds: string[]): Promise<Record<string, string>> {
  if (!threadIds.length) return {};
  const { data, error } = await supabase.from('community_recipe_saves').select('thread_id,recipe_id').eq('user_id', userId).in('thread_id', threadIds);
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map((r) => [r.thread_id, r.recipe_id]));
}

/** Copies the post's recipe into the member's recipe book, then its photo (best effort). */
export async function saveToBook(userId: string, threadId: string, photoUrl: string | null): Promise<string> {
  const { data, error } = await supabase.rpc('community_save_recipe', { p_thread: threadId });
  if (error) throw new Error(error.message);
  const recipeId = String(data);
  if (photoUrl) {
    try {
      const blob = await (await fetch(photoUrl)).blob();
      const path = `${userId.toUpperCase()}/${recipeId.toUpperCase()}.jpg`;
      const up = await supabase.storage.from('recipe-images').upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
      if (!up.error) await supabase.from('recipes').update({ has_image: true, updated_at: new Date().toISOString() }).eq('id', recipeId);
    } catch { /* the recipe itself is saved */ }
  }
  return recipeId;
}

export async function fetchBook(userId: string): Promise<BookRecipe[]> {
  const { data, error } = await supabase.from('recipes').select('*').eq('user_id', userId).is('deleted_at', null).order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ ...r, ingredients: [] })) as BookRecipe[];
}

export async function fetchBookRecipe(id: string): Promise<BookRecipe | null> {
  const { data: r, error } = await supabase.from('recipes').select('*').eq('id', id).is('deleted_at', null).maybeSingle();
  if (error) throw new Error(error.message);
  if (!r) return null;
  const { data: ings } = await supabase.from('recipe_ingredients').select('name,volume_amount,volume_unit,grams_per_cup,notes')
    .eq('recipe_id', id).is('deleted_at', null).order('sort_order');
  return { ...r, ingredients: (ings ?? []) as RecipeIngredient[] } as BookRecipe;
}

export async function recipeImage(r: BookRecipe): Promise<string | null> {
  if (!r.has_image) return null;
  const { data } = await supabase.storage.from('recipe-images').createSignedUrl(`${r.user_id.toUpperCase()}/${r.id.toUpperCase()}.jpg`, 3600);
  return data?.signedUrl ?? null;
}

/** Soft delete, the same way the app does, so it syncs off their devices too. */
export async function removeFromBook(id: string) {
  const ts = new Date().toISOString();
  const a = await supabase.from('recipes').update({ deleted_at: ts, updated_at: ts }).eq('id', id);
  if (a.error) throw new Error(a.error.message);
  await supabase.from('recipe_ingredients').update({ deleted_at: ts, updated_at: ts }).eq('recipe_id', id).is('deleted_at', null);
}

export function toSnap(r: BookRecipe): RecipeSnap {
  return {
    name: r.name, yield_quantity: r.yield_quantity, yield_unit: r.yield_unit, prep_time_minutes: r.prep_time_minutes,
    bake_time_minutes: r.bake_time_minutes, instructions: r.instructions,
    // Drop our own "From Bakeri Community…" credit line when re-sharing.
    notes: r.notes.replace(/\n*From Bakeri Community, shared by[\s\S]*$/, '').trim(),
    ingredients: r.ingredients.map((i) => ({ ...i, notes: i.notes ?? '' })),
  };
}
