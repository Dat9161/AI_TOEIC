import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { VocabularyService } from './vocabulary.service';
import { CreateVocabularyDto } from './dto/create-vocabulary.dto';
import { QueryVocabularyDto, SearchVocabularyDto } from './dto/query-vocabulary.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { buildSuccessResponse, buildPaginatedResponse } from '../common/response.helper';

@Controller('vocabulary')
export class VocabularyController {
  constructor(private readonly vocabularyService: VocabularyService) {}

  // ─── GET /vocabulary ─────────────────────────────────────────────────────────

  @Get()
  async getVocabulary(
    @CurrentUser() user: JwtPayload,
    @Query() query: QueryVocabularyDto,
  ) {
    const result = await this.vocabularyService.getVocabulary(user.sub, query);
    return buildPaginatedResponse(result.data, result.pagination);
  }

  // ─── GET /vocabulary/search ──────────────────────────────────────────────────

  @Get('search')
  async searchVocabulary(
    @CurrentUser() user: JwtPayload,
    @Query() query: SearchVocabularyDto,
  ) {
    const result = await this.vocabularyService.searchVocabulary(user.sub, query);
    return buildPaginatedResponse(result.data, result.pagination);
  }

  // ─── POST /vocabulary ────────────────────────────────────────────────────────

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createVocabulary(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateVocabularyDto,
  ) {
    const entry = await this.vocabularyService.createVocabulary(user.sub, dto);
    return buildSuccessResponse(entry);
  }

  // ─── DELETE /vocabulary/:id ──────────────────────────────────────────────────

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async deleteVocabulary(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
  ) {
    const result = await this.vocabularyService.deleteVocabulary(user.sub, id);
    return buildSuccessResponse(result);
  }
}
