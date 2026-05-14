import { Controller, Get, Query } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { QuerySessionsDto, QueryProgressDto } from './dto/query-analytics.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { buildSuccessResponse, buildPaginatedResponse } from '../common/response.helper';

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  // ─── GET /analytics/dashboard ────────────────────────────────────────────────

  @Get('dashboard')
  async getDashboard(@CurrentUser() user: JwtPayload) {
    const data = await this.analyticsService.getDashboard(user.sub);
    return buildSuccessResponse(data);
  }

  // ─── GET /analytics/sessions ─────────────────────────────────────────────────

  @Get('sessions')
  async getSessions(
    @CurrentUser() user: JwtPayload,
    @Query() query: QuerySessionsDto,
  ) {
    const result = await this.analyticsService.getSessions(
      user.sub,
      query.page ?? 1,
      query.pageSize ?? 20,
      query.startDate,
      query.endDate,
    );
    return buildPaginatedResponse(result.data, result.pagination);
  }

  // ─── GET /analytics/progress ─────────────────────────────────────────────────

  @Get('progress')
  async getProgress(
    @CurrentUser() user: JwtPayload,
    @Query() query: QueryProgressDto,
  ) {
    const data = await this.analyticsService.getProgress(
      user.sub,
      query.timeRange ?? '30d',
    );
    return buildSuccessResponse(data);
  }

  // ─── GET /analytics/recommendations ──────────────────────────────────────────

  @Get('recommendations')
  async getRecommendations(@CurrentUser() user: JwtPayload) {
    const data = await this.analyticsService.getRecommendations(user.sub);
    return buildSuccessResponse(data);
  }
}
