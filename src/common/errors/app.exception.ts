import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode } from './error-code.js';

/**
 * Error de negocio con código ERRxxx. El filtro global lo responde como
 * `{ statusCode, code, message }`.
 */
export class AppException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    message?: string,
  ) {
    super({ statusCode: status, code, message: message ?? code }, status);
  }

  static notFound(code: ErrorCode = ErrorCode.NotFound): AppException {
    return new AppException(code, HttpStatus.NOT_FOUND);
  }
}

/** Devuelve el registro o lanza 404 ERR001. */
export function orNotFound<T>(row: T | null | undefined): T {
  if (row === null || row === undefined) {
    throw AppException.notFound();
  }
  return row;
}
