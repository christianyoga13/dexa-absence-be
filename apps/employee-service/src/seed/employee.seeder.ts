import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { Employee, EmployeeRole } from '../entities/employee.entity';

@Injectable()
export class EmployeeSeeder implements OnModuleInit {
  private readonly logger = new Logger(EmployeeSeeder.name);

  constructor(
    @InjectRepository(Employee)
    private readonly employeeRepo: Repository<Employee>,
  ) {}

  async onModuleInit() {
    if (process.env.NODE_ENV === 'production') {
      return;
    }

    await this.migrateLegacySeedDomains();

    const count = await this.employeeRepo.count();
    if (count > 0) {
      return;
    }

    const hrdHash = await bcrypt.hash('Admin123!', 10);
    const empHash = await bcrypt.hash('Employee123!', 10);

    const defaults = [
      {
        employeeCode: 'HRD-001',
        fullName: 'Rina Wijaya (HRD)',
        email: 'hrd@dexagroup.com',
        passwordHash: hrdHash,
        role: EmployeeRole.HRD_ADMIN,
        department: 'Human Resources',
        position: 'HRD Manager',
        phone: '081234567890',
        isActive: true,
      },
      {
        employeeCode: 'EMP-001',
        fullName: 'Budi Santoso',
        email: 'budi@dexagroup.com',
        passwordHash: empHash,
        role: EmployeeRole.EMPLOYEE,
        department: 'Engineering',
        position: 'Fullstack Developer',
        phone: '081298765432',
        isActive: true,
      },
      {
        employeeCode: 'EMP-002',
        fullName: 'Siti Rahma',
        email: 'siti@dexagroup.com',
        passwordHash: empHash,
        role: EmployeeRole.EMPLOYEE,
        department: 'Product Design',
        position: 'UI/UX Designer',
        phone: '081345678901',
        isActive: true,
      },
    ];

    await this.employeeRepo.save(this.employeeRepo.create(defaults));
    this.logger.log('Seeded default HRD Admin and Employee accounts into db_employee.');
  }

  private async migrateLegacySeedDomains() {
    const legacyEmployees = await this.employeeRepo
      .createQueryBuilder('emp')
      .where('LOWER(emp.email) LIKE :domain', { domain: '%@company.com' })
      .getMany();

    for (const emp of legacyEmployees) {
      const nextEmail = emp.email.replace(/@company\.com$/i, '@dexagroup.com');
      const conflict = await this.employeeRepo.findOne({ where: { email: nextEmail } });
      if (!conflict) {
        emp.email = nextEmail;
        await this.employeeRepo.save(emp);
      }
    }

    if (legacyEmployees.length > 0) {
      this.logger.log(
        `Migrated ${legacyEmployees.length} employee email(s) to @dexagroup.com.`,
      );
    }
  }
}
