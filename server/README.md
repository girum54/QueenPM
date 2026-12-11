# QueenPM server

A small service with one job: keep the board in step with GitHub. Once a day
it scans the repo, you and Claude turn that into an update file, you check the
preview, and only then is it written. It has its own database
(`queenpm_board` on uib-server) and shares nothing with `../backend`.

No web server yet: everything runs as commands from this folder.

## Setup

```bash
npm ci
cp .env.example .env      # then fill in DATABASE_URL
npm run db:migrate
gh auth status            # the scan reads GitHub through the GitHub CLI
```

## Each day

1. **Scan:** `npm run updates:scan` writes `updates/raw/<date>.json`: PRs,
   commits on every branch and CI runs since the last applied update, next to
   the board as it is. Writes nothing to the database.
2. **Draft** `updates/<date>.json` from it (format: `src/updates/file.ts`):

   | On GitHub | On the board |
   | --- | --- |
   | first commit on a branch naming the task | `in_progress`, set `branch` |
   | PR opened (not draft) | `review`, set `pr` |
   | PR merged into `stage` | `stage` |
   | PR merged into `main` | `done` |
   | CI failed on the task's branch | event with `isProblem` |
   | someone says they're stuck | `blockedReason` (status stays) |

   Tasks are matched by `code` (A2, B7…), which branches and PR titles
   mention. The first update also lists `people` and the `sprint`.
3. **Preview:** `npm run updates:apply -- updates/<date>.json` shows every
   change and writes nothing. Problems (an unknown person, a missing title)
   are listed instead.
4. **Apply:** the same command with `--apply`. All or nothing, recorded in
   `update_runs`; the next scan starts where this one ended. Applying the same
   file again changes nothing.

## Layout

```
src/db/schema.ts       people, sprints, tasks, events, update_runs
src/updates/file.ts    the update file format and its checks
src/updates/plan.ts    works out the changes (pure; tested in plan.test.ts)
src/updates/apply.ts   reads the board, writes the plan in one transaction
src/cli/               scan, apply, migrate
drizzle/               migrations (npm run db:generate after a schema change)
updates/               config.json (repo), raw/ scans, one update file per day
```

## Checks

```bash
npm run check
npm test
```
