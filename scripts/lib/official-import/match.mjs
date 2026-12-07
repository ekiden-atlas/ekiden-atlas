import { nameSearch, displayName } from './names.mjs';

/**
 * Match a parsed Japanese name against the club roster.
 * Never merge different generations who share a name: if multiple roster
 * identities collide on the same key, confidence is low/ambiguous.
 */
export function buildRosterIndex(rosterRows) {
  const byKey = new Map();
  for (const row of rosterRows || []) {
    const key = nameSearch(row.name);
    if (!key) continue;
    const list = byKey.get(key) || [];
    list.push(row);
    byKey.set(key, list);
  }
  return byKey;
}

export function matchAthlete(rawName, rosterIndex) {
  const key = nameSearch(rawName);
  const hits = rosterIndex.get(key) || [];
  if (hits.length === 1) {
    return {
      matchedName: hits[0].name,
      matchConfidence: 'high',
      matchNote: 'unique_roster_name',
      roster: hits[0]
    };
  }
  if (hits.length > 1) {
    return {
      matchedName: displayName(rawName),
      matchConfidence: 'low',
      matchNote: 'ambiguous_same_name_generations',
      rosterCandidates: hits.map(r => ({
        name: r.name,
        block: r.block,
        grade: r.grade,
        birthday: r.birthday,
        source_url: r.source_url
      }))
    };
  }
  return {
    matchedName: displayName(rawName),
    matchConfidence: 'unmatched',
    matchNote: 'not_on_roster',
    roster: null
  };
}
