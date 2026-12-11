import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { UpdatesService } from './updates.service';
import { UpdateFile } from './update-file';

/**
 * Daily GitHub updates. Signed-in users only (the global AuthGuard).
 * The usual way in is the CLI (`npm run updates:apply`); these endpoints let
 * the web app show and apply the same files.
 */
@Controller('updates')
export class UpdatesController {
  constructor(private readonly updatesService: UpdatesService) {}

  /** POST /updates/apply?dryRun=true — body is an update file. */
  @Post('apply')
  apply(@Body() file: UpdateFile, @Query('dryRun') dryRun?: string) {
    return this.updatesService.apply(file, { dryRun: dryRun === 'true' });
  }

  /** GET /updates/runs?projectId=xxx */
  @Get('runs')
  runs(@Query('projectId') projectId: string) {
    return this.updatesService.listRuns(projectId);
  }
}
