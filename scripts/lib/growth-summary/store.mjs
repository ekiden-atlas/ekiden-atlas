// Drafts stay in internal/ (not copied to the Pages site).
// The site renders only data/growth-summaries.js, and only after approval.
import fs from 'node:fs';
import path from 'node:path';

export const DRAFTS_REL = 'internal/growth-summary-drafts.json';
export const PUBLISHED_REL = 'data/growth-summaries.js';

const DRAFT_NOTE = 'Unpublished growth-summary drafts. The public site does not import this file, and the Pages build does not copy internal/. Nothing here is shown until a passing draft is approved into data/growth-summaries.js.';

export function draftsPath(repoRoot) {
  return path.join(repoRoot, DRAFTS_REL);
}
export function publishedPath(repoRoot) {
  return path.join(repoRoot, PUBLISHED_REL);
}

export function emptyDrafts() {
  return {version: 1, note: DRAFT_NOTE, athletes: {}, rejections: []};
}

export function readDrafts(repoRoot) {
  const file = draftsPath(repoRoot);
  if (!fs.existsSync(file)) return emptyDrafts();
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  return {
    version: 1,
    note: data.note || DRAFT_NOTE,
    athletes: data.athletes && typeof data.athletes === 'object' ? data.athletes : {},
    rejections: Array.isArray(data.rejections) ? data.rejections : []
  };
}

export function writeDrafts(repoRoot, drafts) {
  const file = draftsPath(repoRoot);
  fs.mkdirSync(path.dirname(file), {recursive: true});
  const body = {
    version: 1,
    note: drafts.note || DRAFT_NOTE,
    athletes: sortAthletes(drafts.athletes || {}),
    rejections: (drafts.rejections || []).slice(-80)
  };
  fs.writeFileSync(file, JSON.stringify(body, null, 2) + '\n');
}

function sortAthletes(athletes) {
  return Object.fromEntries(Object.entries(athletes).sort(([a], [b]) => a.localeCompare(b, 'ja')));
}

export function readPublished(repoRoot) {
  const file = publishedPath(repoRoot);
  if (!fs.existsSync(file)) return {};
  const text = fs.readFileSync(file, 'utf8');
  const match = text.match(/export const GROWTH_SUMMARIES\s*=\s*(\{[\s\S]*\});?\s*$/);
  if (!match) throw new Error('Could not parse data/growth-summaries.js');
  return JSON.parse(match[1]);
}

export function writePublished(repoRoot, summaries) {
  const file = publishedPath(repoRoot);
  fs.mkdirSync(path.dirname(file), {recursive: true});
  const sorted = Object.fromEntries(Object.entries(summaries).sort(([a], [b]) => a.localeCompare(b, 'ja')));
  const header = `// Approved athlete growth summaries (Simplified Chinese).
// The public site renders only this file. Drafts in internal/growth-summary-drafts.json
// are never imported here. Approve with: node scripts/approve-growth-summary.mjs --name "選手名"
`;
  fs.writeFileSync(file, `${header}export const GROWTH_SUMMARIES = ${JSON.stringify(sorted, null, 2)};\n`);
}

/** Pending draft only. Does not write the published file. */
export function savePendingDraft(drafts, entry) {
  const next = {
    ...drafts,
    athletes: {...drafts.athletes},
    rejections: drafts.rejections || []
  };
  const current = next.athletes[entry.canonicalName];
  if (current && current.text === entry.text) return {drafts: next, changed: false};
  next.athletes[entry.canonicalName] = {
    canonicalName: entry.canonicalName,
    status: 'pending',
    text: entry.text,
    chars: entry.chars,
    model: entry.model,
    generatedAt: entry.generatedAt,
    factFingerprint: entry.factFingerprint,
    check: {ok: true, issues: []},
    approvedAt: null
  };
  return {drafts: next, changed: true};
}

export function saveRejection(drafts, entry) {
  const next = {
    ...drafts,
    athletes: {...drafts.athletes},
    rejections: [...(drafts.rejections || []), {
      canonicalName: entry.canonicalName,
      text: entry.text,
      issues: entry.issues,
      generatedAt: entry.generatedAt,
      model: entry.model
    }]
  };
  return next;
}

/**
 * Copy one passing pending draft into the published map.
 * Refuses anything that is not a pending draft with check.ok.
 */
export function approveDraft(drafts, published, canonicalName, approvedAt) {
  const draft = drafts.athletes?.[canonicalName];
  if (!draft || draft.status !== 'pending' || draft.check?.ok !== true || !draft.text || draft.model !== 'glm-4.7-flash') {
    const error = new Error('no_passing_pending_draft');
    error.code = 'no_passing_pending_draft';
    throw error;
  }
  const summaries = {
    ...published,
    [canonicalName]: {
      text: draft.text,
      model: draft.model,
      generatedAt: draft.generatedAt,
      approvedAt
    }
  };
  const athletes = {
    ...drafts.athletes,
    [canonicalName]: {...draft, status: 'approved', approvedAt}
  };
  return {drafts: {...drafts, athletes}, published: summaries};
}
