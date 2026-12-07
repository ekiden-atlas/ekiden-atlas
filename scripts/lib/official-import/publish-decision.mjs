/**
 * Pure helpers for the auto-publish workflow decision path.
 */
export function shouldOpenPublishPr({ apply, changed, blocked, hardError }) {
  if (blocked || hardError) return false;
  return Boolean(apply && changed);
}

export function publishBranchName(now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return `bot/official-import-${stamp}`;
}

export function publishPrTitle(counts = {}) {
  const added = counts.added ?? 0;
  return `chore(data): official import (+${added} result${added === 1 ? '' : 's'})`;
}
