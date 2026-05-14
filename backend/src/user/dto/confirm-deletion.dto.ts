import { IsNotEmpty, IsString } from 'class-validator';

export class ConfirmDeletionDto {
  @IsString()
  @IsNotEmpty()
  token: string;
}
