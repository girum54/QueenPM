import { pgTable, text, timestamp, boolean, integer, pgEnum, uuid, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const priorityEnum = pgEnum("priority", ["low", "medium", "high", "urgent"]);
// review = a PR naming the task is open (added in migration 0005).
export const columnEnum = pgEnum("column", ["new", "active", "review", "staging", "deployed"]);
export const taskEventSourceEnum = pgEnum("task_event_source", ["github", "web", "ci"]);
export const createdByEnum = pgEnum("created_by", ["ui", "ai", "slash"]);
export const notificationTypeEnum = pgEnum("notification_type", [
  "task_assigned",
  "task_moved",
  "mentioned",
  "sprint_started",
  "sprint_completed",
  "task_added",
]);
export const userRoleEnum = pgEnum("user_role", ["developer", "stakeholder"]);
export const callTypeEnum = pgEnum("call_type", ["open", "invite_only"]);
export const callStatusEnum = pgEnum("call_status", ["active", "ended"]);
export const inviteStatusEnum = pgEnum("invite_status", ["pending", "accepted", "declined"]);

// ─── Playlist Tracks ──────────────────────────────────────────────────────────

export const playlistTracks = pgTable("playlist_tracks", {
  id: uuid("id").primaryKey().defaultRandom(),
  channelId: uuid("channel_id")
    .notNull()
    .references(() => channels.id, { onDelete: "cascade" }),
  videoId: text("video_id").notNull(),
  title: text("title").notNull(),
  author: text("author").notNull(),
  thumbnail: text("thumbnail").notNull(),
  addedBy: text("added_by").notNull().default("Unknown"),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ─── Better Auth Tables ───────────────────────────────────────────────────────

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull(),
  image: text("image"),
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),

  // Custom Queen PM fields
  username: text("username"), // e.g. @mira
  color: text("color"),       // avatar background class
  isAi: boolean("is_ai").default(false),
  // role: roleEnum("role").default("member").notNull(),
  role: userRoleEnum("role").default("developer").notNull(),
});
export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at"),
  updatedAt: timestamp("updated_at"),
});

