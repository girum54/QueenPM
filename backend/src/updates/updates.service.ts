import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../db/schema';
import { DRIZZLE } from '../database/database.provider';
import { UpdateFile, UpdateTask, validateUpdateFile } from './update-file';

type Db = PostgresJsDatabase<typeof schema>;
type TaskRow = typeof schema.tasks.$inferSelect;
type TaskInsert = typeof schema.tasks.$inferInsert;

export interface TaskChange {
  code: string;
  title: string;
  changes: string[]; // "column: active → review"
}

export interface UpdateResult {
  dryRun: boolean;
  project?: string;
  sprint?: string | null;
  /** Anything here means nothing was written. */
  problems: string[];
  created: TaskChange[];
  changed: TaskChange[];
  unchanged: number;
  eventsNew: number;
  eventsAlreadyApplied: number;
  runId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Applies a daily update file to the board: task columns, owners, PRs,
 * blocked flags, and the activity log.
 *
 * Always works out the full set of changes first. With dryRun nothing is
 * written; otherwise everything is written in one transaction, so an update
 * is either applied whole or not at all.
 */
@Injectable()
export class UpdatesService {
  constructor(@Inject(DRIZZLE) private readonly db: Db) {}

  async apply(file: UpdateFile, opts: { dryRun: boolean; fileName?: string }): Promise<UpdateResult> {
    const result: UpdateResult = {
      dryRun: opts.dryRun,
      problems: validateUpdateFile(file),
      created: [],
      changed: [],
      unchanged: 0,
      eventsNew: 0,
      eventsAlreadyApplied: 0,
    };
    if (result.problems.length) return result;

    // ── Load what the update refers to ──
    const project = await this.db.query.projects.findFirst({
      where: UUID.test(file.project)
        ? eq(schema.projects.id, file.project)
        : eq(schema.projects.name, file.project),
    });
    if (!project) {
      result.problems.push(`No project "${file.project}".`);
      return result;
    }
    result.project = project.name;

    const sprint = await this.db.query.sprints.findFirst({
      where: and(eq(schema.sprints.projectId, project.id), eq(schema.sprints.isActive, true)),
      with: { deliverables: true },
    });
    result.sprint = sprint?.name ?? null;

    const existing = await this.db.query.tasks.findMany({
      where: eq(schema.tasks.projectId, project.id),
    });
    const users = await this.db.select().from(schema.user);

    const byId = new Map(existing.map((t) => [t.id, t]));
    const byCode = new Map(existing.filter((t) => t.code).map((t) => [t.code!, t]));
    const fileCodes = new Set((file.tasks ?? []).map((t) => t.code).filter(Boolean));

    const findUser = (who: string) => {
      const w = who.trim().toLowerCase().replace(/^@/, '');
      return users.find(
        (u) =>
          u.username?.toLowerCase().replace(/^@/, '') === w ||
          u.email.toLowerCase() === w ||
          u.name.toLowerCase() === w,
      );
    };
    const userName = (id: string | null) => users.find((u) => u.id === id)?.name ?? 'nobody';
    const deliverableText = (id: string | null) =>
      sprint?.deliverables.find((d) => d.id === id)?.text ?? 'none';

    // ── Work out task changes ──
    const inserts: { values: TaskInsert; parentCode?: string }[] = [];
    const updates: { id: string; set: Partial<TaskInsert>; parentCode?: string }[] = [];

    for (const u of file.tasks ?? []) {
      const label = u.code ?? u.id!;
      const current: TaskRow | undefined = u.id ? byId.get(u.id) : byCode.get(u.code!);

      if (u.id && !current) {
        result.problems.push(`${label}: no task with id ${u.id} in ${project.name}.`);
        continue;
      }
      if (u.id && u.code && byCode.has(u.code) && byCode.get(u.code)!.id !== u.id) {
        result.problems.push(`${label}: code ${u.code} already belongs to "${byCode.get(u.code)!.title}".`);
        continue;
      }
      if (!current && !u.title) {
        result.problems.push(`${label}: new task needs a "title".`);
        continue;
      }

      const set: Partial<TaskInsert> = {};
      const changes: string[] = [];
      const note = (field: string, from: unknown, to: unknown) => {
        if (current) changes.push(`${field}: ${show(from)} → ${show(to)}`);
        else if (to != null) changes.push(`${field}: ${show(to)}`);
      };
      const simple = <K extends keyof TaskRow & keyof TaskInsert>(key: K, value: TaskInsert[K] | undefined, field = key as string) => {
        if (value === undefined) return;
        const before = current ? current[key] : null;
        if (!current || !same(before, value)) {
          (set as any)[key] = value;
          note(field, before, value);
        }
      };

      if (u.code && (!current || current.code !== u.code)) {
        set.code = u.code;
        if (current) changes.push(`code: ${show(current.code)} → ${u.code}`);
      }
      simple('title', u.title);
      simple('description', u.description);
      simple('column', u.column);
      simple('points', u.points);
      simple('branch', u.branch);
      simple('blockedReason', u.blockedReason, 'blocked');
      if (u.deadline !== undefined) simple('deadline', u.deadline ? new Date(u.deadline) : null);

      if (u.column !== undefined && (!current || current.column !== u.column)) {
        if (u.column === 'deployed' && !current?.completedAt) set.completedAt = new Date();
        if (u.column !== 'deployed' && current?.completedAt) set.completedAt = null;
      }

      if (u.assignee !== undefined) {
        const person = u.assignee === null ? null : findUser(u.assignee);
        if (u.assignee !== null && !person) {
          result.problems.push(`${label}: no user "${u.assignee}" (use @username, email or name).`);
        } else if (!current || current.assigneeId !== (person?.id ?? null)) {
          set.assigneeId = person?.id ?? null;
          note('owner', userName(current?.assigneeId ?? null), person?.name ?? 'nobody');
        }
      }

      if (u.deliverable !== undefined) {
        const d = u.deliverable === null ? null : sprint?.deliverables.find((x) => x.text === u.deliverable);
        if (u.deliverable !== null && !d) {
          result.problems.push(`${label}: no deliverable "${u.deliverable}" in the active sprint.`);
        } else if (!current || current.deliverableId !== (d?.id ?? null)) {
          set.deliverableId = d?.id ?? null;
          note('epic', deliverableText(current?.deliverableId ?? null), d?.text ?? 'none');
        }
      }

      let parentCode: string | undefined;
      if (u.parent !== undefined && u.parent !== null) {
        if (!byCode.has(u.parent) && !fileCodes.has(u.parent)) {
          result.problems.push(`${label}: parent ${u.parent} doesn't exist.`);
        } else {
          parentCode = u.parent;
          const currentParent = existing.find((t) => t.id === current?.parentId)?.code;
          if (currentParent !== u.parent) note('parent', currentParent ?? 'none', u.parent);
        }
      } else if (u.parent === null && current?.parentId) {
        set.parentId = null;
        note('parent', existing.find((t) => t.id === current.parentId)?.code ?? '?', 'none');
      }

      if (u.pr !== undefined) {
        const pr = prColumns(u);
        const prChanged = (Object.keys(pr) as (keyof typeof pr)[]).some(
          (k) => !current || !same(current[k], pr[k]),
        );
        if (prChanged) {
          Object.assign(set, pr);
          if (u.pr === null) note('PR', current?.prNumber ? `#${current.prNumber}` : 'none', 'none');
          else if (current?.prNumber === u.pr.number) changes.push(`PR #${u.pr.number}: ${u.pr.summary ?? 'details updated'}`);
          else note('PR', current?.prNumber ? `#${current.prNumber}` : 'none', `#${u.pr.number} ${u.pr.title ?? ''}`.trim());
        }
      }

      const title = u.title ?? current?.title ?? '';
      if (!current) {
        inserts.push({
          values: {
            ...set,
            title,
            projectId: project.id,
            sprintId: sprint?.id ?? null,
            createdBy: 'ai',
          } as TaskInsert,
          parentCode,
        });
        result.created.push({ code: label, title, changes });
      } else if (changes.length) {
        updates.push({ id: current.id, set, parentCode });
        result.changed.push({ code: label, title, changes });
      } else {
        result.unchanged++;
      }
    }

    // ── Work out events ──
    const events = file.events ?? [];
    const knownKeys = events.length
      ? await this.db
          .select({ key: schema.taskEvents.externalKey })
          .from(schema.taskEvents)
          .where(inArray(schema.taskEvents.externalKey, events.map((e) => e.key)))
      : [];
    const known = new Set(knownKeys.map((k) => k.key));
    for (const e of events) {
      if (e.task && !byCode.has(e.task) && !byId.has(e.task) && !fileCodes.has(e.task)) {
        result.problems.push(`event ${e.key}: task ${e.task} doesn't exist.`);
      }
    }
    const newEvents = events.filter((e) => !known.has(e.key));
    result.eventsNew = newEvents.length;
    result.eventsAlreadyApplied = events.length - newEvents.length;

    if (result.problems.length || opts.dryRun) return result;

    // ── Write it all, or nothing ──
    await this.db.transaction(async (tx) => {
      const codeToId = new Map(existing.filter((t) => t.code).map((t) => [t.code!, t.id]));

      for (const ins of inserts) {
        const [row] = await tx.insert(schema.tasks).values(ins.values).returning({ id: schema.tasks.id });
        if (ins.values.code) codeToId.set(ins.values.code, row.id);
        (ins as any).id = row.id;
      }
      for (const up of updates) {
        if (up.set.code) codeToId.set(up.set.code, up.id);
        if (Object.keys(up.set).length) {
          await tx.update(schema.tasks).set(up.set).where(eq(schema.tasks.id, up.id));
        }
      }
      // Parents last, once every task in the file has an id.
      for (const t of [...inserts.map((i) => ({ id: (i as any).id, parentCode: i.parentCode })), ...updates]) {
        if (t.parentCode) {
          await tx
            .update(schema.tasks)
            .set({ parentId: codeToId.get(t.parentCode) })
            .where(eq(schema.tasks.id, t.id));
        }
      }

      if (newEvents.length) {
        await tx
          .insert(schema.taskEvents)
          .values(
            newEvents.map((e) => ({
              projectId: project.id,
              sprintId: sprint?.id ?? null,
              taskId: e.task ? (codeToId.get(e.task) ?? (byId.has(e.task) ? e.task : null)) : null,
              source: e.source,
              before: e.before ?? '',
              emphasis: e.emphasis,
              after: e.after ?? '',
              detail: e.detail ?? null,
              isProblem: e.isProblem ?? false,
              happenedAt: new Date(e.at),
              externalKey: e.key,
            })),
          )
          .onConflictDoNothing({ target: schema.taskEvents.externalKey });
      }

      const [run] = await tx
        .insert(schema.updateRuns)
        .values({
          projectId: project.id,
          repo: file.repo,
          scannedFrom: file.scannedFrom ? new Date(file.scannedFrom) : null,
          scannedUntil: new Date(file.scannedUntil),
          fileName: opts.fileName ?? null,
          summary: file.summary ?? null,
          taskChanges: result.created.length + result.changed.length,
          eventsAdded: newEvents.length,
        })
        .returning({ id: schema.updateRuns.id });
      result.runId = run.id;
    });

    return result;
  }

