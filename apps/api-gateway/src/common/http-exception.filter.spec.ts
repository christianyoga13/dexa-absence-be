import { ArgumentsHost, BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { AllExceptionsFilter } from './http-exception.filter';

describe('AllExceptionsFilter', () => {
  const createHost = () => {
    const json = jest.fn();
    const status = jest.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ originalUrl: '/api/auth/login' }),
      }),
    } as unknown as ArgumentsHost;
    return { host, status, json };
  };

  it('formats domain HttpException with errorCode and description', () => {
    const filter = new AllExceptionsFilter();
    const { host, status, json } = createHost();

    filter.catch(
      new HttpException('Invalid email or password', HttpStatus.UNAUTHORIZED),
      host,
    );

    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        errorCode: 'AUTH_INVALID_CREDENTIALS',
        message: 'Invalid email or password',
        description: 'Email or password is incorrect.',
        path: '/api/auth/login',
      }),
    );
  });

  it('formats validation errors with VALIDATION_ERROR', () => {
    const filter = new AllExceptionsFilter();
    const { host, status, json } = createHost();

    filter.catch(new BadRequestException(['email must be an email']), host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
        message: ['email must be an email'],
        description: 'Request payload or query parameters failed validation.',
      }),
    );
  });

  it('respects explicit errorCode from RPC errors', () => {
    const filter = new AllExceptionsFilter();
    const { host, status, json } = createHost();

    filter.catch(
      new HttpException(
        {
          message: 'Service temporarily unavailable',
          errorCode: 'SERVICE_UNAVAILABLE',
        },
        HttpStatus.SERVICE_UNAVAILABLE,
      ),
      host,
    );

    expect(status).toHaveBeenCalledWith(503);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 503,
        errorCode: 'SERVICE_UNAVAILABLE',
        description: 'Downstream microservice is unavailable or timed out.',
      }),
    );
  });
});
