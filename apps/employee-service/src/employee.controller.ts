import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  ChangePasswordDto,
  CreateEmployeeDto,
  FindEmployeesQueryDto,
  UpdateEmployeeDto,
  ValidateCredentialsDto,
} from './dto/employee.dto';
import { EmployeeRole } from './entities/employee.entity';
import { EmployeeService } from './employee.service';

@Controller()
export class EmployeeController {
  constructor(private readonly employeeService: EmployeeService) {}

  @MessagePattern({ cmd: 'auth.validate' })
  validateCredentials(@Payload() dto: ValidateCredentialsDto) {
    return this.employeeService.validateCredentials(dto);
  }

  @MessagePattern({ cmd: 'auth.changePassword' })
  changePassword(@Payload() dto: ChangePasswordDto) {
    return this.employeeService.changePassword(dto);
  }

  @MessagePattern({ cmd: 'employee.findAll' })
  findAll(@Payload() query: FindEmployeesQueryDto) {
    return this.employeeService.findAll(query || {});
  }

  @MessagePattern({ cmd: 'employee.nextCode' })
  getNextEmployeeCode(@Payload() payload?: { role?: EmployeeRole }) {
    return this.employeeService.getNextEmployeeCode(
      payload?.role ?? EmployeeRole.EMPLOYEE,
    );
  }

  @MessagePattern({ cmd: 'employee.findOne' })
  findOne(@Payload() payload: { id: string }) {
    return this.employeeService.findOne(payload.id);
  }

  @MessagePattern({ cmd: 'employee.create' })
  create(@Payload() dto: CreateEmployeeDto) {
    return this.employeeService.create(dto);
  }

  @MessagePattern({ cmd: 'employee.update' })
  update(@Payload() dto: UpdateEmployeeDto) {
    return this.employeeService.update(dto);
  }

  @MessagePattern({ cmd: 'employee.delete' })
  remove(@Payload() payload: { id: string }) {
    return this.employeeService.remove(payload.id);
  }
}
