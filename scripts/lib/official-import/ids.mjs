import { nameSearch } from './names.mjs';

/** Stable personal-result id. Must not encode PB claims. */
export function resultId({ sourceUrl, name, date, event, time, rank }) {
  const hostPath = (() => {
    try {
      const u = new URL(sourceUrl);
      return u.hostname + u.pathname.replace(/\/$/, '');
    } catch {
      return String(sourceUrl || 'unknown');
    }
  })();
  const detail = hostPath.match(/competition\/detail\/(\d+)/)?.[1];
  const prefix = detail ? `auto-waseda-${detail}` : `auto-${hashShort(hostPath)}`;
  const parts = [
    nameSearch(name),
    String(event || '').replace(/\s/g, ''),
    String(time || '').replace(/\s/g, ''),
    rank == null || rank === '' ? '' : String(rank)
  ].join('-');
  return `${prefix}-${parts || 'row'}`.slice(0, 180);
}

function hashShort(value) {
  let h = 0;
  for (const ch of String(value)) h = (Math.imul(31, h) + ch.charCodeAt(0)) | 0;
  return (h >>> 0).toString(36);
}
