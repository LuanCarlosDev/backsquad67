import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export class AuthenticatedUser {
  id: string;
  sub: string;
  email: string;
  fullName?: string;
  roleId: string;
  role?: { id: string; name: string };
  permissions: string[];
}

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    return ctx.switchToHttp().getRequest().user;
  },
);
