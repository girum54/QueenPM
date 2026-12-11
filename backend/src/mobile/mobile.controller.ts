import { Controller, Get, Headers, Query, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import { Public } from '../auth/public.decorator';
import { MobileService } from './mobile.service';

/**
 * Read-only feed for the phone app, which has no login yet.
 * Instead of a session it sends `Authorization: Bearer <MOBILE_VIEW_TOKEN>`.
 * With no token configured the endpoint is closed.
 */
@Public()
@Controller('mobile')
export class MobileController {
  constructor(private readonly mobileService: MobileService) {}

  /** GET /mobile/sprint?projectId=xxx (projectId optional: newest active sprint) */
  @Get('sprint')
  sprint(@Headers('authorization') authorization?: string, @Query('projectId') projectId?: string) {
    checkViewToken(authorization);
    return this.mobileService.sprint(projectId);
  }
}

function checkViewToken(authorization?: string) {
  const expected = process.env.MOBILE_VIEW_TOKEN;
  const given = authorization?.replace(/^Bearer\s+/i, '') ?? '';
  const ok =
    !!expected &&
    given.length === expected.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) throw new UnauthorizedException('A valid view token is required.');
}
