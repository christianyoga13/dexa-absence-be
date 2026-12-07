import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { existsSync } from 'fs';
import { join } from 'path';
import { AppModule } from './app.module';

function loadRootEnv() {
  for (const envPath of [join(process.cwd(), '.env'), join(process.cwd(), '..', '..', '.env')]) {
    if (existsSync(envPath)) {
      process.loadEnvFile(envPath);
      return;
    }
  }
}

async function bootstrap() {
  loadRootEnv();
  const logger = new Logger('EmployeeService');
  const host = process.env.EMPLOYEE_SERVICE_HOST || '127.0.0.1';
  const port = Number(process.env.EMPLOYEE_SERVICE_PORT) || 3001;

  const app = await NestFactory.createMicroservice<MicroserviceOptions>(AppModule, {
    transport: Transport.TCP,
    options: {
      host,
      port,
    },
  });

  await app.listen();
  logger.log(`Employee & Auth Microservice listening on TCP ${host}:${port}`);
}

bootstrap();
