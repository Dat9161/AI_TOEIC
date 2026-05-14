import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { QuestionService } from './question.service';
import { QueryQuestionsDto } from './dto/query-questions.dto';
import { CreateQuestionDto } from './dto/create-question.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';
import { CreatePassageDto } from './dto/create-passage.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { buildSuccessResponse } from '../common/response.helper';

@Controller()
export class QuestionController {
  constructor(private readonly questionService: QuestionService) {}

  // ─── GET /questions ─────────────────────────────────────────────────────────

  @Get('questions')
  async findAll(@Query() query: QueryQuestionsDto) {
    return this.questionService.findAll(query);
  }

  // ─── GET /questions/:id ─────────────────────────────────────────────────────

  @Get('questions/:id')
  async findOne(@Param('id') id: string) {
    const question = await this.questionService.findOne(id);
    return buildSuccessResponse(question);
  }

  // ─── POST /questions/import ─────────────────────────────────────────────────
  // NOTE: This must be declared BEFORE POST /questions to avoid route conflicts

  @Post('questions/import')
  @Roles('ADMIN')
  @UseInterceptors(FileInterceptor('file'))
  async importQuestions(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: JwtPayload,
    @Res() res: Response,
  ) {
    const result = await this.questionService.importQuestions(file, user.sub);

    if (result.failed === 0) {
      return res.status(HttpStatus.CREATED).json(buildSuccessResponse(result));
    }

    // Partial failure — 207 Multi-Status
    return res.status(207).json(buildSuccessResponse(result));
  }

  // ─── POST /questions ────────────────────────────────────────────────────────

  @Post('questions')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateQuestionDto, @CurrentUser() user: JwtPayload) {
    const question = await this.questionService.create(dto, user.sub);
    return buildSuccessResponse(question);
  }

  // ─── PUT /questions/:id ─────────────────────────────────────────────────────

  @Put('questions/:id')
  @Roles('ADMIN')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateQuestionDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const question = await this.questionService.update(id, dto, user.sub);
    return buildSuccessResponse(question);
  }

  // ─── DELETE /questions/:id ──────────────────────────────────────────────────

  @Delete('questions/:id')
  @Roles('ADMIN')
  async remove(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    const result = await this.questionService.remove(id, user.sub);
    return buildSuccessResponse(result);
  }

  // ─── GET /passages ──────────────────────────────────────────────────────────

  @Get('passages')
  async findAllPassages(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('partNumber') partNumber?: string,
  ) {
    return this.questionService.findAllPassages(
      page ? parseInt(page, 10) : 1,
      pageSize ? parseInt(pageSize, 10) : 20,
      partNumber ? parseInt(partNumber, 10) : undefined,
    );
  }

  // ─── POST /passages ─────────────────────────────────────────────────────────

  @Post('passages')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.CREATED)
  async createPassage(@Body() dto: CreatePassageDto) {
    const passage = await this.questionService.createPassage(dto);
    return buildSuccessResponse(passage);
  }
}
