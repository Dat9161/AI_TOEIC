import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bull';
import type { Queue } from 'bull';
import OpenAI from 'openai';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AIPromptService } from './ai.prompt.service';
import { AIRateLimitService } from './ai.rate-limit.service';
import { AIUsageLogService } from './ai.usage-log.service';
import { AppException } from '../common/exceptions/app.exception';
import { DictionaryLookupDto } from './dto/dictionary-lookup.dto';
import { CreateChatSessionDto, SendMessageDto } from './dto/chat-message.dto';
import { PromptType, MessageRole } from '@prisma/client';
import type { DictionaryResult } from './ai.processor';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ExplanationResult {
  correctAnswerRationale: string;
  incorrectAnswerRationales: Record<string, string>;
  toeicTip?: string;
}

// ─── Service ──────────────────────────────────────────────────────────────────

@Injectable()
export class AIService {
  private readonly logger = new Logger(AIService.name);
  private readonly openai: OpenAI;
  private readonly aiProvider: string;

  constructor(
    @InjectQueue('ai-jobs') private readonly aiQueue: Queue,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly promptService: AIPromptService,
    private readonly rateLimitService: AIRateLimitService,
    private readonly usageLogService: AIUsageLogService,
    private readonly configService: ConfigService,
  ) {
    this.aiProvider = this.configService.get<string>('AI_PROVIDER', 'openai');
    this.openai = new OpenAI({
      apiKey: this.configService.get<string>('OPENAI_API_KEY', ''),
      timeout: 10000, // 10-second timeout
    });
  }

  // ─── Feature Flag Helper ─────────────────────────────────────────────────────

  private async checkFeatureFlag(flagKey: string): Promise<boolean> {
    const flag = await this.prisma.featureFlag.findUnique({
      where: { flagKey },
    });
    return flag?.isEnabled ?? true;
  }

  // ─── POST /ai/dictionary ─────────────────────────────────────────────────────

  async lookupDictionary(
    dto: DictionaryLookupDto,
    userId: string,
    subscriptionTier: string,
  ) {
    // 1. Check feature flag
    const enabled = await this.checkFeatureFlag('ai_dictionary_enabled');
    if (!enabled) {
      throw new AppException('FEATURE_DISABLED', 'AI dictionary is currently disabled', 403);
    }

    // 2. Check rate limit
    await this.rateLimitService.checkAndIncrementRateLimit(userId, subscriptionTier);

    // 3. Normalize word
    const normalizedWord = dto.word.toLowerCase().trim();

    // 4. Check Redis cache
    const cached = await this.redis.getJson<DictionaryResult>(`ai:dict:${normalizedWord}`);
    if (cached) {
      return { cached: true, data: cached };
    }

    // 5. Cache miss — enqueue Bull job
    const job = await this.aiQueue.add(
      'dictionary',
      { word: normalizedWord, context: dto.context, userId },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: false,
        removeOnFail: false,
        // Job TTL: 5 minutes
        jobId: undefined,
      },
    );

