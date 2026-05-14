import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ArrayMinSize,
} from 'class-validator';

export class CreateVocabularyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  word: string;

  @IsString()
  @IsNotEmpty()
  definitionEn: string;

  @IsString()
  @IsNotEmpty()
  definitionVi: string;

  @IsString()
  @IsNotEmpty()
  pronunciationIpa: string;

  @IsString()
  @IsNotEmpty()
  partOfSpeech: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  exampleSentences: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  synonyms?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  antonyms?: string[];
}
