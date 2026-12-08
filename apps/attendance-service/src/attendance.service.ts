import { HttpStatus, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import {
  ClockInDto,
  ClockOutDto,
  MonitoringQueryDto,
  MyHistoryQueryDto,
} from './dto/attendance.dto';
import { Attendance, AttendanceStatus } from './entities/attendance.entity';

@Injectable()
export class AttendanceService {
  constructor(
    @InjectRepository(Attendance)
    private readonly attendanceRepo: Repository<Attendance>,
  ) {}

  private getTodayDateString(now: Date = new Date()): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  }

  async getTodayAttendance(employeeId: string): Promise<Attendance | null> {
    const attendanceDate = this.getTodayDateString();
    return this.attendanceRepo.findOne({
      where: { employeeId, attendanceDate },
    });
  }

  async clockIn(dto: ClockInDto): Promise<Attendance> {
    const now = new Date();
    const attendanceDate = this.getTodayDateString(now);

    const existing = await this.attendanceRepo.findOne({
      where: { employeeId: dto.employeeId, attendanceDate },
    });

    if (existing) {
      throw new RpcException({
        statusCode: HttpStatus.CONFLICT,
        message: 'You have already clocked in today.',
      });
    }

    const record = this.attendanceRepo.create({
      employeeId: dto.employeeId,
      employeeCode: dto.employeeCode,
      employeeName: dto.employeeName,
      department: dto.department,
      attendanceDate,
      clockInAt: now,
      clockInPhotoUrl: dto.photoUrl,
      clockInNotes: dto.notes?.trim() || null,
      status: AttendanceStatus.CLOCKED_IN,
    });

    try {
      return await this.attendanceRepo.save(record);
    } catch (err: any) {
      if (err?.code === 'ER_DUP_ENTRY' || err?.errno === 1062) {
        throw new RpcException({
          statusCode: HttpStatus.CONFLICT,
          message: 'You have already clocked in today.',
        });
      }
      throw err;
    }
  }

  async clockOut(dto: ClockOutDto): Promise<Attendance> {
    const now = new Date();
    const attendanceDate = this.getTodayDateString(now);

    const record = await this.attendanceRepo.findOne({
      where: { employeeId: dto.employeeId, attendanceDate },
    });

    if (!record) {
      throw new RpcException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'You have not clocked in today.',
      });
    }

    if (record.status === AttendanceStatus.COMPLETED) {
      throw new RpcException({
        statusCode: HttpStatus.CONFLICT,
        message: 'You have already clocked out today.',
      });
    }

    const minClockOutDelayMs = 4 * 60 * 60 * 1000;
    const elapsedMs = now.getTime() - new Date(record.clockInAt).getTime();
    if (elapsedMs < minClockOutDelayMs) {
      throw new RpcException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Absen pulang hanya dapat dilakukan minimal 4 jam setelah absen masuk.',
      });
    }

    record.clockOutAt = now;
    record.clockOutPhotoUrl = dto.photoUrl;
    record.clockOutNotes = dto.notes?.trim() || null;
    record.status = AttendanceStatus.COMPLETED;

    return this.attendanceRepo.save(record);
  }

  async getMyHistory(query: MyHistoryQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 15));

    const [items, total] = await this.attendanceRepo.findAndCount({
      where: { employeeId: query.employeeId },
      order: { attendanceDate: 'DESC', clockInAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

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

  async findOwnerByPhotoUrl(photoUrl: string): Promise<{ employeeId: string } | null> {
    const record = await this.attendanceRepo
      .createQueryBuilder('att')
      .select('att.employeeId', 'employeeId')
      .where('att.clockInPhotoUrl = :photoUrl OR att.clockOutPhotoUrl = :photoUrl', {
        photoUrl,
      })
      .getRawOne<{ employeeId: string }>();

    return record ?? null;
  }

  async monitorAll(query: MonitoringQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const qb = this.attendanceRepo.createQueryBuilder('att');

    if (query.dateFrom) {
      qb.andWhere('att.attendanceDate >= :dateFrom', { dateFrom: query.dateFrom });
    }

    if (query.dateTo) {
      qb.andWhere('att.attendanceDate <= :dateTo', { dateTo: query.dateTo });
    }

    if (query.status) {
      qb.andWhere('att.status = :status', { status: query.status });
    }

    if (query.search?.trim()) {
      const term = `%${query.search.trim().toLowerCase()}%`;
      qb.andWhere(
        new Brackets((inner) => {
          inner
            .where('LOWER(att.employeeName) LIKE :term', { term })
            .orWhere('LOWER(att.employeeCode) LIKE :term', { term })
            .orWhere('LOWER(att.department) LIKE :term', { term });
        }),
      );
    }

    qb.orderBy('att.attendanceDate', 'DESC')
      .addOrderBy('att.clockInAt', 'DESC')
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
}
