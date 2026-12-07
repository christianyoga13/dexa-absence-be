import { ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { LoginRateLimitGuard } from './login-rate-limit.guard';

describe('LoginRateLimitGuard', () => {
  it('blocks excessive login attempts from the same IP', () => {
    const guard = new LoginRateLimitGuard();
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ ip: '10.0.0.5' }),
      }),
    } as unknown as ExecutionContext;

    for (let i = 0; i < 15; i++) {
      expect(guard.canActivate(ctx)).toBe(true);
    }

    try {
      guard.canActivate(ctx);
      fail('Expected rate limit exception');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
  });
});
