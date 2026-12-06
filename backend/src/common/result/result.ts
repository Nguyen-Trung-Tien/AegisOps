import { HttpStatus } from '@nestjs/common';
import type { ErrorCode } from '../errors/error-codes';

export interface DomainError {
  readonly code: ErrorCode;
  readonly httpStatus: HttpStatus;
  readonly params?: Record<string, string | number | boolean>;
  readonly details?: Record<string, unknown>;
}

export class DomainException extends Error {
  public readonly code: ErrorCode;
  public readonly httpStatus: HttpStatus;
  public readonly params?: Record<string, string | number | boolean>;
  public readonly details?: Record<string, unknown>;

  constructor(error: DomainError) {
    super(error.code);
    this.name = 'DomainException';
    this.code = error.code;
    this.httpStatus = error.httpStatus;
    this.params = error.params;
    this.details = error.details;
  }
}

export type Result<T, E = DomainError> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}
