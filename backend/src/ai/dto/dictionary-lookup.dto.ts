import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class DictionaryLookupDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  word: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  context?: string;
}
