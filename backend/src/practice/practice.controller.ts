import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { PracticeService } from './practice.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { SubmitAnswerDto } from './dto/submit-answer.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { buildSuccessResponse } from '../common/response.helper';

@Controller('sessions')
export class PracticeController {
  constructor(private readonly practiceService: PracticeService) {}

  // ─── POST /sessions ─────────────────────────────────────────────────────────

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createSession(
    @Body() dto: CreateSessionDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const session = await this.practiceService.createSession(dto, user.sub);
    return buildSuccessResponse(session);
  }

  // ─── GET /sessions/:id ──────────────────────────────────────────────────────

  @Get(':id')
  async getSession(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const session = await this.practiceService.getSession(id, user.sub);
    return buildSuccessResponse(session);
  }

  // ─── POST /sessions/:id/answers ─────────────────────────────────────────────

  @Post(':id/answers')
  @HttpCode(HttpStatus.CREATED)
  async submitAnswer(
    @Param('id') id: string,
    @Body() dto: SubmitAnswerDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const result = await this.practiceService.submitAnswer(id, dto, user.sub);
    return buildSuccessResponse(result);
  }

  // ─── POST /sessions/:id/complete ────────────────────────────────────────────

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  async completeSession(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const result = await this.practiceService.completeSession(id, user.sub);
    return buildSuccessResponse(result);
  }

  // ─── GET /sessions/:id/review ────────────────────────────────────────────────

  @Get(':id/review')
  async reviewSession(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const result = await this.practiceService.reviewSession(id, user.sub);
    return buildSuccessResponse(result);
  }

  // ─── POST /sessions/:id/resume ───────────────────────────────────────────────

  @Post(':id/resume')
  @HttpCode(HttpStatus.OK)
  async resumeSession(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const result = await this.practiceService.resumeSession(id, user.sub);
    return buildSuccessResponse(result);
  }
}
