import { IsBoolean, IsNotEmpty, IsString } from 'class-validator';

export class AnswerOptionDto {
  @IsString()
  label: string;

  @IsString()
  @IsNotEmpty()
  content: string;

  @IsBoolean()
  isCorrect: boolean;
}
