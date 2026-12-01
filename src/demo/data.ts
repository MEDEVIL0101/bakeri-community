/**
 * DEMO MODE content. Fictional members, posts and messages used only to preview the
 * design filled out. Never written to the database; only shown with ?demo=1.
 */
import type { RecipeSnap } from '../lib/recipes';

const NOW = Date.now();
export const ago = (min: number) => new Date(NOW - min * 60000).toISOString();
const H = 60, D = 24 * 60;

let seq = 0;
export const uid = (p = 'x') => `${p}${(++seq).toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`.slice(0, 36);

// ── People ──────────────────────────────────────────────────────────────
export type DemoMember = {
  user_id: string; handle: string; display_name: string | null; bio: string | null; avatar_url: string | null; created_at: string;
  shop?: { name: string; slug: string }; role?: 'admin' | 'mod';
  stats: { karma: number; streak: number; best: number; badges: string[] };
};

const m = (handle: string, display: string | null, bio: string | null, joinedDaysAgo: number,
  stats: DemoMember['stats'], shop?: DemoMember['shop'], role?: DemoMember['role']): DemoMember =>
  ({ user_id: uid('u'), handle, display_name: display, bio, avatar_url: null, created_at: ago(joinedDaysAgo * D), shop, role, stats });

export const ME = m('harvey', 'Harvey', 'Building Bakeri. Terrible at laminating, great at eating.', 60,
  { karma: 412, streak: 12, best: 31, badges: ['founding_member', 'posts_1', 'posts_10', 'comments_1', 'comments_25', 'upvotes_10', 'upvotes_100', 'karma_10', 'karma_100', 'streak_3', 'streak_7', 'streak_30'] }, undefined, 'admin');

export const MEMBERS: DemoMember[] = [
  ME,
  m('bakeri', 'Bakeri Team', 'Official account of the Bakeri team. Announcements, AMAs and the odd recipe.', 60,
    { karma: 980, streak: 4, best: 22, badges: ['founding_member', 'posts_1', 'posts_10', 'comments_1', 'comments_25', 'karma_10', 'karma_100', 'streak_3', 'streak_7'] }, undefined, 'admin'),
  m('maplecrumb', null, 'Cottage baker in Guelph, ON. Cookies, bars, and too many sprinkles.', 41,
    { karma: 1840, streak: 23, best: 23, badges: ['founding_member', 'bakeri_shop', 'posts_1', 'posts_10', 'comments_1', 'comments_25', 'comments_100', 'upvotes_10', 'upvotes_100', 'karma_10', 'karma_100', 'karma_1000', 'recipes_1', 'saved_10', 'saved_100', 'streak_3', 'streak_7', 'top_comment'] },
    { name: 'Maple & Crumb Bakeshop', slug: 'maple-and-crumb' }),
  m('tierandtwine', null, 'Wedding + celebration cakes. Buttercream forever.', 38,
    { karma: 1320, streak: 9, best: 15, badges: ['founding_member', 'bakeri_shop', 'posts_1', 'posts_10', 'comments_1', 'comments_25', 'karma_10', 'karma_100', 'karma_1000', 'streak_3', 'streak_7', 'top_comment'] },
    { name: 'Tier & Twine Cakes', slug: 'tier-and-twine' }),
  m('loafbyleah', 'Leah', 'Nurse by day, sourdough by night. Starter is named Doughlene.', 33,
    { karma: 540, streak: 16, best: 16, badges: ['founding_member', 'posts_1', 'comments_1', 'comments_25', 'upvotes_10', 'upvotes_100', 'karma_10', 'karma_100', 'streak_3', 'streak_7'] }),
  m('sugarcoast', null, 'Decorated sugar cookies from the Gulf Coast. Royal icing is my love language.', 30,
    { karma: 2210, streak: 41, best: 41, badges: ['founding_member', 'bakeri_shop', 'posts_1', 'posts_10', 'comments_1', 'comments_25', 'comments_100', 'upvotes_10', 'upvotes_100', 'upvotes_500', 'karma_10', 'karma_100', 'karma_1000', 'photos_10', 'streak_3', 'streak_7', 'streak_30', 'top_comment'] },
    { name: 'Sugar Coast Cookies', slug: 'sugar-coast-cookies' }),
  m('danishdan', 'Dan', 'Ex-line cook, now laminating dough in a tiny apartment kitchen.', 27,
    { karma: 760, streak: 5, best: 12, badges: ['founding_member', 'posts_1', 'comments_1', 'comments_25', 'karma_10', 'karma_100', 'streak_3', 'streak_7', 'top_comment'] }),
  m('glutenfreegrace', 'Grace', 'Celiac since 2019. Making GF bakes that nobody can tell are GF.', 25,
    { karma: 610, streak: 2, best: 9, badges: ['founding_member', 'posts_1', 'comments_1', 'comments_25', 'karma_10', 'karma_100', 'recipes_1', 'streak_3', 'streak_7'] }),
  m('prairiepies', null, 'Fruit pies, hand pies, and butter tarts from Saskatoon.', 22,
    { karma: 430, streak: 0, best: 6, badges: ['founding_member', 'bakeri_shop', 'posts_1', 'comments_1', 'karma_10', 'karma_100', 'streak_3'] },
    { name: 'Prairie Pie Co.', slug: 'prairie-pie-co' }),
  m('macaron_mia', 'Mia', 'Macarons, choux, and the occasional cinnamon roll emergency.', 19,
    { karma: 350, streak: 7, best: 7, badges: ['founding_member', 'posts_1', 'comments_1', 'karma_10', 'karma_100', 'recipes_1', 'streak_3', 'streak_7'] }),
  m('ovenmitt_owen', 'Owen', 'Six months into baking. Asking all the dumb questions so you don’t have to.', 12,
    { karma: 145, streak: 3, best: 3, badges: ['founding_member', 'posts_1', 'comments_1', 'karma_10', 'streak_3'] }),
  m('thecakelab', null, 'Custom cakes out of a licensed home kitchen in Austin.', 36,
    { karma: 990, streak: 1, best: 10, badges: ['founding_member', 'bakeri_shop', 'posts_1', 'comments_1', 'comments_25', 'karma_10', 'karma_100', 'streak_3', 'streak_7'] },
    { name: 'The Cake Lab ATX', slug: 'the-cake-lab-atx' }),
  m('crumbandcocoa', null, 'Small-batch bonbons and brownies. Tempering nerd.', 29,
    { karma: 470, streak: 4, best: 8, badges: ['founding_member', 'bakeri_shop', 'posts_1', 'comments_1', 'karma_10', 'karma_100', 'streak_3', 'streak_7'] },
    { name: 'Crumb & Cocoa', slug: 'crumb-and-cocoa' }),
  m('rosemarysbread', null, 'Naturally leavened bread at the Saturday market.', 31,
    { karma: 1210, streak: 11, best: 19, badges: ['founding_member', 'bakeri_shop', 'posts_1', 'posts_10', 'comments_1', 'comments_25', 'karma_10', 'karma_100', 'karma_1000', 'photos_10', 'streak_3', 'streak_7'] },
    { name: 'Rosemary’s Bread', slug: 'rosemarys-bread' }),
  m('nanabakes', 'Nana Bea', 'Baking since 1971. My grandkids set this up for me.', 9,
    { karma: 690, streak: 6, best: 6, badges: ['founding_member', 'posts_1', 'comments_1', 'karma_10', 'karma_100', 'recipes_1', 'saved_10', 'streak_3'] }),
  m('growth_hacks_4u', null, null, 1,
    { karma: -12, streak: 0, best: 1, badges: ['founding_member', 'posts_1'] }),
];
export const byHandle = (h: string) => MEMBERS.find((x) => x.handle === h)!;

