#!/usr/bin/env node
// Scores a night again from its saved runs (out-YYYY-MM-DD/*.json), with
// today's reader rules: react-select's hidden shim is not a field (#308).
// Prints the summary the import takes:
//   node scripts/live-test-rescore.mjs ~/wera-live-test/out-2026-12-04 | docker compose exec -T wera-api /app/wera live-test import -
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { summarize } from './live-test-summary.mjs';

const dir = process.argv[2];
const ranOn = /(\d{4}-\d{2}-\d{2})$/.exec(basename(dir ?? ''))?.[1];
if (!dir || !ranOn) {
  console.error('usage: live-test-rescore.mjs <out-YYYY-MM-DD dir>');
  process.exit(2);
}
const runs = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
console.log(JSON.stringify(summarize(runs, [...new Set(runs.map((r) => r.system))].sort(), ranOn)));