// ─── Queen PM Core Tables ─────────────────────────────────────────────────────

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  color: text("color").notNull(), // gradient class
  ownerId: text("owner_id").references(() => user.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const channels = pgTable("channels", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
  aiActive: boolean("ai_active").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Sprints
 *
 * One project → many sprints (past + current). Only one should have
 * isActive = true at a time (enforced at the app layer).
 *
 * `style` is a free-text field — users name and define their own methodology
 * (e.g. "Chaos Mode", "Weekly Pulse", "Death March"). No enum constraint.
 */
export const sprints = pgTable("sprints", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),         // e.g. "Sprint Q3 - Payments Overhaul"
  goal: text("goal"),                   // free-text sprint objective / context
  style: text("style"),                 // user-defined methodology label, no enum
  durationWeeks: integer("duration_weeks").default(2).notNull(),
  startDate: timestamp("start_date").notNull(),
  isActive: boolean("is_active").default(false).notNull(),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Sprint Deliverables (checklist items)
 *
 * Displayed in the Active Deliverables panel.
 * Cascade-deleted when the parent sprint is removed.
 */
export const sprintDeliverables = pgTable("sprint_deliverables", {
  id: uuid("id").primaryKey().defaultRandom(),
  sprintId: uuid("sprint_id")
    .notNull()
    .references(() => sprints.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  done: boolean("done").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Boards
 *
 * A board is always tied to exactly one sprint.
 * The `.unique()` on sprintId enforces a strict 1-to-1 at the DB level.
 * Cascade-deleted when the parent sprint is removed.
 */
export const boards = pgTable("boards", {
  id: uuid("id").primaryKey().defaultRandom(),
  sprintId: uuid("sprint_id")
    .notNull()
    .unique()                           // 1-to-1: one board per sprint
    .references(() => sprints.id, { onDelete: "cascade" }),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),         // e.g. "Sprint Board — Q3 Iter 4"
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Tasks
 *
 * `sprintId` is nullable — backlog tasks don't need a sprint yet.
 * Any task on a board must have a sprintId (enforced in app logic).
 */
export const tasks = pgTable("tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  description: text("description"),
  assigneeId: text("assignee_id").references(() => user.id),
  priority: priorityEnum("priority").default("medium").notNull(),
  column: columnEnum("column").default("new").notNull(),
  createdBy: createdByEnum("created_by").default("ui").notNull(),
  originMessageId: uuid("origin_message_id"),
  originChannelId: uuid("origin_channel_id").references(() => channels.id, { onDelete: "set null" }),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
  sprintId: uuid("sprint_id").references(() => sprints.id, { onDelete: "set null" }), // required when on a board
  deliverableId: uuid("deliverable_id").references(() => sprintDeliverables.id, { onDelete: "set null" }), // optional link to deliverable
  parentId: uuid("parent_id"),          // for subtasks
  createdAt: timestamp("created_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
  deadline: timestamp("deadline"),
  estimateDays: integer("estimate_days"),

  // ── GitHub tracking (filled by the daily update) ──
  code: text("code"),                   // short ID branches and PRs mention, e.g. "A2"
  points: integer("points"),            // story points
  branch: text("branch"),
  prNumber: integer("pr_number"),
  prTitle: text("pr_title"),
  prUrl: text("pr_url"),
  prTarget: text("pr_target"),          // branch the PR merges into, e.g. "stage"
  prSummary: text("pr_summary"),        // e.g. "4 of 4 checks passed. Waiting for review."
  prAdded: integer("pr_added"),
  prRemoved: integer("pr_removed"),
  blockedReason: text("blocked_reason"), // null = not blocked; blocked is a flag, not a column
}, (t) => [uniqueIndex("tasks_project_code_idx").on(t.projectId, t.code)]);

/**
 * Task events — the Activity log the mobile app shows.
 *
 * Written by the daily update (GitHub moves, CI results) and by the web app.
 * `externalKey` makes re-applying the same update a no-op, e.g.
 * "github:pr:121:opened" or "ci:run:987654".
 */
export const taskEvents = pgTable("task_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  sprintId: uuid("sprint_id").references(() => sprints.id, { onDelete: "set null" }),
  taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
  source: taskEventSourceEnum("source").notNull(),
  // Headline in three parts so the middle can be bold: "A3 moved to " + "Stage" + "".
  before: text("before").default("").notNull(),
  emphasis: text("emphasis").notNull(),
  after: text("after").default("").notNull(),
  detail: text("detail"),               // grey second line, e.g. "PR #118 merged · Samrawit"
  isProblem: boolean("is_problem").default(false).notNull(),
  happenedAt: timestamp("happened_at").notNull(),
  externalKey: text("external_key").unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Update runs — one row per applied daily update, so the next scan knows
 * where to start ("since the last update") and there is a record of each.
 */
export const updateRuns = pgTable("update_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  repo: text("repo").notNull(),         // e.g. "girum54/QueenPM"
  scannedFrom: timestamp("scanned_from"),
  scannedUntil: timestamp("scanned_until").notNull(),
  fileName: text("file_name"),          // e.g. "updates/2026-12-11.json"
  summary: text("summary"),
  taskChanges: integer("task_changes").default(0).notNull(),
  eventsAdded: integer("events_added").default(0).notNull(),
  appliedAt: timestamp("applied_at").defaultNow().notNull(),
});

export const messages = pgTable("messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  authorId: text("author_id")
    .notNull()
    .references(() => user.id),
  channelId: uuid("channel_id")
    .notNull()
    .references(() => channels.id, { onDelete: "cascade" }),
  text: text("text"),
  pinned: boolean("pinned").default(false).notNull(),
  parentId: uuid("parent_id"),          // for threads
  taskRef: uuid("task_ref").references(() => tasks.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const channelMembers = pgTable("channel_members", {
  id: uuid("id").primaryKey().defaultRandom(),
  channelId: uuid("channel_id")
    .notNull()
    .references(() => channels.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const projectMembers = pgTable("project_members", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const aiToolCalls = pgTable("ai_tool_calls", {
  id: uuid("id").primaryKey().defaultRandom(),
  tool: text("tool").notNull(),
  actingUserId: text("acting_user_id"),
  args: text("args"),
  result: text("result"),
  originChannelId: uuid("origin_channel_id").references(() => channels.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const aiActionConfirmations = pgTable("ai_action_confirmations", {
  id: uuid("id").primaryKey().defaultRandom(),
  token: text("token").notNull().unique(),
  tool: text("tool").notNull(),
  actingUserId: text("acting_user_id"),
  args: text("args"),
  used: boolean("used").default(false).notNull(),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ─── Relations ────────────────────────────────────────────────────────────────

export const userRelations = relations(user, ({ many }) => ({
  tasks: many(tasks),
  messages: many(messages),
  channelMembers: many(channelMembers),
  projectMembers: many(projectMembers),
}));

export const projectRelations = relations(projects, ({ many }) => ({
  channels: many(channels),
  tasks: many(tasks),
  sprints: many(sprints),
  boards: many(boards),
  members: many(projectMembers),
}));

export const channelRelations = relations(channels, ({ one, many }) => ({
  project: one(projects, {
    fields: [channels.projectId],
    references: [projects.id],
  }),
  messages: many(messages),
  members: many(channelMembers),
}));

export const sprintRelations = relations(sprints, ({ one, many }) => ({
  project: one(projects, {
    fields: [sprints.projectId],
    references: [projects.id],
  }),
  deliverables: many(sprintDeliverables),
  board: one(boards, {
    fields: [sprints.id],
    references: [boards.sprintId],
  }),
  tasks: many(tasks),
}));

export const sprintDeliverableRelations = relations(sprintDeliverables, ({ one, many }) => ({
  sprint: one(sprints, {
    fields: [sprintDeliverables.sprintId],
    references: [sprints.id],
  }),
  tasks: many(tasks),
}));

export const boardRelations = relations(boards, ({ one }) => ({
  sprint: one(sprints, {
    fields: [boards.sprintId],
    references: [sprints.id],
  }),
  project: one(projects, {
    fields: [boards.projectId],
    references: [projects.id],
  }),
}));

export const taskRelations = relations(tasks, ({ one, many }) => ({
  assignee: one(user, {
    fields: [tasks.assigneeId],
    references: [user.id],
  }),
  project: one(projects, {
    fields: [tasks.projectId],
    references: [projects.id],
  }),
  sprint: one(sprints, {
    fields: [tasks.sprintId],
    references: [sprints.id],
  }),
  deliverable: one(sprintDeliverables, {
    fields: [tasks.deliverableId],
    references: [sprintDeliverables.id],
  }),
  subtasks: many(tasks, { relationName: "subtasks" }),
  parent: one(tasks, {
    fields: [tasks.parentId],
    references: [tasks.id],
    relationName: "subtasks",
  }),
}));

export const taskEventRelations = relations(taskEvents, ({ one }) => ({
  project: one(projects, {
    fields: [taskEvents.projectId],
    references: [projects.id],
  }),
  sprint: one(sprints, {
    fields: [taskEvents.sprintId],
    references: [sprints.id],
  }),
  task: one(tasks, {
    fields: [taskEvents.taskId],
    references: [tasks.id],
  }),
}));

export const messageRelations = relations(messages, ({ one }) => ({
  author: one(user, {
    fields: [messages.authorId],
    references: [user.id],
  }),
  channel: one(channels, {
    fields: [messages.channelId],
    references: [channels.id],
  }),
  task: one(tasks, {
    fields: [messages.taskRef],
    references: [tasks.id],
  }),
}));

export const channelMemberRelations = relations(channelMembers, ({ one }) => ({
  channel: one(channels, {
    fields: [channelMembers.channelId],
    references: [channels.id],
  }),
  user: one(user, {
    fields: [channelMembers.userId],
    references: [user.id],
  }),
}));

export const projectMemberRelations = relations(projectMembers, ({ one }) => ({
  project: one(projects, {
    fields: [projectMembers.projectId],
    references: [projects.id],
  }),
  user: one(user, {
    fields: [projectMembers.userId],
    references: [user.id],
  }),
}));

// ─── Notifications ────────────────────────────────────────────────────────────

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  recipientId: text("recipient_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
  type: notificationTypeEnum("type").notNull(),
  title: text("title").notNull(),
  body: text("body"),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
  taskId: uuid("task_id"),
  read: boolean("read").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const notificationRelations = relations(notifications, ({ one }) => ({
  recipient: one(user, {
    fields: [notifications.recipientId],
    references: [user.id],
    relationName: "notificationRecipient",
  }),
  actor: one(user, {
    fields: [notifications.actorId],
    references: [user.id],
    relationName: "notificationActor",
  }),
  project: one(projects, {
    fields: [notifications.projectId],
    references: [projects.id],
  }),
}));

export const playlistTrackRelations = relations(playlistTracks, ({ one }) => ({
  channel: one(channels, {
    fields: [playlistTracks.channelId],
    references: [channels.id],
  }),
}));

// ─── Calls ─────────────────────────────────────────────────────────────────────

export const calls = pgTable("calls", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  roomName: text("room_name").notNull().unique(),
  createdBy: text("created_by")
    .notNull()
    .references(() => user.id),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  endedAt: timestamp("ended_at"),
  callType: callTypeEnum("call_type").default("open").notNull(),
  status: callStatusEnum("status").default("active").notNull(),
});

export const callParticipants = pgTable("call_participants", {
  id: uuid("id").primaryKey().defaultRandom(),
  callId: uuid("call_id")
    .notNull()
    .references(() => calls.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  joinedAt: timestamp("joined_at").defaultNow().notNull(),
  leftAt: timestamp("left_at"),
  isInvited: boolean("is_invited").default(false).notNull(),
});

export const callInvites = pgTable("call_invites", {
  id: uuid("id").primaryKey().defaultRandom(),
  callId: uuid("call_id")
    .notNull()
    .references(() => calls.id, { onDelete: "cascade" }),
  invitedUserId: text("invited_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  invitedBy: text("invited_by")
    .notNull()
    .references(() => user.id),
  status: inviteStatusEnum("status").default("pending").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ─── Call Relations ─────────────────────────────────────────────────────────────

export const callRelations = relations(calls, ({ one, many }) => ({
  project: one(projects, {
    fields: [calls.projectId],
    references: [projects.id],
  }),
  creator: one(user, {
    fields: [calls.createdBy],
    references: [user.id],
  }),
  participants: many(callParticipants),
  invites: many(callInvites),
}));

export const callParticipantRelations = relations(callParticipants, ({ one }) => ({
  call: one(calls, {
    fields: [callParticipants.callId],
    references: [calls.id],
  }),
  user: one(user, {
    fields: [callParticipants.userId],
    references: [user.id],
  }),
}));

export const callInviteRelations = relations(callInvites, ({ one }) => ({
  call: one(calls, {
    fields: [callInvites.callId],
    references: [calls.id],
  }),
  invitedUser: one(user, {
    fields: [callInvites.invitedUserId],
    references: [user.id],
  }),
  invitedBy: one(user, {
    fields: [callInvites.invitedBy],
    references: [user.id],
  }),
}));
