import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';

const REDACTED = '[REDACTED]';

const SECRET_KEYS = new Set([
  'password',
  'passwordhash',
  'currentpassword',
  'newpassword',
  'oldpassword',
  'confirmpassword',
  'temporarypassword',
  'accesstoken',
  'refreshtoken',
  'token',
  'secret',
  'jwt',
  'authorization',
  'cookie',
  'set-cookie',
  'apikey',
  'jti',
  'tokenversion',
]);

function maskEmail(email: string): string {
  const atIdx = email.indexOf('@');
  if (atIdx <= 1) return REDACTED;
  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx);
  return `${local[0]}***${domain}`;
}

function maskPhone(phone: string): string {
  if (phone.length <= 4) return REDACTED;
  return `${phone.slice(0, 3)}****${phone.slice(-2)}`;
}

/**
 * Recursively redacts credentials, tokens, and PII from objects/arrays for safe logging.
 */
export function redactSensitive(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 6) return '[MAX_DEPTH]';

  if (typeof value === 'string') {
    if (value.startsWith('Bearer ')) {
      return `Bearer ${REDACTED}`;
    }
    return value.length > 500 ? `${value.slice(0, 500)}...[TRUNCATED]` : value;
  }

  if (typeof value !== 'object') {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Buffer.isBuffer(value)) {
    return `[Buffer ${value.length} bytes]`;
  }

  if (Array.isArray(value)) {
    const sliced = value.slice(0, 20).map((item) => redactSensitive(item, depth + 1));
    if (value.length > 20) {
      sliced.push(`...(${value.length - 20} more items)`);
    }
    return sliced;
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    const normalized = key.toLowerCase();
    if (SECRET_KEYS.has(normalized)) {
      out[key] = REDACTED;
    } else if (normalized === 'email' && typeof val === 'string') {
      out[key] = maskEmail(val);
    } else if (normalized === 'phone' && typeof val === 'string') {
      out[key] = maskPhone(val);
    } else {
      out[key] = redactSensitive(val, depth + 1);
    }
  }
  return out;
}

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HttpMonitor');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const startedAt = Date.now();

    const requestSummary = {
      method: req.method,
      url: req.originalUrl || req.url,
      ip: req.ip,
      user: req.user
        ? { id: req.user.id, role: req.user.role }
        : 'anonymous',
      headers: redactSensitive({
        authorization: req.headers?.authorization,
        cookie: req.headers?.cookie,
        'content-type': req.headers?.['content-type'],
        'user-agent': req.headers?.['user-agent'],
      }),
      body: redactSensitive(req.body),
      file: req.file
        ? {
            fieldname: req.file.fieldname,
            originalname: req.file.originalname,
            mimetype: req.file.mimetype,
            size: req.file.size,
          }
        : undefined,
    };

    return next.handle().pipe(
      tap(() => {
        const durationMs = Date.now() - startedAt;
        this.logger.log(
          JSON.stringify({
            event: 'HTTP_REQUEST',
            statusCode: res.statusCode,
            durationMs,
            request: requestSummary,
          }),
        );
      }),
      catchError((err) => {
        const durationMs = Date.now() - startedAt;
        const statusCode = err?.status || err?.getStatus?.() || 500;
        this.logger.warn(
          JSON.stringify({
            event: 'HTTP_ERROR',
            statusCode,
            durationMs,
            request: requestSummary,
            error: statusCode >= 500 ? 'Internal server error' : err?.message || 'Request failed',
          }),
        );
        return throwError(() => err);
      }),
    );
  }
}
