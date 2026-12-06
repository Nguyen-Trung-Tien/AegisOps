import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ZodValidationException } from 'nestjs-zod';
import { PinoLogger } from 'nestjs-pino';
import { ZodError } from 'zod';
import { ERROR_CODES, type ErrorCode } from '../errors/error-codes';
import { DomainException } from '../result/result';

interface ErrorEnvelope {
  success: false;
  data: null;
  error: {
    code: ErrorCode;
    params?: Record<string, string | number | boolean>;
    details?: Record<string, unknown>;
  };
  meta: {
    requestId: string;
    timestamp: string;
  };
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext(GlobalExceptionFilter.name);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { id?: string }>();
    const requestId =
      typeof request.id === 'string'
        ? request.id
        : (request.headers['x-request-id'] as string | undefined) ?? 'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: ErrorCode = ERROR_CODES.INTERNAL_SERVER_ERROR;
    let params: Record<string, string | number | boolean> | undefined;
    let details: Record<string, unknown> | undefined;

    if (exception instanceof DomainException) {
      status = exception.httpStatus;
      code = exception.code;
      params = exception.params;
      details = exception.details;
    } else if (exception instanceof ZodValidationException) {
      status = HttpStatus.BAD_REQUEST;
      code = ERROR_CODES.VALIDATION_ERROR;
      const zodError = exception.getZodError();
      if (zodError instanceof ZodError) {
        details = { fieldErrors: zodError.flatten().fieldErrors };
      }
    } else if (exception instanceof ThrottlerException) {
      status = HttpStatus.TOO_MANY_REQUESTS;
      code = ERROR_CODES.RATE_LIMIT_EXCEEDED;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      if (status === HttpStatus.UNAUTHORIZED) {
        code = ERROR_CODES.AUTH_SESSION_REVOKED;
      } else if (status === HttpStatus.FORBIDDEN) {
        code = ERROR_CODES.AUTH_FORBIDDEN_ROLE;
      } else if (status === HttpStatus.NOT_FOUND) {
        code = ERROR_CODES.NOT_FOUND;
      } else if (status === HttpStatus.BAD_REQUEST) {
        code = ERROR_CODES.VALIDATION_ERROR;
      }
    } else {
      this.logger.error(
        { err: exception, requestId },
        'Unhandled exception caught by GlobalExceptionFilter',
      );
    }

    const body: ErrorEnvelope = {
      success: false,
      data: null,
      error: {
        code,
        ...(params ? { params } : {}),
        ...(details ? { details } : {}),
      },
      meta: {
        requestId,
        timestamp: new Date().toISOString(),
      },
    };

    response.status(status).json(body);
  }
}
