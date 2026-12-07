import { UnauthorizedException } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { getJwtSecret } from './jwt.config';
import { extractJwtFromCookie, JwtPayload, JwtStrategy } from './jwt.strategy';
import { TokenRevocationService } from './token-revocation.service';

describe('JWT Hardening', () => {
  const originalSecret = process.env.JWT_SECRET;

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  it('requires JWT_SECRET of at least 32 characters', () => {
    delete process.env.JWT_SECRET;
    expect(() => getJwtSecret()).toThrow();

    process.env.JWT_SECRET = 'short-secret';
    expect(() => getJwtSecret()).toThrow();

    process.env.JWT_SECRET = 'a-very-strong-random-jwt-secret-key-32-chars';
    expect(getJwtSecret()).toBe('a-very-strong-random-jwt-secret-key-32-chars');
  });

  it('revokes jti via TokenRevocationService', () => {
    const revocation = new TokenRevocationService();
    expect(revocation.isRevoked('jti-1')).toBe(false);

    revocation.revoke('jti-1', Math.floor(Date.now() / 1000) + 300);
    expect(revocation.isRevoked('jti-1')).toBe(true);
    expect(revocation.isRevoked(undefined)).toBe(true);
  });

  it('extracts JWT from HttpOnly cookie header', () => {
    const req = {
      headers: {
        cookie: 'other=123; wfh_access_token=jwt.token.here; theme=light',
      },
    };
    expect(extractJwtFromCookie(req)).toBe('jwt.token.here');
    expect(extractJwtFromCookie({ headers: {} })).toBeNull();
  });

  describe('JwtStrategy.validate', () => {
    let strategy: JwtStrategy;
    let revocation: TokenRevocationService;
    const mockEmployeeClient = {
      send: jest.fn(),
    };

    const basePayload: JwtPayload = {
      sub: 'emp-1',
      jti: 'jti-123',
      tokenVersion: 1,
      employeeCode: 'EMP-001',
      fullName: 'Budi',
      email: 'budi@dexagroup.com',
      role: 'HRD_ADMIN',
      department: 'Engineering',
      position: 'Developer',
      exp: Math.floor(Date.now() / 1000) + 3600,
    };

    beforeEach(() => {
      jest.clearAllMocks();
      process.env.JWT_SECRET = 'a-very-strong-random-jwt-secret-key-32-chars';
      revocation = new TokenRevocationService();
      strategy = new JwtStrategy(mockEmployeeClient as any, revocation);
    });

    it('uses authoritative role from employee-service rather than stale token claim', async () => {
      mockEmployeeClient.send.mockReturnValue(
        of({
          id: 'emp-1',
          employeeCode: 'EMP-001',
          fullName: 'Budi',
          email: 'budi@dexagroup.com',
          role: 'EMPLOYEE',
          department: 'Engineering',
          position: 'Developer',
          isActive: true,
          tokenVersion: 1,
        }),
      );

      const user = await strategy.validate(basePayload);
      expect(user.role).toBe('EMPLOYEE');
    });

    it('rejects inactive accounts', async () => {
      mockEmployeeClient.send.mockReturnValue(
        of({
          id: 'emp-1',
          isActive: false,
          tokenVersion: 1,
        }),
      );

      await expect(strategy.validate(basePayload)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects tokens when tokenVersion does not match', async () => {
      mockEmployeeClient.send.mockReturnValue(
        of({
          id: 'emp-1',
          isActive: true,
          tokenVersion: 2,
        }),
      );

      await expect(strategy.validate(basePayload)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects revoked tokens', async () => {
      revocation.revoke(basePayload.jti, basePayload.exp);
      await expect(strategy.validate(basePayload)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects deleted accounts', async () => {
      mockEmployeeClient.send.mockReturnValue(
        throwError(() => new Error('Not found')),
      );

      await expect(strategy.validate(basePayload)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });
});