  /** Past runs, newest first. The newest one's scannedUntil is where the next scan starts. */
  listRuns(projectId: string) {
    return this.db.query.updateRuns.findMany({
      where: eq(schema.updateRuns.projectId, projectId),
      orderBy: [desc(schema.updateRuns.appliedAt)],
      limit: 30,
    });
  }
}

function prColumns(u: UpdateTask) {
  const pr = u.pr;
  return {
    prNumber: pr?.number ?? null,
    prTitle: pr?.title ?? null,
    prUrl: pr?.url ?? null,
    prTarget: pr?.target ?? null,
    prSummary: pr?.summary ?? null,
    prAdded: pr?.added ?? null,
    prRemoved: pr?.removed ?? null,
  };
}

function same(a: unknown, b: unknown) {
  if (a instanceof Date || b instanceof Date) {
    return a != null && b != null && new Date(a as any).getTime() === new Date(b as any).getTime();
  }
  return (a ?? null) === (b ?? null);
}

function show(v: unknown): string {
  if (v == null || v === '') return 'none';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

/** Plain-text report of a result, for the terminal and for the chat. */
export function formatResult(r: UpdateResult): string {
  const lines: string[] = [];
  const head = r.dryRun ? 'Preview (nothing written)' : 'Applied';
  lines.push(`${head}: ${r.project ?? '?'}${r.sprint ? ` · ${r.sprint}` : ''}`);
  if (r.problems.length) {
    lines.push('', 'Problems, so nothing was written:');
    r.problems.forEach((p) => lines.push(`  ✗ ${p}`));
    return lines.join('\n');
  }
  if (r.created.length) {
    lines.push('', `New tasks (${r.created.length}):`);
    r.created.forEach((t) => lines.push(`  + ${t.code}  ${t.title}`, ...t.changes.map((c) => `      ${c}`)));
  }
  if (r.changed.length) {
    lines.push('', `Changed (${r.changed.length}):`);
    r.changed.forEach((t) => lines.push(`  ~ ${t.code}  ${t.title}`, ...t.changes.map((c) => `      ${c}`)));
  }
  lines.push(
    '',
    `Unchanged tasks: ${r.unchanged}`,
    `Activity: ${r.eventsNew} new${r.eventsAlreadyApplied ? `, ${r.eventsAlreadyApplied} already in the log` : ''}`,
  );
  if (r.runId) lines.push(`Run ${r.runId}`);
  return lines.join('\n');
}
