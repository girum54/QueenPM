import { Injectable, Inject } from '@nestjs/common';
import { GoogleGenerativeAI, FunctionCallingMode } from '@google/generative-ai';
import { ConfigService } from '@nestjs/config';
import { TasksService } from '../tasks/tasks.service';
import { SprintsService } from '../sprints/sprints.service';
import { ProjectsService } from '../projects/projects.service';
import { UsersService } from '../users/users.service';
import { ChannelsService } from '../channels/channels.service';
import { MessagesService } from '../messages/messages.service';
import * as schema from '../db/schema';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE } from '../database/database.provider';
import { eq } from 'drizzle-orm';
import * as fs from 'fs';
import * as path from 'path';

type Db = NodePgDatabase<typeof schema>;

interface TaskContext {
  projectId?: string;
  activeSprint?: any;
  activeDeliverables?: any[];
  teamUsers?: any[];
  currentTasks?: any[];
}

@Injectable()
export class QueenaiService {
  private genAI: GoogleGenerativeAI;
  private model: any;

  constructor(
    private configService: ConfigService,
    private tasksService: TasksService,
    private sprintsService: SprintsService,
    private projectsService: ProjectsService,
    private usersService: UsersService,
    private channelsService: ChannelsService,
    private messagesService: MessagesService,
    @Inject(DRIZZLE) private readonly db: Db,
  ) {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    console.log('[Queen AI] Initializing with API key:', apiKey ? 'SET' : 'NOT SET');
    if (!apiKey) {
      console.warn('[Queen AI] GEMINI_API_KEY not configured - Queen AI will not function');
    }
    this.genAI = new GoogleGenerativeAI(apiKey || '');
    const modelName = 'gemini-3.6-flash';
    console.log('[Queen AI] Using model:', modelName);
    this.model = this.genAI.getGenerativeModel({ model: modelName });
  }

  private async authorizeProjectAction(projectId: string | null | undefined, actingUserId?: string, requireOwner = false) {
    if (!actingUserId) throw new Error('Acting user required');
    if (!projectId) throw new Error('Project context required');
    const project = await this.projectsService.findOne(projectId);
    if (!project) throw new Error('Project not found');
    const ownerId = (project as any).ownerId;
    if (requireOwner && ownerId !== actingUserId) {
      throw new Error('Only project owner can perform this action');
    }
    const members = await this.usersService.findByProject(projectId);
    const isMember = members.some((m: any) => m.id === actingUserId);
    if (!isMember && ownerId !== actingUserId) {
      throw new Error('User is not a member of the project');
    }
    return project;
  }

  private async logAiAction(entry: { tool: string; actingUserId?: string; args?: any; result?: any; originChannelId?: string }) {
    try {
      // Prefer DB-backed audit log if available
      if (this.db) {
        await this.db
          .insert(schema.aiToolCalls)
          .values({
            tool: entry.tool,
            actingUserId: entry.actingUserId ?? null,
            args: entry.args ? JSON.stringify(entry.args) : null,
            result: entry.result ? JSON.stringify(entry.result) : null,
            originChannelId: entry.originChannelId ?? null,
          })
          .returning();
        return;
      }
    } catch (e) {
      console.warn('[Queen AI] Failed to write ai action to DB', e);
    }

    try {
      const logPath = path.join(process.cwd(), 'backend', 'ai_actions.log');
      const line = JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n';
      await fs.promises.appendFile(logPath, line, { encoding: 'utf8' });
    } catch (e) {
      console.warn('[Queen AI] Failed to write ai action log to file', e);
    }
  }

