import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PromptType } from '@prisma/client';

// ─── Default Prompt Templates ─────────────────────────────────────────────────

const DEFAULT_DICTIONARY_PROMPT = `System: You are a concise English-Vietnamese dictionary assistant for TOEIC learners. Always respond in valid JSON format only. No extra text outside JSON.

User: Look up the word: "{{word}}"
Context (if provided): "{{context}}"

Respond with this exact JSON structure:
{
  "word": "{{word}}",
  "ipa": "/pronunciation/",
  "partOfSpeech": "noun|verb|adjective|adverb|...",
  "definitionEn": "Clear English definition",
  "definitionVi": "Định nghĩa tiếng Việt",
  "examples": ["Example sentence 1.", "Example sentence 2."],
  "synonyms": ["word1", "word2", "word3"],
  "antonyms": ["word1", "word2", "word3"]
}`;

const DEFAULT_EXPLANATION_PROMPT = `System: You are a TOEIC expert tutor. Explain questions clearly for B1-B2 English learners. Always respond in valid JSON format only. Keep explanations concise (under 750 tokens total).

User: 
Question: "{{questionText}}"
Options: A. {{optionA}} B. {{optionB}} C. {{optionC}} D. {{optionD}}
Correct Answer: {{correctAnswer}}
Part: {{partNumber}}

Respond with:
{
  "correctAnswerRationale": "Why correct...",
  "incorrectAnswerRationales": { "A": "...", "B": "...", "C": "...", "D": "..." },
  "toeicTip": "Optional tip"
}`;

const DEFAULT_CHAT_PROMPT = `System: You are a helpful TOEIC tutor. Answer follow-up questions about a specific TOEIC question. Be concise and educational. Respond in plain text (not JSON). Keep responses under 300 words.

Context: Question: "{{questionText}}", Correct Answer: {{correctAnswer}}, Previous explanation: {{previousExplanation}}

Conversation history: {{messages}}

User: {{currentMessage}}`;

@Injectable()
export class AIPromptService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Get the active prompt template for a given prompt type.
   * Falls back to hardcoded defaults if no active config found in DB.
   */
  async getActivePrompt(promptType: PromptType): Promise<string> {
    const config = await this.prisma.aIPromptConfig.findFirst({
      where: { promptType, isActive: true },
      orderBy: { version: 'desc' },
    });

    if (!config) {
      return this.getDefaultPrompt(promptType);
    }

    return config.promptTemplate;
  }

  /**
   * Render a Handlebars-style template by replacing {{variable}} placeholders.
   */
  renderPrompt(template: string, variables: Record<string, string>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => variables[key] ?? '');
  }

  /**
   * Return the default hardcoded prompt for a given type.
   */
  private getDefaultPrompt(promptType: PromptType): string {
    switch (promptType) {
      case PromptType.DICTIONARY:
        return DEFAULT_DICTIONARY_PROMPT;
      case PromptType.EXPLANATION:
        return DEFAULT_EXPLANATION_PROMPT;
      case PromptType.CHAT:
        return DEFAULT_CHAT_PROMPT;
      default:
        return '';
    }
  }
}
