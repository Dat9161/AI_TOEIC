import { HttpException } from '@nestjs/common';

export class AppException extends HttpException {
  public readonly code: string;
  public readonly details: unknown[];

  constructor(
    code: string,
    message: string,
    statusCode: number,
    details?: unknown[],
  ) {
    super({ code, message, details: details ?? [] }, statusCode);
    this.code = code;
    this.details = details ?? [];
  }
}
