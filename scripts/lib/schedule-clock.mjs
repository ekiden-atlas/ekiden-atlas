// 23:07 Japan time is 14:07 UTC. Japan does not observe daylight saving time.

export const OFFICIAL_IMPORT_CRON = '7 14 * * *';
export const SLOT_UTC = { hour: 14, minute: 7 };
export const DRY_RUN_MARK = '(dry run)';

const ACTIVE = new Set(['queued', 'in_progress', 'waiting', 'pending', 'requested']);
const DAY_MS = 24 * 60 * 60 * 1000;

export function utcSlotMs(year, monthIndex, day) {
  return Date.UTC(year, monthIndex, day, SLOT_UTC.hour, SLOT_UTC.minute, 0, 0);
}

function slotOnUtcDay(ms) {
  const date = new Date(ms);
  return utcSlotMs(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/** The 14:07 UTC slot that contains this instant. Before 14:07, that is yesterday. */
export function slotStartForInstant(nowMs) {
  const today = slotOnUtcDay(nowMs);
  return nowMs >= today ? today : today - DAY_MS;
}

/**
 * Slot for a Cloudflare cron planned time.
 * A trigger a couple of minutes early still belongs to the upcoming 14:07 slot.
 */
export function slotStartForScheduledTrigger(scheduledTimeMs) {
  const today = slotOnUtcDay(scheduledTimeMs);
  const earlyGraceMs = 2 * 60 * 1000;
  if (scheduledTimeMs < today && scheduledTimeMs + earlyGraceMs >= today) return today;
  return scheduledTimeMs >= today ? today : today - DAY_MS;
}

export function isDryRun(run) {
  return String(run?.display_title || '').includes(DRY_RUN_MARK);
}

/**
 * True when this run should stop another import from starting.
 * Dry runs never count. An in-progress non-dry run counts when it was
 * created within the previous day. A success counts only when it was
 * created at or after slotStartMs.
 */
export function blocksAnotherStart(run, slotStartMs, { ignoreRunId } = {}) {
  if (!run || (ignoreRunId != null && String(run.id) === String(ignoreRunId))) return false;
  if (isDryRun(run)) return false;
  if (ACTIVE.has(run.status)) {
    const created = Date.parse(run.created_at);
    // Ignore a run that has been stuck since before the previous slot.
    return !Number.isFinite(created) || created >= slotStartMs - 24 * 60 * 60 * 1000;
  }
  if (run.status !== 'completed' || run.conclusion !== 'success') return false;
  const created = Date.parse(run.created_at);
  return Number.isFinite(created) && created >= slotStartMs;
}

export function shouldSkipSchedule({ runs, nowMs, runId }) {
  const slot = slotStartForInstant(nowMs);
  return (runs || []).some(run => blocksAnotherStart(run, slot, { ignoreRunId: runId }));
}

export function shouldDispatch(runs, scheduledTimeMs) {
  const slot = slotStartForScheduledTrigger(scheduledTimeMs);
  return !(runs || []).some(run => blocksAnotherStart(run, slot));
}