// ── Communities ─────────────────────────────────────────────────────────
export type DemoGroup = { id: string; name: string; slug: string; description: string; icon_name: string; is_featured: boolean; member_count: number; created_at: string; emoji: string | null; sort_order: number; is_listed: boolean };
const g = (slug: string, name: string, description: string, featured: boolean, members: number): DemoGroup =>
  ({ id: uid('g'), slug, name, description, icon_name: '', is_featured: featured, member_count: members, created_at: '2026-11-30T15:00:00Z', emoji: null, sort_order: 100, is_listed: true });
export const GROUPS: DemoGroup[] = [
  g('cake-decorating', 'Cake Decorating', 'Fondant, buttercream, ganache — show it all off.', true, 214),
  g('cottage-food-and-licensing', 'Cottage Food & Licensing', 'Home-kitchen rules, permits, labels and insurance, by province and state.', true, 188),
  g('help-and-how-tos', 'Help & How-Tos', 'Got a baking question? This is the place — tips, troubleshooting, and guidance at every level.', true, 301),
  g('pastry-and-viennoiserie', 'Pastry & Viennoiserie', 'Croissants, danish, and laminated dough deep dives.', true, 97),
  g('recipe-sharing', 'Recipe Sharing', 'Post your originals, family recipes, and favourite tweaks on the classics.', true, 276),
  g('show-your-bakes', 'Show Your Bakes', 'Post what came out of the oven this week. Wins, fails, all of it.', true, 342),
  g('sourdough-bakers', 'Sourdough Bakers', 'Share your starters, crumb shots, and proofing wins.', true, 163),
  g('bread-basics', 'Bread Basics', 'A safe space for beginner bakers learning the ropes.', false, 121),
  g('business-of-baking', 'Business of Baking', 'Pricing, packaging, markets, and running your bakery biz.', false, 233),
  g('chocolate-and-confections', 'Chocolate & Confections', 'Tempering chocolate, truffles, bonbons, and cocoa-rich baking of all kinds.', false, 72),
  g('cookie-club', 'Cookie Club', 'Drop cookies, cutouts, sandwich cookies and more.', false, 154),
  g('cookies-and-biscuits', 'Cookies & Biscuits', 'Drop cookies, cutouts, macarons, biscotti — anything in the cookie family.', false, 139),
  g('custom-orders-and-pricing', 'Custom Orders & Pricing', 'Price your work, package it beautifully, and grow your home bakery business.', false, 198),
  g('donuts-and-fried-dough', 'Donuts & Fried Dough', 'Yeast donuts, cake donuts, beignets, churros, and everything in between.', false, 58),
  g('equipment-and-tools', 'Equipment & Tools', 'Stand mixers, ovens, pans, and gadgets — share reviews, recommendations, and repairs.', false, 84),
  g('gluten-free-baking', 'Gluten-Free Baking', 'Alternative flours, allergy-friendly recipes, and tips for baking without gluten.', false, 66),
];
export const groupBySlug = (s: string) => GROUPS.find((x) => x.slug === s)!;

