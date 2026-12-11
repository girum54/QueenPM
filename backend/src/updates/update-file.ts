/**
 * The daily update file: what changed on GitHub, written as changes to the
 * board. One file per day in backend/updates/, e.g. updates/2026-12-11.json.
 *
 * Flow: `npm run updates:scan` collects raw GitHub facts → Claude and you
 * turn them into this file → `npm run updates:apply -- <file> --dry-run`
 * shows what would change → the same command without --dry-run applies it.
 *
 * Every field on a task is optional except how to find it: leave a field out
 * to keep the current value, set it to null to clear it.
 */

export const COLUMNS = ['new', 'active', 'review', 'staging', 'deployed'] as const;
export type Column = (typeof COLUMNS)[number];

export const SOURCES = ['github', 'web', 'ci'] as const;
export type Source = (typeof SOURCES)[number];

export interface UpdatePr {
  number: number;
  title?: string;
  url?: string;
  target?: string;  // branch it merges into
  summary?: string; // "4 of 4 checks passed. Waiting for Abenezer's review."
  added?: number;
  removed?: number;
}

export interface UpdateTask {
  /** Find an existing task by its database id… */
  id?: string;
  /** …or by its short code (also sets the code when used with id). */
  code?: string;
  /** Needed only when the task is new. */
  title?: string;
  description?: string | null;
  column?: Column;
  /** User's @username, email, or full name. */
  assignee?: string | null;
  points?: number | null;
  /** Deliverable (shown as the epic) by its exact text. */
  deliverable?: string | null;
  /** Code of the parent task, for subtasks. */
  parent?: string | null;
  deadline?: string | null; // ISO date
  branch?: string | null;
  pr?: UpdatePr | null;
  blockedReason?: string | null;
}

export interface UpdateEvent {
  /** Unique key, so applying the same file twice adds nothing twice. */
  key: string;
  source: Source;
  /** Task code or id the event is about, if any. */
  task?: string;
  /** Headline in three parts; the middle is shown bold (red when isProblem). */
  before?: string;
  emphasis: string;
  after?: string;
  /** Grey second line. */
  detail?: string;
  isProblem?: boolean;
  at: string; // ISO time it happened
}

export interface UpdateFile {
  /** Project by id or by exact name. */
  project: string;
  repo: string;
  scannedFrom?: string | null;
  scannedUntil: string;
  /** One or two sentences for the run log. */
  summary?: string;
  tasks?: UpdateTask[];
  events?: UpdateEvent[];
}

/** Checks the shape and returns a list of problems (empty when valid). */
export function validateUpdateFile(f: any): string[] {
  const problems: string[] = [];
  const isDate = (v: unknown) => typeof v === 'string' && !Number.isNaN(Date.parse(v));

  if (!f || typeof f !== 'object') return ['The file is not a JSON object.'];
  if (typeof f.project !== 'string' || !f.project) problems.push('"project" is required.');
  if (typeof f.repo !== 'string' || !f.repo) problems.push('"repo" is required.');
  if (!isDate(f.scannedUntil)) problems.push('"scannedUntil" must be an ISO date.');
  if (f.scannedFrom != null && !isDate(f.scannedFrom)) problems.push('"scannedFrom" must be an ISO date or null.');

  (f.tasks ?? []).forEach((t: any, i: number) => {
    const at = `tasks[${i}]${t?.code ? ` (${t.code})` : ''}`;
    if (!t?.id && !t?.code) problems.push(`${at}: needs "id" or "code".`);
    if (t.column !== undefined && !COLUMNS.includes(t.column)) {
      problems.push(`${at}: column must be one of ${COLUMNS.join(', ')}.`);
    }
    if (t.points != null && (!Number.isInteger(t.points) || t.points < 0)) {
      problems.push(`${at}: points must be a whole number.`);
    }
    if (t.deadline != null && !isDate(t.deadline)) problems.push(`${at}: deadline must be an ISO date.`);
    if (t.pr != null && !Number.isInteger(t.pr.number)) problems.push(`${at}: pr.number is required.`);
  });

  const keys = new Set<string>();
  (f.events ?? []).forEach((e: any, i: number) => {
    const at = `events[${i}]`;
    if (!e?.key) problems.push(`${at}: "key" is required.`);
    else if (keys.has(e.key)) problems.push(`${at}: key "${e.key}" is used twice.`);
    else keys.add(e.key);
    if (!SOURCES.includes(e?.source)) problems.push(`${at}: source must be one of ${SOURCES.join(', ')}.`);
    if (!e?.emphasis) problems.push(`${at}: "emphasis" is required.`);
    if (!isDate(e?.at)) problems.push(`${at}: "at" must be an ISO time.`);
  });

  return problems;
}
