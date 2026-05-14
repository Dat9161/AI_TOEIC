import { IsBoolean, IsInt, IsOptional, Min } from 'class-validator';

export class UpdateAiConfigDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  freeRateLimit?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  premiumRateLimit?: number;

  @IsOptional()
  @IsBoolean()
  aiExplanationEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  aiDictionaryEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  aiChatEnabled?: boolean;
}
