import { HttpStatus, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { randomInt } from 'node:crypto';
import { Brackets, Repository } from 'typeorm';
import {
  ChangePasswordDto,
  CreateEmployeeDto,
  FindEmployeesQueryDto,
  UpdateEmployeeDto,
  ValidateCredentialsDto,
} from './dto/employee.dto';
import { Employee, EmployeeRole } from './entities/employee.entity';

const TEMP_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const TEMP_LOWER = 'abcdefghjkmnpqrstuvwxyz';
const TEMP_DIGIT = '23456789';
const TEMP_SYMBOL = '@#$%!';
const TEMP_ALL = TEMP_UPPER + TEMP_LOWER + TEMP_DIGIT + TEMP_SYMBOL;
const COMPANY_EMAIL_DOMAIN = 'dexagroup.com';

function generateTemporaryPassword(length = 12): string {
  const chars = [
    TEMP_UPPER[randomInt(TEMP_UPPER.length)],
    TEMP_LOWER[randomInt(TEMP_LOWER.length)],
    TEMP_DIGIT[randomInt(TEMP_DIGIT.length)],
    TEMP_SYMBOL[randomInt(TEMP_SYMBOL.length)],
  ];
  while (chars.length < length) {
    chars.push(TEMP_ALL[randomInt(TEMP_ALL.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

// Valid bcrypt hash used to equalize timing when email is not found
const DUMMY_BCRYPT_DIGEST =
  '$2a$10$CwTycUXWue0Thq9StjUM0uJ8u1q7aH1e3o4yS3wV0c2r7xK1y2Z3a';

@Injectable()
export class EmployeeService {
  constructor(
    @InjectRepository(Employee)
    private readonly employeeRepo: Repository<Employee>,
  ) {}

  async validateCredentials(dto: ValidateCredentialsDto): Promise<Omit<Employee, 'passwordHash'>> {
    const email = dto.email.trim().toLowerCase();
    const employee = await this.employeeRepo
      .createQueryBuilder('emp')
      .addSelect('emp.passwordHash')
      .where('LOWER(emp.email) = :email', { email })
      .getOne();

    const hashToCompare = employee?.passwordHash ?? DUMMY_BCRYPT_DIGEST;
    const isMatch = await bcrypt.compare(dto.password, hashToCompare);

    if (!employee || !isMatch || !employee.isActive) {
      throw new RpcException({
        statusCode: HttpStatus.UNAUTHORIZED,
        message: 'Invalid email or password',
      });
    }

    const { passwordHash: _, ...sanitized } = employee;
    return sanitized;
  }

  async findAll(query: FindEmployeesQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const qb = this.employeeRepo.createQueryBuilder('emp');

    if (query.search?.trim()) {
      const term = `%${query.search.trim().toLowerCase()}%`;
      qb.andWhere(
        new Brackets((inner) => {
          inner
            .where('LOWER(emp.fullName) LIKE :term', { term })
            .orWhere('LOWER(emp.employeeCode) LIKE :term', { term })
            .orWhere('LOWER(emp.email) LIKE :term', { term })
            .orWhere('LOWER(emp.department) LIKE :term', { term });
        }),
      );
    }

    if (query.department?.trim()) {
      qb.andWhere('LOWER(emp.department) = :department', {
        department: query.department.trim().toLowerCase(),
      });
    }

    if (typeof query.isActive === 'boolean') {
      qb.andWhere('emp.isActive = :isActive', { isActive: query.isActive });
    }

    qb.orderBy('emp.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(id: string): Promise<Employee> {
    const employee = await this.employeeRepo.findOne({ where: { id } });
    if (!employee) {
      throw new RpcException({
        statusCode: HttpStatus.NOT_FOUND,
        message: `Employee with id ${id} not found`,
      });
    }
    return employee;
  }

  async getNextEmployeeCode(
    role: EmployeeRole = EmployeeRole.EMPLOYEE,
  ): Promise<{ employeeCode: string }> {
    const employeeCode = await this.generateNextEmployeeCode(role);
    return { employeeCode };
  }

  private async generateNextEmployeeCode(role: EmployeeRole): Promise<string> {
    const prefix = role === EmployeeRole.HRD_ADMIN ? 'HRD-' : 'EMP-';
    const rows = await this.employeeRepo
      .createQueryBuilder('emp')
      .select('emp.employeeCode', 'employeeCode')
      .where('emp.employeeCode LIKE :prefix', { prefix: `${prefix}%` })
      .getRawMany<{ employeeCode: string }>();

    let maxNum = 0;
    for (const row of rows) {
      const suffix = row.employeeCode?.slice(prefix.length);
      const parsed = Number.parseInt(suffix, 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }

    return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
  }

  private async generateCompanyEmail(fullName: string): Promise<string> {
    const firstWord = fullName.trim().split(/\s+/)[0] ?? '';
    const base = firstWord.toLowerCase().replace(/[^a-z0-9]/g, '') || 'employee';

    const rows = await this.employeeRepo
      .createQueryBuilder('emp')
      .select('emp.email', 'email')
      .where('LOWER(emp.email) LIKE :pattern', {
        pattern: `${base}%@${COMPANY_EMAIL_DOMAIN}`,
      })
      .getRawMany<{ email: string }>();

    const taken = new Set(rows.map((r) => r.email?.toLowerCase()));
    const primary = `${base}@${COMPANY_EMAIL_DOMAIN}`;
    if (!taken.has(primary)) {
      return primary;
    }

    let suffix = 2;
    while (taken.has(`${base}${suffix}@${COMPANY_EMAIL_DOMAIN}`)) {
      suffix += 1;
    }
    return `${base}${suffix}@${COMPANY_EMAIL_DOMAIN}`;
  }

  async create(
    dto: CreateEmployeeDto,
  ): Promise<Employee & { temporaryPassword?: string }> {
    const role = dto.role ?? EmployeeRole.EMPLOYEE;
    const normalizedEmail = dto.email?.trim()
      ? dto.email.trim().toLowerCase()
      : await this.generateCompanyEmail(dto.fullName);
    const normalizedCode = dto.employeeCode?.trim()
      ? dto.employeeCode.trim().toUpperCase()
      : await this.generateNextEmployeeCode(role);

    const existing = await this.employeeRepo.findOne({
      where: [{ email: normalizedEmail }, { employeeCode: normalizedCode }],
    });

    if (existing) {
      throw new RpcException({
        statusCode: HttpStatus.CONFLICT,
        message:
          existing.email === normalizedEmail
            ? 'Email is already registered'
            : 'Employee code is already registered',
      });
    }

    const explicitPassword = dto.password?.trim();
    const temporaryPassword = explicitPassword
      ? undefined
      : generateTemporaryPassword(12);
    const rawPassword = explicitPassword || temporaryPassword!;

    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const employee = this.employeeRepo.create({
      employeeCode: normalizedCode,
      fullName: dto.fullName.trim(),
      email: normalizedEmail,
      passwordHash,
      role,
      department: dto.department.trim(),
      position: dto.position.trim(),
      phone: dto.phone?.trim() || null,
      isActive: dto.isActive ?? true,
      mustChangePassword: !explicitPassword,
    });

    const saved = await this.employeeRepo.save(employee);
    const created = await this.findOne(saved.id);
    return temporaryPassword ? { ...created, temporaryPassword } : created;
  }

  async changePassword(dto: ChangePasswordDto): Promise<Omit<Employee, 'passwordHash'>> {
    const employee = await this.employeeRepo
      .createQueryBuilder('emp')
      .addSelect('emp.passwordHash')
      .where('emp.id = :id', { id: dto.id })
      .getOne();

    if (!employee?.isActive) {
      throw new RpcException({
        statusCode: HttpStatus.UNAUTHORIZED,
        message: 'Account is inactive or not found',
      });
    }

    const matchesCurrent = await bcrypt.compare(
      dto.currentPassword,
      employee.passwordHash,
    );
    if (!matchesCurrent) {
      throw new RpcException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Current password is incorrect',
      });
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new RpcException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'New password must be different from current password',
      });
    }

    if (
      !/[A-Z]/.test(dto.newPassword) ||
      !/\d/.test(dto.newPassword) ||
      !/[^A-Za-z0-9\s]/.test(dto.newPassword)
    ) {
      throw new RpcException({
        statusCode: HttpStatus.BAD_REQUEST,
        message:
          'New password must contain at least 1 uppercase letter, 1 number, and 1 punctuation mark',
      });
    }

    employee.passwordHash = await bcrypt.hash(dto.newPassword, 10);
    employee.mustChangePassword = false;
    employee.tokenVersion = (employee.tokenVersion ?? 1) + 1;

    await this.employeeRepo.save(employee);
    const { passwordHash: _, ...sanitized } = employee;
    return sanitized;
  }

  private async ensureUniqueEmail(email: string, employee: Employee): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail === employee.email) {
      return;
    }

    const emailTaken = await this.employeeRepo.findOne({
      where: { email: normalizedEmail },
    });
    if (emailTaken && emailTaken.id !== employee.id) {
      throw new RpcException({
        statusCode: HttpStatus.CONFLICT,
        message: 'Email is already registered to another employee',
      });
    }
    employee.email = normalizedEmail;
  }

  private async ensureUniqueEmployeeCode(code: string, employee: Employee): Promise<void> {
    const normalizedCode = code.trim().toUpperCase();
    if (normalizedCode === employee.employeeCode) {
      return;
    }

    const codeTaken = await this.employeeRepo.findOne({
      where: { employeeCode: normalizedCode },
    });
    if (codeTaken && codeTaken.id !== employee.id) {
      throw new RpcException({
        statusCode: HttpStatus.CONFLICT,
        message: 'Employee code is already registered to another employee',
      });
    }
    employee.employeeCode = normalizedCode;
  }

  private applyProfileUpdates(employee: Employee, dto: UpdateEmployeeDto): boolean {
    let shouldBumpTokenVersion = false;

    if (dto.fullName !== undefined) employee.fullName = dto.fullName.trim();
    if (dto.role !== undefined && dto.role !== employee.role) {
      employee.role = dto.role;
      shouldBumpTokenVersion = true;
    }
    if (dto.department !== undefined) employee.department = dto.department.trim();
    if (dto.position !== undefined) employee.position = dto.position.trim();
    if (dto.phone !== undefined) employee.phone = dto.phone ? dto.phone.trim() : null;
    if (dto.isActive !== undefined) {
      if (!dto.isActive && employee.isActive) {
        shouldBumpTokenVersion = true;
      }
      employee.isActive = dto.isActive;
    }

    return shouldBumpTokenVersion;
  }

  async update(dto: UpdateEmployeeDto): Promise<Employee> {
    const employee = await this.findOne(dto.id);

    if (dto.email) {
      await this.ensureUniqueEmail(dto.email, employee);
    }
    if (dto.employeeCode) {
      await this.ensureUniqueEmployeeCode(dto.employeeCode, employee);
    }

    let shouldBumpTokenVersion = this.applyProfileUpdates(employee, dto);

    if (dto.password?.trim()) {
      employee.passwordHash = await bcrypt.hash(dto.password.trim(), 10);
      shouldBumpTokenVersion = true;
    }

    if (shouldBumpTokenVersion) {
      employee.tokenVersion = (employee.tokenVersion ?? 1) + 1;
    }

    await this.employeeRepo.save(employee);
    return this.findOne(employee.id);
  }

  async remove(id: string): Promise<{ deleted: boolean; id: string }> {
    const employee = await this.findOne(id);
    await this.employeeRepo.remove(employee);
    return { deleted: true, id };
  }
}