// ── Recipes ─────────────────────────────────────────────────────────────
const ing = (volume_amount: number, volume_unit: string, name: string, grams_per_cup = 120, notes = '') => ({ name, volume_amount, volume_unit, grams_per_cup, notes });
const BROWN_BUTTER: RecipeSnap = {
  name: 'Brown butter chocolate chip cookies', yield_quantity: 2, yield_unit: 'dozen', prep_time_minutes: 25, bake_time_minutes: 11,
  instructions: 'Brown the butter until it smells nutty and the solids are deep amber. Pour into a bowl, scrape in every brown bit, and cool 15 minutes.\nWhisk in both sugars, then the eggs and vanilla, until glossy.\nFold in the flour, baking soda and salt until just combined, then the chocolate.\nChill the dough at least 24 hours. This is the whole secret.\nScoop 50 g balls, bake at 350°F for 10–11 minutes until the edges are set and the middles look underdone.\nBang the tray on the counter twice as it comes out. Flaky salt on top.',
  notes: 'I sell these by the half dozen. Dough keeps 72 hours in the fridge and the flavour gets better every day. Freeze scooped balls and bake from frozen at +2 minutes.',
  ingredients: [ing(1, 'cup', 'unsalted butter', 227), ing(1, 'cup', 'dark brown sugar', 213), ing(0.5, 'cup', 'granulated sugar', 200), ing(2, 'none', 'large eggs', 0, 'room temperature'), ing(2, 'tsp', 'vanilla extract', 208),
    ing(2.25, 'cup', 'all-purpose flour', 125), ing(1, 'tsp', 'baking soda', 220), ing(1, 'tsp', 'kosher salt', 136), ing(1.5, 'cup', 'dark chocolate', 170, 'chopped, not chips'), ing(1, 'pinch', 'flaky salt', 0, 'to finish')],
};
const LEMON_LOAF: RecipeSnap = {
  name: 'Nana’s lemon loaf', yield_quantity: 1, yield_unit: 'loaves', prep_time_minutes: 20, bake_time_minutes: 55,
  instructions: 'Heat the oven to 350°F and grease a 9x5 loaf pan.\nRub the lemon zest into the sugar with your fingers until it smells like lemon.\nCream the butter and lemon sugar until pale, then beat in the eggs one at a time.\nAdd the flour mixture in three parts, alternating with the milk.\nBake 50–55 minutes, until a toothpick comes out clean.\nWhile it is still warm, poke holes all over and spoon over the lemon syrup. Let it soak in before glazing.',
  notes: 'My mother’s recipe, written on the back of a 1974 church bulletin. The syrup is what makes it.',
  ingredients: [ing(0.5, 'cup', 'butter', 227, 'softened'), ing(1, 'cup', 'sugar', 200), ing(2, 'tbsp', 'lemon zest', 96), ing(2, 'none', 'eggs'), ing(1.5, 'cup', 'all-purpose flour', 125),
    ing(1, 'tsp', 'baking powder', 192), ing(0.25, 'tsp', 'salt', 288), ing(0.5, 'cup', 'milk', 240), ing(0.33, 'cup', 'lemon juice', 240, 'for the syrup'), ing(0.25, 'cup', 'sugar', 200, 'for the syrup')],
};
const CINNAMON_ROLLS: RecipeSnap = {
  name: 'Small-batch cinnamon rolls', yield_quantity: 6, yield_unit: 'rolls', prep_time_minutes: 30, bake_time_minutes: 22,
  instructions: 'Warm the milk to about 105°F, stir in the yeast and a pinch of sugar, and wait 5 minutes.\nMix in the egg, melted butter, sugar, salt and flour. Knead 6–8 minutes until smooth and a little tacky.\nRise 1 hour, until doubled.\nRoll to a 12x9 rectangle. Spread the soft butter, then the cinnamon sugar.\nRoll up from the long side, cut into 6, and set in a buttered 8-inch pan. Rise 30 minutes.\nPour 2 tbsp heavy cream over the rolls right before baking. Bake at 350°F for 20–22 minutes.\nFrost while warm.',
  notes: 'The heavy cream poured over before baking is the Tangzhong-free trick for soft, gooey rolls.',
  ingredients: [ing(0.5, 'cup', 'whole milk', 240), ing(1.25, 'tsp', 'instant yeast', 128), ing(1, 'none', 'egg'), ing(3, 'tbsp', 'butter', 227, 'melted'), ing(3, 'tbsp', 'sugar', 200),
    ing(0.5, 'tsp', 'salt', 288), ing(2, 'cup', 'bread flour', 127), ing(3, 'tbsp', 'butter', 227, 'very soft, for filling'), ing(0.33, 'cup', 'brown sugar', 213), ing(1, 'tbsp', 'cinnamon', 125), ing(2, 'tbsp', 'heavy cream', 238)],
};
const GF_SHORTBREAD: RecipeSnap = {
  name: 'Gluten-free brown sugar shortbread', yield_quantity: 24, yield_unit: 'shortbreads', prep_time_minutes: 15, bake_time_minutes: 18,
  instructions: 'Beat the butter and brown sugar until fluffy.\nAdd the GF flour, rice flour, cornstarch and salt. Mix on low just until it comes together.\nPress into a 9x9 pan lined with parchment, dock with a fork, and chill 20 minutes.\nBake at 325°F for 16–18 minutes, until the edges just colour.\nCut while warm, cool completely in the pan.',
  notes: 'The white rice flour is what gives the sandy snap. Don’t skip the chill or they spread.',
  ingredients: [ing(1, 'cup', 'salted butter', 227, 'cold, cubed'), ing(0.5, 'cup', 'light brown sugar', 213), ing(1.5, 'cup', 'GF 1:1 flour blend', 140), ing(0.5, 'cup', 'white rice flour', 158), ing(2, 'tbsp', 'cornstarch', 128), ing(0.25, 'tsp', 'salt', 288)],
};

// ── Posts + comments ────────────────────────────────────────────────────
type C = { by: string; body: string; score: number; at: number; replies?: C[]; removed?: string; reported?: string[] };
type T = {
  slug: string; by: string; title: string; body: string; score: number; at: number; pinned?: boolean; locked?: boolean; removed?: string;
  recipe?: RecipeSnap; saves?: number; comments?: C[]; reported?: string[]; myVote?: 1 | -1;
};