  private async createConfirmationToken(tool: string, args: any, actingUserId?: string, originChannelId?: string, ttlMinutes = 60) {
    const token = Math.random().toString(36).slice(2, 10);
    try {
      await this.db.insert(schema.aiActionConfirmations).values({
        token,
        tool,
        actingUserId: actingUserId ?? null,
        args: args ? JSON.stringify(args) : null,
        used: false,
        expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000),
      }).returning();
      return token;
    } catch (e) {
      console.warn('[Queen AI] Failed to create confirmation token in DB', e);
      return token;
    }
  }

  private async consumeConfirmation(token: string, tool: string, actingUserId?: string) {
    try {
      const existing = await this.db.query.aiActionConfirmations.findFirst({
        where: eq(schema.aiActionConfirmations.token, token),
      });
      if (!existing) return false;
      if (existing.used) return false;
      if (existing.tool !== tool) return false;
      if (existing.expiresAt && new Date(existing.expiresAt) < new Date()) return false;
      await this.db.update(schema.aiActionConfirmations).set({ used: true }).where(eq(schema.aiActionConfirmations.id, existing.id));
      return true;
    } catch (e) {
      console.warn('[Queen AI] Failed to consume confirmation token', e);
      return false;
    }
  }

  async fetchContext(channelId: string, userId: string): Promise<TaskContext> {
    const channel = await this.channelsService.findOne(channelId);
    if (!channel?.projectId) return {};

    const project = await this.projectsService.findOne(channel.projectId);
    const teamUsers = await this.usersService.findByProject(channel.projectId);

    let activeSprint = null;
    let activeDeliverables = [];
    try {
      activeSprint = await this.sprintsService.findActive(channel.projectId);
      if (activeSprint) {
        activeDeliverables = await this.sprintsService.findDeliverables(activeSprint.id);
      }
    } catch (e) {
      console.warn('[Queen AI] No active sprint found');
    }

    const currentTasks = await this.tasksService.findAll(channel.projectId);

    return {
      projectId: channel.projectId,
      activeSprint,
      activeDeliverables,
      teamUsers,
      currentTasks,
    };
  }

  private readContextFile(filename: string): string {
    try {
      const contextDir = path.join(process.cwd(), 'gemini-context');
      const filePath = path.join(contextDir, filename);
      if (fs.existsSync(filePath)) {
        return fs.readFileSync(filePath, 'utf-8');
      }
      console.warn(`[Queen AI] Context file not found: ${filename}`);
      return '';
    } catch (e) {
      console.error(`[Queen AI] Error reading context file ${filename}:`, e);
      return '';
    }
  }

  private getSystemContext(): string {
    const projectContext = this.readContextFile('project-context.md');
    const capabilities = this.readContextFile('capabilities.md');
    
    return `=== PROJECT CONTEXT ===\n${projectContext}\n\n=== CAPABILITIES ===\n${capabilities}`;
  }

  private sanitizeAiText(text: string): string {
    if (!text) return text;
    let sanitized = text.replace(/\*\*/g, '');
    sanitized = sanitized.replace(/__/g, '');
    return sanitized;
  }

  getFunctionTools() {
    return [
      {
        functionDeclarations: [
          {
            name: 'create_tasks',
            description: 'Create one or multiple tasks for a project. Use this when the user wants to create tasks, break down a module into tasks, or add work items.',
            parameters: {
              type: 'object',
              properties: {
                tasks: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: {
                        type: 'string',
                        description: 'The task title',
                      },
                      description: {
                        type: 'string',
                        description: 'Detailed description of the task',
                      },
                      priority: {
                        type: 'string',
                        enum: ['low', 'medium', 'high', 'urgent'],
                        description: 'Task priority level',
                      },
                      assignedTo: {
                        type: 'string',
                        description: 'Username or handle of the user to assign (e.g., @dan, @sofia)',
                      },
                      sprintId: {
                        type: 'string',
                        description: 'ID of the sprint to assign the task to',
                      },
                      deliverableId: {
                        type: 'string',
                        description: 'ID of the deliverable to link the task to',
                      },
                      deliverableText: {
                        type: 'string',
                        description: 'Optional deliverable text to resolve to a deliverable id',
                      },
                      parentId: {
                        type: 'string',
                        description: 'ID of the parent task for subtasks',
                      },
                      subtasks: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            title: { type: 'string', description: 'The subtask title' },
                            description: { type: 'string', description: 'Detailed description of the subtask' },
                            priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'], description: 'Subtask priority level' },
                            assignedTo: { type: 'string', description: 'Username or handle of the user to assign' },
                            deliverableId: { type: 'string', description: 'ID of the deliverable to link the subtask to' },
                            deliverableText: { type: 'string', description: 'Optional deliverable text to resolve to a deliverable id' },
                          },
                          required: ['title'],
                        },
                        description: 'Optional subtasks to create under this task',
                      },
                    },
                    required: ['title'],
                  },
                },
              },
              required: ['tasks'],
            },
          },
          {
            name: 'edit_task',
            description: 'Edit an existing task. Use this when the user wants to update task properties like title, description, priority, assignee, or status.',
            parameters: {
              type: 'object',
              properties: {
                taskId: {
                  type: 'string',
                  description: 'The ID of the task to edit',
                },
                title: {
                  type: 'string',
                  description: 'New task title',
                },
                description: {
                  type: 'string',
                  description: 'New task description',
                },
                priority: {
                  type: 'string',
                  enum: ['low', 'medium', 'high', 'urgent'],
                  description: 'New priority level',
                },
                assignedTo: {
                  type: 'string',
                  description: 'New assignee username or handle',
                },
                status: {
                  type: 'string',
                  enum: ['new', 'active', 'review', 'staging', 'deployed'],
                  description: 'New task status/column',
                },
              },
              required: ['taskId'],
            },
          },
                {
                  name: 'assign_task',
                  description: 'Assign a task to a user by handle or id.',
                  parameters: {
                    type: 'object',
                    properties: {
                      taskId: { type: 'string', description: 'The ID or short-id of the task' },
                      assignee: { type: 'string', description: 'Username handle (eg @dan) or user id' },
                    },
                    required: ['taskId','assignee'],
                  },
                },
                {
                  name: 'move_task',
                  description: 'Move a task between columns or sprints.',
                  parameters: {
                    type: 'object',
                    properties: {
                      taskId: { type: 'string' },
                      column: { type: 'string', description: 'Destination column/status' },
                      sprintId: { type: 'string', description: 'Optional sprint id to move to' },
                    },
                    required: ['taskId'],
                  },
                },
                {
                  name: 'add_comment',
                  description: 'Add a comment/message to the channel or task.',
                  parameters: {
                    type: 'object',
                    properties: {
                      text: { type: 'string' },
                      taskId: { type: 'string', description: 'Optional task id to reference' },
                      channelId: { type: 'string', description: 'Optional channel id; falls back to origin channel' },
                    },
                    required: ['text'],
                  },
                },
                {
                  name: 'search_tasks',
                  description: 'Search tasks by keyword or short id.',
                  parameters: {
                    type: 'object',
                    properties: {
                      query: { type: 'string' },
                      limit: { type: 'number' },
                    },
                    required: ['query'],
                  },
                },
          {
            name: 'delete_task',
            description: 'Delete an existing task. Use this when the user explicitly wants to remove a task.',
            parameters: {
              type: 'object',
              properties: {
                taskId: {
                  type: 'string',
                  description: 'The ID of the task to delete',
                },
              },
              required: ['taskId'],
            },
          },
          {
            name: 'get_task_details',
            description: 'Look up task details by ID or search by keyword. Use this to find tasks before editing them or to provide information to the user.',
            parameters: {
              type: 'object',
              properties: {
                taskId: {
                  type: 'string',
                  description: 'The ID of the task to look up',
                },
                searchKeyword: {
                  type: 'string',
                  description: 'Search keyword to find tasks by title or description',
                },
              },
            },
          },
        ],
      },
    ];
  }

  async executeToolCall(toolName: string, args: any, context: TaskContext, actingUserId: string, originChannelId?: string) {
    switch (toolName) {
      case 'create_tasks':
        return await this.handleCreateTasks(args.tasks, context, actingUserId, originChannelId);
      case 'edit_task':
        return await this.handleEditTask(args.taskId, args, context, actingUserId);
      case 'delete_task':
        return await this.handleDeleteTask(args, actingUserId, context);
      case 'get_task_details':
        return await this.handleGetTaskDetails(args.taskId, args.searchKeyword, context);
      case 'assign_task':
        return await this.handleAssignTask(args.taskId, args.assignee, context, actingUserId);
      case 'move_task':
        return await this.handleMoveTask(args.taskId, args.column, args.sprintId, context, actingUserId);
      case 'add_comment':
        return await this.handleAddComment(args.text, args.taskId, args.channelId, context, actingUserId, originChannelId);
      case 'search_tasks':
        return await this.handleSearchTasks(args.query, args.limit, context);
      default:
        throw new Error(`Unknown tool: ${toolName}`);
    }
  }

  private resolveTaskId(taskId: string, context?: TaskContext) {
    if (!taskId) return taskId;
    const normalizedId = taskId.trim().replace(/^#/, '');
    if (normalizedId.length === 36) return normalizedId;

    const candidate = context?.currentTasks?.find((task) =>
      task.id === normalizedId ||
      task.id.endsWith(normalizedId),
    );

    return candidate ? candidate.id : normalizedId;
  }

  private async resolveDeliverableId(providedId: string | undefined, deliverableText: string | undefined, context?: TaskContext) {
    if (providedId) return providedId;
    if (!deliverableText) return null;
    const txt = deliverableText.trim().toLowerCase();
    const found = context?.activeDeliverables?.find((d: any) => (d.text || '').trim().toLowerCase() === txt || (d.name || '').trim().toLowerCase() === txt);
    return found ? found.id : null;
  }

  private async createTaskAndSubtasks(taskData: any, context: TaskContext, actingUserId: string, originChannelId?: string, parentId?: string) {
    let assigneeId = null;
    if (taskData.assignedTo) {
      const handle = taskData.assignedTo.replace('@', '');
      const user = context.teamUsers?.find((u) => u.handle === handle);
      if (user) assigneeId = user.id;
    }

    const createDto = {
      title: taskData.title,
      description: taskData.description,
      priority: taskData.priority || 'medium',
      assigneeId,
      projectId: context.projectId ?? context.activeSprint?.projectId,
      sprintId: taskData.sprintId || context.activeSprint?.id,
      // allow mapping deliverableText -> deliverableId
      deliverableId: taskData.deliverableId ?? (await this.resolveDeliverableId(taskData.deliverableId, taskData.deliverableText, context)),
      parentId: parentId ?? taskData.parentId,
      createdBy: 'ai' as const,
      column: 'new' as const,
      originChannelId,
    };

    // authorize
    await this.authorizeProjectAction(createDto.projectId, actingUserId);
    const task = await this.tasksService.create(createDto, actingUserId);
    const createdTasks = [task];

    if (Array.isArray(taskData.subtasks)) {
      for (const subtaskData of taskData.subtasks) {
        const childTasks = await this.createTaskAndSubtasks(
          {
            ...subtaskData,
            sprintId: subtaskData.sprintId || task.sprintId,
            deliverableId: subtaskData.deliverableId || task.deliverableId,
          },
          context,
          actingUserId,
          originChannelId,
          task.id,
        );
        createdTasks.push(...childTasks);
      }
    }

    return createdTasks;
  }

  private async handleCreateTasks(tasks: any[], context: TaskContext, actingUserId: string, originChannelId?: string) {
    const createdTasks = [];

    for (const taskData of tasks) {
      const childTasks = await this.createTaskAndSubtasks(taskData, context, actingUserId, originChannelId);
      createdTasks.push(...childTasks);
    }

    return {
      success: true,
      message: `Created ${createdTasks.length} task${createdTasks.length !== 1 ? 's' : ''}`,
      tasks: createdTasks,
    };
  }

  private async handleEditTask(taskId: string, args: any, context: TaskContext, actingUserId: string) {
    // Map username to userId if provided
    if (args.assignedTo) {
      const handle = args.assignedTo.replace('@', '');
      const user = context.teamUsers?.find((u) => u.handle === handle);
      if (user) args.assigneeId = user.id;
      delete args.assignedTo;
    }

    // Map status to column
    if (args.status) {
      args.column = args.status;
      delete args.status;
    }

    // Remove taskId from args before passing to update
    const { taskId: _, ...fieldsToUpdate } = args;

    // authorize based on task's project
    const taskBefore = await this.tasksService.findOne(taskId);
    await this.authorizeProjectAction(taskBefore.projectId, actingUserId);
    const updated = await this.tasksService.update(taskId, fieldsToUpdate, actingUserId);
    return {
      success: true,
      message: `Updated task #${taskId.slice(-6)}`,
      task: updated,
    };
  }

  private async handleDeleteTask(taskId: string, actingUserId: string, context?: TaskContext) {
    // Old signature supported (taskId string) — normalize to args object
    return this.handleDeleteTaskInternal({ taskId }, actingUserId, context);
  }

  private async handleDeleteTaskInternal(args: any, actingUserId: string, context?: TaskContext) {
    const { taskId, confirmationToken } = args;
    const resolvedTaskId = this.resolveTaskId(taskId, context);

    if (confirmationToken) {
      // attempt to consume confirmation
      const valid = await this.consumeConfirmation(confirmationToken, 'delete_task', actingUserId);
      if (!valid) {
        return { success: false, message: 'Invalid or expired confirmation token.' };
      }
      const taskBefore = await this.tasksService.findOne(resolvedTaskId);
      await this.authorizeProjectAction(taskBefore.projectId, actingUserId, true);
      const result = await this.tasksService.remove(resolvedTaskId);
      await this.logAiAction({ tool: 'delete_task', actingUserId, args: { taskId: resolvedTaskId }, result, originChannelId: context && (context as any).channelId });
      return { success: true, message: `Deleted task #${resolvedTaskId.slice(-6)}` };
    }

    // create confirmation token and return it to the caller
    const token = await this.createConfirmationToken('delete_task', { taskId: resolvedTaskId }, actingUserId, context && (context as any).channelId);
    return { success: false, message: `Destructive action requires confirmation. To confirm, re-run the action with confirmationToken: ${token}` };
  }

  private async handleAssignTask(taskId: string, assignee: string, context: TaskContext, actingUserId: string) {
    const resolvedTaskId = this.resolveTaskId(taskId, context);
    const taskBefore = await this.tasksService.findOne(resolvedTaskId);
    // require owner to assign others
    const handle = assignee.replace(/^@/, '');
    const user = context.teamUsers?.find((u) => u.handle === handle) || (context.teamUsers || []).find((u: any) => u.username === handle || u.name === handle);
    if (!user) return { success: false, message: `Unknown user ${assignee}` };
    await this.authorizeProjectAction(taskBefore.projectId, actingUserId, true);
    const updated = await this.tasksService.update(resolvedTaskId, { assigneeId: user.id }, actingUserId);
    await this.logAiAction({ tool: 'assign_task', actingUserId, args: { taskId: resolvedTaskId, assignee: user.id }, result: updated, originChannelId: context && (context as any).channelId });
    return { success: true, message: `Assigned ${assignee} to task #${resolvedTaskId.slice(-6)}`, task: updated };
  }

  private async handleMoveTask(taskId: string, column?: string, sprintId?: string, context?: TaskContext, actingUserId?: string) {
    const resolvedTaskId = this.resolveTaskId(taskId, context);
    const taskBefore = await this.tasksService.findOne(resolvedTaskId);
    await this.authorizeProjectAction(taskBefore.projectId, actingUserId);
    const fields: any = {};
    if (column) fields.column = column;
    if (sprintId) fields.sprintId = sprintId;
    const updated = await this.tasksService.update(resolvedTaskId, fields, actingUserId || 'system');
    await this.logAiAction({ tool: 'move_task', actingUserId, args: { taskId: resolvedTaskId, column, sprintId }, result: updated, originChannelId: context && (context as any).channelId });
    return { success: true, message: `Moved task #${resolvedTaskId.slice(-6)}`, task: updated };
  }

  private async handleAddComment(text: string, taskId?: string, channelId?: string, context?: TaskContext, actingUserId?: string, originChannelId?: string) {
    const cid = channelId || originChannelId || (context && (context as any).channelId);
    // If a task is referenced, verify project membership
    if (taskId) {
      const resolvedTaskId = this.resolveTaskId(taskId, context);
      const taskBefore = await this.tasksService.findOne(resolvedTaskId);
      await this.authorizeProjectAction(taskBefore.projectId, actingUserId);
    }
    const message = await this.messagesService.create({ authorId: actingUserId || 'ai', channelId: cid, text, taskRef: taskId || null });
    await this.logAiAction({ tool: 'add_comment', actingUserId, args: { text, taskId, channelId: cid }, result: message, originChannelId: cid });
    return { success: true, message: 'Comment added', comment: message };
  }

  private async handleSearchTasks(query: string, limit = 5, context?: TaskContext) {
    // simple in-memory search of context tasks first
    const matches = (context?.currentTasks || []).filter((t: any) => (t.title || '').toLowerCase().includes(query.toLowerCase()) || (t.description || '').toLowerCase().includes(query.toLowerCase())).slice(0, limit);
    return { success: true, tasks: matches };
  }

  private async handleGetTaskDetails(taskId?: string, searchKeyword?: string, context?: TaskContext) {
    if (taskId) {
      const resolvedTaskId = this.resolveTaskId(taskId, context);
      const task = await this.tasksService.findOne(resolvedTaskId);
      return { task };
    }

    if (searchKeyword) {
      const tasks = context?.currentTasks?.filter(
        (t) => t.title.toLowerCase().includes(searchKeyword.toLowerCase()) || 
               (t.description && t.description.toLowerCase().includes(searchKeyword.toLowerCase()))
      );
      return { tasks: tasks || [] };
    }

    return { tasks: context?.currentTasks || [] };
  }

  async processMessage(message: string, context: TaskContext, actingUserId: string, originChannelId?: string) {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] [Queen AI] Processing message:`, message.substring(0, 50) + '...');
    console.log(`[${timestamp}] [Queen AI] Context:`, {
      hasActiveSprint: !!context.activeSprint,
      hasDeliverables: !!context.activeDeliverables?.length,
      hasTeamUsers: !!context.teamUsers?.length,
      hasCurrentTasks: !!context.currentTasks?.length,
    });

    if (!this.configService.get<string>('GEMINI_API_KEY')) {
      console.error(`[${timestamp}] [Queen AI] GEMINI_API_KEY not configured`);
      return {
        type: 'text',
        content: 'Queen AI is not configured. Please set GEMINI_API_KEY.',
      };
    }

    const systemContext = this.getSystemContext();
    const contextPrompt = this.buildContextPrompt(context);
    const userPrompt = `User message: ${message}`;

    const request = {
      systemInstruction: systemContext,
      contents: [
        {
          role: 'user',
          parts: [{ text: `${contextPrompt}\n\n${userPrompt}` }],
        },
      ],
      tools: this.getFunctionTools(),
      toolConfig: {
        functionCallingConfig: {
          mode: FunctionCallingMode.AUTO,
        },
      },
    };

    try {
      console.log(`[${timestamp}] [Queen AI] Calling Gemini API with model: gemini-3.6-flash`);
      const result = await this.model.generateContent(request);
      const functionCalls = result.response.functionCalls?.();

      if (functionCalls && functionCalls.length > 0) {
        const functionCall = functionCalls[0];
        console.log(`[${timestamp}] [Queen AI] Gemini requested tool call:`, functionCall.name);

        // Basic per-tool validation: ensure required args are present, otherwise ask for clarification
        const args = functionCall.args || {};
        const missing = [] as string[];
        switch (functionCall.name) {
          case 'create_tasks':
            if (!Array.isArray(args.tasks) || args.tasks.length === 0) missing.push('tasks');
            break;
          case 'edit_task':
          case 'delete_task':
          case 'get_task_details':
            if (!args.taskId) missing.push('taskId');
            break;
          case 'assign_task':
            if (!args.taskId) missing.push('taskId');
            if (!args.assignee) missing.push('assignee');
            break;
          case 'move_task':
            if (!args.taskId) missing.push('taskId');
            break;
          case 'add_comment':
            if (!args.text) missing.push('text');
            break;
          case 'search_tasks':
            if (!args.query) missing.push('query');
            break;
          default:
            break;
        }

        if (missing.length > 0) {
          const msg = `I couldn't map the user's request to a valid action because the following required fields are missing: ${missing.join(', ')}. Can you clarify?`;
          return { type: 'text', content: msg };
        }

        // Build a concise human-readable plan explanation
        const explain = this.buildPlannedActionExplanation(functionCall.name, args, context);

        // Execute the tool
        const toolResult = await this.executeToolCall(
          functionCall.name,
          args,
          context,
          actingUserId,
          originChannelId,
        );

        console.log(`[${timestamp}] [Queen AI] Tool result:`, {
          tool: functionCall.name,
          success: (toolResult as any)?.success ?? true,
        });

        // Log action
        await this.logAiAction({ tool: functionCall.name, actingUserId, args, result: toolResult, originChannelId });

        // Return explanation followed by execution result
        const resultMessage = (toolResult && (toolResult as any).message) || JSON.stringify(toolResult);
        const combined = `${explain}\n\nResult:\n${typeof resultMessage === 'string' ? resultMessage : JSON.stringify(resultMessage, null, 2)}`;
        return { type: 'text', content: combined };
      }

      const text = this.sanitizeAiText(result.response.text());
      console.log(`[${timestamp}] [Queen AI] Gemini response received, length:`, text.length);
      return {
        type: 'text',
        content: text,
      };
    } catch (error) {
      console.error(`[${timestamp}] [Queen AI] Error:`, error);
      return {
        type: 'text',
        content: `Sorry, I encountered an error: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  private buildPlannedActionExplanation(toolName: string, args: any, context?: TaskContext) {
    switch (toolName) {
      case 'create_tasks': {
        const titles = (args.tasks || []).map((t: any) => `- ${t.title}${t.assignedTo ? ` (assign to ${t.assignedTo})` : ''}${t.deliverableId ? ` (deliverable ${t.deliverableId})` : ''}`).join('\n');
        return `Planned action: create ${ (args.tasks || []).length } task(s):\n${titles}\nThese will be created in the project ${context?.projectId || 'current project'} and sprint ${args.tasks && args.tasks[0] && args.tasks[0].sprintId ? args.tasks[0].sprintId : context?.activeSprint?.id || 'active sprint' }.`;
      }
      case 'edit_task':
        return `Planned action: edit task ${args.taskId} with fields: ${Object.keys(args).filter(k => k !== 'taskId').map(k => `${k}=${JSON.stringify(args[k])}`).join(', ')}`;
      case 'delete_task':
        return `Planned action: delete task ${args.taskId}. This is destructive and requires project owner permissions.`;
      case 'assign_task':
        return `Planned action: assign task ${args.taskId} to ${args.assignee}.`;
      case 'move_task':
        return `Planned action: move task ${args.taskId} to column=${args.column || 'unchanged'}${args.sprintId ? ` and sprint ${args.sprintId}` : ''}.`;
      case 'add_comment':
        return `Planned action: add a comment${args.taskId ? ` to task ${args.taskId}` : ''} in channel ${args.channelId || context?.projectId || 'origin channel'}: "${args.text.replace(/\n/g, ' ')}"`;
      case 'search_tasks':
        return `Planned action: search tasks for "${args.query}" (limit ${args.limit || 5}).`;
      default:
        return `Planned action: call ${toolName} with args ${JSON.stringify(args)}`;
    }
  }

  private buildContextPrompt(context: TaskContext): string {
    let prompt = 'You are Queen PM, an AI project management assistant. ';
    
    if (context.activeSprint) {
      prompt += `Current sprint: ${context.activeSprint.name}. `;
    }

    if (context.activeDeliverables && context.activeDeliverables.length > 0) {
      prompt += `Active deliverables: ${context.activeDeliverables.map(d => d.text).join(', ')}. `;
    }

    if (context.teamUsers && context.teamUsers.length > 0) {
      prompt += `Team members: ${context.teamUsers.map(u => u.handle).join(', ')}. `;
    }

    if (context.currentTasks && context.currentTasks.length > 0) {
      prompt += `Current tasks in sprint: ${context.currentTasks.map(t => `#${t.id.slice(-6)}: ${t.title}`).join(', ')}. `;
    }

    prompt += 'Use the available tools to create, edit, or delete tasks based on user requests. ';
    prompt += 'When creating tasks, assign them to the active sprint by default. ';
    prompt += 'For task assignments, use the team member handles (e.g., @dan, @sofia).';

    return prompt;
  }
}
