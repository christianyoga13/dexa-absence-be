import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { resolveErrorMeta } from './error-codes';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let explicitCode: string | undefined;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const resObj = body as Record<string, any>;
        message = resObj.message || exception.message;
        explicitCode = resObj.errorCode;
      } else {
        message = exception.message;
      }
    } else if (exception instanceof Error) {
      message = 'Internal server error';
    }

    const { errorCode, description } = resolveErrorMeta(
      statusCode,
      message,
      explicitCode,
    );

    response.status(statusCode).json({
      statusCode,
      errorCode,
      message,
      description,
      path: request.originalUrl || request.url,
      timestamp: new Date().toISOString(),
    });
  }
}
