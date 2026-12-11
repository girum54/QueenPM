/**
 * Preview, then apply, an update file.
 *
 *   npm run updates:apply -- updates/2026-12-11.json            preview only
 *   npm run updates:apply -- updates/2026-12-11.json --apply    write it
 *
 * Previewing is the default so nothing is written by accident.
 */
import { readFileSync } from 'fs';
import { relative, resolve } from 'path';
import { db, sql } from '../db/client';
import { runUpdate } from '../updates/apply';
import { describe } from '../updates/plan';

async function main() {
  const path = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!path) throw new Error('Usage: npm run updates:apply -- updates/<date>.json [--apply]');
  const apply = process.argv.includes('--apply');

  const full = resolve(path);
  const file = JSON.parse(readFileSync(full, 'utf-8'));
  const { plan, runId } = await runUpdate(db, file, {
    apply,
    fileName: relative(resolve(__dirname, '../..'), full).replace(/\\/g, '/'),
  });

  console.log(describe(plan, !!runId));
  if (runId) console.log(`Run ${runId}`);
  else if (!plan.problems.length) console.log('\nTo write it: add --apply');
  if (plan.problems.length) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e.message ?? e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
