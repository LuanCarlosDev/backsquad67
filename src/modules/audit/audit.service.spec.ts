import { Prisma } from '@prisma/client';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  let auditService: AuditService;
  let capturedExtension: any;
  let prisma: {
    $extends: jest.Mock;
    auditLog: { create: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      auditLog: { create: jest.fn().mockResolvedValue({ id: 'log-1' }) },
      $extends: jest.fn((ext) => {
        capturedExtension = ext;
        return ext;
      }),
    };

    auditService = new AuditService(prisma as any);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('registra log de auditoria em operacoes de escrita (create/update)', async () => {
    auditService.getAuditedClient('user-123');
    const handler = capturedExtension.query.$allModels.$allOperations;
    const fakeResult = { id: 'rec-1', name: 'Maquina 1' };
    const query = jest.fn().mockResolvedValue(fakeResult);

    const res = await handler({
      model: 'Machine',
      operation: 'create',
      args: { data: { name: 'Maquina 1' } },
      query,
    });

    expect(res).toEqual(fakeResult);
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        table: 'Machine',
        recordId: 'rec-1',
        action: 'CREATE',
        userId: 'user-123',
        newData: fakeResult,
      },
    });
  });

  it('grava Prisma.JsonNull em newData quando a operacao for delete', async () => {
    auditService.getAuditedClient('user-123');
    const handler = capturedExtension.query.$allModels.$allOperations;
    const query = jest.fn().mockResolvedValue({ id: 'rec-2' });

    await handler({
      model: 'Machine',
      operation: 'delete',
      args: { where: { id: 'rec-2' } },
      query,
    });

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        table: 'Machine',
        recordId: 'rec-2',
        action: 'DELETE',
        userId: 'user-123',
        newData: Prisma.JsonNull,
      },
    });
  });

  it('nao registra auditoria em operacoes de leitura ou no proprio model AuditLog', async () => {
    auditService.getAuditedClient('user-123');
    const handler = capturedExtension.query.$allModels.$allOperations;
    const query = jest.fn().mockResolvedValue([{ id: 'rec-1' }]);

    await handler({
      model: 'Machine',
      operation: 'findMany',
      args: {},
      query,
    });

    await handler({
      model: 'AuditLog',
      operation: 'create',
      args: {},
      query,
    });

    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });
});
