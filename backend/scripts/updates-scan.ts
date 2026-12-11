/**
 * Step 1 of the daily update: collect what happened on GitHub since the last
 * applied update, next to the board as it stands, into one raw file.
 *
 *   npm run updates:scan
 *   npm run updates:scan -- --since 2026-12-01
 *
 * Writes updates/raw/<today>.json. Nothing in the database changes. Claude
 * reads the raw file with you and drafts updates/<today>.json from it.
 *
 * Needs the GitHub CLI signed in (`gh auth status`) and DATABASE_URL.
 */
import { execFileSync } from 'child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { and, desc, eq } from 'drizzle-orm';
import { db, queryClient } from '../src/db/db';
import * as schema from '../src/db/schema';

const UPDATES = join(__dirname, '..', 'updates');
const CODE = /\b([A-Z]{1,3}\d{1,3})\b/g;

interface Config {
  project?: string;
  repo: string;
  /** GitHub login → QueenPM @username, so authors can be named. */
  people?: Record<string, string>;
}

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

function gh<T = any>(args: string[]): T {
  const out = execFileSync('gh', args, { encoding: 'utf-8', maxBuffer: 50 * 1024 * 1024 });
  return JSON.parse(out || 'null');
}

function codesIn(...texts: (string | null | undefined)[]) {
  const found = new Set<string>();
  for (const t of texts) for (const m of (t ?? '').matchAll(CODE)) found.add(m[1]);
  return [...found];
}

