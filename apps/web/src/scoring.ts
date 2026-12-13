/**
 * Quality-score settings in effect: the platform default (set in the admin dashboard; kept on the
 * device so checking works without a connection), replaced by the reviewer's own setting when the
 * platform allows it.
 */
import { useEffect, useState } from 'react';
import { DEFAULT_SCORING, normalizeScoring, type Scoring } from '@global-proof/core';
import { api } from './api';
import { load, save } from './storage';
import { useUser } from './useUser';

export interface Platform { scoring: Scoring; allowUser: boolean }

let platform: Platform = (() => {
  const p = load<(Scoring & { allow_user?: boolean }) | null>('platformScoring', null);
  return { scoring: normalizeScoring(p), allowUser: p?.allow_user ?? true };
})();
const listeners = new Set<(p: Platform) => void>();
let fetched = false;

export function refreshPlatformScoring() {
  fetched = true;
  return api.scoringSettings().then((p) => {
    save('platformScoring', p);
    platform = { scoring: normalizeScoring(p), allowUser: p.allow_user };
    listeners.forEach((fn) => fn(platform));
  }).catch(() => { /* keep the stored value */ });
}

export function useScoring() {
  const user = useUser();
  const [p, setP] = useState<Platform>(platform);
  useEffect(() => {
    listeners.add(setP);
    if (!fetched) refreshPlatformScoring();
    return () => { listeners.delete(setP); };
  }, []);
  const custom = p.allowUser && user?.scoring ? normalizeScoring(user.scoring, p.scoring) : null;
  return {
    /** settings used for the score */
    scoring: custom ?? p.scoring,
    platform: p.scoring,
    allowUser: p.allowUser,
    isCustom: !!custom,
  };
}

export { DEFAULT_SCORING };
