#!/usr/bin/env node
// Draft Simplified Chinese growth summaries for athletes with new long-distance results.
// Never writes data/growth-summaries.js. Missing ZHIPU_API_KEY skips without failing.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {athleteNamesFromBatch, runGeneration} from './lib/growth-summary/run.mjs';
import {chatCompletion} from './lib/growth-summary/zhipu.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function main(argv = process.argv.slice(2), env = process.env) {
  const args = parseArgs(argv);
  let athleteNames = args.names;
  if (args.fromBatch) {
    const batch = JSON.parse(fs.readFileSync(path.resolve(args.fromBatch), 'utf8'));
    athleteNames = athleteNamesFromBatch(repoRoot, batch);
  }
  try {
    const result = await runGeneration({
      repoRoot,
      apiKey: env.ZHIPU_API_KEY || '',
      athleteNames,
      chat: messages => chatCompletion({apiKey: env.ZHIPU_API_KEY, messages})
    });
    if (result.message) console.log(result.message);
    else console.log(JSON.stringify({status: result.status, draftsChanged: result.draftsChanged, log: result.log}));
  } catch (error) {
    console.log(JSON.stringify({
      status: 'failed',
      error: error.message || 'generation_failed',
      note: 'Existing drafts and approved summaries were left unchanged.'
    }));
  }
}

function parseArgs(argv) {
  const out = {names: []};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--from-batch') out.fromBatch = argv[++i];
    else if (arg === '--name') out.names.push(argv[++i]);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
