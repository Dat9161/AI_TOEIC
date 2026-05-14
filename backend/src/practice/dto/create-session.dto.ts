import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

export class CreateSessionDto {
  @IsIn(['PRACTICE', 'FULL_TEST'])
  sessionType: 'PRACTICE' | 'FULL_TEST';

  @IsIn(['L_R', 'FOUR_SKILLS'])
  @IsOptional()
  toeicFormat?: 'L_R' | 'FOUR_SKILLS' = 'L_R';

  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  selectedParts: number[];

  @IsInt()
  @Min(5)
  @Max(200)
  @IsOptional()
  questionCount?: number;

  @IsInt()
  @Min(60)
  @IsOptional()
  timeLimitSeconds?: number;
}
