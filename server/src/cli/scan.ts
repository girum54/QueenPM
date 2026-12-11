/**
 * Collects what happened on GitHub since the last applied update, next to
 * the board as it stands, into updates/raw/<date>.json. Writes nothing to
 * the database.
 *
 *   npm run updates:scan
 *   npm run updates:scan -- --since 2026-12-01
 *
 * Needs the GitHub CLI signed in (`gh auth status`).
 */
import { execFileSync } from 'child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { desc } from 'drizzle-orm';
import { db, sql } from '../db/client';
import * as s from '../db/schema';

const UPDATES = join(__dirname, '../../updates');
const CODE = /\b([A-Z]{1,3}\d{1,3})\b/g;

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

function gh<T = any>(args: string[]): T {
  const out = execFileSync('gh', args, { encoding: 'utf-8', maxBuffer: 50 * 1024 * 1024 });
  return JSON.parse(out || 'null');
}

const codesIn = (...texts: (string | null | undefined)[]) => {
  const found = new Set<string>();
  for (const t of texts) for (const m of (t ?? '').matchAll(CODE)) found.add(m[1]);
  return [...found];
};

async function main() {
  const config = JSON.parse(readFileSync(join(UPDATES, 'config.json'), 'utf-8')) as { repo: string };
  const repo = arg('repo') ?? config.repo;

  const [people, sprints, tasks, [lastRun]] = await Promise.all([
    db.select().from(s.people),
    db.select().from(s.sprints),
    db.select().from(s.tasks),
    db.select().from(s.updateRuns).orderBy(desc(s.updateRuns.appliedAt)).limit(1),
  ]);
  const nameOf = (id: string | null) => people.find((p) => p.id === id)?.name ?? null;
  const loginToName = new Map(people.filter((p) => p.githubLogin).map((p) => [p.githubLogin!, p.name]));
  const who = (login?: string | null) => (login ? loginToName.get(login) ?? `@${login}` : null);

  const until = new Date();
  const since = arg('since')
    ? new Date(arg('since')!)
    : lastRun?.scannedUntil ?? new Date(until.getTime() - 7 * 864e5);
  const sinceIso = since.toISOString();
  console.log(`Scanning ${repo} since ${sinceIso.slice(0, 16).replace('T', ' ')} UTC${lastRun ? ' (last update)' : ''}…`);

  // ── GitHub ──
  const prs = gh<any[]>([
    'pr', 'list', '--repo', repo, '--state', 'all', '--limit', '100',
    '--search', `updated:>=${sinceIso.slice(0, 10)}`,
    '--json', 'number,title,url,state,isDraft,headRefName,baseRefName,author,additions,deletions,createdAt,mergedAt,closedAt,reviewDecision,statusCheckRollup',
  ]);
  const branches = gh<any[]>(['api', `repos/${repo}/branches?per_page=100`]).map((b) => b.name as string);
  const commits = new Map<string, any>();
  for (const branch of branches) {
    const list = gh<any[]>(['api', `repos/${repo}/commits?sha=${encodeURIComponent(branch)}&since=${sinceIso}&per_page=50`]);
    for (const c of list ?? []) {
      const seen = commits.get(c.sha);
      if (seen) seen.branches.push(branch);
      else commits.set(c.sha, {
        sha: c.sha.slice(0, 7),
        branches: [branch],
        author: who(c.author?.login) ?? c.commit.author?.name,
        at: c.commit.author?.date,
        message: c.commit.message.split('\n')[0],
      });
    }
  }
  let runs: any[] = [];
  try {
    runs = gh<any[]>([
      'run', 'list', '--repo', repo, '--limit', '50', '--created', `>=${sinceIso.slice(0, 10)}`,
      '--json', 'databaseId,name,headBranch,event,status,conclusion,createdAt,url',
    ]);
  } catch {
    // No GitHub Actions on the repo.
  }

  // Which tasks each item probably belongs to; the draft still decides.
  const link = (codes: string[], branch?: string, pr?: number) => {
    const found = new Set(codes.filter((c) => tasks.some((t) => t.code === c)));
    for (const t of tasks) if ((branch && t.branch === branch) || (pr && t.prNumber === pr)) found.add(t.code);
    return [...found];
  };

  const raw = {
    repo,
    scannedFrom: sinceIso,
    scannedUntil: until.toISOString(),
    lastRun: lastRun ? { appliedAt: lastRun.appliedAt, summary: lastRun.summary } : null,
    board: {
      sprint: sprints.find((x) => x.isActive) ?? null,
      people: people.map((p) => ({ name: p.name, github: p.githubLogin })),
      tasks: tasks.map((t) => ({
        code: t.code, title: t.title, status: t.status, owner: nameOf(t.ownerId), points: t.points,
        epic: t.epic, parent: t.parentCode, branch: t.branch, pr: t.prNumber, blocked: t.blockedReason,
      })),
    },
    github: {
      branches,
      pullRequests: prs.map((p) => {
        const checks = (p.statusCheckRollup ?? []) as any[];
        const state = (c: any) => c.conclusion ?? c.state;
        return {
          number: p.number, title: p.title, url: p.url, state: p.state, draft: p.isDraft,
          branch: p.headRefName, target: p.baseRefName, author: who(p.author?.login),
          added: p.additions, removed: p.deletions,
          createdAt: p.createdAt, mergedAt: p.mergedAt, closedAt: p.closedAt, review: p.reviewDecision || null,
          checks: {
            total: checks.length,
            passed: checks.filter((c) => ['SUCCESS', 'NEUTRAL', 'SKIPPED'].includes(state(c))).length,
            failed: checks.filter((c) => ['FAILURE', 'ERROR', 'TIMED_OUT', 'CANCELLED'].includes(state(c))).map((c) => c.name ?? c.context),
          },
          tasks: link(codesIn(p.title, p.headRefName), p.headRefName, p.number),
        };
      }),
      commits: [...commits.values()]
        .sort((a, b) => (a.at < b.at ? 1 : -1))
        .map((c) => ({ ...c, tasks: link(codesIn(c.message, ...c.branches), c.branches[0]) })),
      ci: runs.map((r) => ({
        id: r.databaseId, name: r.name, branch: r.headBranch, event: r.event, status: r.status,
        conclusion: r.conclusion, at: r.createdAt, url: r.url, tasks: link(codesIn(r.headBranch), r.headBranch),
      })),
    },
  };

  const day = until.toISOString().slice(0, 10);
  mkdirSync(join(UPDATES, 'raw'), { recursive: true });
  writeFileSync(join(UPDATES, 'raw', `${day}.json`), JSON.stringify(raw, null, 2) + '\n');
  console.log([
    `Board: ${tasks.length} tasks, ${people.length} people, sprint: ${raw.board.sprint?.name ?? 'none yet'}`,
    `GitHub: ${prs.length} PRs, ${commits.size} commits on ${branches.length} branches, ${runs.length} CI runs`,
    `Wrote updates/raw/${day}.json`,
    existsSync(join(UPDATES, `${day}.json`)) ? `A draft exists: updates/${day}.json` : `Next: draft updates/${day}.json`,
  ].join('\n'));
}

main()
  .catch((e) => {
    console.error(e.message ?? e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
