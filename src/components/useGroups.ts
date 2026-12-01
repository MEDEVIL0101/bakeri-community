import { useEffect, useState } from 'react';
import { fetchGroups, resetGroupsCache, type Group } from '../lib/api';
import { setGroupEmojis } from '../lib/format';

let cached: Group[] = [];
const listeners = new Set<(g: Group[]) => void>();

/** Re-fetch communities everywhere (after a mod edits them). */
export function reloadGroups() {
  resetGroupsCache();
  fetchGroups().then((g) => { cached = g; setGroupEmojis(g); listeners.forEach((l) => l(g)); }).catch(() => {});
}

export function useGroups(): Group[] {
  const [groups, setGroups] = useState<Group[]>(cached);
  useEffect(() => {
    let live = true;
    listeners.add(setGroups);
    fetchGroups().then((g) => { cached = g; setGroupEmojis(g); if (live) setGroups(g); }).catch(() => {});
    return () => { live = false; listeners.delete(setGroups); };
  }, []);
  return groups;
}
