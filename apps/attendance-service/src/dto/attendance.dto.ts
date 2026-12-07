import { AttendanceStatus } from '../entities/attendance.entity';

export interface ClockInDto {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  photoUrl: string;
  notes?: string;
}

export interface ClockOutDto {
  employeeId: string;
  photoUrl: string;
  notes?: string;
}

export interface MyHistoryQueryDto {
  employeeId: string;
  page?: number;
  limit?: number;
}

export interface MonitoringQueryDto {
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  status?: AttendanceStatus;
  page?: number;
  limit?: number;
}
