import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(
    table: string,
    recordId: string,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    userId?: string,
    newData?: unknown,
  ) {
    try {
      await this.prisma.auditLog?.create({
        data: {
          table,
          recordId,
          action,
          userId,
          newData:
            action === 'DELETE' || newData === undefined
              ? Prisma.JsonNull
              : JSON.parse(
                  JSON.stringify(newData, (key, value) =>
                    key === 'passwordHash' ? undefined : value,
                  ),
                ),
        },
      });
    } catch {
      return;
    }
  }

  getAuditedClient(userId?: string) {
    const db = this.prisma;
    return db.$extends({
      query: {
        $allModels: {
          async $allOperations({ model, operation, args, query }) {
            const result = await query(args);
            const isWrite = ['create', 'update', 'delete'].includes(operation);

            if (isWrite && model !== 'AuditLog' && result && typeof result === 'object') {
              await db.auditLog.create({
                data: {
                  table: model,
                  recordId: 'id' in result ? String(result.id) : 'N/A',
                  action: operation.toUpperCase(),
                  userId,
                  newData: operation === 'delete' ? Prisma.JsonNull : JSON.parse(
                    JSON.stringify(result, (key, value) => key === 'passwordHash' ? undefined : value),
                  ),
                },
              });
            }
            return result;
          },
        },
      },
    });
  }
}
