/**
 * What the phone app shows, in one read: the active sprint, its tasks with
 * subtasks and GitHub details, the activity log, and the burndown.
 * Shaped exactly as mobile/lib/api.dart reads it.
 */
import { desc, eq } from 'drizzle-orm';
import type { Db } from './db/client';
import * as s from './db/schema';

const STATUS: Record<string, string> = {
  todo: 'todo', in_progress: 'inProgress', review: 'review', stage: 'stage', done: 'done',
};
const FINISHED = new Set(['stage', 'done']);
const DAY = 864e5;

export async function sprintFeed(db: Db, boardName: string, now = new Date()) {
  const [people, sprints, allTasks] = await Promise.all([
    db.select().from(s.people),
    db.select().from(s.sprints),
    db.select().from(s.tasks).orderBy(s.tasks.code),
  ]);
  const sprint = sprints.find((x) => x.isActive) ?? null;

  // With no sprint yet, show every task as a one-day "Backlog".
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const start = sprint ? new Date(`${sprint.startDate}T00:00:00Z`) : today;
  const days = sprint?.days ?? 1;
  const end = new Date(start.getTime() + (days - 1) * DAY);
  const day = Math.min(Math.max(Math.floor((today.getTime() - start.getTime()) / DAY) + 1, 1), days);

  const inSprint = sprint ? allTasks.filter((t) => t.sprintId === sprint.id) : allTasks;
  const top = inSprint.filter((t) => !t.parentCode);
  const owner = (id: string | null) => people.find((p) => p.id === id)?.name ?? 'Unassigned';

  const activity = await db
    .select()
    .from(s.events)
    .where(sprint ? eq(s.events.sprintId, sprint.id) : undefined)
    .orderBy(desc(s.events.happenedAt))
    .limit(50);

  // Points still open at the end of each day so far; null for days ahead.
  const total = top.reduce((n, t) => n + (t.points ?? 0), 0);
  const burndown: (number | null)[] = [];
  for (let i = 0; i <= days; i++) {
    if (i > day) {
      burndown.push(null);
      continue;
    }
    const cutoff = start.getTime() + i * DAY;
    const done = top
      .filter((t) => FINISHED.has(t.status) && (i === day || (t.finishedAt ?? now).getTime() < cutoff))
      .reduce((n, t) => n + (t.points ?? 0), 0);
    burndown.push(total - done);
  }

  return {
    project: boardName,
    sprint: {
      name: sprint?.name ?? 'Backlog',
      goal: sprint?.goal ?? null,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      day,
      days,
    },
    people: people.map((p) => p.name),
    tasks: top.map((t) => ({
      id: t.id,
      code: t.code,
      title: t.title,
      epic: t.epic ?? 'General',
      points: t.points ?? 0,
      status: STATUS[t.status],
      owner: owner(t.ownerId),
      due: t.due ? `${t.due}T00:00:00Z` : null,
      branch: t.branch,
      pr: t.prNumber
        ? {
            number: t.prNumber, title: t.prTitle ?? '', url: t.prUrl, target: t.prTarget ?? '',
            summary: t.prSummary ?? '', added: t.prAdded ?? 0, removed: t.prRemoved ?? 0,
          }
        : null,
      blockedReason: t.blockedReason,
      subtasks: inSprint
        .filter((x) => x.parentCode === t.code)
        .map((x) => ({ title: x.title, done: FINISHED.has(x.status) })),
    })),
    activity: activity.map((e) => ({
      source: e.source,
      before: e.before,
      emphasis: e.emphasis,
      after: e.after,
      detail: e.detail ?? '',
      at: e.happenedAt.toISOString(),
      isProblem: e.isProblem,
    })),
    burndown,
  };
}
