import { useCallback, useEffect, useState } from 'react';
import { castVote, fetchMyVotes, type TargetType } from './api';
import { useAuth } from './auth';

/** My votes on a list of items, with optimistic voting that also adjusts the shown score. */
export function useVotes<T extends { id: string; score: number }>(type: TargetType, items: T[], setItems: (fn: (prev: T[]) => T[]) => void) {
  const { user, requireMember } = useAuth();
  const [mine, setMine] = useState<Record<string, number>>({});
  const ids = items.map((i) => i.id).join(',');

  useEffect(() => {
    if (!user || !ids) { setMine({}); return; }
    fetchMyVotes(user.id, type, ids.split(',')).then(setMine).catch(() => {});
  }, [user, ids, type]);

  const vote = useCallback((id: string, value: -1 | 0 | 1) => {
    requireMember('Sign up to vote on posts and comments.', (u) => {
      const prev = mine[id] ?? 0;
      const apply = (from: number, to: number) => {
        setMine((m) => ({ ...m, [id]: to }));
        setItems((list) => list.map((it) => (it.id === id ? { ...it, score: it.score - from + to } : it)));
      };
      apply(prev, value);
      castVote(u.id, type, id, value).catch(() => apply(value, prev));
    });
  }, [mine, requireMember, setItems, type]);

  return { mine, vote };
}
