import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class SubmitAnswerDto {
  @IsUUID()
  questionId: string;

  @IsString()
  @IsOptional()
  selectedAnswer?: string | null;

  @IsInt()
  @Min(0)
  @IsOptional()
  timeSpentSeconds?: number = 0;

  @IsString()
  @IsNotEmpty()
  idempotencyKey: string;
}
