import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../../generated/prisma/client.js';
import { ErrorCode } from '../errors/error-code.js';

interface ErrorBody {
  statusCode: number;
  code?: string;
  message: string | string[];
}

/**
 * Da a todos los errores la forma `{ statusCode, code?, message }` y traduce
 * las violaciones de restricciones de Prisma a códigos del dominio.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const body = this.toBody(exception);
    if (body.statusCode >= 500) {
      this.logger.error(exception);
    }
    response.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown): ErrorBody {
    if (exception instanceof HttpException) {
      const res = exception.getResponse();
      if (typeof res === 'string') {
        return { statusCode: exception.getStatus(), message: res };
      }
      const { code, message } = res as Partial<ErrorBody>;
      return {
        statusCode: exception.getStatus(),
        ...(code ? { code } : {}),
        message: message ?? exception.message,
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      switch (exception.code) {
        case 'P2002': // único
          return conflict(ErrorCode.AlreadyExists);
        case 'P2003': // clave foránea (borrado con relacionados)
          return conflict(ErrorCode.HasRelatedRecords);
        case 'P2025': // registro no encontrado
          return {
            statusCode: HttpStatus.NOT_FOUND,
            code: ErrorCode.NotFound,
            message: ErrorCode.NotFound,
          };
      }
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
    };
  }
}

function conflict(code: ErrorCode): ErrorBody {
  return { statusCode: HttpStatus.CONFLICT, code, message: code };
}
