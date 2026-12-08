import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ClientProxy } from '@nestjs/microservices';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { randomUUID } from 'node:crypto';
import { sendRpc } from '../common/rpc-error.helper';
import {
  getJwtRefreshSecret,
  JWT_ALGORITHM,
  JWT_AUDIENCE,
  JWT_ISSUER,
  JWT_REFRESH_EXPIRES_IN,
} from './jwt.config';
import { JwtPayload } from './jwt.strategy';
import { TokenRevocationService } from './token-revocation.service';

export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  password: string;
}

export class ChangePasswordBodyDto {
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).+$/, {
    message:
      'Kata sandi baru harus mengandung minimal 1 huruf kapital, 1 angka, dan 1 tanda baca.',
  })
  newPassword: string;
}

interface RefreshJwtPayload {
  sub: string;
  jti: string;
  tokenVersion: number;
  type: 'refresh';
  exp?: number;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject('EMPLOYEE_SERVICE')
    private readonly employeeClient: ClientProxy,
    private readonly jwtService: JwtService,
    private readonly tokenRevocationService: TokenRevocationService,
  ) {}

  private async issueTokenPair(user: any) {
    const tokenVersion = user.tokenVersion ?? 1;

    const accessPayload: JwtPayload = {
      sub: user.id,
      jti: randomUUID(),
      type: 'access',
      tokenVersion,
      employeeCode: user.employeeCode,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      department: user.department,
      position: user.position,
    };

    const refreshPayload: RefreshJwtPayload = {
      sub: user.id,
      jti: randomUUID(),
      type: 'refresh',
      tokenVersion,
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload),
      this.jwtService.signAsync(refreshPayload, {
        secret: getJwtRefreshSecret(),
        expiresIn: JWT_REFRESH_EXPIRES_IN,
        algorithm: JWT_ALGORITHM,
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      }),
    ]);

    return { accessToken, refreshToken };
  }

  async login(dto: LoginDto) {
    const user = await sendRpc<any>(
      this.employeeClient.send({ cmd: 'auth.validate' }, dto),
    );

    const tokens = await this.issueTokenPair(user);
    return {
      ...tokens,
      user,
    };
  }

  async refresh(refreshToken?: string | null) {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token is missing');
    }

    let payload: RefreshJwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<RefreshJwtPayload>(
        refreshToken,
        {
          secret: getJwtRefreshSecret(),
          algorithms: [JWT_ALGORITHM],
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        },
      );
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (
      payload.type !== 'refresh' ||
      !payload.jti ||
      this.tokenRevocationService.isRevoked(payload.jti)
    ) {
      throw new UnauthorizedException('Refresh token has been revoked');
    }

    let employee: any;
    try {
      employee = await sendRpc<any>(
        this.employeeClient.send({ cmd: 'employee.findOne' }, { id: payload.sub }),
      );
    } catch {
      throw new UnauthorizedException('Account is no longer valid');
    }

    if (!employee?.isActive) {
      throw new UnauthorizedException('Account is inactive or not found');
    }

    if ((employee.tokenVersion ?? 1) !== (payload.tokenVersion ?? 1)) {
      throw new UnauthorizedException('Session has been invalidated');
    }

    // Rotate refresh token: revoke the used jti before issuing a fresh pair
    this.tokenRevocationService.revoke(payload.jti, payload.exp);

    const tokens = await this.issueTokenPair(employee);
    return {
      ...tokens,
      user: employee,
    };
  }

  async changePassword(userId: string, dto: ChangePasswordBodyDto) {
    const user = await sendRpc<any>(
      this.employeeClient.send(
        { cmd: 'auth.changePassword' },
        {
          id: userId,
          currentPassword: dto.currentPassword,
          newPassword: dto.newPassword,
        },
      ),
    );

    const tokens = await this.issueTokenPair(user);
    return {
      ...tokens,
      user,
    };
  }

  async logout(
    accessJti?: string,
    accessExp?: number,
    refreshToken?: string | null,
  ) {
    this.tokenRevocationService.revoke(accessJti, accessExp);

    if (refreshToken) {
      try {
        const refreshPayload = await this.jwtService.verifyAsync<RefreshJwtPayload>(
          refreshToken,
          {
            secret: getJwtRefreshSecret(),
            algorithms: [JWT_ALGORITHM],
            issuer: JWT_ISSUER,
            audience: JWT_AUDIENCE,
          },
        );
        this.tokenRevocationService.revoke(refreshPayload.jti, refreshPayload.exp);
      } catch {
        // Ignore already-expired or malformed refresh token during logout
      }
    }

    return { loggedOut: true };
  }
}
