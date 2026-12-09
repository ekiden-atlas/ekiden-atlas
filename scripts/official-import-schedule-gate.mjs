// Skip a late GitHub `schedule` run when this 23:07 JST slot already imported.
// Manual workflow_dispatch is never gated. API failure continues the import.

import { appendFileSync } from 'node:fs';
import { shouldSkipSchedule } from './lib/schedule-clock.mjs';

const token = process.env.GH_TOKEN || '';
const repository = process.env.GITHUB_REPOSITORY || '';
const runId = process.env.RUN_ID || '';

function writeSkip(skip) {
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `skip=${skip ? 'true' : 'false'}\n`);
  }
  process.stdout.write(`${JSON.stringify({ skip })}\n`);
}

if (!token || !repository) {
  process.stdout.write('Schedule gate has no token or repository; continuing.\n');
  writeSkip(false);
} else {
  const url = `https://api.github.com/repos/${repository}/actions/workflows/official-import.yml/runs?per_page=20`;
  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'ekiden-atlas-schedule-gate',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
    if (!response.ok) {
      process.stdout.write(`Schedule gate list failed with HTTP ${response.status}; continuing.\n`);
      writeSkip(false);
    } else {
      const body = await response.json();
      const runs = Array.isArray(body.workflow_runs) ? body.workflow_runs : [];
      const skip = shouldSkipSchedule({ runs, nowMs: Date.now(), runId });
      if (skip) {
        process.stdout.write('This 23:07 JST slot already has a non-dry import. Skipping the late GitHub schedule.\n');
      }
      writeSkip(skip);
    }
  } catch {
    process.stdout.write('Schedule gate could not list runs; continuing.\n');
    writeSkip(false);
  }
}
