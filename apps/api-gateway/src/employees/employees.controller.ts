import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { sendRpc } from '../common/rpc-error.helper';
import {
  CreateEmployeeBodyDto,
  ListEmployeesQueryDto,
  NextEmployeeCodeQueryDto,
  UpdateEmployeeBodyDto,
} from './employees.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('HRD_ADMIN')
@Controller('api/employees')
export class EmployeesController {
  constructor(
    @Inject('EMPLOYEE_SERVICE')
    private readonly employeeClient: ClientProxy,
  ) {}

  @Get()
  findAll(@Query() query: ListEmployeesQueryDto) {
    return sendRpc(
      this.employeeClient.send(
        { cmd: 'employee.findAll' },
        {
          search: query.search,
          department: query.department,
          isActive:
            query.isActive === 'true'
              ? true
              : query.isActive === 'false'
                ? false
                : undefined,
          page: query.page,
          limit: query.limit,
        },
      ),
    );
  }

  @Get('next-code')
  getNextCode(@Query() query: NextEmployeeCodeQueryDto) {
    return sendRpc(
      this.employeeClient.send(
        { cmd: 'employee.nextCode' },
        { role: query.role ?? 'EMPLOYEE' },
      ),
    );
  }

  @Get(':id')
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return sendRpc(this.employeeClient.send({ cmd: 'employee.findOne' }, { id }));
  }

  @Post()
  create(@Body() body: CreateEmployeeBodyDto) {
    return sendRpc(this.employeeClient.send({ cmd: 'employee.create' }, body));
  }

  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateEmployeeBodyDto,
    @Req() req: any,
  ) {
    if (req.user?.id === id) {
      if (body.isActive === false) {
        throw new BadRequestException('You cannot deactivate your own account');
      }
      if (body.role && body.role !== 'HRD_ADMIN') {
        throw new BadRequestException('You cannot downgrade your own admin role');
      }
    }

    return sendRpc(
      this.employeeClient.send({ cmd: 'employee.update' }, { id, ...body }),
    );
  }

  @Delete(':id')
  remove(@Param('id', new ParseUUIDPipe()) id: string, @Req() req: any) {
    if (req.user?.id === id) {
      throw new BadRequestException('You cannot delete your own account');
    }
    return sendRpc(this.employeeClient.send({ cmd: 'employee.delete' }, { id }));
  }
}
