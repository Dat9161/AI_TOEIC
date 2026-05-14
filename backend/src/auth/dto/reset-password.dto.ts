import { IsString, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @IsString()
  token: string;

  @MinLength(8, { message: 'New password must be at least 8 characters' })
  @IsString()
  newPassword: string;
}
