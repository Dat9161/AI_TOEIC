import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { AppException } from '../exceptions/app.exception';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'An unexpected error occurred';
    let details: unknown[] = [];

    if (exception instanceof AppException) {
      statusCode = exception.getStatus();
      code = exception.code;
      const exceptionResponse = exception.getResponse() as {
        code: string;
        message: string;
        details: unknown[];
      };
      message = exceptionResponse.message;
      details = exceptionResponse.details ?? [];
    } else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resp = exceptionResponse as Record<string, unknown>;
        message = (resp.message as string) || message;

        // Handle class-validator validation errors
        if (Array.isArray(resp.message)) {
          code = 'VALIDATION_ERROR';
          message = 'Validation failed';
          details = resp.message as unknown[];
        }
      }

      if (statusCode === HttpStatus.UNAUTHORIZED) {
        code = 'AUTH_TOKEN_INVALID';
      } else if (statusCode === HttpStatus.FORBIDDEN) {
        code = 'FORBIDDEN';
      } else if (statusCode === HttpStatus.NOT_FOUND) {
        code = 'NOT_FOUND';
      } else if (statusCode === HttpStatus.UNPROCESSABLE_ENTITY) {
        code = 'VALIDATION_ERROR';
      } else if (statusCode === HttpStatus.BAD_REQUEST) {
        code = 'VALIDATION_ERROR';
      }
    } else if (exception instanceof Error) {
      message = exception.message;
    }

    response.status(statusCode).json({
      success: false,
      error: {
        code,
        message,
        details,
      },
      meta: {
        requestId: uuidv4(),
        timestamp: new Date().toISOString(),
      },
    });
  }
}
