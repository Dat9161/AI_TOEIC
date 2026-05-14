import { IsIn } from 'class-validator';

export type FlashcardRatingDto = 'Easy' | 'Medium' | 'Hard';

export class RateFlashcardDto {
  @IsIn(['Easy', 'Medium', 'Hard'])
  rating: FlashcardRatingDto;
}
