import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Difficulty, Skill, ToeicFormat, QuestionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AppException } from '../common/exceptions/app.exception';
import { buildPaginatedResponse } from '../common/response.helper';
import { QueryQuestionsDto } from './dto/query-questions.dto';
import { CreateQuestionDto } from './dto/create-question.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';
import { CreatePassageDto } from './dto/create-passage.dto';
import * as XLSX from 'xlsx';
import { parse as csvParse } from 'csv-parse/sync';
import { validateImportRow } from './question.validation';

const QUESTION_CACHE_KEY_PREFIX = 'questions:';

@Injectable()
export class QuestionService {
  private readonly cacheTtl: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly auditLogService: AuditLogService,
    private readonly configService: ConfigService,
  ) {
    this.cacheTtl = parseInt(
      this.configService.get<string>('QUESTION_CACHE_TTL_SECONDS', '3600'),
      10,
    );
  }

  // ─── GET /questions ───────────────────────────────────────────────────────────

  async findAll(query: QueryQuestionsDto) {
    const { partNumber, difficulty, skill, topic, toeicFormat, page, pageSize } = query;

    const cacheKey = `${QUESTION_CACHE_KEY_PREFIX}p${partNumber ?? ''}:d${difficulty ?? ''}:s${skill ?? ''}:t${topic ?? ''}:f${toeicFormat ?? ''}:pg${page}:ps${pageSize}`;

    // Check cache
    const cached = await this.redis.getJson<ReturnType<typeof buildPaginatedResponse>>(cacheKey);
    if (cached) {
      return cached;
    }

    // Build where clause
    const where: Record<string, unknown> = {
      deletedAt: null,
      isActive: true,
    };

    if (partNumber !== undefined) where.partNumber = partNumber;
    if (difficulty) where.difficulty = difficulty as Difficulty;
    if (skill) where.skill = skill as Skill;
    if (topic) where.topic = { contains: topic, mode: 'insensitive' };
    if (toeicFormat) where.toeicFormat = toeicFormat as ToeicFormat;

    const skip = (page - 1) * pageSize;

    const [questions, total] = await Promise.all([
      this.prisma.question.findMany({
        where,
        skip,
        take: pageSize,
        include: { answerOptions: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.question.count({ where }),
    ]);

    const totalPages = Math.ceil(total / pageSize);
    const result = buildPaginatedResponse(questions, { page, pageSize, total, totalPages });

    // Cache result
    await this.redis.setJson(cacheKey, result, this.cacheTtl);

    return result;
  }

  // ─── GET /questions/:id ───────────────────────────────────────────────────────

  async findOne(id: string) {
    const question = await this.prisma.question.findFirst({
      where: { id, deletedAt: null },
      include: { answerOptions: true, passage: true },
    });

    if (!question) {
      throw new AppException('QUESTION_NOT_FOUND', 'Question not found', 404);
    }

    return question;
  }

  // ─── POST /questions ──────────────────────────────────────────────────────────

  async create(dto: CreateQuestionDto, actorId: string) {
    // Validate listening requirements
    if (dto.skill === 'LISTENING') {
      if (!dto.audioUrl) {
        throw new AppException('VALIDATION_ERROR', 'Listening questions require audioUrl', 422);
      }
      if (!dto.transcript) {
        throw new AppException('VALIDATION_ERROR', 'Listening questions require transcript', 422);
      }
    }

    // Validate single-choice constraint
    if (dto.questionType === 'SINGLE_CHOICE') {
      const correctCount = dto.answerOptions.filter((o) => o.isCorrect).length;
      if (correctCount !== 1) {
        throw new AppException(
          'QUESTION_SINGLE_CHOICE_CONSTRAINT',
          'Single choice questions must have exactly one correct answer',
          422,
        );
      }
    }

    // Validate passage reference
    if (dto.passageId) {
      const passage = await this.prisma.passage.findUnique({ where: { id: dto.passageId } });
      if (!passage) {
        throw new AppException(
          'QUESTION_INVALID_PASSAGE_REF',
          'Referenced passage does not exist',
          422,
        );
      }
    }

    // Create question + answerOptions in a transaction
    const question = await this.prisma.$transaction(async (tx) => {
      return tx.question.create({
        data: {
          toeicFormat: dto.toeicFormat as ToeicFormat,
          partNumber: dto.partNumber,
          skill: dto.skill as Skill,
          difficulty: dto.difficulty as Difficulty,
          topic: dto.topic,
          questionType: dto.questionType as QuestionType,
          questionText: dto.questionText,
          explanation: dto.explanation,
          audioUrl: dto.audioUrl ?? null,
          transcript: dto.transcript ?? null,
          passageId: dto.passageId ?? null,
          orderInPassage: dto.orderInPassage ?? null,
          answerOptions: {
            create: dto.answerOptions.map((o) => ({
              label: o.label,
              content: o.content,
              isCorrect: o.isCorrect,
            })),
          },
        },
        include: { answerOptions: true },
      });
    });

    // Write audit log
    await this.auditLogService.log({
      actorId,
      entityType: 'Question',
      entityId: question.id,
      action: 'CREATE',
      beforeState: null,
      afterState: question as unknown as object,
    });

    // Invalidate cache
    await this.invalidateQuestionCache();

    return question;
  }

  // ─── PUT /questions/:id ───────────────────────────────────────────────────────

  async update(id: string, dto: UpdateQuestionDto, actorId: string) {
    // Find existing question
    const existing = await this.prisma.question.findFirst({
      where: { id, deletedAt: null },
      include: { answerOptions: true },
    });

    if (!existing) {
      throw new AppException('QUESTION_NOT_FOUND', 'Question not found', 404);
    }

    // Determine effective values (merge with existing)
    const effectiveSkill = dto.skill ?? existing.skill;
    const effectiveQuestionType = dto.questionType ?? existing.questionType;
    const effectiveAnswerOptions = dto.answerOptions ?? existing.answerOptions.map((o) => ({
      label: o.label,
      content: o.content,
      isCorrect: o.isCorrect,
    }));

    // Validate listening requirements
    if (effectiveSkill === 'LISTENING') {
      const effectiveAudioUrl = dto.audioUrl !== undefined ? dto.audioUrl : existing.audioUrl;
      const effectiveTranscript = dto.transcript !== undefined ? dto.transcript : existing.transcript;

      if (!effectiveAudioUrl) {
        throw new AppException('VALIDATION_ERROR', 'Listening questions require audioUrl', 422);
      }
      if (!effectiveTranscript) {
        throw new AppException('VALIDATION_ERROR', 'Listening questions require transcript', 422);
      }
    }

    // Validate single-choice constraint
    if (effectiveQuestionType === 'SINGLE_CHOICE') {
      const correctCount = effectiveAnswerOptions.filter((o) => o.isCorrect).length;
      if (correctCount !== 1) {
        throw new AppException(
          'QUESTION_SINGLE_CHOICE_CONSTRAINT',
          'Single choice questions must have exactly one correct answer',
          422,
        );
      }
    }

    // Validate passage reference
    const effectivePassageId = dto.passageId !== undefined ? dto.passageId : existing.passageId;
    if (effectivePassageId) {
      const passage = await this.prisma.passage.findUnique({ where: { id: effectivePassageId } });
      if (!passage) {
        throw new AppException(
          'QUESTION_INVALID_PASSAGE_REF',
          'Referenced passage does not exist',
          422,
        );
      }
    }

    const beforeState = { ...existing } as unknown as object;

    // Update question + replace answerOptions in a transaction
    const updated = await this.prisma.$transaction(async (tx) => {
      // Delete existing answer options
      await tx.answerOption.deleteMany({ where: { questionId: id } });

      // Update question and create new answer options
      return tx.question.update({
        where: { id },
        data: {
          ...(dto.toeicFormat && { toeicFormat: dto.toeicFormat as ToeicFormat }),
          ...(dto.partNumber !== undefined && { partNumber: dto.partNumber }),
          ...(dto.skill && { skill: dto.skill as Skill }),
          ...(dto.difficulty && { difficulty: dto.difficulty as Difficulty }),
          ...(dto.topic !== undefined && { topic: dto.topic }),
          ...(dto.questionType && { questionType: dto.questionType as QuestionType }),
          ...(dto.questionText !== undefined && { questionText: dto.questionText }),
          ...(dto.explanation !== undefined && { explanation: dto.explanation }),
          ...(dto.audioUrl !== undefined && { audioUrl: dto.audioUrl }),
          ...(dto.transcript !== undefined && { transcript: dto.transcript }),
          ...(dto.passageId !== undefined && { passageId: dto.passageId }),
          ...(dto.orderInPassage !== undefined && { orderInPassage: dto.orderInPassage }),
          answerOptions: {
            create: effectiveAnswerOptions.map((o) => ({
              label: o.label,
              content: o.content,
              isCorrect: o.isCorrect,
            })),
          },
        },
        include: { answerOptions: true },
      });
    });

    const afterState = { ...updated } as unknown as object;

    // Write audit log
    await this.auditLogService.log({
      actorId,
      entityType: 'Question',
      entityId: id,
      action: 'UPDATE',
      beforeState,
      afterState,
    });

    // Invalidate cache
    await this.invalidateQuestionCache();

    return updated;
  }

  // ─── DELETE /questions/:id ────────────────────────────────────────────────────

  async remove(id: string, actorId: string) {
    const existing = await this.prisma.question.findFirst({
      where: { id, deletedAt: null },
      include: { answerOptions: true },
    });

    if (!existing) {
      throw new AppException('QUESTION_NOT_FOUND', 'Question not found', 404);
    }

    const beforeState = { ...existing } as unknown as object;

    // Soft delete
    await this.prisma.question.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    // Write audit log
    await this.auditLogService.log({
      actorId,
      entityType: 'Question',
      entityId: id,
      action: 'DELETE',
      beforeState,
      afterState: null,
    });

    // Invalidate cache
    await this.invalidateQuestionCache();

    return { message: 'Question deleted successfully' };
  }

  // ─── POST /questions/import ───────────────────────────────────────────────────

  async importQuestions(
    file: Express.Multer.File,
    actorId: string,
  ): Promise<{
    imported: number;
    failed: number;
    errors: Array<{ row: number; field: string; message: string }>;
  }> {
    const rows = this.parseFile(file);

    const validRows: Array<{ row: number; data: Record<string, unknown> }> = [];
    const allErrors: Array<{ row: number; field: string; message: string }> = [];

    for (let i = 0; i < rows.length; i++) {
      const rowErrors = validateImportRow(rows[i] as Record<string, unknown>, i + 1);
      if (rowErrors.length > 0) {
        allErrors.push(...rowErrors);
      } else {
        validRows.push({ row: i + 1, data: rows[i] as Record<string, unknown> });
      }
    }

    // If ALL rows invalid
    if (validRows.length === 0 && rows.length > 0) {
      throw new AppException(
        'IMPORT_INVALID_FORMAT',
        'All rows in the import file are invalid',
        400,
        allErrors,
      );
    }

    // Bulk create valid questions
    let imported = 0;
    for (const { data } of validRows) {
      try {
        const options = this.buildAnswerOptionsFromRow(data);
        await this.prisma.question.create({
          data: {
            toeicFormat: (data.toeicFormat as ToeicFormat) ?? 'L_R',
            partNumber: Number(data.partNumber),
            skill: (data.skill as Skill) ?? 'READING',
            difficulty: (data.difficulty as Difficulty) ?? 'MEDIUM',
            topic: String(data.topic ?? 'General'),
            questionType: (data.questionType as QuestionType) ?? 'SINGLE_CHOICE',
            questionText: String(data.questionText),
            explanation: String(data.explanation ?? ''),
            audioUrl: data.audioUrl ? String(data.audioUrl) : null,
            transcript: data.transcript ? String(data.transcript) : null,
            passageId: data.passageId ? String(data.passageId) : null,
            answerOptions: {
              create: options,
            },
          },
        });
        imported++;
      } catch {
        // If individual row fails DB insert, count as failed
        allErrors.push({ row: validRows.indexOf(validRows.find((v) => v.data === data)!) + 1, field: 'db', message: 'Failed to insert row into database' });
      }
    }

    // Invalidate cache
    await this.invalidateQuestionCache();

    return {
      imported,
      failed: allErrors.length,
      errors: allErrors,
    };
  }

  // ─── GET /passages ────────────────────────────────────────────────────────────

  async findAllPassages(page: number = 1, pageSize: number = 20, partNumber?: number) {
    const where: Record<string, unknown> = {};

    if (partNumber !== undefined) {
      where.questions = {
        some: { partNumber, deletedAt: null },
      };
    }

    const skip = (page - 1) * pageSize;

    const [passages, total] = await Promise.all([
      this.prisma.passage.findMany({
        where,
        skip,
        take: pageSize,
        include: {
          _count: { select: { questions: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.passage.count({ where }),
    ]);

    const totalPages = Math.ceil(total / pageSize);
    return buildPaginatedResponse(passages, { page, pageSize, total, totalPages });
  }

  // ─── POST /passages ───────────────────────────────────────────────────────────

  async createPassage(dto: CreatePassageDto) {
    const passage = await this.prisma.passage.create({
      data: {
        content: dto.content,
        imageUrl: dto.imageUrl ?? null,
      },
    });

    return passage;
  }

  // ─── Private Helpers ──────────────────────────────────────────────────────────

  private async invalidateQuestionCache(): Promise<void> {
    try {
      const keys = await this.redis.keys(`${QUESTION_CACHE_KEY_PREFIX}*`);
      if (keys.length > 0) {
        await this.redis.delMany(keys);
      }
    } catch (err) {
      console.error('Failed to invalidate question cache:', err);
    }
  }

  private parseFile(file: Express.Multer.File): Record<string, unknown>[] {
    const ext = file.originalname.split('.').pop()?.toLowerCase();
    const mime = file.mimetype;

    if (ext === 'json' || mime === 'application/json') {
      return JSON.parse(file.buffer.toString('utf-8')) as Record<string, unknown>[];
    }

    if (ext === 'csv' || mime === 'text/csv') {
      return csvParse(file.buffer.toString('utf-8'), {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as Record<string, unknown>[];
    }

    if (ext === 'xlsx' || ext === 'xls' || mime.includes('spreadsheet') || mime.includes('excel')) {
      const workbook = XLSX.read(file.buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      return XLSX.utils.sheet_to_json(sheet) as Record<string, unknown>[];
    }

    throw new AppException(
      'IMPORT_UNSUPPORTED_FORMAT',
      'Unsupported file format. Use .xlsx, .csv, or .json',
      400,
    );
  }

  private buildAnswerOptionsFromRow(
    data: Record<string, unknown>,
  ): Array<{ label: string; content: string; isCorrect: boolean }> {
    const correctAnswer = String(data.correctAnswer ?? '').toUpperCase();
    const options: Array<{ label: string; content: string; isCorrect: boolean }> = [];

    for (const label of ['A', 'B', 'C', 'D']) {
      const content = data[`option${label}`];
      if (content && String(content).trim() !== '') {
        options.push({
          label,
          content: String(content),
          isCorrect: correctAnswer === label,
        });
      }
    }

    return options;
  }
}