const THREADS: T[] = [
  {
    slug: 'help-and-how-tos', by: 'bakeri', pinned: true, score: 64, at: 6 * D, title: 'Welcome to Bakeri Community 👋 Start here',
    body: 'Hi bakers! This is a place for home and small-business bakers to swap pricing advice, recipes, licensing questions and what came out of the oven this week.\n\nA few things to know:\n• Recipes posted in the recipe format can be saved straight to your own recipe book.\n• Be kind. Critique the bake, not the baker.\n• Shop links live on your profile. Self-promo posts belong in the threads that ask for them.\n\nIntroduce yourself below: where you bake and what you’re known for.',
    comments: [
      { by: 'maplecrumb', score: 22, at: 6 * D - 40, body: 'Hi all! Cottage baker in Guelph, Ontario. Cookies and bars mostly, and a frankly irresponsible amount of brown butter.' },
      { by: 'loafbyleah', score: 14, at: 6 * D - 95, body: 'Leah from Halifax. Sourdough hobbyist, night-shift nurse, starter is 4 years old.', replies: [
        { by: 'rosemarysbread', score: 6, at: 6 * D - 120, body: 'Night shift and sourdough is a powerful combo. Your starter schedule must be wild.' },
        { by: 'loafbyleah', score: 5, at: 6 * D - 130, body: 'Fridge + feeding at 3am on breaks. Doughlene has adapted.' },
      ] },
      { by: 'nanabakes', score: 19, at: 5 * D, body: 'Hello dears. My granddaughter set this up for me. I have been baking since 1971 and I am happy to answer any pie crust questions.' },
      { by: 'ovenmitt_owen', score: 8, at: 4 * D, body: 'Owen, total beginner. Here to learn and probably ask why my bread is dense 40 times.' },
    ],
  },
  {
    slug: 'custom-orders-and-pricing', by: 'tierandtwine', score: 87, at: 9 * H, myVote: 1,
    title: 'How do you price a 3-tier wedding cake? I think I’ve been undercharging for a year',
    body: 'I’ve been charging $350 for a 3-tier (6/8/10) buttercream cake that serves about 75. It takes me roughly 14 hours start to finish including delivery and setup.\n\nA client just told me it was “so reasonable” and I think that was a polite way of saying I’m too cheap. How do you all price these? Per serving? Flat by tier?',
    comments: [
      { by: 'thecakelab', score: 41, at: 8 * H + 30, body: 'Per serving, always. I start at $6/serving for buttercream, $8 for fondant, and sugar flowers are priced separately. 75 servings is $450 minimum before delivery for me. You’re undercharging.', replies: [
        { by: 'tierandtwine', score: 12, at: 8 * H, body: '$450 before delivery 😳 ok yeah. Do you charge delivery as a flat fee or by distance?' },
        { by: 'thecakelab', score: 15, at: 7 * H + 40, body: 'By distance plus a setup fee. $40 for the first 15 miles, $1.50/mile after, and $50 setup for anything 3 tiers or more. Setup is the part people forget is real work.' },
      ] },
      { by: 'maplecrumb', score: 26, at: 8 * H + 10, body: 'Do the math backwards: 14 hours at what you’d want to earn per hour, plus ingredients, plus 20% for the stuff you don’t think about (boards, dowels, boxes, gas). If that number scares you, that’s the real price.' },
      { by: 'prairiepies', score: 9, at: 6 * H, body: 'Also check what the venues near you charge per slice to cut a cake. Ours charge $3.50 a slice just to *cut* it. Puts things in perspective.', replies: [
        { by: 'sugarcoast', score: 7, at: 5 * H, body: 'This is the best reframe I’ve heard all year.' },
      ] },
      { by: 'harvey', score: 11, at: 3 * H, body: 'Saving this thread. If it’s useful we can turn the per-serving approach into a pricing guide pinned in this community.', replies: [
        { by: 'tierandtwine', score: 6, at: 2 * H + 15, body: 'Yes please! I would have loved this a year ago. Happy for you to use my numbers.' },
      ] },
    ],
  },
  {
    slug: 'recipe-sharing', by: 'maplecrumb', score: 132, at: 2 * D, recipe: BROWN_BUTTER, saves: 48,
    title: 'My bestselling brown butter chocolate chip cookies (the 24-hour chill is non-negotiable)',
    body: 'These outsell everything else on my menu 3 to 1. People have asked for the recipe enough times that I’m just putting it here. Save it to your recipe book and scale it however you need.',
    comments: [
      { by: 'macaron_mia', score: 18, at: 2 * D - 60, body: 'Made these last night. Chilled 30 hours because I fell asleep. Best cookie I’ve ever made, no exaggeration.' },
      { by: 'ovenmitt_owen', score: 7, at: 2 * D - 200, body: 'Is chopped chocolate really that different from chips?', replies: [
        { by: 'maplecrumb', score: 16, at: 2 * D - 230, body: 'Yes! Chips have stabilisers so they hold their shape. Chopped bars melt into those puddles and the little shards spread through the dough.' },
      ] },
      { by: 'glutenfreegrace', score: 9, at: D + 300, body: 'Tested this with a 1:1 GF blend plus 1 extra tbsp of flour. Works beautifully, maybe 1 minute less in the oven.' },
      { by: 'crumbandcocoa', score: 6, at: D, body: '70% chocolate is my move here. The bitterness against the brown butter is unreal.' },
    ],
  },
  {
    slug: 'cottage-food-and-licensing', by: 'maplecrumb', score: 29, at: 14 * H,
    title: 'Ontario: do I need a food handler certificate to sell at a farmers market?',
    body: 'Starting at the Guelph market in the spring. The market says vendors need a food handler cert, my public health unit’s site is vague. Anyone in Ontario been through this recently?',
    comments: [
      { by: 'rosemarysbread', score: 14, at: 13 * H, body: 'Ontario here. Yes. Most health units want a certified food handler on site for anything that isn’t pre-packaged and labelled. The online course is about $40 and takes an afternoon.' },
      { by: 'prairiepies', score: 5, at: 11 * H, body: 'Not Ontario, but in Sask the market itself required it even though the province didn’t. Ask the market manager for their checklist in writing.' },
      { by: 'nanabakes', score: 4, at: 9 * H, body: 'Call your health unit, dear. In my experience the inspector is much more helpful on the phone than the website is.' },
    ],
  },
  {
    slug: 'sourdough-bakers', by: 'loafbyleah', score: 41, at: 20 * H,
    title: 'Day 9 and my new starter smells like nail polish remover. Normal?',
    body: 'Making a rye starter for a friend. Day 9, doubling in about 8 hours, but the smell is sharp acetone. My old starter never did this. Do I toss it?',
    comments: [
      { by: 'rosemarysbread', score: 22, at: 19 * H, body: 'Don’t toss it! Acetone smell = hungry. Feed it more often or at a higher ratio (1:5:5) for a few days and it’ll mellow out.', replies: [
        { by: 'loafbyleah', score: 6, at: 18 * H, body: 'Doing 1:5:5 tonight. Thank you, I was about to dump it.' },
        { by: 'danishdan', score: 3, at: 17 * H, body: 'Rye starters especially. They burn through food fast.' },
      ] },
    ],
  },
  {
    slug: 'show-your-bakes', by: 'rosemarysbread', score: 156, at: 3 * D,
    title: 'First market weekend: sold out of everything by 11am 😭🎉',
    body: 'Brought 40 loaves, 3 dozen focaccia squares and 2 dozen morning buns. Gone by 11. I almost cried in the truck.\n\nLessons: bring 2x what you think, bring change, and a little chalkboard with prices saves you saying “$9” four hundred times.',
    comments: [
      { by: 'maplecrumb', score: 21, at: 3 * D - 30, body: 'This is the best feeling in the world. Congratulations!!' },
      { by: 'tierandtwine', score: 12, at: 3 * D - 90, body: 'Did you take pre-orders? A pre-order table at the end of the day for next week is a game changer.', replies: [
        { by: 'rosemarysbread', score: 9, at: 3 * D - 100, body: 'Not this time but I’m setting up Bakeri pre-orders for next Saturday. People literally asked if they could reserve.' },
      ] },
      { by: 'bakeri', score: 14, at: 2 * D, body: 'Huge congrats! This is exactly why we built pre-sales. Let us know how next weekend goes.' },
    ],
  },
  {
    slug: 'pastry-and-viennoiserie', by: 'danishdan', score: 38, at: D + 5 * H,
    title: 'Butter keeps breaking through on my third fold. What am I doing wrong?',
    body: 'Using 82% European butter, dough rested overnight, kitchen around 70°F. First two folds are fine, then on the third the butter shatters and pokes through the dough. Should I be resting longer between folds?',
    comments: [
      { by: 'macaron_mia', score: 12, at: D + 4 * H, body: 'Shattering means the butter is too cold compared to the dough. Pull the block out of the fridge 10 minutes before the third fold so it bends instead of cracks.' },
      { by: 'nanabakes', score: 8, at: D + 2 * H, body: 'Bend the butter. If it snaps, it is too cold. If it smears, it is too warm. That is all my mother ever told me.', replies: [
        { by: 'danishdan', score: 10, at: D, body: 'Simplest advice in the thread and it fixed it. Third fold went perfectly. Thank you Nana Bea 🙏' },
      ] },
    ],
  },
  {
    slug: 'help-and-how-tos', by: 'ovenmitt_owen', score: 17, at: 5 * H,
    title: 'Why do my cupcakes sink in the middle every single time?',
    body: 'Vanilla cupcakes, standard recipe, 350°F. They rise beautifully and then collapse while cooling. I’ve made 4 batches. Please help 😩',
    comments: [
      { by: 'sugarcoast', score: 9, at: 4 * H, body: 'Get an oven thermometer. Nine times out of ten the oven is running cold, so the middles never set.' },
      { by: 'tierandtwine', score: 6, at: 3 * H, body: 'Also check your baking powder date. Old leavener = rise then collapse.', replies: [
        { by: 'ovenmitt_owen', score: 4, at: 2 * H, body: '…it expired in March. I’m an idiot.' },
        { by: 'maplecrumb', score: 8, at: H + 40, body: 'We have ALL done this. Welcome to baking.' },
      ] },
    ],
  },
  {
    slug: 'business-of-baking', by: 'thecakelab', score: 64, at: D + 8 * H,
    title: 'Customer asked for a full refund after eating half the cake. How would you handle it?',
    body: 'Birthday cake, picked up Saturday, she texted Sunday night with a photo of half a cake saying it was “dry” and she wants a full refund. No complaints at pickup. How do you all handle this?',
    comments: [
      { by: 'tierandtwine', score: 28, at: D + 7 * H, body: 'My policy (in writing, on every order) is that issues have to be raised within 24 hours with the uneaten cake returned. Half-eaten = enjoyed. I’d offer 15% off a future order as goodwill and leave it there.' },
      { by: 'sugarcoast', score: 17, at: D + 6 * H, body: 'Put your refund policy on the order form and make them tick a box. It ends 90% of these.' },
      { by: 'growth_hacks_4u', score: -9, at: D + 5 * H, removed: 'Rude or harassing', body: 'lol if your cakes were good this wouldn’t happen. maybe learn to bake', reported: ['Rude or harassing', 'Rude or harassing'] },
      { by: 'prairiepies', score: 7, at: D + 2 * H, body: 'Ask her to bring back what’s left. Very often people won’t, and that tells you what you need to know.' },
    ],
  },
  {
    slug: 'cookies-and-biscuits', by: 'sugarcoast', score: 47, at: 2 * D + 3 * H,
    title: 'Royal icing bleeding into my flood. Black next to white every time 😤',
    body: 'Doing a set of tuxedo cookies for a wedding. Black outline, white flood, and the black bleeds into the white overnight. Using gel colours. What’s the trick?',
    comments: [
      { by: 'maplecrumb', score: 15, at: 2 * D + 2 * H, body: 'Let the white crust under a fan for an hour before you pipe the black next to it. Humidity is usually the culprit.' },
      { by: 'macaron_mia', score: 9, at: 2 * D, body: 'Start the black with cocoa powder before the gel. You need way less colour and it bleeds less.' },
    ],
  },
  {
    slug: 'gluten-free-baking', by: 'glutenfreegrace', score: 33, at: 4 * D, recipe: GF_SHORTBREAD, saves: 19,
    title: 'GF brown sugar shortbread that my non-GF family fights over',
    body: 'After about 30 tests, this is the one. Sandy, buttery, snaps cleanly. The white rice flour is the trick.',
    comments: [
      { by: 'nanabakes', score: 6, at: 3 * D, body: 'My great-grandson can’t have gluten. Making these for Christmas, thank you Grace.' },
    ],
  },
  {
    slug: 'chocolate-and-confections', by: 'crumbandcocoa', score: 22, at: 3 * D + 6 * H,
    title: 'PSA: you can temper without a thermometer. The seed method + lip test works',
    body: 'Melt 2/3 of your chocolate, stir in the remaining 1/3 chopped until it’s melted, then dab a little on your lower lip. If it feels cooler than your lip, you’re in temper. Snapped, shiny bonbons every time.',
    comments: [
      { by: 'danishdan', score: 5, at: 3 * D, body: 'Pastry chef I trained under did this. Never trusted a thermometer.' },
    ],
  },
  {
    slug: 'recipe-sharing', by: 'nanabakes', score: 98, at: 5 * D, recipe: LEMON_LOAF, saves: 37,
    title: 'My mother’s lemon loaf. Finally wrote it down for my grandkids',
    body: 'Written on the back of a church bulletin from 1974. My granddaughter typed it up for me. The syrup is the important part.',
    comments: [
      { by: 'loafbyleah', score: 14, at: 5 * D - 60, body: 'This made me tear up a little. Saved. Thank you for sharing it here.' },
      { by: 'maplecrumb', score: 11, at: 4 * D, body: 'Made this today. My kitchen smells like heaven.' },
    ],
  },
  {
    slug: 'recipe-sharing', by: 'macaron_mia', score: 44, at: 8 * H, recipe: CINNAMON_ROLLS, saves: 12,
    title: 'Small-batch cinnamon rolls (makes 6) for when you don’t need 2 dozen',
    body: 'Every recipe makes 12–24 rolls. This makes 6, ready in about 2.5 hours. The heavy cream poured over before baking is the trick.',
    comments: [
      { by: 'ovenmitt_owen', score: 5, at: 6 * H, body: 'Perfect for a beginner. Making these Sunday.' },
    ],
  },
  {
    slug: 'equipment-and-tools', by: 'rosemarysbread', score: 19, at: 2 * D + 10 * H,
    title: 'Is a deck oven worth it for a home micro-bakery?',
    body: 'Doing about 60 loaves a week out of a home oven, 4 at a time. Looking at a small electric deck oven (~$4k). Anyone made the jump? Did it pay off?',
    comments: [
      { by: 'danishdan', score: 7, at: 2 * D + 6 * H, body: 'Check your panel first. Mine needed a 50A circuit and the electrician was another $1,200.' },
    ],
  },
  {
    slug: 'business-of-baking', by: 'sugarcoast', score: 52, at: 16 * H,
    title: 'Instagram reach is dead. Where are you actually getting customers now?',
    body: 'My posts used to get 2k views, now 200. Where are new orders actually coming from for you all?',
    comments: [
      { by: 'thecakelab', score: 18, at: 15 * H, body: 'Repeat customers and referrals, honestly. I give every client a card with $10 off for anyone they send my way.' },
      { by: 'growth_hacks_4u', score: -4, at: 14 * H, body: 'DM me for 10k REAL followers guaranteed!! bakery packages from $29 🔥🔥', reported: ['Spam', 'Spam', 'Self-promotion'] },
      { by: 'rosemarysbread', score: 9, at: 12 * H, body: 'Markets. Nothing beats people tasting it in person.' },
    ],
  },
  {
    slug: 'business-of-baking', by: 'prairiepies', score: 23, at: 4 * D + 2 * H, locked: true,
    title: 'A baker in my town copied my entire menu, word for word',
    body: 'Same pie names, same descriptions, same prices minus $1. I’m so angry I could scream. What would you do?',
    comments: [
      { by: 'tierandtwine', score: 11, at: 4 * D, body: 'Ugh, I’m sorry. Recipes and prices aren’t protectable, but your exact written descriptions and photos are. A polite note asking them to rewrite usually works.' },
      { by: 'bakeri', score: 15, at: 3 * D + 20 * H, body: 'Locking this one. It was heading toward naming and shaming a specific business, which we don’t do here. Tier & Twine’s advice above is the right first step. Message us if you need anything.' },
    ],
  },
  {
    slug: 'business-of-baking', by: 'harvey', score: 73, at: 20 * H,
    title: 'What’s the one tool you wish existed for your home bakery?',
    body: 'We’re the team behind Bakeri and we read every reply here. What eats the most time in your week that software should be doing for you? Big or small, go.',
    comments: [
      { by: 'maplecrumb', score: 24, at: 19 * H, body: 'Ingredient costing that updates when butter prices change. I redo my spreadsheet every month.', replies: [
        { by: 'harvey', score: 9, at: 18 * H, body: 'Noted. Would you want it to pull from your recipes automatically, or enter prices yourself?' },
        { by: 'maplecrumb', score: 7, at: 17 * H, body: 'From my recipes for sure. I already have them all in my recipe book.' },
      ] },
      { by: 'sugarcoast', score: 15, at: 4 * H, body: 'A way to show a customer my calendar so they stop asking “are you free on the 14th?” 40 times a week.' },
      { by: 'rosemarysbread', score: 11, at: 2 * H, body: 'Market-day inventory. Tell me how many loaves I sold of each kind last month so I know what to bake.' },
    ],
  },
  {
    slug: 'show-your-bakes', by: 'growth_hacks_4u', score: -6, at: 10 * H, removed: 'Spam',
    title: '🔥 Grow your bakery to 10K followers in 7 days — DM me 🔥',
    body: 'Real followers, real engagement. Bakery packages from $29. DM now, limited spots!!!', reported: ['Spam', 'Spam', 'Spam', 'Self-promotion'],
  },
  {
    slug: 'bread-basics', by: 'ovenmitt_owen', score: 12, at: 30 * H,
    title: 'Sandwich loaf comes out dense and short. Kneading by hand',
    body: 'King Arthur’s white sandwich bread, kneading about 8 minutes by hand. It barely rises in the oven. What should I check first?',
    comments: [
      { by: 'loafbyleah', score: 8, at: 28 * H, body: 'Do the windowpane test. 8 minutes by hand is often not enough. Most people need 12–15.' },
      { by: 'nanabakes', score: 5, at: 26 * H, body: 'And let it rise until doubled, not until the recipe says. Your kitchen sets the clock, dear.' },
    ],
  },
  {
    slug: 'cake-decorating', by: 'tierandtwine', score: 61, at: 3 * D + 4 * H,
    title: 'Stacked my first 4-tier this weekend. How many dowels do you use per tier?',
    body: '6/8/10/12, buttercream, drove it 40 minutes. Survived! But I used 8 dowels in every tier and it felt like overkill. What do you all use?',
    comments: [
      { by: 'thecakelab', score: 13, at: 3 * D, body: '4 in a 6”, 5 in an 8”, 6 in a 10” and up, plus a center dowel through everything for travel. Bubble tea straws work great and are cheap.' },
      { by: 'sugarcoast', score: 4, at: 2 * D + 20 * H, body: 'Center dowel is the one that saves you on bumpy roads.' },
    ],
  },
];

