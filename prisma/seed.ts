import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const roles = [
    { name: 'ADMIN', description: 'Administrador do sistema' },
    { name: 'MANAGER', description: 'Gestor de produção' },
    { name: 'SUPERVISOR', description: 'Supervisor de produção' },
    {
      name: 'OPERATOR',
      description: 'Perfil padrão atribuído a novos usuários no cadastro público',
    },
    { name: 'VIEWER', description: 'Acesso somente leitura' },
  ];

  const roleMap: Record<string, string> = {};
  for (const role of roles) {
    const saved = await prisma.role.upsert({
      where: { name: role.name },
      update: { description: role.description },
      create: role,
    });
    roleMap[role.name] = saved.id;
  }

  const perms = [
    { role: 'ADMIN', resource: 'users', action: 'create' },
    { role: 'ADMIN', resource: 'machines', action: 'create' },
    { role: 'ADMIN', resource: 'machines', action: 'update' },
    { role: 'MANAGER', resource: 'users', action: 'create' },
    { role: 'MANAGER', resource: 'machines', action: 'create' },
    { role: 'MANAGER', resource: 'machines', action: 'update' },
    { role: 'SUPERVISOR', resource: 'machines', action: 'update' },
  ];
  for (const p of perms) {
    const data = { roleId: roleMap[p.role], resource: p.resource, action: p.action };
    if (!(await prisma.permission.findFirst({ where: data }))) {
      await prisma.permission.create({ data });
    }
  }

  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'ADMIN' } });
  const passwordHash = await bcrypt.hash('admin123', 10);

  await prisma.user.upsert({
    where: { email: 'admin@squad67.com' },
    update: {},
    create: {
      email: 'admin@squad67.com',
      passwordHash,
      fullName: 'Administrador',
      roleId: adminRole.id,
    },
  });

  console.log('Seed concluído: roles (ADMIN/MANAGER/OPERATOR/VIEWER) e usuário admin@squad67.com.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
