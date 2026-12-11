/**
 * Works out what an update file changes, from the board as it is now.
 * Pure: no database, so the preview is exactly what gets written.
 */
import type { FileTask, UpdateFile } from './file';
import { validate } from './file';

export interface Person { id: string; name: string; githubLogin: string | null }
export interface Sprint { id: string; name: string; startDate: string; days: number; goal: string | null; isActive: boolean }
export interface Task {
  id: string; code: string; title: string; description: string | null; status: string;
  epic: string | null; points: number | null; ownerId: string | null; sprintId: string | null;
  parentCode: string | null; due: string | null; branch: string | null;
  prNumber: number | null; prTitle: string | null; prUrl: string | null; prTarget: string | null;
  prSummary: string | null; prAdded: number | null; prRemoved: number | null;
  blockedReason: string | null; finishedAt: Date | null;
}

export interface Board {
  people: Person[];
  sprints: Sprint[];
  tasks: Task[];
  eventKeys: Set<string>;
}

export interface Line { code: string; title: string; changes: string[] }

export interface Plan {
  problems: string[];
  people: { add: { name: string; githubLogin: string | null }[]; update: { id: string; githubLogin: string | null }[] };
  sprint: { name: string; startDate: string; days: number; goal: string | null; existingId: string | null; change: string } | null;
  created: (Line & { values: Partial<Task> })[];
  changed: (Line & { id: string; set: Partial<Task> })[];
  unchanged: number;
  newEvents: NonNullable<UpdateFile['events']>;
  eventsAlready: number;
}

const FINISHED = new Set(['stage', 'done']);