async function main() {
  const config: Config = JSON.parse(readFileSync(join(UPDATES, 'config.json'), 'utf-8'));
  const repo = arg('repo') ?? config.repo;

  // ── The board ──
  const projectKey = arg('project') ?? config.project;
  const sprint = await db.query.sprints.findFirst({
    where: eq(schema.sprints.isActive, true),
    with: { project: true, deliverables: true },
    orderBy: [desc(schema.sprints.startDate)],
  });
  const project = projectKey
    ? (await db.select().from(schema.projects)).find((p) => p.id === projectKey || p.name === projectKey)
    : sprint?.project;
  if (!project) throw new Error(`No project ${projectKey ? `"${projectKey}"` : 'with an active sprint'}.`);

  const activeSprint = await db.query.sprints.findFirst({
    where: and(eq(schema.sprints.projectId, project.id), eq(schema.sprints.isActive, true)),
    with: { deliverables: true },
  });
  const users = await db.select().from(schema.user);
  const nameOf = (id: string | null) => users.find((u) => u.id === id)?.name ?? null;
  const tasks = await db.select().from(schema.tasks).where(eq(schema.tasks.projectId, project.id));
  const [lastRun] = await db
    .select()
    .from(schema.updateRuns)
    .where(eq(schema.updateRuns.projectId, project.id))
    .orderBy(desc(schema.updateRuns.appliedAt))
    .limit(1);

  const until = new Date();
  const since = arg('since')
    ? new Date(arg('since')!)
    : lastRun?.scannedUntil ?? new Date(until.getTime() - 7 * 24 * 60 * 60 * 1000);
  const sinceIso = since.toISOString();
  console.log(`Scanning ${repo} since ${sinceIso.slice(0, 16).replace('T', ' ')}${lastRun ? ' (last update)' : ''}…`);

  // ── GitHub ──
  const prs = gh<any[]>([
    'pr', 'list', '--repo', repo, '--state', 'all', '--limit', '100',
    '--search', `updated:>=${sinceIso.slice(0, 10)}`,
    '--json', 'number,title,url,state,isDraft,headRefName,baseRefName,author,additions,deletions,createdAt,mergedAt,closedAt,updatedAt,reviewDecision,statusCheckRollup',
  ]);

  const branches = gh<any[]>(['api', `repos/${repo}/branches?per_page=100`]).map((b) => b.name as string);
  const commits = new Map<string, any>();
  for (const branch of branches) {
    const list = gh<any[]>(['api', `repos/${repo}/commits?sha=${encodeURIComponent(branch)}&since=${sinceIso}&per_page=50`]);
    for (const c of list ?? []) {
      const seen = commits.get(c.sha);
      if (seen) seen.branches.push(branch);
      else
        commits.set(c.sha, {
          sha: c.sha.slice(0, 7),
          branches: [branch],
          author: c.author?.login ?? c.commit.author?.name,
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
    // No Actions on the repo; leave CI empty.
  }

  // ── Hints linking GitHub to tasks (the draft still decides) ──
  const byCode = new Map(tasks.filter((t) => t.code).map((t) => [t.code!, t]));
  const hint = (codes: string[], branch?: string, pr?: number) => {
    const linked = new Set(codes.filter((c) => byCode.has(c)));
    for (const t of tasks) {
      if ((branch && t.branch === branch) || (pr && t.prNumber === pr)) linked.add(t.code ?? t.id);
    }
    return [...linked];
  };
  const person = (login?: string) => (login && config.people?.[login]) || login;

  const raw = {
    scannedAt: until.toISOString(),
    scannedFrom: sinceIso,
    scannedUntil: until.toISOString(),
    repo,
    project: { id: project.id, name: project.name },
    sprint: activeSprint
      ? { name: activeSprint.name, startDate: activeSprint.startDate, weeks: activeSprint.durationWeeks, deliverables: activeSprint.deliverables.map((d) => d.text) }
      : null,
    lastRun: lastRun ? { appliedAt: lastRun.appliedAt, summary: lastRun.summary } : null,
    people: users.filter((u) => !u.isAi).map((u) => ({ name: u.name, username: u.username })),
    board: tasks.map((t) => ({
      id: t.id,
      code: t.code,
      title: t.title,
      column: t.column,
      owner: nameOf(t.assigneeId),
      points: t.points,
      branch: t.branch,
      pr: t.prNumber,
      blocked: t.blockedReason,
      parent: tasks.find((p) => p.id === t.parentId)?.code ?? null,
      inSprint: t.sprintId === activeSprint?.id,
    })),
    github: {
      pullRequests: prs.map((p) => {
        const checks = (p.statusCheckRollup ?? []) as any[];
        const passed = checks.filter((c) => ['SUCCESS', 'NEUTRAL', 'SKIPPED'].includes(c.conclusion ?? c.state)).length;
        const failed = checks.filter((c) => ['FAILURE', 'ERROR', 'TIMED_OUT', 'CANCELLED'].includes(c.conclusion ?? c.state));
        return {
          number: p.number,
          title: p.title,
          url: p.url,
          state: p.state,
          draft: p.isDraft,
          branch: p.headRefName,
          target: p.baseRefName,
          author: person(p.author?.login),
          added: p.additions,
          removed: p.deletions,
          createdAt: p.createdAt,
          mergedAt: p.mergedAt,
          closedAt: p.closedAt,
          review: p.reviewDecision || null,
          checks: { total: checks.length, passed, failed: failed.map((c) => c.name ?? c.context) },
          tasks: hint(codesIn(p.title, p.headRefName), p.headRefName, p.number),
        };
      }),
      commits: [...commits.values()]
        .sort((a, b) => (a.at < b.at ? 1 : -1))
        .map((c) => ({ ...c, author: person(c.author), tasks: hint(codesIn(c.message, ...c.branches), c.branches[0]) })),
      ci: runs.map((r) => ({
        id: r.databaseId,
        name: r.name,
        branch: r.headBranch,
        event: r.event,
        status: r.status,
        conclusion: r.conclusion,
        at: r.createdAt,
        url: r.url,
        tasks: hint(codesIn(r.headBranch), r.headBranch),
      })),
    },
  };

  const day = until.toISOString().slice(0, 10);
  mkdirSync(join(UPDATES, 'raw'), { recursive: true });
  const out = join(UPDATES, 'raw', `${day}.json`);
  writeFileSync(out, JSON.stringify(raw, null, 2) + '\n');

  const draft = join(UPDATES, `${day}.json`);
  console.log(
    [
      `Project: ${project.name}${activeSprint ? ` · ${activeSprint.name}` : ' · no active sprint'}`,
      `Board: ${tasks.length} tasks (${tasks.filter((t) => t.code).length} with codes)`,
      `GitHub: ${raw.github.pullRequests.length} PRs, ${raw.github.commits.length} commits, ${raw.github.ci.length} CI runs`,
      `Wrote updates/raw/${day}.json`,
      existsSync(draft) ? `A draft already exists: updates/${day}.json` : `Next: draft updates/${day}.json from it.`,
    ].join('\n'),
  );
}

main()
  .catch((e) => {
    console.error(e.message ?? e);
    process.exitCode = 1;
  })
  .finally(() => queryClient.end());
