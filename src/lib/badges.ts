/** Badge catalogue. Thresholds must match community_check_badges() in db/20261130000005_badges_streaks_inbox.sql. */

export type Tier = 1 | 2 | 3 | 4 | 5;
export type BadgeDef = { id: string; name: string; description: string; emoji: string; tier: Tier; family: string };

const ladder = (family: string, emoji: string, steps: [number, string, string][]): BadgeDef[] =>
  steps.map(([n, name, description], i) => ({ id: `${family}_${n}`, name, description, emoji, tier: Math.min(i + 1, 5) as Tier, family }));

export const BADGES: BadgeDef[] = [
  { id: 'founding_member', name: 'Founding Baker', description: 'Joined Bakeri Community in its first season.', emoji: '🌱', tier: 4, family: 'special' },
  { id: 'bakeri_shop', name: 'Bakeri Shop', description: 'Runs a shop on Bakeri.', emoji: '🏪', tier: 3, family: 'special' },
  ...ladder('posts', '📝', [
    [1, 'First Post', 'Shared a first post.'],
    [10, 'Regular', 'Shared 10 posts.'],
    [50, 'Prolific Poster', 'Shared 50 posts.'],
    [200, 'Legendary Poster', 'Shared 200 posts.'],
  ]),
  ...ladder('comments', '💬', [
    [1, 'First Comment', 'Joined a conversation.'],
    [25, 'Conversationalist', 'Left 25 comments.'],
    [100, 'Chatterbox', 'Left 100 comments.'],
    [500, 'Town Crier', 'Left 500 comments.'],
  ]),
  ...ladder('upvotes', '💗', [
    [10, 'Supporter', 'Upvoted 10 posts or comments.'],
    [100, 'Cheerleader', 'Upvoted 100 posts or comments.'],
    [500, 'Superfan', 'Upvoted 500 posts or comments.'],
    [2000, 'Hype Baker', 'Upvoted 2,000 posts or comments.'],
  ]),
  ...ladder('karma', '⭐', [
    [10, 'Rising Dough', 'Earned 10 upvotes from the community.'],
    [100, 'Well Loved', 'Earned 100 upvotes from the community.'],
    [1000, 'Fan Favourite', 'Earned 1,000 upvotes from the community.'],
    [5000, 'Community Icon', 'Earned 5,000 upvotes from the community.'],
  ]),
  ...ladder('recipes', '📖', [
    [1, 'Recipe Sharer', 'Shared a first recipe.'],
    [10, 'Cookbook Author', 'Shared 10 recipes.'],
    [25, 'Recipe Archivist', 'Shared 25 recipes.'],
  ]),
  ...ladder('saved', '🔖', [
    [10, 'Saved by Bakers', 'Their recipes were saved 10 times.'],
    [100, 'Crowd Pleaser', 'Their recipes were saved 100 times.'],
    [1000, 'Bestseller', 'Their recipes were saved 1,000 times.'],
  ]),
  ...ladder('photos', '📸', [
    [10, 'Show-off', 'Posted 10 photos of their bakes.'],
    [50, 'Food Photographer', 'Posted 50 photos of their bakes.'],
  ]),
  { id: 'top_comment', name: 'Top Comment', description: 'Wrote a comment with 10+ upvotes.', emoji: '🏅', tier: 3, family: 'special' },
  ...ladder('streak', '🔥', [
    [3, '3-Day Streak', 'Active 3 days in a row.'],
    [7, 'Week Streak', 'Active 7 days in a row.'],
    [30, 'Month Streak', 'Active 30 days in a row.'],
    [100, '100-Day Streak', 'Active 100 days in a row.'],
    [365, 'Year Streak', 'Active every day for a year.'],
  ]),
];

export const BADGE_BY_ID = new Map(BADGES.map((b) => [b.id, b]));
export const badgeDef = (id: string): BadgeDef =>
  BADGE_BY_ID.get(id) ?? { id, name: id.replace(/_/g, ' '), description: '', emoji: '🎖️', tier: 1, family: 'other' };

/** Tier palette, from the brand colours: teal → lilac → pink → gold → ink. */
export const TIER_COLORS: Record<Tier, [string, string, string]> = {
  1: ['#7fdcd5', '#3fb3ab', '#dff5f3'],
  2: ['#d6a3d7', '#a160a2', '#f3e6f3'],
  3: ['#ff9bb0', '#e94d72', '#ffe4ea'],
  4: ['#ffd77a', '#e0a526', '#fff4d6'],
  5: ['#5b4a40', '#1a130f', '#ece3d5'],
};
