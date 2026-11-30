import { SetMetadata } from '@nestjs/common';
export type Role = 'Student' | 'Staff';
export const ROLES_KEY = 'amp_roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
