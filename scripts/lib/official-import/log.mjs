import fs from 'node:fs';
import path from 'node:path';

export function logsDir(repoRoot) {
  return path.join(repoRoot, 'data', 'import-logs');
}

export function ensureLogsDir(repoRoot) {
  const dir = logsDir(repoRoot);
  fs.mkdirSync(dir, { recursive: true });
  const indexPath = path.join(dir, 'index.json');
  if (!fs.existsSync(indexPath)) {
    fs.writeFileSync(indexPath, JSON.stringify({ version: 1, runs: [] }, null, 2) + '\n');
  }
  return dir;
}

export function readIndex(repoRoot) {
  const indexPath = path.join(logsDir(repoRoot), 'index.json');
  if (!fs.existsSync(indexPath)) return { version: 1, runs: [] };
  return JSON.parse(fs.readFileSync(indexPath, 'utf8'));
}

export function writeRunLog(repoRoot, run) {
  const dir = ensureLogsDir(repoRoot);
  const file = `${run.id}.json`;
  fs.writeFileSync(path.join(dir, file), JSON.stringify(run, null, 2) + '\n');
  const index = readIndex(repoRoot);
  index.runs = [
    {
      id: run.id,
      at: run.at,
      sourceUrl: run.sourceUrl,
      classification: run.classification,
      status: run.status,
      added: run.counts?.added ?? 0,
      updated: run.counts?.updated ?? 0,
      skipped: run.counts?.skipped ?? 0,
      reverted: Boolean(run.reverted)
    },
    ...index.runs.filter(r => r.id !== run.id)
  ];
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  return file;
}

export function readRun(repoRoot, runId) {
  const file = path.join(logsDir(repoRoot), `${runId}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function markReverted(repoRoot, runId, meta = {}) {
  const run = readRun(repoRoot, runId);
  if (!run) throw new Error('Unknown import run: ' + runId);
  run.reverted = {
    at: new Date().toISOString(),
    ...meta
  };
  run.status = 'reverted';
  writeRunLog(repoRoot, run);
  return run;
}
