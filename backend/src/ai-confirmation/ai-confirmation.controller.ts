import { Controller, Post, Body, HttpException, HttpStatus, UseGuards } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { DRIZZLE } from '../database/database.provider';
import * as schema from '../db/schema';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import { AuthGuard } from '../auth/auth.guard';

type Db = NodePgDatabase<typeof schema>;

@UseGuards(AuthGuard)
@Controller('ai/confirm')
export class AiConfirmationController {
  constructor(@Inject(DRIZZLE) private readonly db: Db) {}

  @Post()
  async confirm(@Body() body: { token: string }) {
    const { token } = body;
    const existing = await this.db.query.aiActionConfirmations.findFirst({ where: eq(schema.aiActionConfirmations.token, token) });
    if (!existing) throw new HttpException('Token not found', HttpStatus.NOT_FOUND);
    if (existing.used) throw new HttpException('Token already used', HttpStatus.BAD_REQUEST);
    if (existing.expiresAt && new Date(existing.expiresAt) < new Date()) throw new HttpException('Token expired', HttpStatus.BAD_REQUEST);
    await this.db.update(schema.aiActionConfirmations).set({ used: true }).where(eq(schema.aiActionConfirmations.id, existing.id));
    return { success: true, tool: existing.tool, args: existing.args };
  }
}