export function plan(file: UpdateFile, board: Board, now = new Date()): Plan {
  const out: Plan = {
    problems: validate(file),
    people: { add: [], update: [] },
    sprint: null,
    created: [],
    changed: [],
    unchanged: 0,
    newEvents: [],
    eventsAlready: 0,
  };
  if (out.problems.length) return out;

  // ── People ──
  const known = [...board.people];
  for (const p of file.people ?? []) {
    const cur = known.find((k) => k.name.toLowerCase() === p.name.toLowerCase());
    const login = p.github === undefined ? cur?.githubLogin ?? null : p.github;
    if (!cur) {
      out.people.add.push({ name: p.name, githubLogin: login });
      known.push({ id: '', name: p.name, githubLogin: login });
    } else if (login !== cur.githubLogin) {
      out.people.update.push({ id: cur.id, githubLogin: login });
    }
  }
  const findPerson = (who: string) => {
    const w = who.toLowerCase().replace(/^@/, '');
    return known.find((k) => k.name.toLowerCase() === w || k.githubLogin?.toLowerCase() === w);
  };
  const nameOf = (id: string | null) => board.people.find((p) => p.id === id)?.name ?? 'nobody';

  // ── Sprint ──
  if (file.sprint) {
    const s = file.sprint;
    const cur = board.sprints.find((x) => x.name === s.name);
    const goal = s.goal ?? cur?.goal ?? null;
    const differs = !cur || cur.startDate !== s.start || cur.days !== s.days || cur.goal !== goal || !cur.isActive;
    if (differs) {
      out.sprint = {
        name: s.name, startDate: s.start, days: s.days, goal, existingId: cur?.id ?? null,
        change: cur ? `${s.name}: updated${cur.isActive ? '' : ', now the active sprint'}` : `${s.name}: new, ${s.start}, ${s.days} days, now the active sprint`,
      };
    }
  }

  // ── Tasks ──
  const byCode = new Map(board.tasks.map((t) => [t.code, t]));
  const fileCodes = new Set((file.tasks ?? []).map((t) => t.code));
  for (const u of file.tasks ?? []) {
    const cur = byCode.get(u.code);
    if (!cur && !u.title) {
      out.problems.push(`${u.code}: new task needs a "title".`);
      continue;
    }
    const set: Partial<Task> = {};
    const changes: string[] = [];
    const note = (field: string, from: unknown, to: unknown) =>
      changes.push(cur ? `${field}: ${show(from)} → ${show(to)}` : `${field}: ${show(to)}`);
    const field = <K extends keyof Task & keyof FileTask>(key: K, label = key as string) => {
      const v = u[key];
      if (v === undefined) return;
      const before = cur ? cur[key] : null;
      if (!cur || (before ?? null) !== (v ?? null)) {
        (set as any)[key] = v ?? null;
        if (cur ? true : v != null && key !== 'title') note(label, before, v);
      }
    };

    field('title');
    field('description');
    field('status');
    field('epic');
    field('points');
    field('due');
    field('branch');
    field('blockedReason', 'blocked');

    if (u.status !== undefined) {
      const wasDone = cur ? FINISHED.has(cur.status) : false;
      const isDone = FINISHED.has(u.status);
      if (isDone && !wasDone) set.finishedAt = now;
      if (!isDone && cur?.finishedAt) set.finishedAt = null;
    }

    if (u.owner !== undefined) {
      const person = u.owner === null ? null : findPerson(u.owner);
      if (u.owner !== null && !person) {
        out.problems.push(`${u.code}: no person "${u.owner}". Add them under "people".`);
      } else if (!cur || cur.ownerId !== (person?.id || null) || (person && !person.id)) {
        (set as any).ownerName = person?.name ?? null; // resolved to an id when written
        note('owner', nameOf(cur?.ownerId ?? null), person?.name ?? 'nobody');
      }
    }

    if (u.parent !== undefined) {
      if (u.parent !== null && !byCode.has(u.parent) && !fileCodes.has(u.parent)) {
        out.problems.push(`${u.code}: parent ${u.parent} doesn't exist.`);
      } else if ((cur?.parentCode ?? null) !== u.parent) {
        set.parentCode = u.parent;
        note('parent', cur?.parentCode, u.parent);
      }
    }

    if (u.pr !== undefined) {
      const pr = {
        prNumber: u.pr?.number ?? null, prTitle: u.pr?.title ?? null, prUrl: u.pr?.url ?? null,
        prTarget: u.pr?.target ?? null, prSummary: u.pr?.summary ?? null,
        prAdded: u.pr?.added ?? null, prRemoved: u.pr?.removed ?? null,
      };
      const differs = (Object.keys(pr) as (keyof typeof pr)[]).some((k) => (cur?.[k] ?? null) !== pr[k]);
      if (differs) {
        Object.assign(set, pr);
        if (!u.pr) note('PR', cur?.prNumber ? `#${cur.prNumber}` : null, null);
        else if (cur?.prNumber === u.pr.number) changes.push(`PR #${u.pr.number}: ${u.pr.summary ?? 'details updated'}`);
        else note('PR', cur?.prNumber ? `#${cur.prNumber}` : null, `#${u.pr.number} ${u.pr.title ?? ''}`.trim());
      }
    }

    const title = u.title ?? cur!.title;
    if (!cur) out.created.push({ code: u.code, title, changes, values: { ...set, code: u.code, title } });
    else if (changes.length) out.changed.push({ code: u.code, title, changes, id: cur.id, set });
    else out.unchanged++;
  }

  // ── Events ──
  for (const e of file.events ?? []) {
    if (e.task && !byCode.has(e.task) && !fileCodes.has(e.task)) {
      out.problems.push(`event ${e.key}: task ${e.task} doesn't exist.`);
    }
    if (board.eventKeys.has(e.key)) out.eventsAlready++;
    else out.newEvents.push(e);
  }

  return out;
}

function show(v: unknown): string {
  if (v == null || v === '') return 'none';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

/** Plain-text report, for the terminal and the chat. */
export function describe(p: Plan, applied: boolean): string {
  const lines = [applied ? 'Applied.' : 'Preview: nothing written yet.'];
  if (p.problems.length) {
    lines.push('', 'Problems, so nothing was written:', ...p.problems.map((x) => `  ✗ ${x}`));
    return lines.join('\n');
  }
  if (p.people.add.length || p.people.update.length) {
    lines.push('', 'People:');
    p.people.add.forEach((x) => lines.push(`  + ${x.name}${x.githubLogin ? ` (@${x.githubLogin})` : ''}`));
    p.people.update.forEach((x) => lines.push(`  ~ GitHub login → ${x.githubLogin ?? 'none'}`));
  }
  if (p.sprint) lines.push('', `Sprint: ${p.sprint.change}`);
  const block = (head: string, mark: string, list: Line[]) => {
    if (!list.length) return;
    lines.push('', `${head} (${list.length}):`);
    list.forEach((t) => lines.push(`  ${mark} ${t.code}  ${t.title}`, ...t.changes.map((c) => `      ${c}`)));
  };
  block('New tasks', '+', p.created);
  block('Changed', '~', p.changed);
  lines.push(
    '',
    `Unchanged tasks: ${p.unchanged}`,
    `Activity: ${p.newEvents.length} new${p.eventsAlready ? `, ${p.eventsAlready} already in the log` : ''}`,
  );
  return lines.join('\n');
}
