import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreatePassageDto {
  @IsString()
  @IsNotEmpty()
  content: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;
}
