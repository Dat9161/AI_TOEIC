import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Job } from 'bull';
import OpenAI from 'openai';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AIPromptService } from './ai.prompt.service';
import { AIUsageLogService } from './ai.usage-log.service';
import { PromptType } from '@prisma/client';
import { AppException } from '../common/exceptions/app.exception';

// ─── Job Data Types ───────────────────────────────────────────────────────────

export interface DictionaryJobData {
  word: string;
  context?: string;
  userId: string;
}

export interface DictionaryResult {
  word: string;
  ipa: string;
  partOfSpeech: string;
  definitionEn: string;
  definitionVi: string;
  examples: string[];
  synonyms: string[];
  antonyms: string[];
}

// ─── Processor ────────────────────────────────────────────────────────────────

@Processor('ai-jobs')
export class AIProcessor {
  private readonly logger = new Logger(AIProcessor.name);
  private readonly openai: OpenAI;
  private readonly aiProvider: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly promptService: AIPromptService,
    private readonly usageLogService: AIUsageLogService,
    private readonly configService: ConfigService,
  ) {
    this.aiProvider = this.configService.get<string>('AI_PROVIDER', 'openai');
    this.openai = new OpenAI({
      apiKey: this.configService.get<string>('OPENAI_API_KEY', ''),
      timeout: 10000, // 10-second timeout
    });
  }

  // ─── Dictionary Job ─────────────────────────────────────────────────────────

  @Process('dictionary')
  async processDictionary(job: Job<DictionaryJobData>): Promise<DictionaryResult> {
    const { word, context, userId } = job.data;
    const normalizedWord = word.toLowerCase().trim();

    this.logger.log(`Processing dictionary job for word: "${normalizedWord}"`);

    // 1. Load active DICTIONARY prompt template
    const template = await this.promptService.getActivePrompt(PromptType.DICTIONARY);

    // 2. Render template with variables
    const renderedPrompt = this.promptService.renderPrompt(template, {
      word: normalizedWord,
      context: context ?? '',
    });

    // 3. Split system and user parts from the rendered prompt
    const { systemPrompt, userPrompt } = this.splitPrompt(renderedPrompt);

    // 4. Call OpenAI API
    let completion: OpenAI.Chat.ChatCompletion;
    try {
      completion = await this.openai.chat.completions.create({
        model: this.configService.get<string>('OPENAI_MODEL', 'gpt-4o-mini'),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
        max_tokens: 500,
      });
    } catch (error) {
      this.logger.error(`AI Provider call failed: ${String(error)}`);
      throw new AppException(
        'AI_PROVIDER_UNAVAILABLE',
        'AI provider is currently unavailable',
        503,
      );
    }

    // 5. Parse JSON response
    const rawContent = completion.choices[0]?.message?.content ?? '{}';
    let result: DictionaryResult;
    try {
      result = JSON.parse(rawContent) as DictionaryResult;
    } catch {
      throw new AppException(
        'AI_PROVIDER_UNAVAILABLE',
        'AI provider returned invalid JSON',
        503,
      );
    }

    // 6. Validate required fields
    const requiredFields: (keyof DictionaryResult)[] = [
      'word',
      'ipa',
      'partOfSpeech',
      'definitionEn',
      'definitionVi',
      'examples',
      'synonyms',
      'antonyms',
    ];
    for (const field of requiredFields) {
      if (result[field] === undefined || result[field] === null) {
        throw new AppException(
          'AI_PROVIDER_UNAVAILABLE',
          `AI provider response missing required field: ${field}`,
          503,
        );
      }
    }

    // 7. Cache result in Redis
    const cacheTtlDays = parseInt(
      this.configService.get<string>('AI_DICT_CACHE_TTL_DAYS', '7'),
      10,
    );
    const cacheTtlSeconds = cacheTtlDays * 24 * 60 * 60;
    await this.redis.setJson(`ai:dict:${normalizedWord}`, result, cacheTtlSeconds);

    // 8. Log usage
    const tokenCount = completion.usage?.total_tokens ?? 0;
    await this.usageLogService.logUsage(userId, 'DICTIONARY', tokenCount, this.aiProvider);

    // 9. Publish event to Redis
    await this.redis.publish(
      'events:ai.request.completed',
      JSON.stringify({ userId, requestType: 'DICTIONARY', tokenCount }),
    );

    this.logger.log(`Dictionary job completed for word: "${normalizedWord}"`);
    return result;
  }

  // ─── Explain Job ────────────────────────────────────────────────────────────

  @Process('explain')
  async processExplain(job: Job<{ questionId: string; userId: string }>): Promise<unknown> {
    // This is handled synchronously in the service, but we keep the processor
    // for potential future async use
    this.logger.log(`Processing explain job for question: ${job.data.questionId}`);
    return { status: 'handled_synchronously' };
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  /**
   * Split a combined prompt string into system and user parts.
   * Expects format: "System: ...\n\nUser: ..."
   */
  private splitPrompt(prompt: string): { systemPrompt: string; userPrompt: string } {
    const systemMatch = /^System:\s*([\s\S]*?)(?=\n\nUser:)/i.exec(prompt);
    const userMatch = /\n\nUser:\s*([\s\S]*)$/i.exec(prompt);

    const systemPrompt = systemMatch ? systemMatch[1].trim() : '';
    const userPrompt = userMatch ? userMatch[1].trim() : prompt;

    return { systemPrompt, userPrompt };
  }
}
