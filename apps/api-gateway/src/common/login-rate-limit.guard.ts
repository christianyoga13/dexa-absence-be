import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

interface AttemptWindow {
  count: number;
  resetAtMs: number;
}

const WINDOW_MS = 60 * 1000;
const MAX_ATTEMPTS_PER_WINDOW = 15;

/**
 * In-memory per-IP rate limiter for login attempts to mitigate brute-force attacks.
 */
@Injectable()
export class LoginRateLimitGuard implements CanActivate {
  private readonly attempts = new Map<string, AttemptWindow>();

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();

    const current = this.attempts.get(key);
    if (!current || current.resetAtMs <= now) {
      this.attempts.set(key, { count: 1, resetAtMs: now + WINDOW_MS });
      return true;
    }

    if (current.count >= MAX_ATTEMPTS_PER_WINDOW) {
      throw new HttpException(
        {
          message: 'Too many login attempts. Please try again in a minute.',
          errorCode: 'AUTH_RATE_LIMITED',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    current.count += 1;
    return true;
  }
}
