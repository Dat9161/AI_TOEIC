import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Response } from 'express';

/**
 * DeprecationInterceptor — adds Deprecation and Sunset headers to responses
 * from API versions that are scheduled for retirement.
 *
 * Per RFC 8594 (https://www.rfc-editor.org/rfc/rfc8594):
 *   Deprecation: <date>
 *   Sunset: <date>
 *   Link: <url>; rel="successor-version"
 *
 * Usage: Apply @UseInterceptors(DeprecationInterceptor) to a controller
 * or register globally for deprecated API versions.
 */
@Injectable()
export class DeprecationInterceptor implements NestInterceptor {
  constructor(
    private readonly deprecationDate: string,
    private readonly sunsetDate: string,
    private readonly successorUrl?: string,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const response = context.switchToHttp().getResponse<Response>();

    return next.handle().pipe(
      tap(() => {
        // RFC 8594 Deprecation header
        response.setHeader('Deprecation', this.deprecationDate);

        // Sunset header — when the API will be removed
        response.setHeader('Sunset', this.sunsetDate);

        // Link to successor version
        if (this.successorUrl) {
          response.setHeader(
            'Link',
            `<${this.successorUrl}>; rel="successor-version"`,
          );
        }

        // Warning header (legacy, but still useful for clients)
        response.setHeader(
          'Warning',
          `299 - "This API version is deprecated and will be removed on ${this.sunsetDate}. Please migrate to the latest version."`,
        );
      }),
    );
  }
}

/**
 * Factory function to create a deprecation interceptor for a specific version.
 *
 * Example:
 *   @UseInterceptors(createDeprecationInterceptor('v0', '2025-01-01', '2025-07-01'))
 */
export function createDeprecationInterceptor(
  version: string,
  deprecationDate: string,
  sunsetDate: string,
  baseUrl = 'https://api.toeic.dev',
): DeprecationInterceptor {
  const successorVersion = version === 'v0' ? 'v1' : 'v2';
  return new DeprecationInterceptor(
    deprecationDate,
    sunsetDate,
    `${baseUrl}/api/${successorVersion}`,
  );
}
