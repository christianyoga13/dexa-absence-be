import { EmployeeRole } from '../entities/employee.entity';

export interface ValidateCredentialsDto {
  email: string;
  password: string;
}

export interface CreateEmployeeDto {
  employeeCode?: string;
  fullName: string;
  email?: string;
  password?: string;
  role?: EmployeeRole;
  department: string;
  position: string;
  phone?: string;
  isActive?: boolean;
}

export interface ChangePasswordDto {
  id: string;
  currentPassword: string;
  newPassword: string;
}

export interface UpdateEmployeeDto {
  id: string;
  employeeCode?: string;
  fullName?: string;
  email?: string;
  password?: string;
  role?: EmployeeRole;
  department?: string;
  position?: string;
  phone?: string | null;
  isActive?: boolean;
}

export interface FindEmployeesQueryDto {
  search?: string;
  department?: string;
  isActive?: boolean;
  page?: number;
  limit?: number;
}
