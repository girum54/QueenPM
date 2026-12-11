/**
 * Step 2 of the daily update: preview, then apply, an update file.
 *
 *   npm run updates:apply -- updates/2026-12-11.json --dry-run   (shows the changes)
 *   npm run updates:apply -- updates/2026-12-11.json             (writes them)
 *
 * Applying is all-or-nothing, and safe to repeat: activity already in the
 * log is skipped, and tasks already matching the file are left alone.
 */
import { readFileSync } from 'fs';
import { relative, resolve } from 'path';
import { db, queryClient } from '../src/db/db';
import { UpdatesService, formatResult } from '../src/updates/updates.service';

async function main() {
  const path = process.argv.slice(2).find((a) => !a.startsWith('--'));
  const dryRun = process.argv.includes('--dry-run');
  if (!path) throw new Error('Usage: npm run updates:apply -- updates/<date>.json [--dry-run]');

  const full = resolve(path);
  const file = JSON.parse(readFileSync(full, 'utf-8'));
  const service = new UpdatesService(db as any);
  const result = await service.apply(file, {
    dryRun,
    fileName: relative(resolve(__dirname, '..'), full).replace(/\\/g, '/'),
  });

  console.log(formatResult(result));
  if (result.problems.length) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e.message ?? e);
    process.exitCode = 1;
  })
  .finally(() => queryClient.end());
