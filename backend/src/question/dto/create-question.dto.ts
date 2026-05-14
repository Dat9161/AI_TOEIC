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

export class AnswerOptionDto {
  @IsString()
  label: string;

  @IsString()
  @IsNotEmpty()
  content: string;

  @IsBoolean()
  isCorrect: boolean;
}

export class CreateQuestionDto {
  @IsIn(['L_R', 'FOUR_SKILLS'])
  toeicFormat: string;

  @IsInt()
  @Min(1)
  @Max(7)
  partNumber: number;

  @IsIn(['LISTENING', 'READING', 'SPEAKING', 'WRITING'])
  skill: string;

  @IsIn(['EASY', 'MEDIUM', 'HARD'])
  difficulty: string;

  @IsString()
  @IsNotEmpty()
  topic: string;

  @IsIn(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'FILL_IN_THE_BLANK'])
  questionType: string;

  @IsString()
  @IsNotEmpty()
  questionText: string;

  @IsString()
  @IsNotEmpty()
  explanation: string;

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

  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => AnswerOptionDto)
  answerOptions: AnswerOptionDto[];
}