// Materialise threads + comments + reports.
export type DemoThread = {
  id: string; group_id: string; author_id: string; title: string; body: string; photo_urls: string[] | null; score: number;
  comment_count: number; is_pinned: boolean; is_locked: boolean; created_at: string; edited_at: string | null;
  recipe: RecipeSnap | null; save_count: number; removed_at: string | null; removed_reason: string | null;
};
export type DemoComment = { id: string; thread_id: string; parent_id: string | null; author_id: string; body: string; score: number; created_at: string; removed_at: string | null; removed_reason: string | null };
export type DemoReport = { id: string; reporter_id: string; target_type: string; target_id: string; reason: string; created_at: string; status: string };
export type DemoVote = { user_id: string; target_type: string; target_id: string; value: number };

export const threads: DemoThread[] = [];
export const comments: DemoComment[] = [];
export const reports: DemoReport[] = [];
export const votes: DemoVote[] = [];

const reporters = MEMBERS.filter((x) => !['harvey', 'bakeri', 'growth_hacks_4u'].includes(x.handle));
function addReports(type: string, id: string, reasons: string[] | undefined, at: number, status: string) {
  reasons?.forEach((r, i) => reports.push({ id: uid('r'), reporter_id: reporters[(i * 3 + at) % reporters.length].user_id, target_type: type, target_id: id, reason: r, created_at: ago(at - 5 - i * 7), status }));
}
function addComments(threadId: string, list: C[] | undefined, parent: string | null) {
  for (const c of list ?? []) {
    const id = uid('c');
    comments.push({ id, thread_id: threadId, parent_id: parent, author_id: byHandle(c.by).user_id, body: c.body, score: c.score, created_at: ago(c.at), removed_at: c.removed ? ago(c.at - 30) : null, removed_reason: c.removed ?? null });
    addReports('comment', id, c.reported, c.at, c.removed ? 'actioned' : 'open');
    addComments(threadId, c.replies, id);
  }
}
for (const t of THREADS) {
  const id = uid('t');
  threads.push({
    id, group_id: groupBySlug(t.slug).id, author_id: byHandle(t.by).user_id, title: t.title, body: t.body, photo_urls: null, score: t.score,
    comment_count: 0, is_pinned: !!t.pinned, is_locked: !!t.locked, created_at: ago(t.at), edited_at: null, recipe: t.recipe ?? null,
    save_count: t.saves ?? 0, removed_at: t.removed ? ago(t.at - 20) : null, removed_reason: t.removed ?? null,
  });
  addReports('thread', id, t.reported, t.at, t.removed ? 'actioned' : 'open');
  addComments(id, t.comments, null);
  if (t.myVote) votes.push({ user_id: ME.user_id, target_type: 'thread', target_id: id, value: t.myVote });
}
for (const t of threads) t.comment_count = comments.filter((c) => c.thread_id === t.id && !c.removed_at).length;
// A member report (not tied to a post), and an open report on a borderline comment.
reports.push({ id: uid('r'), reporter_id: byHandle('sugarcoast').user_id, target_type: 'member', target_id: byHandle('growth_hacks_4u').user_id, reason: 'Sent me 3 DMs selling followers', created_at: ago(13 * H), status: 'open' });