    return {
      cached: false,
      jobId: String(job.id),
      status: 'queued',
      estimatedWaitSeconds: 3,
    };
  }

  // ─── GET /ai/jobs/:jobId ─────────────────────────────────────────────────────

  async getJobStatus(jobId: string) {
    const job = await this.aiQueue.getJob(jobId);

    if (!job) {
      throw new AppException('AI_JOB_NOT_FOUND', 'AI job not found', 404);
    }

    const state = await job.getState();

    switch (state) {
      case 'waiting':
      case 'delayed':
        return { jobId, status: 'queued' };
      case 'active':
        return { jobId, status: 'processing' };
      case 'completed':
        return { jobId, status: 'completed', result: job.returnvalue as unknown };
      case 'failed':
        return { jobId, status: 'failed', error: job.failedReason };
      default:
        return { jobId, status: 'queued' };
    }
  }

  // ─── POST /ai/explain/:questionId ────────────────────────────────────────────

  async explainQuestion(questionId: string, userId: string, subscriptionTier: string) {
    // 1. Check feature flag
    const enabled = await this.checkFeatureFlag('ai_explanation_enabled');
    if (!enabled) {
      throw new AppException('FEATURE_DISABLED', 'AI explanation is currently disabled', 403);
    }

    // 2. Check rate limit
    await this.rateLimitService.checkAndIncrementRateLimit(userId, subscriptionTier);

    // 3. Find question with answer options
    const question = await this.prisma.question.findFirst({
      where: { id: questionId, deletedAt: null, isActive: true },
      include: { answerOptions: true },
    });

    if (!question) {
      throw new AppException('QUESTION_NOT_FOUND', 'Question not found', 404);
    }

    // 4. Check if explanation already exists for this user+question
    const existing = await this.prisma.aIExplanation.findFirst({
      where: { questionId, userId },
    });
    if (existing) {
      return existing;
    }

    // 5. Load active EXPLANATION prompt template
    const template = await this.promptService.getActivePrompt(PromptType.EXPLANATION);

    // Build option map
    const optionMap: Record<string, string> = {};
    for (const opt of question.answerOptions) {
      optionMap[opt.label] = opt.content;
    }
    const correctOption = question.answerOptions.find((o) => o.isCorrect);

    // 6. Render template
    const rendered = this.promptService.renderPrompt(template, {
      questionText: question.questionText,
      optionA: optionMap['A'] ?? '',
      optionB: optionMap['B'] ?? '',
      optionC: optionMap['C'] ?? '',
      optionD: optionMap['D'] ?? '',
      correctAnswer: correctOption?.label ?? '',
      partNumber: String(question.partNumber),
    });

    const { systemPrompt, userPrompt } = this.splitPrompt(rendered);

    // 7. Call AI Provider synchronously with 750 token limit
    let completion: OpenAI.Chat.ChatCompletion;
    try {
      completion = await this.openai.chat.completions.create({
        model: this.configService.get<string>('OPENAI_MODEL', 'gpt-4o-mini'),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
        max_tokens: 750,
      });
    } catch (error) {
      this.logger.error(`AI Provider call failed: ${String(error)}`);
      throw new AppException(
        'AI_PROVIDER_UNAVAILABLE',
        'AI provider is currently unavailable',
        503,
      );
    }

    // 8. Parse JSON response
    const rawContent = completion.choices[0]?.message?.content ?? '{}';
    let explanationData: ExplanationResult;
    try {
      explanationData = JSON.parse(rawContent) as ExplanationResult;
    } catch {
      throw new AppException(
        'AI_PROVIDER_UNAVAILABLE',
        'AI provider returned invalid JSON',
        503,
      );
    }

    const tokenCount = completion.usage?.total_tokens ?? 0;

    // 9. Save to AIExplanation table
    const explanation = await this.prisma.aIExplanation.create({
      data: {
        questionId,
        userId,
        explanationText: JSON.stringify(explanationData),
        tokenCount,
        isFlagged: false,
      },
    });

    // 10. Log usage
    await this.usageLogService.logUsage(userId, 'EXPLANATION', tokenCount, this.aiProvider);

    // 11. Publish event
    await this.redis.publish(
      'events:ai.request.completed',
      JSON.stringify({ userId, requestType: 'EXPLANATION', tokenCount }),
    );

    return explanation;
  }

  // ─── POST /ai/chat/sessions ──────────────────────────────────────────────────

  async createChatSession(dto: CreateChatSessionDto, userId: string) {
    // 1. Check feature flag
    const enabled = await this.checkFeatureFlag('ai_chat_enabled');
    if (!enabled) {
      throw new AppException('FEATURE_DISABLED', 'AI chat is currently disabled', 403);
    }

    // 2. Find question
    const question = await this.prisma.question.findFirst({
      where: { id: dto.questionId, deletedAt: null, isActive: true },
    });
    if (!question) {
      throw new AppException('QUESTION_NOT_FOUND', 'Question not found', 404);
    }

    // 3. Create AIChatSession
    const session = await this.prisma.aIChatSession.create({
      data: {
        questionId: dto.questionId,
        userId,
        startedAt: new Date(),
        isActive: true,
      },
    });

    return session;
  }

  // ─── POST /ai/chat/sessions/:chatSessionId/messages ──────────────────────────

  async sendChatMessage(
    chatSessionId: string,
    dto: SendMessageDto,
    userId: string,
    subscriptionTier: string,
  ) {
    // 1. Check feature flag
    const enabled = await this.checkFeatureFlag('ai_chat_enabled');
    if (!enabled) {
      throw new AppException('FEATURE_DISABLED', 'AI chat is currently disabled', 403);
    }

    // 2. Check rate limit
    await this.rateLimitService.checkAndIncrementRateLimit(userId, subscriptionTier);

    // 3. Find AIChatSession
    const chatSession = await this.prisma.aIChatSession.findFirst({
      where: { id: chatSessionId },
    });
    if (!chatSession) {
      throw new AppException('AI_JOB_NOT_FOUND', 'Chat session not found', 404);
    }
    if (chatSession.userId !== userId) {
      throw new AppException('AI_JOB_NOT_FOUND', 'Chat session not found', 404);
    }

    // 4. Get conversation history
    const history = await this.prisma.aIChatMessage.findMany({
      where: { chatSessionId },
      orderBy: { createdAt: 'asc' },
    });

    // 5. Find AIExplanation for context
    const existingExplanation = await this.prisma.aIExplanation.findFirst({
      where: { questionId: chatSession.questionId, userId },
    });

    // 6. Find question for context
    const question = await this.prisma.question.findFirst({
      where: { id: chatSession.questionId },
      include: { answerOptions: true },
    });

    const correctOption = question?.answerOptions.find((o) => o.isCorrect);
    const previousExplanation = existingExplanation
      ? existingExplanation.explanationText
      : '';

    // Format conversation history for the prompt
    const messagesFormatted = history
      .map((m) => `${m.role}: ${m.content}`)
      .join('\n');

    // 7. Load active CHAT prompt template
    const template = await this.promptService.getActivePrompt(PromptType.CHAT);
    const rendered = this.promptService.renderPrompt(template, {
      questionText: question?.questionText ?? '',
      correctAnswer: correctOption?.label ?? '',
      previousExplanation,
      messages: messagesFormatted,
      currentMessage: dto.content,
    });

    const { systemPrompt, userPrompt } = this.splitPrompt(rendered);

    // Build messages array with history for OpenAI
    const openaiMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: 'system', content: systemPrompt },
    ];
    for (const msg of history) {
      openaiMessages.push({
        role: msg.role === MessageRole.USER ? 'user' : 'assistant',
        content: msg.content,
      });
    }
    openaiMessages.push({ role: 'user', content: dto.content });

    // Call AI Provider
    let completion: OpenAI.Chat.ChatCompletion;
    try {
      completion = await this.openai.chat.completions.create({
        model: this.configService.get<string>('OPENAI_MODEL', 'gpt-4o-mini'),
        messages: openaiMessages,
        max_tokens: 400,
      });
    } catch (error) {
      this.logger.error(`AI Provider call failed: ${String(error)}`);
      throw new AppException(
        'AI_PROVIDER_UNAVAILABLE',
        'AI provider is currently unavailable',
        503,
      );
    }

    const assistantContent = completion.choices[0]?.message?.content ?? '';
    const tokenCount = completion.usage?.total_tokens ?? 0;

    // 8. Save user message
    const userMessage = await this.prisma.aIChatMessage.create({
      data: {
        chatSessionId,
        questionId: chatSession.questionId,
        userId,
        role: MessageRole.USER,
        content: dto.content,
        tokenCount: 0,
      },
    });

    // 9. Save assistant response
    const assistantMessage = await this.prisma.aIChatMessage.create({
      data: {
        chatSessionId,
        questionId: chatSession.questionId,
        userId,
        role: MessageRole.ASSISTANT,
        content: assistantContent,
        tokenCount,
      },
    });

    // 10. Update AIChatSession.lastMessageAt
    await this.prisma.aIChatSession.update({
      where: { id: chatSessionId },
      data: { lastMessageAt: new Date() },
    });

    // 11. Log usage
    await this.usageLogService.logUsage(userId, 'CHAT', tokenCount, this.aiProvider);

    // 12. Publish event
    await this.redis.publish(
      'events:ai.request.completed',
      JSON.stringify({ userId, requestType: 'CHAT', tokenCount }),
    );

    return { userMessage, assistantMessage };
  }

  // ─── GET /ai/chat/sessions/:chatSessionId/messages ───────────────────────────

  async getChatMessages(chatSessionId: string, userId: string) {
    // 1. Find AIChatSession
    const chatSession = await this.prisma.aIChatSession.findFirst({
      where: { id: chatSessionId },
    });
    if (!chatSession) {
      throw new AppException('AI_JOB_NOT_FOUND', 'Chat session not found', 404);
    }
    if (chatSession.userId !== userId) {
      throw new AppException('AI_JOB_NOT_FOUND', 'Chat session not found', 404);
    }

    // 2. Fetch all messages ordered by createdAt ASC
    const messages = await this.prisma.aIChatMessage.findMany({
      where: { chatSessionId },
      orderBy: { createdAt: 'asc' },
    });

    return messages;
  }

  // ─── POST /ai/reports/:explanationId/flag ────────────────────────────────────

  async flagExplanation(explanationId: string) {
    // 1. Find AIExplanation
    const explanation = await this.prisma.aIExplanation.findUnique({
      where: { id: explanationId },
    });
    if (!explanation) {
      throw new AppException('AI_JOB_NOT_FOUND', 'Explanation not found', 404);
    }

    // 2. Set isFlagged = true
    await this.prisma.aIExplanation.update({
      where: { id: explanationId },
      data: { isFlagged: true },
    });

    return { message: 'Report submitted successfully' };
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  /**
   * Split a combined prompt string into system and user parts.
   */
  private splitPrompt(prompt: string): { systemPrompt: string; userPrompt: string } {
    const systemMatch = /^System:\s*([\s\S]*?)(?=\n\nUser:)/i.exec(prompt);
    const userMatch = /\n\nUser:\s*([\s\S]*)$/i.exec(prompt);

    const systemPrompt = systemMatch ? systemMatch[1].trim() : '';
    const userPrompt = userMatch ? userMatch[1].trim() : prompt;

    return { systemPrompt, userPrompt };
  }
}
