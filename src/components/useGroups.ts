import { useEffect, useState } from 'react';
import { fetchGroups, type Group } from '../lib/api';

let cached: Group[] = [];
export function useGroups(): Group[] {
  const [groups, setGroups] = useState<Group[]>(cached);
  useEffect(() => {
    let live = true;
    fetchGroups().then((g) => { cached = g; if (live) setGroups(g); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return groups;
}
