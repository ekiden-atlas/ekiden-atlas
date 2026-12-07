/** Shared name helpers for official-import (Node). Mirrors js/data.js nameSearch. */
export function nameSearch(name) {
  return String(name ?? '').normalize('NFC').replace(/\s/g, '').toLowerCase();
}

/** Strip grade suffix like "(3)" / "（4）" and normalize spaces. */
export function splitNameAndGrade(raw) {
  const text = String(raw ?? '').replace(/<[^>]*>/g, '').replace(/\u3000/g, ' ').trim();
  const match = text.match(/^(.*?)[\(（]\s*([1-6]|B|M|OB|OG)\s*[\)）]\s*$/u);
  if (!match) return { name: text.replace(/\s+/g, ' ').trim(), gradeAtRace: null };
  return {
    name: match[1].replace(/\s+/g, ' ').trim(),
    gradeAtRace: /^[1-6]$/.test(match[2]) ? Number(match[2]) : match[2]
  };
}

export function displayName(name) {
  // Prefer "姓 名" with a single ASCII space when the source used ideographic spaces.
  return String(name ?? '').replace(/\u3000/g, ' ').replace(/\s+/g, ' ').trim();
}
