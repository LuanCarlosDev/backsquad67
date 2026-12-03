import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  OccurrenceSeverity,
  OccurrenceStatus,
  OccurrenceType,
} from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../../common/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  CreateOccurrenceDto,
  UpdateOccurrenceDto,
} from './occurrences.dto';
import {
  ALLOWED_STATUS_TRANSITIONS,
  OccurrencesService,
} from './occurrences.service';

describe('OccurrencesService', () => {
  let service: OccurrencesService;

  const machineId = '11111111-1111-4111-8111-111111111111';
  const otherMachineId = '22222222-2222-4222-8222-222222222222';
  const occurrenceId = '33333333-3333-4333-8333-333333333333';
  const userId = '44444444-4444-4444-8444-444444444444';

  const prismaMock = {
    machine: { findUnique: jest.fn() },
    occurrence: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  // Cliente auditado (retornado por AuditService.getAuditedClient): onde ficam as escritas.
  const auditedMock = {
    occurrence: { create: jest.fn(), update: jest.fn() },
  };
  const auditServiceMock = { getAuditedClient: jest.fn() };

  const baseOccurrence = (overrides: Record<string, unknown> = {}) => ({
    id: occurrenceId,
    machineId,
    type: OccurrenceType.MAINTENANCE,
    severity: OccurrenceSeverity.HIGH,
    status: OccurrenceStatus.OPEN,
    title: 'Vazamento de óleo',
    description: null,
    reportedById: userId,
    resolvedById: null,
    occurredAt: new Date('2026-11-10T08:30:00.000Z'),
    resolvedAt: null,
    ...overrides,
  });

  beforeEach(() => {
    jest.resetAllMocks();
    auditServiceMock.getAuditedClient.mockReturnValue(auditedMock);
    prismaMock.$transaction.mockImplementation((arg: unknown) =>
      Array.isArray(arg) ? Promise.all(arg) : Promise.resolve(arg),
    );
    service = new OccurrencesService(
      prismaMock as unknown as PrismaService,
      auditServiceMock as unknown as AuditService,
    );
  });

  describe('create', () => {
    const dto: CreateOccurrenceDto = {
      machineId,
      type: OccurrenceType.MAINTENANCE,
      severity: OccurrenceSeverity.HIGH,
      title: 'Vazamento de óleo',
    };

    it('deve criar a ocorrência vinculando o usuário que reportou e auditando com o userId', async () => {
      prismaMock.machine.findUnique.mockResolvedValue({ id: machineId });
      auditedMock.occurrence.create.mockResolvedValue(baseOccurrence());

      const result = await service.create(dto, userId);

      expect(auditServiceMock.getAuditedClient).toHaveBeenCalledWith(userId);
      expect(auditedMock.occurrence.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            machineId,
            title: 'Vazamento de óleo',
            reportedById: userId,
            occurredAt: undefined,
          }),
        }),
      );
      expect(result.id).toBe(occurrenceId);
    });

    it('deve lançar NotFoundException quando a máquina não existe', async () => {
      prismaMock.machine.findUnique.mockResolvedValue(null);

      await expect(service.create(dto, userId)).rejects.toThrow(
        NotFoundException,
      );
      expect(auditedMock.occurrence.create).not.toHaveBeenCalled();
    });

    it('deve rejeitar occurredAt no futuro', async () => {
      prismaMock.machine.findUnique.mockResolvedValue({ id: machineId });
      const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();

      await expect(
        service.create({ ...dto, occurredAt: future }, userId),
      ).rejects.toThrow(BadRequestException);
      expect(auditedMock.occurrence.create).not.toHaveBeenCalled();
    });

    it('deve aceitar occurredAt no passado', async () => {
      prismaMock.machine.findUnique.mockResolvedValue({ id: machineId });
      auditedMock.occurrence.create.mockResolvedValue(baseOccurrence());

      await service.create(
        { ...dto, occurredAt: '2026-11-10T08:30:00.000Z' },
        userId,
      );

      expect(auditedMock.occurrence.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            occurredAt: new Date('2026-11-10T08:30:00.000Z'),
          }),
        }),
      );
    });

    it('deve tolerar pequena diferença de relógio (até 1 minuto à frente)', async () => {
      prismaMock.machine.findUnique.mockResolvedValue({ id: machineId });
      auditedMock.occurrence.create.mockResolvedValue(baseOccurrence());
      const slightlyAhead = new Date(Date.now() + 10_000).toISOString();

      await expect(
        service.create({ ...dto, occurredAt: slightlyAhead }, userId),
      ).resolves.toBeDefined();
    });
  });

  describe('findAll', () => {
    it('deve lançar BadRequestException quando from > to', async () => {
      await expect(
        service.findAll({
          from: '2026-11-30T00:00:00.000Z',
          to: '2026-11-01T00:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('deve aplicar filtros, paginação e retornar meta', async () => {
      prismaMock.occurrence.findMany.mockResolvedValue([baseOccurrence()]);
      prismaMock.occurrence.count.mockResolvedValue(45);

      const result = await service.findAll({
        machineId,
        status: OccurrenceStatus.OPEN,
        from: '2026-11-01T00:00:00.000Z',
        to: '2026-11-30T23:59:59.999Z',
        page: 2,
        limit: 20,
      });

      expect(prismaMock.occurrence.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            machineId,
            status: OccurrenceStatus.OPEN,
            occurredAt: {
              gte: new Date('2026-11-01T00:00:00.000Z'),
              lte: new Date('2026-11-30T23:59:59.999Z'),
            },
          },
          skip: 20,
          take: 20,
          orderBy: { occurredAt: 'desc' },
        }),
      );
      expect(result.meta).toEqual({
        total: 45,
        page: 2,
        limit: 20,
        totalPages: 3,
      });
    });

    it('deve usar page=1 e limit=20 por padrão', async () => {
      prismaMock.occurrence.findMany.mockResolvedValue([]);
      prismaMock.occurrence.count.mockResolvedValue(0);

      const result = await service.findAll({});

      expect(prismaMock.occurrence.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 0, take: 20 }),
      );
      expect(result.meta).toEqual({
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
    });
  });

  describe('findOne', () => {
    it('deve lançar NotFoundException quando não existe', async () => {
      prismaMock.occurrence.findUnique.mockResolvedValue(null);

      await expect(service.findOne(occurrenceId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('deve bloquear edição de ocorrência CLOSED', async () => {
      prismaMock.occurrence.findUnique.mockResolvedValue(
        baseOccurrence({ status: OccurrenceStatus.CLOSED }),
      );

      await expect(
        service.update(occurrenceId, { title: 'Novo título' }, userId),
      ).rejects.toThrow(BadRequestException);
      expect(auditedMock.occurrence.update).not.toHaveBeenCalled();
    });

    it('deve atualizar usando o cliente auditado com o userId de quem editou', async () => {
      prismaMock.occurrence.findUnique.mockResolvedValue(baseOccurrence());
      auditedMock.occurrence.update.mockResolvedValue(
        baseOccurrence({ title: 'Novo título' }),
      );

      await service.update(occurrenceId, { title: 'Novo título' }, userId);

      expect(auditServiceMock.getAuditedClient).toHaveBeenCalledWith(userId);
      expect(auditedMock.occurrence.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: occurrenceId },
          data: expect.objectContaining({ title: 'Novo título' }),
        }),
      );
    });

    it('deve corrigir a máquina quando a nova máquina existe', async () => {
      prismaMock.occurrence.findUnique.mockResolvedValue(baseOccurrence());
      prismaMock.machine.findUnique.mockResolvedValue({ id: otherMachineId });
      auditedMock.occurrence.update.mockResolvedValue(
        baseOccurrence({ machineId: otherMachineId }),
      );

      await service.update(occurrenceId, { machineId: otherMachineId }, userId);

      expect(prismaMock.machine.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: otherMachineId } }),
      );
      expect(auditedMock.occurrence.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ machineId: otherMachineId }),
        }),
      );
    });

    it('deve lançar NotFoundException quando a nova máquina não existe', async () => {
      prismaMock.occurrence.findUnique.mockResolvedValue(baseOccurrence());
      prismaMock.machine.findUnique.mockResolvedValue(null);

      await expect(
        service.update(occurrenceId, { machineId: otherMachineId }, userId),
      ).rejects.toThrow(NotFoundException);
      expect(auditedMock.occurrence.update).not.toHaveBeenCalled();
    });

    it('não deve consultar a máquina quando machineId é igual ao atual', async () => {
      prismaMock.occurrence.findUnique.mockResolvedValue(baseOccurrence());
      auditedMock.occurrence.update.mockResolvedValue(baseOccurrence());

      await service.update(occurrenceId, { machineId }, userId);

      expect(prismaMock.machine.findUnique).not.toHaveBeenCalled();
    });

    it('deve rejeitar occurredAt no futuro', async () => {
      prismaMock.occurrence.findUnique.mockResolvedValue(baseOccurrence());
      const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();

      await expect(
        service.update(occurrenceId, { occurredAt: future }, userId),
      ).rejects.toThrow(BadRequestException);
      expect(auditedMock.occurrence.update).not.toHaveBeenCalled();
    });
  });

  describe('updateStatus', () => {
    it('deve lançar NotFoundException quando a ocorrência não existe', async () => {
      prismaMock.occurrence.findUnique.mockResolvedValue(null);

      await expect(
        service.updateStatus(occurrenceId, OccurrenceStatus.IN_PROGRESS, userId),
      ).rejects.toThrow(NotFoundException);
    });

    it('deve rejeitar quando o status é igual ao atual', async () => {
      prismaMock.occurrence.findUnique.mockResolvedValue(baseOccurrence());

      await expect(
        service.updateStatus(occurrenceId, OccurrenceStatus.OPEN, userId),
      ).rejects.toThrow(BadRequestException);
    });

    it.each([
      [OccurrenceStatus.OPEN, OccurrenceStatus.RESOLVED],
      [OccurrenceStatus.OPEN, OccurrenceStatus.CLOSED],
      [OccurrenceStatus.IN_PROGRESS, OccurrenceStatus.OPEN],
      [OccurrenceStatus.IN_PROGRESS, OccurrenceStatus.CLOSED],
      [OccurrenceStatus.RESOLVED, OccurrenceStatus.OPEN],
      [OccurrenceStatus.CLOSED, OccurrenceStatus.OPEN],
      [OccurrenceStatus.CLOSED, OccurrenceStatus.IN_PROGRESS],
      [OccurrenceStatus.CLOSED, OccurrenceStatus.RESOLVED],
    ])('deve rejeitar a transição inválida %s → %s', async (from, to) => {
      prismaMock.occurrence.findUnique.mockResolvedValue(
        baseOccurrence({ status: from }),
      );

      await expect(
        service.updateStatus(occurrenceId, to, userId),
      ).rejects.toThrow(BadRequestException);
      expect(auditedMock.occurrence.update).not.toHaveBeenCalled();
    });

    it('OPEN → IN_PROGRESS: altera apenas o status e limpa dados de resolução', async () => {
      prismaMock.occurrence.findUnique.mockResolvedValue(baseOccurrence());
      auditedMock.occurrence.update.mockResolvedValue(
        baseOccurrence({ status: OccurrenceStatus.IN_PROGRESS }),
      );

      await service.updateStatus(
        occurrenceId,
        OccurrenceStatus.IN_PROGRESS,
        userId,
      );

      expect(auditedMock.occurrence.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            status: OccurrenceStatus.IN_PROGRESS,
            resolvedAt: null,
            resolvedById: null,
          },
        }),
      );
    });

    it('IN_PROGRESS → RESOLVED: registra resolvedAt e resolvedById', async () => {
      prismaMock.occurrence.findUnique.mockResolvedValue(
        baseOccurrence({ status: OccurrenceStatus.IN_PROGRESS }),
      );
      auditedMock.occurrence.update.mockResolvedValue(
        baseOccurrence({ status: OccurrenceStatus.RESOLVED }),
      );

      await service.updateStatus(
        occurrenceId,
        OccurrenceStatus.RESOLVED,
        userId,
      );

      const { data } = auditedMock.occurrence.update.mock.calls[0][0];
      expect(data.status).toBe(OccurrenceStatus.RESOLVED);
      expect(data.resolvedAt).toBeInstanceOf(Date);
      expect(data.resolvedById).toBe(userId);
    });

    it('RESOLVED → CLOSED: preserva quem resolveu e quando', async () => {
      prismaMock.occurrence.findUnique.mockResolvedValue(
        baseOccurrence({
          status: OccurrenceStatus.RESOLVED,
          resolvedAt: new Date('2026-11-11T10:00:00.000Z'),
          resolvedById: otherMachineId,
        }),
      );
      auditedMock.occurrence.update.mockResolvedValue(
        baseOccurrence({ status: OccurrenceStatus.CLOSED }),
      );

      await service.updateStatus(occurrenceId, OccurrenceStatus.CLOSED, userId);

      expect(auditedMock.occurrence.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: OccurrenceStatus.CLOSED } }),
      );
    });

    it('RESOLVED → IN_PROGRESS (reabertura): limpa dados de resolução', async () => {
      prismaMock.occurrence.findUnique.mockResolvedValue(
        baseOccurrence({
          status: OccurrenceStatus.RESOLVED,
          resolvedAt: new Date(),
          resolvedById: userId,
        }),
      );
      auditedMock.occurrence.update.mockResolvedValue(
        baseOccurrence({ status: OccurrenceStatus.IN_PROGRESS }),
      );

      await service.updateStatus(
        occurrenceId,
        OccurrenceStatus.IN_PROGRESS,
        userId,
      );

      expect(auditedMock.occurrence.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            status: OccurrenceStatus.IN_PROGRESS,
            resolvedAt: null,
            resolvedById: null,
          },
        }),
      );
    });

    it('CLOSED deve ser estado final (sem transições)', () => {
      expect(ALLOWED_STATUS_TRANSITIONS.CLOSED).toEqual([]);
    });
  });

  describe('DTOs (sanitização)', () => {
    const valid = {
      machineId,
      type: OccurrenceType.QUALITY,
      severity: OccurrenceSeverity.LOW,
    };

    it('deve rejeitar title composto apenas por espaços', async () => {
      const dto = plainToInstance(CreateOccurrenceDto, {
        ...valid,
        title: '     ',
      });
      const errors = await validate(dto);

      expect(errors.map((e) => e.property)).toContain('title');
    });

    it('deve aplicar trim em title e description', async () => {
      const dto = plainToInstance(CreateOccurrenceDto, {
        ...valid,
        title: '  Vazamento  ',
        description: '  detalhes  ',
      });
      const errors = await validate(dto);

      expect(errors).toHaveLength(0);
      expect(dto.title).toBe('Vazamento');
      expect(dto.description).toBe('detalhes');
    });

    it('deve rejeitar title em branco no update', async () => {
      const dto = plainToInstance(UpdateOccurrenceDto, { title: '   ' });
      const errors = await validate(dto);

      expect(errors.map((e) => e.property)).toContain('title');
    });

    it('deve aceitar machineId UUID no update e rejeitar valor inválido', async () => {
      const ok = plainToInstance(UpdateOccurrenceDto, { machineId });
      const bad = plainToInstance(UpdateOccurrenceDto, { machineId: 'abc' });

      expect(await validate(ok)).toHaveLength(0);
      expect((await validate(bad)).map((e) => e.property)).toContain(
        'machineId',
      );
    });
  });
});
