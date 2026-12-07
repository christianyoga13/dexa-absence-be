import { HttpException, HttpStatus } from '@nestjs/common';
import { Observable, catchError, firstValueFrom, throwError, timeout } from 'rxjs';

export async function sendRpc<T>(obs$: Observable<T>): Promise<T> {
  return firstValueFrom(
    obs$.pipe(
      timeout(10000),
      catchError((err) => {
        if (err?.name === 'TimeoutError' || err?.code === 'ECONNREFUSED') {
          return throwError(
            () =>
              new HttpException(
                {
                  message: 'Service temporarily unavailable',
                  errorCode: 'SERVICE_UNAVAILABLE',
                },
                HttpStatus.SERVICE_UNAVAILABLE,
              ),
          );
        }

        const errorObj = err?.error ?? err;
        const statusCode =
          typeof errorObj?.statusCode === 'number'
            ? errorObj.statusCode
            : HttpStatus.INTERNAL_SERVER_ERROR;
        const message =
          errorObj?.message || err?.message || 'Microservice communication error';

        return throwError(
          () =>
            new HttpException(
              {
                message,
                errorCode: errorObj?.errorCode,
              },
              statusCode,
            ),
        );
      }),
    ),
  );
}
