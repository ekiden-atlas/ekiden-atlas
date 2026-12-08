// Public profile copy: approved summaries only. Drafts are not imported.
import {GROWTH_SUMMARIES} from '../data/growth-summaries.js';
import {athleteKey} from './athlete-names.js';

const byKey = new Map(Object.entries(GROWTH_SUMMARIES).map(([name, row]) => [athleteKey(name), row]));

export function approvedGrowthSummary(name) {
  if (!name) return null;
  return byKey.get(athleteKey(name)) || null;
}

export function renderApprovedSummary(row, {t, E}) {
  const text = String(row?.text || '').trim();
  if (!text) return '';
  return `<aside class="athlete-growth-summary" lang="zh-Hans"><h3>${E(t('growthSummaryTitle'))}</h3><p>${E(text)}</p><small class="tag">${E(t('growthSummaryAiLabel'))}</small></aside>`;
}

export function growthSummaryHtml(name, helpers) {
  return renderApprovedSummary(approvedGrowthSummary(name), helpers);
}
