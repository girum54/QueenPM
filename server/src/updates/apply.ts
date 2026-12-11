/**
 * Reads the board, plans the update, and (unless previewing) writes it all
 * in one transaction, with a row in update_runs.
 */
import { eq, inArray, ne } from 'drizzle-orm';
import type { Db } from '../db/client';
import * as s from '../db/schema';
import type { UpdateFile } from './file';
import { plan, type Plan } from './plan';

export async function loadBoard(db: Db, eventKeys: string[]) {
  const [people, sprints, tasks, keys] = await Promise.all([
    db.select().from(s.people),
    db.select().from(s.sprints),
    db.select().from(s.tasks),
    eventKeys.length
      ? db.select({ key: s.events.key }).from(s.events).where(inArray(s.events.key, eventKeys))
      : Promise.resolve([]),
  ]);
  return { people, sprints, tasks, eventKeys: new Set(keys.map((k) => k.key)) };
}

export async function runUpdate(db: Db, file: UpdateFile, opts: { apply: boolean; fileName?: string }) {
  const board = await loadBoard(db, (file.events ?? []).map((e) => e.key).filter(Boolean));
  const p = plan(file, board);
  if (p.problems.length || !opts.apply) return { plan: p, runId: null as string | null };

  const runId = await db.transaction(async (tx) => {
    // People first, so owners can be resolved.
    if (p.people.add.length) await tx.insert(s.people).values(p.people.add);
    for (const u of p.people.update) {
      await tx.update(s.people).set({ githubLogin: u.githubLogin }).where(eq(s.people.id, u.id));
    }
    const people = await tx.select().from(s.people);
    const ownerId = (name: string | null) => (name == null ? null : people.find((x) => x.name === name)!.id);

    // Sprint: create or update, then make it the only active one.
    let activeId = board.sprints.find((x) => x.isActive)?.id ?? null;
    if (p.sprint) {
      const values = { name: p.sprint.name, startDate: p.sprint.startDate, days: p.sprint.days, goal: p.sprint.goal, isActive: true };
      if (p.sprint.existingId) {
        await tx.update(s.sprints).set(values).where(eq(s.sprints.id, p.sprint.existingId));
        activeId = p.sprint.existingId;
      } else {
        activeId = (await tx.insert(s.sprints).values(values).returning({ id: s.sprints.id }))[0].id;
      }
      await tx.update(s.sprints).set({ isActive: false }).where(ne(s.sprints.id, activeId));
    }

    const withOwner = (set: Record<string, unknown>) => {
      const { ownerName, ...rest } = set;
      return 'ownerName' in set ? { ...rest, ownerId: ownerId(ownerName as string | null) } : rest;
    };
    for (const c of p.created) {
      await tx.insert(s.tasks).values({ ...withOwner(c.values), sprintId: activeId } as typeof s.tasks.$inferInsert);
    }
    for (const c of p.changed) {
      await tx.update(s.tasks).set({ ...withOwner(c.set), updatedAt: new Date() }).where(eq(s.tasks.id, c.id));
    }

    if (p.newEvents.length) {
      await tx
        .insert(s.events)
        .values(
          p.newEvents.map((e) => ({
            key: e.key,
            source: e.source,
            taskCode: e.task ?? null,
            sprintId: activeId,
            before: e.before ?? '',
            emphasis: e.emphasis,
            after: e.after ?? '',
            detail: e.detail ?? null,
            isProblem: e.isProblem ?? false,
            happenedAt: new Date(e.at),
          })),
        )
        .onConflictDoNothing({ target: s.events.key });
    }

    const [run] = await tx
      .insert(s.updateRuns)
      .values({
        repo: file.repo,
        scannedFrom: file.scannedFrom ? new Date(file.scannedFrom) : null,
        scannedUntil: new Date(file.scannedUntil),
        fileName: opts.fileName ?? null,
        summary: file.summary ?? null,
        taskChanges: p.created.length + p.changed.length,
        eventsAdded: p.newEvents.length,
      })
      .returning({ id: s.updateRuns.id });
    return run.id;
  });

  return { plan: p as Plan, runId };
}
