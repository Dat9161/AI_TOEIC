import { IsIn, IsNotEmpty, IsString } from 'class-validator';

export class CreatePromptDto {
  @IsIn(['DICTIONARY', 'EXPLANATION', 'CHAT'])
  promptType: 'DICTIONARY' | 'EXPLANATION' | 'CHAT';

  @IsString()
  @IsNotEmpty()
  promptTemplate: string;
}
