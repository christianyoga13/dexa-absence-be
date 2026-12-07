import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { sendRpc } from '../common/rpc-error.helper';
import {
  AUTH_COOKIE_NAME,
  extractCookieValue,
  getJwtSecret,
  JWT_ALGORITHM,
  JWT_AUDIENCE,
  JWT_ISSUER,
} from './jwt.config';
import { TokenRevocationService } from './token-revocation.service';

export function extractJwtFromCookie(req: any): string | null {
  return extractCookieValue(req, AUTH_COOKIE_NAME);
}

export interface JwtPayload {
  sub: string;
  jti: string;
  type?: 'access';
  tokenVersion: number;
  employeeCode: string;
  fullName: string;
  email: string;
  role: 'EMPLOYEE' | 'HRD_ADMIN';
  department: string;
  position: string;
  exp?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @Inject('EMPLOYEE_SERVICE')
    private readonly employeeClient: ClientProxy,
    private readonly tokenRevocationService: TokenRevocationService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        extractJwtFromCookie,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  }

  async validate(payload: JwtPayload) {
    if (
      typeof payload.exp !== 'number' ||
      !payload.jti ||
      this.tokenRevocationService.isRevoked(payload.jti)
    ) {
      throw new UnauthorizedException('Token has been revoked or is invalid');
    }

    let employee: any;
    try {
      employee = await sendRpc<any>(
        this.employeeClient.send({ cmd: 'employee.findOne' }, { id: payload.sub }),
      );
    } catch (err) {
      if (
        err instanceof HttpException &&
        err.getStatus() === HttpStatus.SERVICE_UNAVAILABLE
      ) {
        throw new ServiceUnavailableException('Authentication service unavailable');
      }
      throw new UnauthorizedException('Account is no longer valid');
    }

    if (!employee || !employee.isActive) {
      throw new UnauthorizedException('Account is inactive or not found');
    }

    if ((employee.tokenVersion ?? 1) !== (payload.tokenVersion ?? 1)) {
      throw new UnauthorizedException('Session has been invalidated');
    }

    return {
      id: employee.id,
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      email: employee.email,
      role: employee.role,
      department: employee.department,
      position: employee.position,
      mustChangePassword: Boolean(employee.mustChangePassword),
      jti: payload.jti,
      exp: payload.exp,
    };
  }
}
