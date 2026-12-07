import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum AttendanceStatus {
  CLOCKED_IN = 'CLOCKED_IN',
  COMPLETED = 'COMPLETED',
}

@Entity('attendances')
@Index(['employeeId', 'attendanceDate'], { unique: true })
export class Attendance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'employee_id', length: 36 })
  employeeId: string;

  @Column({ name: 'employee_code', length: 30 })
  employeeCode: string;

  @Column({ name: 'employee_name', length: 120 })
  employeeName: string;

  @Column({ name: 'department', length: 100 })
  department: string;

  @Column({ name: 'attendance_date', type: 'date' })
  attendanceDate: string;

  @Column({ name: 'clock_in_at', type: 'datetime' })
  clockInAt: Date;

  @Column({ name: 'clock_in_photo_url', length: 255 })
  clockInPhotoUrl: string;

  @Column({ name: 'clock_in_notes', type: 'text', nullable: true })
  clockInNotes: string | null;

  @Column({ name: 'clock_out_at', type: 'datetime', nullable: true })
  clockOutAt: Date | null;

  @Column({ name: 'clock_out_photo_url', type: 'varchar', length: 255, nullable: true })
  clockOutPhotoUrl: string | null;

  @Column({ name: 'clock_out_notes', type: 'text', nullable: true })
  clockOutNotes: string | null;

  @Column({
    type: 'enum',
    enum: AttendanceStatus,
    default: AttendanceStatus.CLOCKED_IN,
  })
  status: AttendanceStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
