import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmployeeController } from './employee.controller';
import { EmployeeService } from './employee.service';
import { Employee } from './entities/employee.entity';
import { EmployeeSeeder } from './seed/employee.seeder';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'mysql',
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      username: process.env.DB_USER || 'wfh_user',
      password: process.env.DB_PASSWORD || 'wfh_password',
      database: process.env.DB_NAME_EMPLOYEE || process.env.DB_NAME || 'db_employee',
      entities: [Employee],
      synchronize: process.env.NODE_ENV !== 'production',
      extra: {
        allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== 'false',
      },
    }),
    TypeOrmModule.forFeature([Employee]),
  ],
  controllers: [EmployeeController],
  providers: [EmployeeService, EmployeeSeeder],
})
export class AppModule {}