export const threadByTitle = (s: string) => threads.find((t) => t.title.startsWith(s))!;

// Joined communities for ME.
export const joined: { user_id: string; group_id: string }[] = ['custom-orders-and-pricing', 'recipe-sharing', 'business-of-baking', 'show-your-bakes', 'help-and-how-tos']
  .map((s) => ({ user_id: ME.user_id, group_id: groupBySlug(s).id }));

// ── Moderation ──────────────────────────────────────────────────────────
export const moderators = [
  { user_id: ME.user_id, group_id: null as string | null, role: 'admin', created_at: ago(60 * D) },
  { user_id: byHandle('bakeri').user_id, group_id: null as string | null, role: 'admin', created_at: ago(60 * D) },
  { user_id: byHandle('nanabakes').user_id, group_id: groupBySlug('pastry-and-viennoiserie').id, role: 'mod', created_at: ago(2 * D) },
];
export const bans = [
  { id: uid('b'), user_id: byHandle('growth_hacks_4u').user_id, group_id: null as string | null, kind: 'mute', reason: 'Spam: selling followers', expires_at: new Date(NOW + 6 * D * 60000).toISOString() as string | null, created_by: ME.user_id, created_at: ago(9 * H), lifted_at: null as string | null },
];
export const modLog: { id: string; actor_id: string; action: string; target_type: string | null; target_id: string | null; group_id: string | null; subject_id: string | null; reason: string | null; created_at: string }[] = [
  { id: uid('l'), actor_id: ME.user_id, action: 'mute', target_type: 'member', target_id: byHandle('growth_hacks_4u').user_id, group_id: null, subject_id: byHandle('growth_hacks_4u').user_id, reason: 'Spam: selling followers (7 days)', created_at: ago(9 * H) },
  { id: uid('l'), actor_id: ME.user_id, action: 'remove', target_type: 'thread', target_id: threadByTitle('🔥 Grow').id, group_id: groupBySlug('show-your-bakes').id, subject_id: byHandle('growth_hacks_4u').user_id, reason: 'Spam', created_at: ago(9 * H + 5) },
  { id: uid('l'), actor_id: byHandle('bakeri').user_id, action: 'remove', target_type: 'comment', target_id: null, group_id: groupBySlug('business-of-baking').id, subject_id: byHandle('growth_hacks_4u').user_id, reason: 'Rude or harassing', created_at: ago(D + 4 * H) },
  { id: uid('l'), actor_id: byHandle('bakeri').user_id, action: 'locked', target_type: 'thread', target_id: threadByTitle('A baker in my town').id, group_id: groupBySlug('business-of-baking').id, subject_id: byHandle('prairiepies').user_id, reason: null, created_at: ago(3 * D + 20 * H) },
  { id: uid('l'), actor_id: ME.user_id, action: 'add_mod', target_type: 'member', target_id: byHandle('nanabakes').user_id, group_id: groupBySlug('pastry-and-viennoiserie').id, subject_id: byHandle('nanabakes').user_id, reason: null, created_at: ago(2 * D) },
  { id: uid('l'), actor_id: byHandle('bakeri').user_id, action: 'pinned', target_type: 'thread', target_id: threadByTitle('Welcome').id, group_id: groupBySlug('help-and-how-tos').id, subject_id: byHandle('bakeri').user_id, reason: null, created_at: ago(6 * D) },
];

