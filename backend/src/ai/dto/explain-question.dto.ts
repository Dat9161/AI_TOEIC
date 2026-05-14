import { IsOptional, IsString } from 'class-validator';

export class ExplainQuestionDto {
  @IsOptional()
  @IsString()
  language?: string;
}
