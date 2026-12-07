import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const createContext = (role?: string): ExecutionContext =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          user: role ? { id: '1', role } : undefined,
        }),
      }),
    }) as unknown as ExecutionContext;

  it('allows access when no roles metadata is defined', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(createContext('EMPLOYEE'))).toBe(true);
  });

  it('allows access when user role matches required role', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['HRD_ADMIN']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(createContext('HRD_ADMIN'))).toBe(true);
  });

  it('throws ForbiddenException when user role does not match', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['HRD_ADMIN']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() => guard.canActivate(createContext('EMPLOYEE'))).toThrow(
      ForbiddenException,
    );
  });
});
