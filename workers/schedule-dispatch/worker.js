// Asks GitHub to start the official import and the long-distance diary check
// at 23:07 Japan time. The token is a Cloudflare secret, never a file in this repo.
// This worker is separate from workers/ai-assistant and does not serve HTTP.

import { shouldDispatch } from '../../scripts/lib/schedule-clock.mjs';

const REPO = 'ekiden-atlas/ekiden-atlas.github.io';
const WORKFLOWS = ['official-import.yml', 'check-club-diaries.yml'];

export async function runSchedule({ fetchImpl, token, scheduledTimeMs, repo = REPO }) {
  if (!token) {
    const error = new Error('GITHUB_DISPATCH_TOKEN is not set');
    error.code = 'missing_token';
    throw error;
  }
  const results = [];
  const failures = [];
  for (const workflow of WORKFLOWS) {
    try {
      const listed = await github(fetchImpl, token, `/repos/${repo}/actions/workflows/${workflow}/runs?per_page=20`);
      const runs = Array.isArray(listed?.workflow_runs) ? listed.workflow_runs : [];
      if (!shouldDispatch(runs, scheduledTimeMs)) {
        results.push({ workflow, action: 'skip' });
        continue;
      }
      await github(fetchImpl, token, `/repos/${repo}/actions/workflows/${workflow}/dispatches`, {
        method: 'POST',
        body: JSON.stringify({ ref: 'main' }),
      });
      results.push({ workflow, action: 'dispatch' });
    } catch (error) {
      failures.push({ workflow, status: error.status || null });
    }
  }
  if (failures.length) {
    const error = new Error('GitHub dispatch failed');
    error.status = failures.find(item => item.status)?.status || null;
    error.failures = failures;
    throw error;
  }
  return results;
}

async function github(fetchImpl, token, path, options = {}) {
  const response = await fetchImpl(`https://api.github.com${path}`, {
    method: options.method || 'GET',
    body: options.body,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'ekiden-atlas-schedule-dispatch',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (response.status === 204) return null;
  const text = await response.text();
  if (!response.ok) {
    const error = new Error(`GitHub API HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return text ? JSON.parse(text) : null;
}

function retryable(error) {
  if (!error || error.code === 'missing_token') return false;
  if (error.status === 401 || error.status === 403) return false;
  return true;
}

export default {
  async scheduled(controller, env) {
    try {
      const results = await runSchedule({
        fetchImpl: globalThis.fetch.bind(globalThis),
        token: env && env.GITHUB_DISPATCH_TOKEN,
        scheduledTimeMs: controller.scheduledTime,
      });
      console.log(JSON.stringify({ message: 'schedule dispatch', results }));
    } catch (error) {
      console.error(JSON.stringify({
        message: 'schedule dispatch failed',
        code: (error && error.code) || 'error',
        status: (error && error.status) || null,
      }));
      if (!retryable(error) && controller && typeof controller.noRetry === 'function') {
        controller.noRetry();
      }
      throw error;
    }
  },
};
