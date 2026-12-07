import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { AttendanceService } from './attendance.service';
import {
  ClockInDto,
  ClockOutDto,
  MonitoringQueryDto,
  MyHistoryQueryDto,
} from './dto/attendance.dto';

@Controller()
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @MessagePattern({ cmd: 'attendance.today' })
  getToday(@Payload() payload: { employeeId: string }) {
    return this.attendanceService.getTodayAttendance(payload.employeeId);
  }

  @MessagePattern({ cmd: 'attendance.clockIn' })
  clockIn(@Payload() dto: ClockInDto) {
    return this.attendanceService.clockIn(dto);
  }

  @MessagePattern({ cmd: 'attendance.clockOut' })
  clockOut(@Payload() dto: ClockOutDto) {
    return this.attendanceService.clockOut(dto);
  }

  @MessagePattern({ cmd: 'attendance.myHistory' })
  getMyHistory(@Payload() query: MyHistoryQueryDto) {
    return this.attendanceService.getMyHistory(query);
  }

  @MessagePattern({ cmd: 'attendance.findOwnerByPhoto' })
  findOwnerByPhoto(@Payload() payload: { photoUrl: string }) {
    return this.attendanceService.findOwnerByPhotoUrl(payload.photoUrl);
  }

  @MessagePattern({ cmd: 'attendance.monitorAll' })
  monitorAll(@Payload() query: MonitoringQueryDto) {
    return this.attendanceService.monitorAll(query || {});
  }
}
