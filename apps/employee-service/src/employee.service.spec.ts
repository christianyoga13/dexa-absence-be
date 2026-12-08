import { RpcException } from '@nestjs/microservices';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { EmployeeService } from './employee.service';
import { Employee, EmployeeRole } from './entities/employee.entity';

describe('EmployeeService', () => {
  let service: EmployeeService;

  const mockRepo = {
    findOne: jest.fn(),
    create: jest.fn((dto) => ({ id: 'emp-uuid-1', ...dto })),
    save: jest.fn(async (entity) => entity),
    remove: jest.fn(async (entity) => entity),
    createQueryBuilder: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmployeeService,
        {
          provide: getRepositoryToken(Employee),
          useValue: mockRepo,
        },
      ],
    }).compile();

    service = module.get<EmployeeService>(EmployeeService);
  });

  it('validates credentials and strips passwordHash', async () => {
    const passwordHash = await bcrypt.hash('Secret123!', 10);
    const qb = {
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue({
        id: 'emp-1',
        employeeCode: 'EMP-001',
        fullName: 'Budi Santoso',
        email: 'budi@dexagroup.com',
        passwordHash,
        role: EmployeeRole.EMPLOYEE,
        department: 'Engineering',
        position: 'Developer',
        isActive: true,
      }),
    };
    mockRepo.createQueryBuilder.mockReturnValue(qb);

    const result = await service.validateCredentials({
      email: 'BUDI@dexagroup.com',
      password: 'Secret123!',
    });

    expect(result.email).toBe('budi@dexagroup.com');
    expect((result as any).passwordHash).toBeUndefined();
  });

  it('rejects duplicate email when creating employee', async () => {
    mockRepo.findOne.mockResolvedValue({
      id: 'existing-1',
      email: 'budi@dexagroup.com',
      employeeCode: 'EMP-001',
    });

    await expect(
      service.create({
        employeeCode: 'EMP-002',
        fullName: 'Budi Clone',
        email: 'budi@dexagroup.com',
        password: 'Password123!',
        department: 'Engineering',
        position: 'QA',
      }),
    ).rejects.toThrow(RpcException);
  });

  it('hashes password and creates employee when unique', async () => {
    mockRepo.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'emp-uuid-1',
        employeeCode: 'EMP-010',
        fullName: 'Andi Pratama',
        email: 'andi@dexagroup.com',
        role: EmployeeRole.EMPLOYEE,
        department: 'Finance',
        position: 'Analyst',
        isActive: true,
      });

    const created = await service.create({
      employeeCode: 'emp-010',
      fullName: 'Andi Pratama',
      email: 'ANDI@dexagroup.com',
      password: 'Password123!',
      department: 'Finance',
      position: 'Analyst',
    });

    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        employeeCode: 'EMP-010',
        email: 'andi@dexagroup.com',
      }),
    );
    expect(created.employeeCode).toBe('EMP-010');
  });

  it('auto-generates next employeeCode when omitted', async () => {
    const qb = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getRawMany: jest
        .fn()
        .mockResolvedValue([{ employeeCode: 'EMP-001' }, { employeeCode: 'EMP-002' }]),
    };
    mockRepo.createQueryBuilder.mockReturnValue(qb);
    mockRepo.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'emp-uuid-2',
        employeeCode: 'EMP-003',
        fullName: 'Dewi Lestari',
        email: 'dewi@dexagroup.com',
        role: EmployeeRole.EMPLOYEE,
        department: 'Engineering',
        position: 'QA',
        isActive: true,
      });

    const created = await service.create({
      fullName: 'Dewi Lestari',
      email: 'dewi@dexagroup.com',
      password: 'Password123!',
      department: 'Engineering',
      position: 'QA',
    });

    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        employeeCode: 'EMP-003',
      }),
    );
    expect(created.employeeCode).toBe('EMP-003');
  });

  it('auto-generates a temporaryPassword and sets mustChangePassword when password is omitted', async () => {
    const qb = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([{ employeeCode: 'EMP-001' }]),
    };
    mockRepo.createQueryBuilder.mockReturnValue(qb);
    mockRepo.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'emp-uuid-3',
        employeeCode: 'EMP-002',
        fullName: 'Raka Putra',
        email: 'raka@dexagroup.com',
        role: EmployeeRole.EMPLOYEE,
        department: 'Engineering',
        position: 'Developer',
        isActive: true,
        mustChangePassword: true,
      });

    const created = await service.create({
      fullName: 'Raka Putra',
      email: 'raka@dexagroup.com',
      department: 'Engineering',
      position: 'Developer',
    });

    expect(created.temporaryPassword).toBeDefined();
    expect(created.temporaryPassword!).toHaveLength(12);
    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        mustChangePassword: true,
      }),
    );
  });

  it('changes password, clears mustChangePassword, and bumps tokenVersion', async () => {
    const passwordHash = await bcrypt.hash('TempPass123!', 10);
    const qb = {
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue({
        id: 'emp-3',
        email: 'raka@dexagroup.com',
        passwordHash,
        isActive: true,
        mustChangePassword: true,
        tokenVersion: 1,
      }),
    };
    mockRepo.createQueryBuilder.mockReturnValue(qb);

    const updated = await service.changePassword({
      id: 'emp-3',
      currentPassword: 'TempPass123!',
      newPassword: 'NewStrongPassword99!',
    });

    expect(updated.mustChangePassword).toBe(false);
    expect(updated.tokenVersion).toBe(2);
    expect((updated as any).passwordHash).toBeUndefined();
  });

  it('rejects weak new passwords missing uppercase, number, or punctuation', async () => {
    const passwordHash = await bcrypt.hash('TempPass123!', 10);
    const qb = {
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue({
        id: 'emp-3',
        email: 'raka@dexagroup.com',
        passwordHash,
        isActive: true,
        mustChangePassword: true,
        tokenVersion: 1,
      }),
    };
    mockRepo.createQueryBuilder.mockReturnValue(qb);

    for (const weak of ['alllowercase1!', 'NO_NUMBERS_HERE!', 'NoPunctuation123']) {
      await expect(
        service.changePassword({
          id: 'emp-3',
          currentPassword: 'TempPass123!',
          newPassword: weak,
        }),
      ).rejects.toThrow(RpcException);
    }
  });

  it('auto-generates company email from first name and avoids collisions', async () => {
    const emailQb = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([{ email: 'budi@dexagroup.com' }]),
    };
    const codeQb = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([{ employeeCode: 'EMP-001' }]),
    };
    mockRepo.createQueryBuilder
      .mockReturnValueOnce(emailQb)
      .mockReturnValueOnce(codeQb);
    mockRepo.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'emp-uuid-4',
        employeeCode: 'EMP-002',
        fullName: 'Budi Hartono',
        email: 'budi2@dexagroup.com',
        role: EmployeeRole.EMPLOYEE,
        department: 'Engineering',
        position: 'Developer',
        isActive: true,
        mustChangePassword: true,
      });

    const created = await service.create({
      fullName: 'Budi Hartono',
      department: 'Engineering',
      position: 'Developer',
    });

    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'budi2@dexagroup.com',
        employeeCode: 'EMP-002',
        mustChangePassword: true,
      }),
    );
    expect(created.email).toBe('budi2@dexagroup.com');
  });
});
