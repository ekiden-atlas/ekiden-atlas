import {createHash} from 'node:crypto';
import {athleteKey, canonicalAthleteName} from '../../../js/athlete-names.js';
import {isLongDistanceEvent} from '../official-import/long-distance.mjs';
import {isNonFinishMark, loadAutoResults} from '../official-import/apply-results.mjs';
import {readRun} from '../official-import/log.mjs';
import {buildFactSheet, loadSiteFacts} from './facts.mjs';
import {checkSummary} from './check.mjs';
import {buildMessages} from './prompt.mjs';
import {chatCompletion, ZHIPU_MODEL} from './zhipu.mjs';
import {approveDraft, readDrafts, readPublished, savePendingDraft, saveRejection, writeDrafts, writePublished} from './store.mjs';

export function namesFromAddedRows(rows) {
  const names = new Set();
  for (const row of rows) {
    if (!row?.name || isNonFinishMark(row.time)) continue;
    if (!isLongDistanceEvent(row.event)) continue;
    names.add(canonicalAthleteName(row.name));
  }
  return [...names];
}

export function athleteNamesFromBatch(repoRoot, batch) {
  const auto = loadAutoResults(repoRoot);
  const byId = new Map(auto.map(row => [row.id, row]));
  const rows = [];
  for (const result of batch?.results || []) {
    if (!result?.runId) continue;
    const run = readRun(repoRoot, result.runId);
    for (const id of run?.addedIds || []) {
      const row = byId.get(id);
      if (row) rows.push(row);
    }
  }
  return namesFromAddedRows(rows);
}

function fingerprint(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

function cleanModelText(text) {
  return String(text || '')
    .trim()
    .replace(/^```(?:json|text|markdown)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()
    .replace(/^["「『]+|["」』]+$/g, '')
    .trim();
}

export async function generateOne(sheet, chat, {now = new Date().toISOString()} = {}) {
  let issues = [];
  let lastText = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    const {messages} = buildMessages(sheet, issues);
    const result = await chat(messages);
    lastText = cleanModelText(result.text);
    const check = checkSummary(lastText, sheet);
    if (check.ok) {
      return {
        accepted: true,
        entry: {
          canonicalName: sheet.canonicalName,
          text: lastText,
          chars: check.chars,
          model: result.model || ZHIPU_MODEL,
          generatedAt: now,
          factFingerprint: fingerprint(sheet.text)
        }
      };
    }
    issues = check.issues;
  }
  return {
    accepted: false,
    rejection: {
      canonicalName: sheet.canonicalName,
      text: lastText,
      issues,
      generatedAt: now,
      model: ZHIPU_MODEL
    }
  };
}

/**
 * Writes drafts only. Never writes data/growth-summaries.js.
 * Missing API key and per-athlete failures leave existing drafts and approvals unchanged.
 */
export async function runGeneration({
  repoRoot,
  apiKey,
  athleteNames,
  chat,
  loadFacts = loadSiteFacts,
  now = new Date().toISOString()
}) {
  if (!apiKey) {
    return {
      status: 'skipped',
      reason: 'missing_api_key',
      message: 'ZHIPU_API_KEY is not set. Skipping growth-summary generation. Existing drafts and approved summaries were left unchanged.'
    };
  }
  const names = [...new Set((athleteNames || []).map(name => canonicalAthleteName(name)).filter(Boolean))];
  if (!names.length) {
    return {
      status: 'skipped',
      reason: 'no_athletes',
      message: 'No new long-distance results to summarize. Existing summaries were left unchanged.'
    };
  }
  const facts = await loadFacts();
  let drafts = readDrafts(repoRoot);
  const publishedBefore = JSON.stringify(readPublished(repoRoot));
  const log = [];
  let draftsChanged = false;
  for (const name of names) {
    const sheet = buildFactSheet(name, facts);
    if (!sheet.ready) {
      log.push({athlete: sheet.canonicalName, status: 'skipped', reason: sheet.skipReason});
      continue;
    }
    try {
      const outcome = await generateOne(sheet, chat, {now});
      if (outcome.accepted) {
        const saved = savePendingDraft(drafts, outcome.entry);
        drafts = saved.drafts;
        draftsChanged = draftsChanged || saved.changed;
        log.push({athlete: sheet.canonicalName, status: saved.changed ? 'draft' : 'unchanged', chars: outcome.entry.chars});
      } else {
        const previous = drafts.athletes[sheet.canonicalName]?.text || null;
        drafts = saveRejection(drafts, outcome.rejection);
        draftsChanged = true;
        log.push({
          athlete: sheet.canonicalName,
          status: 'rejected',
          issues: outcome.rejection.issues,
          keptPreviousDraft: previous != null
        });
      }
    } catch (error) {
      log.push({athlete: sheet.canonicalName, status: 'failed', error: error.message || 'failed'});
    }
  }
  if (draftsChanged) writeDrafts(repoRoot, drafts);
  const publishedAfter = JSON.stringify(readPublished(repoRoot));
  if (publishedBefore !== publishedAfter) {
    throw new Error('generation must not change approved summaries');
  }
  return {status: 'ok', log, draftsChanged};
}

export function approveAthlete(repoRoot, rawName, {loadFacts = loadSiteFacts, now = new Date()} = {}) {
  return approveAthleteAsync(repoRoot, rawName, {loadFacts, now});
}

async function approveAthleteAsync(repoRoot, rawName, {loadFacts, now}) {
  const canonicalName = findDraftName(readDrafts(repoRoot), rawName);
  if (!canonicalName) {
    const error = new Error('no_passing_pending_draft');
    error.code = 'no_passing_pending_draft';
    throw error;
  }
  const drafts = readDrafts(repoRoot);
  const draft = drafts.athletes[canonicalName];
  const facts = await loadFacts();
  const sheet = buildFactSheet(canonicalName, facts);
  const check = checkSummary(draft.text, sheet);
  if (!check.ok) {
    const error = new Error(`draft_no_longer_matches:${check.issues.join(',')}`);
    error.code = 'draft_no_longer_matches';
    error.issues = check.issues;
    throw error;
  }
  const approvedAt = now.toISOString().slice(0, 10);
  const result = approveDraft(drafts, readPublished(repoRoot), canonicalName, approvedAt);
  writeDrafts(repoRoot, result.drafts);
  writePublished(repoRoot, result.published);
  return {canonicalName, approvedAt};
}

function findDraftName(drafts, rawName) {
  const key = athleteKey(rawName);
  return Object.keys(drafts.athletes || {}).find(name => athleteKey(name) === key) || '';
}

export function listPending(repoRoot) {
  const drafts = readDrafts(repoRoot);
  return Object.values(drafts.athletes).filter(row => row.status === 'pending' && row.check?.ok === true);
}
