import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { of } from 'rxjs';
import { AuthService } from './auth.service';
import { JWT_ALGORITHM, JWT_AUDIENCE, JWT_ISSUER } from './jwt.config';
import { TokenRevocationService } from './token-revocation.service';

describe('AuthService (Access & Refresh Token Rotation)', () => {
  const originalSecret = process.env.JWT_SECRET;
  const testSecret = 'a-very-strong-random-jwt-secret-key-32-chars';

  let service: AuthService;
  let revocation: TokenRevocationService;
  const mockEmployeeClient = { send: jest.fn() };

  const activeEmployee = {
    id: 'emp-1',
    employeeCode: 'EMP-001',
    fullName: 'Budi Santoso',
    email: 'budi@dexagroup.com',
    role: 'EMPLOYEE',
    department: 'Engineering',
    position: 'Developer',
    isActive: true,
    tokenVersion: 1,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.JWT_SECRET = testSecret;
    revocation = new TokenRevocationService();
    const jwtService = new JwtService({
      secret: testSecret,
      signOptions: {
        expiresIn: '15m',
        algorithm: JWT_ALGORITHM,
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      },
    });
    service = new AuthService(mockEmployeeClient as any, jwtService, revocation);
  });

  afterAll(() => {
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  it('issues access & refresh tokens and rotates refresh token on refresh()', async () => {
    mockEmployeeClient.send
      .mockReturnValueOnce(of(activeEmployee)) // auth.validate
      .mockReturnValueOnce(of(activeEmployee)); // employee.findOne

    const loginRes = await service.login({
      email: 'budi@dexagroup.com',
      password: 'Employee123!',
    });

    expect(loginRes.accessToken).toBeTruthy();
    expect(loginRes.refreshToken).toBeTruthy();
    expect(loginRes.refreshToken).not.toBe(loginRes.accessToken);

    const refreshRes = await service.refresh(loginRes.refreshToken);
    expect(refreshRes.accessToken).toBeTruthy();
    expect(refreshRes.refreshToken).not.toBe(loginRes.refreshToken);

    // Reusing the rotated refresh token must fail
    await expect(service.refresh(loginRes.refreshToken)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('revokes refresh token on logout()', async () => {
    mockEmployeeClient.send.mockReturnValueOnce(of(activeEmployee));

    const loginRes = await service.login({
      email: 'budi@dexagroup.com',
      password: 'Employee123!',
    });

    await service.logout('access-jti-1', Math.floor(Date.now() / 1000) + 900, loginRes.refreshToken);
    expect(revocation.isRevoked('access-jti-1')).toBe(true);

    await expect(service.refresh(loginRes.refreshToken)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
