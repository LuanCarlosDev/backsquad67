require('dotenv').config({ quiet: true });
const { PrismaClient } = require('@prisma/client');
const { randomUUID } = require('node:crypto');

const roleName = process.argv[2];
if (!roleName) {
  console.error(
    'Uso: npm run machines:permissions -- NOME_DO_PERFIL_EXISTENTE',
  );
  process.exit(1);
}

const prisma = new PrismaClient();
async function main() {
  await prisma.$transaction(async (tx) => {
    const role = await tx.role.findUnique({ where: { name: roleName } });
    if (!role) throw new Error(`Perfil não encontrado: ${roleName}`);
    await tx.$queryRaw`SELECT id FROM roles WHERE id = ${role.id}::uuid FOR UPDATE`;
    for (const action of ['create', 'update']) {
      const permission = await tx.permission.findFirst({
        where: { roleId: role.id, resource: 'machines', action },
      });
      if (!permission) {
        await tx.permission.create({
          data: { id: randomUUID(), roleId: role.id, resource: 'machines', action },
        });
      }
    }
  });
  console.log(
    `Permissões machines:create e machines:update atribuídas ao perfil ${roleName}.`,
  );
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
