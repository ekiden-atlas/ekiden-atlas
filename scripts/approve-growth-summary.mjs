#!/usr/bin/env node
// Copy one passing draft into data/growth-summaries.js.
// Does not call Zhipu. Does not merge or deploy. Review the diff and merge it yourself.
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {approveAthlete, listPending} from './lib/growth-summary/run.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.list) {
    const pending = listPending(repoRoot);
    if (!pending.length) {
      console.log('No pending growth summaries.');
      return;
    }
    for (const row of pending) {
      console.log(`--- ${row.canonicalName} (${row.chars} chars, ${row.generatedAt}) ---`);
      console.log(row.text);
      console.log('');
    }
    return;
  }
  if (!args.name) {
    console.error('Pass --name "選手名" to approve one pending draft, or --list to review them.');
    process.exitCode = 1;
    return;
  }
  try {
    const result = await approveAthlete(repoRoot, args.name);
    console.log(`Approved ${result.canonicalName} (${result.approvedAt}).`);
    console.log('The summary is now in data/growth-summaries.js. It is not on the public site until this change is merged.');
  } catch (error) {
    console.error(error.code === 'draft_no_longer_matches'
      ? `This draft no longer matches the site data, so it was not published. ${error.issues?.join(', ') || ''}`
      : 'No passing pending draft for this athlete. Nothing was published.');
    process.exitCode = 1;
  }
}

function parseArgs(argv) {
  const out = {list: false, name: ''};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--list') out.list = true;
    else if (argv[i] === '--name') out.name = argv[++i] || '';
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
