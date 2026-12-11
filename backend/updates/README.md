# Daily updates

The board follows GitHub. Once a day, scan the repo, turn what happened into
changes on the board, check them, apply them. The phone app and the web app
then show the new state; nobody moves cards by hand.

Run every command from `backend/`.

## 1. Scan

```powershell
npm run updates:scan
```

Reads GitHub (PRs, commits on every branch, CI runs) since the last applied
update, plus the board as it is now, and writes `raw/<date>.json`. Changes
nothing. Use `-- --since 2026-12-01` to scan from a set date instead.

Needs `gh auth status` to be signed in, and `DATABASE_URL`.

## 2. Draft

Write `<date>.json` from the raw file: with Claude in a chat, or by hand. The
format is in `src/updates/update-file.ts`. The usual rules:

| On GitHub | On the board |
| --- | --- |
| first commit on a branch naming the task | To do → In progress, set `branch` |
| PR opened (not draft) | → Review, set `pr` |
| PR merged into `stage` | → Stage |
| PR merged into `main` | → Done |
| CI failed on the task's branch | event with `isProblem`, task stays put |
| someone says they're stuck | `blockedReason`, column unchanged |

Tasks are matched by `code` (A2, B7…), which branches and PR titles mention.
A task without a code yet is matched by `id` the first time, and the update
gives it one. Each event has a `key` such as `github:pr:121:opened`, so the
same event is never logged twice.

## 3. Preview, then apply

```powershell
npm run updates:apply -- updates/2026-12-11.json --dry-run
```

Shows every change and writes nothing. If it lists problems (an unknown person,
a code used twice), fix the file and preview again. When it looks right:

```powershell
npm run updates:apply -- updates/2026-12-11.json
```

All of it is written in one transaction, recorded in `update_runs`. The next
scan starts where this one ended. Applying the same file again changes nothing.

## Files

- `config.json`: repo to scan, and GitHub login → person's name.
- `raw/`: scan output, one per day. Kept as the record of what GitHub said.
- `<date>.json`: the update that was applied that day.
