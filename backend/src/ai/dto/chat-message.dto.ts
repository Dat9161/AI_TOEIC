import { IsNotEmpty, IsString, IsUUID } from 'class-validator';

export class CreateChatSessionDto {
  @IsUUID()
  @IsNotEmpty()
  questionId: string;
}

export class SendMessageDto {
  @IsString()
  @IsNotEmpty()
  content: string;
}
