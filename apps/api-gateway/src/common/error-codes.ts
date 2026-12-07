import { HttpStatus } from '@nestjs/common';

export const ERROR_CATALOG = {
  AUTH_INVALID_CREDENTIALS: {
    errorCode: 'AUTH_INVALID_CREDENTIALS',
    description: 'Email or password is incorrect.',
  },
  AUTH_ACCOUNT_INACTIVE: {
    errorCode: 'AUTH_ACCOUNT_INACTIVE',
    description: 'Employee account is inactive. Contact HRD administrator.',
  },
  AUTH_UNAUTHORIZED: {
    errorCode: 'AUTH_UNAUTHORIZED',
    description: 'Authentication token is missing, invalid, expired, or revoked.',
  },
  AUTH_RATE_LIMITED: {
    errorCode: 'AUTH_RATE_LIMITED',
    description: 'Too many login attempts from this client. Wait before retrying.',
  },
  AUTH_FORBIDDEN: {
    errorCode: 'AUTH_FORBIDDEN',
    description: 'Authenticated user does not have permission to access this resource.',
  },
  EMP_NOT_FOUND: {
    errorCode: 'EMP_NOT_FOUND',
    description: 'Requested employee record was not found.',
  },
  EMP_EMAIL_CONFLICT: {
    errorCode: 'EMP_EMAIL_CONFLICT',
    description: 'An employee with this email address already exists.',
  },
  EMP_CODE_CONFLICT: {
    errorCode: 'EMP_CODE_CONFLICT',
    description: 'An employee with this employee code already exists.',
  },
  ATT_ALREADY_CLOCKED_IN: {
    errorCode: 'ATT_ALREADY_CLOCKED_IN',
    description: 'Employee has already clocked in for today.',
  },
  ATT_NOT_CLOCKED_IN: {
    errorCode: 'ATT_NOT_CLOCKED_IN',
    description: 'Employee must clock in before clocking out.',
  },
  ATT_ALREADY_CLOCKED_OUT: {
    errorCode: 'ATT_ALREADY_CLOCKED_OUT',
    description: 'Employee has already completed clock-out for today.',
  },
  ATT_PHOTO_REQUIRED: {
    errorCode: 'ATT_PHOTO_REQUIRED',
    description: 'WFH proof photo file is required for attendance submission.',
  },
  ATT_INVALID_FILE_TYPE: {
    errorCode: 'ATT_INVALID_FILE_TYPE',
    description: 'Uploaded file type is not supported (JPG, PNG, or WEBP only).',
  },
  VALIDATION_ERROR: {
    errorCode: 'VALIDATION_ERROR',
    description: 'Request payload or query parameters failed validation.',
  },
  NOT_FOUND: {
    errorCode: 'NOT_FOUND',
    description: 'The requested endpoint or resource was not found.',
  },
  SERVICE_UNAVAILABLE: {
    errorCode: 'SERVICE_UNAVAILABLE',
    description: 'Downstream microservice is unavailable or timed out.',
  },
  INTERNAL_SERVER_ERROR: {
    errorCode: 'INTERNAL_SERVER_ERROR',
    description: 'An unexpected internal server error occurred.',
  },
} as const;

export type ErrorCodeKey = keyof typeof ERROR_CATALOG;

export function resolveErrorMeta(
  statusCode: number,
  message: string | string[],
  explicitCode?: string,
): { errorCode: string; description: string } {
  if (explicitCode && explicitCode in ERROR_CATALOG) {
    return ERROR_CATALOG[explicitCode as ErrorCodeKey];
  }

  const text = (Array.isArray(message) ? message.join(', ') : message).toLowerCase();

  if (text.includes('invalid email or password')) {
    return ERROR_CATALOG.AUTH_INVALID_CREDENTIALS;
  }
  if (text.includes('account is inactive')) {
    return ERROR_CATALOG.AUTH_ACCOUNT_INACTIVE;
  }
  if (text.includes('already clocked in')) {
    return ERROR_CATALOG.ATT_ALREADY_CLOCKED_IN;
  }
  if (text.includes('not clocked in')) {
    return ERROR_CATALOG.ATT_NOT_CLOCKED_IN;
  }
  if (text.includes('already clocked out')) {
    return ERROR_CATALOG.ATT_ALREADY_CLOCKED_OUT;
  }
  if (text.includes('proof photo is required')) {
    return ERROR_CATALOG.ATT_PHOTO_REQUIRED;
  }
  if (text.includes('only jpg, png, or webp')) {
    return ERROR_CATALOG.ATT_INVALID_FILE_TYPE;
  }
  if (text.includes('email is already registered')) {
    return ERROR_CATALOG.EMP_EMAIL_CONFLICT;
  }
  if (text.includes('employee code is already registered')) {
    return ERROR_CATALOG.EMP_CODE_CONFLICT;
  }
  if (text.includes('employee with id') && text.includes('not found')) {
    return ERROR_CATALOG.EMP_NOT_FOUND;
  }

  switch (statusCode) {
    case HttpStatus.BAD_REQUEST:
      return ERROR_CATALOG.VALIDATION_ERROR;
    case HttpStatus.UNAUTHORIZED:
      return ERROR_CATALOG.AUTH_UNAUTHORIZED;
    case HttpStatus.FORBIDDEN:
      return ERROR_CATALOG.AUTH_FORBIDDEN;
    case HttpStatus.NOT_FOUND:
      return ERROR_CATALOG.NOT_FOUND;
    case HttpStatus.SERVICE_UNAVAILABLE:
    case HttpStatus.GATEWAY_TIMEOUT:
      return ERROR_CATALOG.SERVICE_UNAVAILABLE;
    default:
      return ERROR_CATALOG.INTERNAL_SERVER_ERROR;
  }
}
