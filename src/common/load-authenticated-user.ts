import { UnauthorizedException } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { AuthenticatedUser } from './decorators';

export async function loadAuthenticatedUser(
  prisma: PrismaService,
  userId: string,
): Promise<AuthenticatedUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { role: { include: { permissions: true } } },
  });

  if (!user || !user.isActive) {
    throw new UnauthorizedException('Usuário não encontrado ou inativo');
  }

  return {
    id: user.id,
    sub: user.id,
    email: user.email,
    fullName: user.fullName,
    roleId: user.roleId,
    role: { id: user.role.id, name: user.role.name },
    permissions: user.role?.permissions.map((p) => `${p.resource}:${p.action}`) || [],
  };
}
