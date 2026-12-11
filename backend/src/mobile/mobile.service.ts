import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../db/schema';
import { DRIZZLE } from '../database/database.provider';

type Db = PostgresJsDatabase<typeof schema>;

/** Board column → the status names the phone app uses. */
const STATUS: Record<string, string> = {
  new: 'todo',
  active: 'inProgress',
  review: 'review',
  staging: 'stage',
  deployed: 'done',
};
const FINISHED = new Set(['staging', 'deployed']);
const DAY = 24 * 60 * 60 * 1000;

/**
 * Everything the view-only phone app shows, in one read: the active sprint,
 * its tasks with subtasks and GitHub details, the activity log, and the
 * burndown. Shaped for the app, so the app does no joining of its own.
 */
@Injectable()
export class MobileService {
  constructor(@Inject(DRIZZLE) private readonly db: Db) {}

  async sprint(projectId?: string) {
    const sprint = await this.db.query.sprints.findFirst({
      where: projectId
        ? and(eq(schema.sprints.projectId, projectId), eq(schema.sprints.isActive, true))
        : eq(schema.sprints.isActive, true),
      orderBy: [desc(schema.sprints.startDate)],
      with: { project: true, deliverables: true },
    });
    if (!sprint) throw new NotFoundException('No active sprint');

    const rows = await this.db.query.tasks.findMany({
      where: eq(schema.tasks.sprintId, sprint.id),
      with: { assignee: true },
      orderBy: (t, { asc }) => [asc(t.createdAt)],
    });
    const events = await this.db.query.taskEvents.findMany({
      where: eq(schema.taskEvents.sprintId, sprint.id),
      orderBy: [desc(schema.taskEvents.happenedAt)],
      limit: 50,
    });
    const members = await this.db
      .select({ name: schema.user.name })
      .from(schema.projectMembers)
      .innerJoin(schema.user, eq(schema.user.id, schema.projectMembers.userId))
      .where(eq(schema.projectMembers.projectId, sprint.projectId));

    const top = rows.filter((t) => !t.parentId);
    const epic = (id: string | null) => sprint.deliverables.find((d) => d.id === id)?.text ?? 'General';

    // When each finished task finished: completedAt, else its latest event.
    const finishedIds = top.filter((t) => FINISHED.has(t.column)).map((t) => t.id);
    const lastEvent = new Map<string, Date>();
    if (finishedIds.length) {
      const evs = await this.db
        .select({ taskId: schema.taskEvents.taskId, at: schema.taskEvents.happenedAt })
        .from(schema.taskEvents)
        .where(inArray(schema.taskEvents.taskId, finishedIds));
      for (const e of evs) {
        const prev = lastEvent.get(e.taskId!);
        if (!prev || e.at > prev) lastEvent.set(e.taskId!, e.at);
      }
    }

    const start = startOfDay(sprint.startDate);
    const days = sprint.durationWeeks * 7;
    const end = new Date(start.getTime() + (days - 1) * DAY);
    const today = Math.floor((startOfDay(new Date()).getTime() - start.getTime()) / DAY) + 1;
    const day = Math.min(Math.max(today, 1), days);

    // Points still open at the end of each day so far; null for days ahead.
    const total = top.reduce((s, t) => s + (t.points ?? 0), 0);
    const burndown: (number | null)[] = [];
    for (let i = 0; i <= days; i++) {
      if (i > day) {
        burndown.push(null);
        continue;
      }
      const cutoff = start.getTime() + i * DAY;
      const done = top
        .filter((t) => FINISHED.has(t.column))
        .filter((t) => (t.completedAt ?? lastEvent.get(t.id) ?? new Date()).getTime() < cutoff || i === day)
        .reduce((s, t) => s + (t.points ?? 0), 0);
      burndown.push(total - done);
    }

    return {
      project: sprint.project.name,
      sprint: {
        name: sprint.name,
        goal: sprint.goal,
        startDate: start.toISOString(),
        endDate: end.toISOString(),
        day,
        days,
      },
      people: [...new Set([...members.map((m) => m.name), ...top.map((t) => t.assignee?.name).filter(Boolean)])],
      tasks: top.map((t) => ({
        id: t.id,
        code: t.code ?? t.id.slice(0, 4).toUpperCase(),
        title: t.title,
        epic: epic(t.deliverableId),
        points: t.points ?? 0,
        status: STATUS[t.column],
        owner: t.assignee?.name ?? 'Unassigned',
        due: t.deadline?.toISOString() ?? null,
        branch: t.branch,
        pr: t.prNumber
          ? {
              number: t.prNumber,
              title: t.prTitle ?? '',
              url: t.prUrl,
              target: t.prTarget ?? '',
              summary: t.prSummary ?? '',
              added: t.prAdded ?? 0,
              removed: t.prRemoved ?? 0,
            }
          : null,
        blockedReason: t.blockedReason,
        subtasks: rows
          .filter((s) => s.parentId === t.id)
          .map((s) => ({ title: s.title, done: s.column === 'deployed' })),
      })),
      activity: events.map((e) => ({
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
}

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
