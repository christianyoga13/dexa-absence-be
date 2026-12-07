import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { FileInterceptor } from '@nestjs/platform-express';
import { existsSync, unlinkSync } from 'fs';
import { join } from 'path';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { sendRpc } from '../common/rpc-error.helper';
import {
  ClockNoteBodyDto,
  MonitorAttendanceQueryDto,
  PaginationQueryDto,
} from './attendance.dto';
import {
  assertSafeImageUpload,
  ATTENDANCE_UPLOAD_DIR,
  attendanceMulterOptions,
} from './upload.config';

const SAFE_PROOF_FILENAME = /^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/;

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/attendance')
export class AttendanceController {
  constructor(
    @Inject('ATTENDANCE_SERVICE')
    private readonly attendanceClient: ClientProxy,
  ) {}

  @Roles('EMPLOYEE', 'HRD_ADMIN')
  @Get('today')
  getToday(@Req() req: any) {
    return sendRpc(
      this.attendanceClient.send(
        { cmd: 'attendance.today' },
        { employeeId: req.user.id },
      ),
    );
  }

  @Roles('EMPLOYEE', 'HRD_ADMIN')
  @Get('my-history')
  getMyHistory(@Req() req: any, @Query() query: PaginationQueryDto) {
    return sendRpc(
      this.attendanceClient.send(
        { cmd: 'attendance.myHistory' },
        {
          employeeId: req.user.id,
          page: query.page,
          limit: query.limit,
        },
      ),
    );
  }

  @Roles('EMPLOYEE', 'HRD_ADMIN')
  @Post('clock-in')
  @UseInterceptors(FileInterceptor('photo', attendanceMulterOptions))
  async clockIn(
    @Req() req: any,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: ClockNoteBodyDto,
  ) {
    assertSafeImageUpload(file);

    const photoUrl = `/api/attendance/proof/${file.filename}`;
    try {
      return await sendRpc(
        this.attendanceClient.send(
          { cmd: 'attendance.clockIn' },
          {
            employeeId: req.user.id,
            employeeCode: req.user.employeeCode,
            employeeName: req.user.fullName,
            department: req.user.department,
            photoUrl,
            notes: body.notes,
          },
        ),
      );
    } catch (err) {
      if (file.path && existsSync(file.path)) {
        unlinkSync(file.path);
      }
      throw err;
    }
  }

  @Roles('EMPLOYEE', 'HRD_ADMIN')
  @Post('clock-out')
  @UseInterceptors(FileInterceptor('photo', attendanceMulterOptions))
  async clockOut(
    @Req() req: any,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: ClockNoteBodyDto,
  ) {
    assertSafeImageUpload(file);

    const photoUrl = `/api/attendance/proof/${file.filename}`;
    try {
      return await sendRpc(
        this.attendanceClient.send(
          { cmd: 'attendance.clockOut' },
          {
            employeeId: req.user.id,
            photoUrl,
            notes: body.notes,
          },
        ),
      );
    } catch (err) {
      if (file.path && existsSync(file.path)) {
        unlinkSync(file.path);
      }
      throw err;
    }
  }

  @Roles('EMPLOYEE', 'HRD_ADMIN')
  @Get('proof/:filename')
  async getProofPhoto(
    @Param('filename') filename: string,
    @Req() req: any,
    @Res() res: any,
  ) {
    if (!SAFE_PROOF_FILENAME.test(filename)) {
      throw new BadRequestException('Invalid proof filename');
    }

    if (req.user.role !== 'HRD_ADMIN') {
      const owner =
        (await sendRpc<{ employeeId: string } | null>(
          this.attendanceClient.send(
            { cmd: 'attendance.findOwnerByPhoto' },
            { photoUrl: `/api/attendance/proof/${filename}` },
          ),
        )) ||
        (await sendRpc<{ employeeId: string } | null>(
          this.attendanceClient.send(
            { cmd: 'attendance.findOwnerByPhoto' },
            { photoUrl: `/uploads/attendance/${filename}` },
          ),
        ));

      if (!owner || owner.employeeId !== req.user.id) {
        throw new ForbiddenException('You do not have permission to view this photo');
      }
    }

    const filePath = join(ATTENDANCE_UPLOAD_DIR, filename);
    if (!existsSync(filePath)) {
      throw new NotFoundException('Proof photo not found');
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return res.sendFile(filePath);
  }

  @Roles('HRD_ADMIN')
  @Get('monitoring')
  monitorAll(@Query() query: MonitorAttendanceQueryDto) {
    return sendRpc(
      this.attendanceClient.send(
        { cmd: 'attendance.monitorAll' },
        {
          dateFrom: query.dateFrom,
          dateTo: query.dateTo,
          search: query.search,
          status: query.status || undefined,
          page: query.page,
          limit: query.limit,
        },
      ),
    );
  }
}
