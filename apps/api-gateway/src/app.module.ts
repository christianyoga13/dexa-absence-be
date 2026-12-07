import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { PassportModule } from '@nestjs/passport';
import { AttendanceController } from './attendance/attendance.controller';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import {
  getJwtSecret,
  JWT_ALGORITHM,
  JWT_AUDIENCE,
  JWT_EXPIRES_IN,
  JWT_ISSUER,
} from './auth/jwt.config';
import { JwtStrategy } from './auth/jwt.strategy';
import { TokenRevocationService } from './auth/token-revocation.service';
import { EmployeesController } from './employees/employees.controller';

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: getJwtSecret(),
        signOptions: {
          expiresIn: JWT_EXPIRES_IN,
          algorithm: JWT_ALGORITHM,
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        },
      }),
    }),
    ClientsModule.register([
      {
        name: 'EMPLOYEE_SERVICE',
        transport: Transport.TCP,
        options: {
          host: process.env.EMPLOYEE_SERVICE_HOST || '127.0.0.1',
          port: Number(process.env.EMPLOYEE_SERVICE_PORT) || 3001,
        },
      },
      {
        name: 'ATTENDANCE_SERVICE',
        transport: Transport.TCP,
        options: {
          host: process.env.ATTENDANCE_SERVICE_HOST || '127.0.0.1',
          port: Number(process.env.ATTENDANCE_SERVICE_PORT) || 3002,
        },
      },
    ]),
  ],
  controllers: [AuthController, EmployeesController, AttendanceController],
  providers: [AuthService, JwtStrategy, TokenRevocationService],
})
export class AppModule {}