// ── Inbox ───────────────────────────────────────────────────────────────
const cmt = (threadTitle: string, by: string) => comments.find((c) => c.thread_id === threadByTitle(threadTitle).id && c.author_id === byHandle(by).user_id)!;
export const notifications = [
  { id: uid('n'), kind: 'reply_post', badge: null, created_at: ago(2 * H), read_at: null as string | null, actor: 'rosemarysbread', thread: 'What’s the one tool', comment: cmt('What’s the one tool', 'rosemarysbread') },
  { id: uid('n'), kind: 'reply_comment', badge: null, created_at: ago(2 * H + 15), read_at: null as string | null, actor: 'tierandtwine', thread: 'How do you price', comment: cmt('How do you price', 'tierandtwine') && comments.filter((c) => c.thread_id === threadByTitle('How do you price').id && c.author_id === byHandle('tierandtwine').user_id).slice(-1)[0] },
  { id: uid('n'), kind: 'reply_post', badge: null, created_at: ago(4 * H), read_at: null as string | null, actor: 'sugarcoast', thread: 'What’s the one tool', comment: cmt('What’s the one tool', 'sugarcoast') },
  { id: uid('n'), kind: 'badge', badge: 'streak_30', created_at: ago(5 * H), read_at: ago(5 * H - 20) },
  { id: uid('n'), kind: 'reply_comment', badge: null, created_at: ago(17 * H), read_at: ago(16 * H), actor: 'maplecrumb', thread: 'What’s the one tool', comment: comments.filter((c) => c.thread_id === threadByTitle('What’s the one tool').id && c.author_id === byHandle('maplecrumb').user_id).slice(-1)[0] },
  { id: uid('n'), kind: 'badge', badge: 'karma_100', created_at: ago(3 * D), read_at: ago(3 * D - 30) },
  { id: uid('n'), kind: 'badge', badge: 'founding_member', created_at: ago(60 * D), read_at: ago(60 * D) },
];

