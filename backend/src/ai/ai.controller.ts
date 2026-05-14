import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { AIService } from './ai.service';
import { DictionaryLookupDto } from './dto/dictionary-lookup.dto';
import { CreateChatSessionDto, SendMessageDto } from './dto/chat-message.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { buildSuccessResponse } from '../common/response.helper';

@Controller('ai')
export class AIController {
  constructor(private readonly aiService: AIService) {}

  // ─── POST /ai/dictionary ─────────────────────────────────────────────────────

  @Post('dictionary')
  @HttpCode(HttpStatus.OK)
  async lookupDictionary(
    @Body() dto: DictionaryLookupDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const result = await this.aiService.lookupDictionary(
      dto,
      user.sub,
      user.role,
    );

    // If cache hit, return 200 with data
    if (result.cached) {
      return buildSuccessResponse(result.data);
    }

    // Cache miss — return 202 with job info
    return {
      success: true,
      data: {
        jobId: result.jobId,
        status: result.status,
        estimatedWaitSeconds: result.estimatedWaitSeconds,
      },
      meta: {
        requestId: uuidv4(),
        timestamp: new Date().toISOString(),
      },
    };
  }

  // ─── GET /ai/jobs/:jobId ─────────────────────────────────────────────────────

  @Get('jobs/:jobId')
  async getJobStatus(@Param('jobId') jobId: string) {
    const result = await this.aiService.getJobStatus(jobId);
    return buildSuccessResponse(result);
  }

  // ─── POST /ai/explain/:questionId ────────────────────────────────────────────

  @Post('explain/:questionId')
  @HttpCode(HttpStatus.OK)
  async explainQuestion(
    @Param('questionId') questionId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const result = await this.aiService.explainQuestion(
      questionId,
      user.sub,
      user.role,
    );
    return buildSuccessResponse(result);
  }

  // ─── POST /ai/chat/sessions ──────────────────────────────────────────────────

  @Post('chat/sessions')
  @HttpCode(HttpStatus.CREATED)
  async createChatSession(
    @Body() dto: CreateChatSessionDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const result = await this.aiService.createChatSession(dto, user.sub);
    return buildSuccessResponse(result);
  }

  // ─── POST /ai/chat/sessions/:chatSessionId/messages ──────────────────────────

  @Post('chat/sessions/:chatSessionId/messages')
  @HttpCode(HttpStatus.CREATED)
  async sendChatMessage(
    @Param('chatSessionId') chatSessionId: string,
    @Body() dto: SendMessageDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const result = await this.aiService.sendChatMessage(
      chatSessionId,
      dto,
      user.sub,
      user.role,
    );
    return buildSuccessResponse(result);
  }

  // ─── GET /ai/chat/sessions/:chatSessionId/messages ───────────────────────────

  @Get('chat/sessions/:chatSessionId/messages')
  async getChatMessages(
    @Param('chatSessionId') chatSessionId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const result = await this.aiService.getChatMessages(chatSessionId, user.sub);
    return buildSuccessResponse(result);
  }

  // ─── POST /ai/reports/:explanationId/flag ────────────────────────────────────

  @Post('reports/:explanationId/flag')
  @HttpCode(HttpStatus.OK)
  async flagExplanation(@Param('explanationId') explanationId: string) {
    const result = await this.aiService.flagExplanation(explanationId);
    return buildSuccessResponse(result);
  }
}
