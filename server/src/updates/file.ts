/**
 * The daily update file (updates/<date>.json): what happened on GitHub,
 * written as changes to the board.
 *
 * Leave a field out to keep the current value; set it to null to clear it.
 */
import { SOURCES, STATUSES } from '../db/schema';

export type Status = (typeof STATUSES)[number];
export type Source = (typeof SOURCES)[number];

export interface FilePerson {
  name: string;
  github?: string | null;
}

export interface FileSprint {
  name: string;
  start: string; // YYYY-MM-DD
  days: number;
  goal?: string | null;
}

export interface FilePr {
  number: number;
  title?: string;
  url?: string;
  target?: string;
  summary?: string; // "4 of 4 checks passed. Waiting for review."
  added?: number;
  removed?: number;
}

export interface FileTask {
  code: string;
  title?: string; // needed when the task is new
  description?: string | null;
  status?: Status;
  epic?: string | null;
  points?: number | null;
  owner?: string | null; // person's name or GitHub login
  parent?: string | null; // parent task's code
  due?: string | null; // YYYY-MM-DD
  branch?: string | null;
  pr?: FilePr | null;
  blockedReason?: string | null;
}

export interface FileEvent {
  key: string; // "github:pr:121:opened"
  source: Source;
  task?: string; // task code
  before?: string;
  emphasis: string;
  after?: string;
  detail?: string;
  isProblem?: boolean;
  at: string; // ISO time
}

export interface UpdateFile {
  repo: string;
  scannedFrom?: string | null;
  scannedUntil: string;
  summary?: string;
  people?: FilePerson[];
  /** Creates or updates this sprint and makes it the active one. */
  sprint?: FileSprint;
  tasks?: FileTask[];
  events?: FileEvent[];
}

const isDate = (v: unknown) => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const isDay = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && isDate(v);

/** Shape problems, before anything is compared with the database. */
export function validate(f: any): string[] {
  const p: string[] = [];
  if (!f || typeof f !== 'object') return ['The file is not a JSON object.'];
  if (!f.repo) p.push('"repo" is required.');
  if (!isDate(f.scannedUntil)) p.push('"scannedUntil" must be an ISO time.');
  if (f.scannedFrom != null && !isDate(f.scannedFrom)) p.push('"scannedFrom" must be an ISO time or null.');

  (f.people ?? []).forEach((x: any, i: number) => {
    if (!x?.name) p.push(`people[${i}]: "name" is required.`);
  });

  if (f.sprint) {
    if (!f.sprint.name) p.push('sprint: "name" is required.');
    if (!isDay(f.sprint.start)) p.push('sprint: "start" must be YYYY-MM-DD.');
    if (!Number.isInteger(f.sprint.days) || f.sprint.days < 1) p.push('sprint: "days" must be a whole number above 0.');
  }

  const codes = new Set<string>();
  (f.tasks ?? []).forEach((t: any, i: number) => {
    const at = `tasks[${i}]${t?.code ? ` (${t.code})` : ''}`;
    if (!t?.code) p.push(`${at}: "code" is required.`);
    else if (codes.has(t.code)) p.push(`${at}: code ${t.code} appears twice.`);
    else codes.add(t.code);
    if (t.status !== undefined && !STATUSES.includes(t.status)) p.push(`${at}: status must be one of ${STATUSES.join(', ')}.`);
    if (t.points != null && (!Number.isInteger(t.points) || t.points < 0)) p.push(`${at}: points must be a whole number.`);
    if (t.due != null && !isDay(t.due)) p.push(`${at}: due must be YYYY-MM-DD.`);
    if (t.pr != null && !Number.isInteger(t.pr.number)) p.push(`${at}: pr.number is required.`);
    if (t.parent != null && t.parent === t.code) p.push(`${at}: a task can't be its own parent.`);
  });

  const keys = new Set<string>();
  (f.events ?? []).forEach((e: any, i: number) => {
    const at = `events[${i}]`;
    if (!e?.key) p.push(`${at}: "key" is required.`);
    else if (keys.has(e.key)) p.push(`${at}: key "${e.key}" appears twice.`);
    else keys.add(e.key);
    if (!SOURCES.includes(e?.source)) p.push(`${at}: source must be one of ${SOURCES.join(', ')}.`);
    if (!e?.emphasis) p.push(`${at}: "emphasis" is required.`);
    if (!isDate(e?.at)) p.push(`${at}: "at" must be an ISO time.`);
  });

  return p;
}