export type DemoMessage = { id: string; conversation_id: string; sender_id: string; body: string; created_at: string };
export type DemoConversation = { id: string; user_a: string; user_b: string; created_by: string; created_at: string; last_message_at: string; last_read_me: string | null };
export const conversations: DemoConversation[] = [];
export const messages: DemoMessage[] = [];
function convo(withHandle: string, startedByMe: boolean, lines: [boolean, string, number][], readByMe: boolean) {
  const them = byHandle(withHandle);
  const id = uid('v');
  const last = Math.min(...lines.map((l) => l[2]));
  conversations.push({ id, user_a: ME.user_id, user_b: them.user_id, created_by: startedByMe ? ME.user_id : them.user_id, created_at: ago(Math.max(...lines.map((l) => l[2]))), last_message_at: ago(last), last_read_me: readByMe ? ago(last - 1) : null });
  for (const [mine, body, at] of lines) messages.push({ id: uid('s'), conversation_id: id, sender_id: mine ? ME.user_id : them.user_id, body, created_at: ago(at) });
}
convo('bakeri', false, [
  [false, 'Morning! Queue has 3 open reports, mostly that followers-spam account again.', 9 * H + 40],
  [true, 'On it. I muted them for 7 days and removed the post in show-your-bakes.', 9 * H],
  [false, 'Perfect. Should we pin a pricing guide in Custom Orders? Tier & Twine’s thread blew up.', 3 * H + 10],
  [true, 'Yes. Let’s draft it from the per-serving answers in that thread and credit everyone who contributed.', 3 * H],
  [false, 'Love it. I’ll start a doc tonight 🙌', 2 * H + 50],
], false);
convo('tierandtwine', false, [
  [false, 'Hi! Thank you for jumping into my pricing thread. Honestly a bit embarrassed how low I was charging.', 7 * H],
  [true, 'Not embarrassing at all, it’s the most common thing we hear. Would you be OK with us quoting your thread in a pinned pricing guide?', 6 * H + 45],
  [false, 'Of course! Happy to help other people not make the same mistake.', 6 * H + 30],
  [false, 'Also, is there a way to add a per-serving calculator to my order form? 👀', 25],
], false);
convo('maplecrumb', true, [
  [true, 'Hey! Your brown butter cookie post is the most-saved recipe on the forum. Would you be up for an AMA in Recipe Sharing?', 2 * D],
  [false, 'Oh my gosh, yes! I’d love that. Weekday evenings work best for me.', 2 * D - 40],
  [true, 'Amazing. How’s Thursday the 10th, 7pm ET?', 2 * D - 55],
  [false, 'Booked 🍪', 2 * D - 70],
], true);
convo('nanabakes', true, [
  [true, 'Hi Bea! Would you be willing to help moderate Pastry & Viennoiserie? Your advice in there has been gold.', 2 * D + 3 * H],
  [false, 'Well isn’t that nice. My granddaughter will have to show me the buttons, but yes, I would be honoured.', 2 * D + H],
  [true, 'Wonderful, you’re all set. You’ll see a little “MOD” next to your name now. Message me any time.', 2 * D],
], true);
