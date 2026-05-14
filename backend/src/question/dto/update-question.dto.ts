import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateAnswerOptionDto {
  @IsString()
  label: string;

  @IsString()
  @IsNotEmpty()
  content: string;

  @IsBoolean()
  isCorrect: boolean;
}

export class UpdateQuestionDto {
  @IsOptional()
  @IsIn(['L_R', 'FOUR_SKILLS'])
  toeicFormat?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  partNumber?: number;

  @IsOptional()
  @IsIn(['LISTENING', 'READING', 'SPEAKING', 'WRITING'])
  skill?: string;

  @IsOptional()
  @IsIn(['EASY', 'MEDIUM', 'HARD'])
  difficulty?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  topic?: string;

  @IsOptional()
  @IsIn(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'FILL_IN_THE_BLANK'])
  questionType?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  questionText?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  explanation?: string;

  @IsOptional()
  @IsString()
  audioUrl?: string;

  @IsOptional()
  @IsString()
  transcript?: string;

  @IsOptional()
  @IsUUID()
  passageId?: string;

  @IsOptional()
  @IsInt()
  orderInPassage?: number;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => UpdateAnswerOptionDto)
  answerOptions?: UpdateAnswerOptionDto[];
}
