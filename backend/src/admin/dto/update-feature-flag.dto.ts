import { IsBoolean, IsOptional } from 'class-validator';

export class UpdateFeatureFlagDto {
  @IsBoolean()
  isEnabled: boolean;

  @IsOptional()
  config?: Record<string, unknown>;
}
