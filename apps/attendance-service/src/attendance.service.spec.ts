import { RpcException } from '@nestjs/microservices';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AttendanceService } from './attendance.service';
import { Attendance, AttendanceStatus } from './entities/attendance.entity';

describe('AttendanceService', () => {
  let service: AttendanceService;

  const mockRepo = {
    findOne: jest.fn(),
    findAndCount: jest.fn(),
    create: jest.fn((dto) => ({ id: 'att-uuid-1', ...dto })),
    save: jest.fn(async (entity) => entity),
    createQueryBuilder: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttendanceService,
        {
          provide: getRepositoryToken(Attendance),
          useValue: mockRepo,
        },
      ],
    }).compile();

    service = module.get<AttendanceService>(AttendanceService);
  });

  it('creates a clock-in record with server timestamp and CLOCKED_IN status', async () => {
    mockRepo.findOne.mockResolvedValue(null);

    const result = await service.clockIn({
      employeeId: 'emp-1',
      employeeCode: 'EMP-001',
      employeeName: 'Budi Santoso',
      department: 'Engineering',
      photoUrl: '/uploads/attendance/in.jpg',
      notes: 'Working from home desk',
    });

    expect(result.status).toBe(AttendanceStatus.CLOCKED_IN);
    expect(result.clockInPhotoUrl).toBe('/uploads/attendance/in.jpg');
    expect(result.clockInAt).toBeInstanceOf(Date);
  });

  it('prevents duplicate clock-in on the same day', async () => {
    mockRepo.findOne.mockResolvedValue({
      id: 'att-uuid-1',
      status: AttendanceStatus.CLOCKED_IN,
    });

    await expect(
      service.clockIn({
        employeeId: 'emp-1',
        employeeCode: 'EMP-001',
        employeeName: 'Budi Santoso',
        department: 'Engineering',
        photoUrl: '/uploads/attendance/in2.jpg',
      }),
    ).rejects.toThrow(RpcException);
  });

  it('transitions CLOCKED_IN record to COMPLETED on clock-out after 4 hours', async () => {
    mockRepo.findOne.mockResolvedValue({
      id: 'att-uuid-1',
      employeeId: 'emp-1',
      status: AttendanceStatus.CLOCKED_IN,
      clockInAt: new Date(Date.now() - 4 * 60 * 60 * 1000 - 60_000),
      clockOutAt: null,
      clockOutPhotoUrl: null,
    });

    const result = await service.clockOut({
      employeeId: 'emp-1',
      photoUrl: '/uploads/attendance/out.jpg',
      notes: 'Wrapped up tasks',
    });

    expect(result.status).toBe(AttendanceStatus.COMPLETED);
    expect(result.clockOutPhotoUrl).toBe('/uploads/attendance/out.jpg');
    expect(result.clockOutAt).toBeInstanceOf(Date);
  });

  it('rejects clock-out before 4 hours have elapsed since clock-in', async () => {
    mockRepo.findOne.mockResolvedValue({
      id: 'att-uuid-1',
      employeeId: 'emp-1',
      status: AttendanceStatus.CLOCKED_IN,
      clockInAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      clockOutAt: null,
      clockOutPhotoUrl: null,
    });

    await expect(
      service.clockOut({
        employeeId: 'emp-1',
        photoUrl: '/uploads/attendance/out.jpg',
      }),
    ).rejects.toThrow(RpcException);
  });

  it('computes attendanceDate in Asia/Jakarta (WIB) across UTC midnight', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-07T18:00:00.000Z')); // 01:00 WIB on 2026-12-08
    mockRepo.findOne.mockResolvedValue(null);

    try {
      const result = await service.clockIn({
        employeeId: 'emp-1',
        employeeCode: 'EMP-001',
        employeeName: 'Budi Santoso',
        department: 'Engineering',
        photoUrl: '/api/attendance/proof/abc.jpg',
      });
      expect(result.attendanceDate).toBe('2026-12-08');
    } finally {
      jest.useRealTimers();
    }
  });
});
