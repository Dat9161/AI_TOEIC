import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { FlashcardService } from './flashcard.service';
import { RateFlashcardDto } from './dto/rate-flashcard.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { buildSuccessResponse } from '../common/response.helper';

@Controller('flashcards')
export class FlashcardController {
  constructor(private readonly flashcardService: FlashcardService) {}

  // ─── GET /flashcards/due ─────────────────────────────────────────────────────

  @Get('due')
  async getDueFlashcards(@CurrentUser() user: JwtPayload) {
    const flashcards = await this.flashcardService.getDueFlashcards(user.sub);
    return buildSuccessResponse(flashcards);
  }

  // ─── GET /flashcards/stats ────────────────────────────────────────────────────

  @Get('stats')
  async getStats(@CurrentUser() user: JwtPayload) {
    const stats = await this.flashcardService.getStats(user.sub);
    return buildSuccessResponse(stats);
  }

  // ─── POST /flashcards/:id/rate ────────────────────────────────────────────────

  @Post(':id/rate')
  @HttpCode(HttpStatus.OK)
  async rateFlashcard(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: RateFlashcardDto,
  ) {
    const result = await this.flashcardService.rateFlashcard(id, user.sub, dto);
    return buildSuccessResponse(result);
  }
}
