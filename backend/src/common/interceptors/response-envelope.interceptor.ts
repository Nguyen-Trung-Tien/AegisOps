import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { type Observable, map } from 'rxjs';

export interface SuccessEnvelope<T> {
  success: true;
  data: T;
  meta: {
    requestId: string;
    timestamp: string;
  };
  error: null;
}

@Injectable()
export class ResponseEnvelopeInterceptor<T>
  implements NestInterceptor<T, SuccessEnvelope<T> | T>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<SuccessEnvelope<T> | T> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { id?: string }>();

    // Health endpoint returns @nestjs/terminus format directly
    if (request.url === '/health' || request.url.startsWith('/health?')) {
      return next.handle();
    }

    const requestId =
      typeof request.id === 'string'
        ? request.id
        : (request.headers['x-request-id'] as string | undefined) ?? 'unknown';

    return next.handle().pipe(
      map((data) => ({
        success: true as const,
        data,
        meta: {
          requestId,
          timestamp: new Date().toISOString(),
        },
        error: null,
      })),
    );
  }
}
