import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { AdminService } from './admin.service';
import { QueryUsersDto, QueryAuditLogsDto } from './dto/query-admin.dto';
import { UpdateAiConfigDto } from './dto/update-ai-config.dto';
import { CreatePromptDto } from './dto/create-prompt.dto';
import { UpdateFeatureFlagDto } from './dto/update-feature-flag.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { buildSuccessResponse, buildPaginatedResponse } from '../common/response.helper';
import { Public } from '../auth/decorators/public.decorator';

@Controller()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // ─── GET /admin/users ─────────────────────────────────────────────────────────

  @Get('admin/users')
  @Roles('ADMIN')
  async getUsers(@Query() query: QueryUsersDto) {
    const result = await this.adminService.getUsers(query);
    return buildPaginatedResponse(result.data, result.pagination);
  }

  // ─── GET /admin/ai-config ─────────────────────────────────────────────────────

  @Get('admin/ai-config')
  @Roles('ADMIN')
  async getAiConfig() {
    const data = await this.adminService.getAiConfig();
    return buildSuccessResponse(data);
  }

  // ─── PATCH /admin/ai-config ───────────────────────────────────────────────────

  @Patch('admin/ai-config')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async updateAiConfig(
    @Body() dto: UpdateAiConfigDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const data = await this.adminService.updateAiConfig(dto, user.sub);
    return buildSuccessResponse(data);
  }

  // ─── GET /admin/ai-reports ────────────────────────────────────────────────────

  @Get('admin/ai-reports')
  @Roles('ADMIN')
  async getAiReports() {
    const data = await this.adminService.getAiReports();
    return buildSuccessResponse(data);
  }

  // ─── GET /admin/ai-prompts ────────────────────────────────────────────────────

  @Get('admin/ai-prompts')
  @Roles('ADMIN')
  async getAiPrompts() {
    const data = await this.adminService.getAiPrompts();
    return buildSuccessResponse(data);
  }

  // ─── POST /admin/ai-prompts ───────────────────────────────────────────────────

  @Post('admin/ai-prompts')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.CREATED)
  async createAiPrompt(
    @Body() dto: CreatePromptDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const data = await this.adminService.createAiPrompt(dto, user.sub);
    return buildSuccessResponse(data);
  }

  // ─── PATCH /admin/ai-prompts/:id/activate ────────────────────────────────────

  @Patch('admin/ai-prompts/:id/activate')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async activateAiPrompt(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const data = await this.adminService.activateAiPrompt(id, user.sub);
    return buildSuccessResponse(data);
  }

  // ─── GET /admin/feature-flags ─────────────────────────────────────────────────

  @Get('admin/feature-flags')
  @Roles('ADMIN')
  async getFeatureFlags() {
    const data = await this.adminService.getFeatureFlags();
    return buildSuccessResponse(data);
  }

  // ─── PATCH /admin/feature-flags/:key ─────────────────────────────────────────

  @Patch('admin/feature-flags/:key')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async updateFeatureFlag(
    @Param('key') key: string,
    @Body() dto: UpdateFeatureFlagDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const data = await this.adminService.updateFeatureFlag(key, dto, user.sub);
    return buildSuccessResponse(data);
  }

  // ─── GET /admin/audit-logs ────────────────────────────────────────────────────

  @Get('admin/audit-logs')
  @Roles('ADMIN')
  async getAuditLogs(@Query() query: QueryAuditLogsDto) {
    const result = await this.adminService.getAuditLogs(query);
    return buildPaginatedResponse(result.data, result.pagination);
  }

  // ─── GET /health ──────────────────────────────────────────────────────────────

  @Get('health')
  @Public()
  async getHealth() {
    const data = await this.adminService.getHealth();
    return data;
  }

  // ─── GET /metrics ─────────────────────────────────────────────────────────────

  @Get('metrics')
  @Public()
  async getMetrics() {
    return this.adminService.getMetrics();
  }
}
