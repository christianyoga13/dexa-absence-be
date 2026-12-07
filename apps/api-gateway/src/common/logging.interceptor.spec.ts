import { ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { LoggingInterceptor, redactSensitive } from './logging.interceptor';

describe('LoggingInterceptor & redactSensitive', () => {
  it('redacts secrets and tokens while masking email and phone', () => {
    const input = {
      email: 'budi@dexagroup.com',
      password: 'Employee123!',
      phone: '081234567890',
      accessToken: 'eyJhbGciOiJIUzI1NiJ9.payload.sig',
      authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
      nested: {
        jti: 'uuid-123',
        tokenVersion: 2,
        department: 'Engineering',
      },
      items: [{ passwordHash: 'hash123', fullName: 'Budi' }],
    };

    const result = redactSensitive(input) as any;

    expect(result.password).toBe('[REDACTED]');
    expect(result.accessToken).toBe('[REDACTED]');
    expect(result.authorization).toBe('[REDACTED]');
    expect(result.nested.jti).toBe('[REDACTED]');
    expect(result.nested.tokenVersion).toBe('[REDACTED]');
    expect(result.nested.department).toBe('Engineering');
    expect(result.items[0].passwordHash).toBe('[REDACTED]');
    expect(result.items[0].fullName).toBe('Budi');
    expect(result.email).toBe('b***@dexagroup.com');
    expect(result.phone).toBe('081****90');
  });

  it('does not mutate original response payload and handles errors', async () => {
    const interceptor = new LoggingInterceptor();
    const mockContext = {
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'POST',
          originalUrl: '/api/auth/login',
          ip: '127.0.0.1',
          headers: { authorization: 'Bearer secret-jwt' },
          body: { email: 'budi@dexagroup.com', password: 'Employee123!' },
        }),
        getResponse: () => ({ statusCode: 200 }),
      }),
    } as unknown as ExecutionContext;

    const originalResponse = {
      accessToken: 'real-jwt-token',
      user: { id: '1', role: 'EMPLOYEE' },
    };

    const output = await lastValueFrom(
      interceptor.intercept(mockContext, {
        handle: () => of(originalResponse),
      }),
    );

    expect(output).toEqual(originalResponse);

    await expect(
      lastValueFrom(
        interceptor.intercept(mockContext, {
          handle: () => throwError(() => new Error('Boom')),
        }),
      ),
    ).rejects.toThrow('Boom');
  });
});
