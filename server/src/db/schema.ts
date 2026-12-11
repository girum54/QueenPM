import { boolean, date, integer, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * One board per database: the people, the sprint, the tasks, and the log of
 * what happened. Everything here is written by the daily update, never by hand.
 */

// Same steps as the phone app. Blocked is a flag on the task, not a status.
export const STATUSES = ['todo', 'in_progress', 'review', 'stage', 'done'] as const;
export const statusEnum = pgEnum('task_status', STATUSES);

export const SOURCES = ['github', 'web', 'ci'] as const;
export const sourceEnum = pgEnum('event_source', SOURCES);

export const people = pgTable('people', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  githubLogin: text('github_login').unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sprints = pgTable('sprints', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(), // "Sprint 4"
  goal: text('goal'),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  days: integer('days').notNull(),
  isActive: boolean('is_active').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const tasks = pgTable('tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').notNull().unique(), // "A2": what branches and PR titles mention
  title: text('title').notNull(),
  description: text('description'),
  status: statusEnum('status').default('todo').notNull(),
  epic: text('epic'),
  points: integer('points'),
  ownerId: uuid('owner_id').references(() => people.id, { onDelete: 'set null' }),
  sprintId: uuid('sprint_id').references(() => sprints.id, { onDelete: 'set null' }),
  parentCode: text('parent_code'), // subtasks point at their parent's code
  due: date('due', { mode: 'string' }),
  branch: text('branch'),
  prNumber: integer('pr_number'),
  prTitle: text('pr_title'),
  prUrl: text('pr_url'),
  prTarget: text('pr_target'),
  prSummary: text('pr_summary'),
  prAdded: integer('pr_added'),
  prRemoved: integer('pr_removed'),
  blockedReason: text('blocked_reason'),
  finishedAt: timestamp('finished_at'), // set on reaching stage or done
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/** The activity log. `key` stops the same event being logged twice. */
export const events = pgTable('events', {
  id: uuid('id').primaryKey().defaultRandom(),
  key: text('key').notNull().unique(), // "github:pr:121:opened"
  source: sourceEnum('source').notNull(),
  taskCode: text('task_code'),
  sprintId: uuid('sprint_id').references(() => sprints.id, { onDelete: 'set null' }),
  // Headline in three parts so the middle can be bold: "A3 moved to " + "Stage" + "".
  before: text('before').default('').notNull(),
  emphasis: text('emphasis').notNull(),
  after: text('after').default('').notNull(),
  detail: text('detail'),
  isProblem: boolean('is_problem').default(false).notNull(),
  happenedAt: timestamp('happened_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** One row per applied update; the newest says where the next scan starts. */
export const updateRuns = pgTable('update_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  repo: text('repo').notNull(),
  scannedFrom: timestamp('scanned_from'),
  scannedUntil: timestamp('scanned_until').notNull(),
  fileName: text('file_name'),
  summary: text('summary'),
  taskChanges: integer('task_changes').default(0).notNull(),
  eventsAdded: integer('events_added').default(0).notNull(),
  appliedAt: timestamp('applied_at').defaultNow().notNull(),
});
