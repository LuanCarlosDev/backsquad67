import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { MachineStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';
import { StopsService } from './stops.service';

describe('StopsService', () => {
  let service: StopsService;

  const machineId = '11111111-1111-4111-8111-111111111111';
  const reasonId = '22222222-2222-4222-8222-222222222222';
  const stopId = '33333333-3333-4333-8333-333333333333';
  const userId = '44444444-4444-4444-8444-444444444444';

  const txMock = {
    machineStop: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    machine: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    machineStatusHistory: {
      create: jest.fn(),
    },
  };

  const prismaMock = {
    stopReason: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    machine: {
      findUnique: jest.fn(),
    },
    machineStop: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.$transaction.mockImplementation((arg: unknown) => {
      if (typeof arg === 'function') {
        return arg(txMock);
      }
      if (Array.isArray(arg)) {
        return Promise.all(arg);
      }
      return Promise.resolve(arg);
    });
    service = new StopsService(prismaMock as unknown as PrismaService);
  });

  describe('StopReason (Motivos de Parada)', () => {
    it('deve criar um motivo de parada com isPlanned false por padrão', async () => {
      const created = {
        id: reasonId,
        name: 'Falta de matéria-prima',
        isPlanned: false,
      };
      prismaMock.stopReason.findFirst.mockResolvedValue(null);
      prismaMock.stopReason.create.mockResolvedValue(created);

      const result = await service.createReason({
        name: '  Falta de matéria-prima  ',
      });

      expect(result).toEqual(created);
      expect(prismaMock.stopReason.create).toHaveBeenCalledWith({
        data: { id: expect.any(String), name: 'Falta de matéria-prima', isPlanned: false },
      });
    });

    it('deve lançar ConflictException ao criar motivo de parada com nome duplicado', async () => {
      prismaMock.stopReason.findFirst.mockResolvedValue({ id: reasonId });

      await expect(
        service.createReason({ name: 'Setup' }),
      ).rejects.toThrow(ConflictException);
      expect(prismaMock.stopReason.create).not.toHaveBeenCalled();
    });

    it('deve bloquear exclusão de motivo que possui paradas vinculadas', async () => {
      prismaMock.stopReason.findUnique.mockResolvedValue({
        id: reasonId,
        name: 'Setup',
        isPlanned: true,
      });
      prismaMock.machineStop.count.mockResolvedValue(3);

      await expect(service.removeReason(reasonId)).rejects.toThrow(
        ConflictException,
      );
      expect(prismaMock.stopReason.delete).not.toHaveBeenCalled();
    });

    it('deve remover motivo de parada quando não há paradas vinculadas', async () => {
      prismaMock.stopReason.findUnique.mockResolvedValue({
        id: reasonId,
        name: 'Setup',
        isPlanned: true,
      });
      prismaMock.machineStop.count.mockResolvedValue(0);
      prismaMock.stopReason.delete.mockResolvedValue({ id: reasonId });

      const result = await service.removeReason(reasonId);

      expect(result).toEqual({
        message: 'Motivo de parada removido com sucesso',
      });
      expect(prismaMock.stopReason.delete).toHaveBeenCalledWith({
        where: { id: reasonId },
      });
    });
  });

  describe('MachineStop - create (Iniciar Parada)', () => {
    it('deve lançar NotFoundException se a máquina não existir', async () => {
      prismaMock.machine.findUnique.mockResolvedValue(null);
      prismaMock.stopReason.findUnique.mockResolvedValue({
        id: reasonId,
        isPlanned: true,
      });

      await expect(
        service.create({ machineId, reasonId }, userId),
      ).rejects.toThrow(NotFoundException);
    });

    it('deve lançar ConflictException se a máquina já tiver parada em aberto', async () => {
      prismaMock.machine.findUnique.mockResolvedValue({
        id: machineId,
        status: MachineStatus.STOPPED,
      });
      prismaMock.stopReason.findUnique.mockResolvedValue({
        id: reasonId,
        isPlanned: false,
      });
      txMock.machineStop.findFirst.mockResolvedValue({
        id: stopId,
        startedAt: new Date(),
      });

      await expect(
        service.create({ machineId, reasonId }, userId),
      ).rejects.toThrow(ConflictException);
      expect(txMock.machineStop.create).not.toHaveBeenCalled();
    });

    it('deve iniciar parada em aberto, herdar isPlanned do motivo e mudar máquina para STOPPED com histórico', async () => {
      prismaMock.machine.findUnique.mockResolvedValue({
        id: machineId,
        status: MachineStatus.RUNNING,
      });
      prismaMock.stopReason.findUnique.mockResolvedValue({
        id: reasonId,
        isPlanned: true,
      });
      txMock.machineStop.findFirst.mockResolvedValue(null);

      txMock.machineStop.create.mockResolvedValue({
        id: stopId,
        machineId,
        reasonId,
        isPlanned: true,
        startedById: userId,
        finishedAt: null,
        durationSec: null,
        machine: {
          id: machineId,
          code: 'MAQ-01',
          name: 'Prensa 01',
          status: MachineStatus.RUNNING,
        },
        reason: { id: reasonId, name: 'Setup', isPlanned: true },
      });

      const result = await service.create(
        { machineId, reasonId, note: 'Início de setup' },
        userId,
      );

      expect(result.isPlanned).toBe(true);
      expect(result.machine.status).toBe(MachineStatus.STOPPED);
      expect(txMock.machine.update).toHaveBeenCalledWith({
        where: { id: machineId },
        data: { status: MachineStatus.STOPPED },
      });
      expect(txMock.machineStatusHistory.create).toHaveBeenCalledWith({
        data: {
          id: expect.any(String),
          machineId,
          fromStatus: MachineStatus.RUNNING,
          toStatus: MachineStatus.STOPPED,
          changedById: userId,
        },
      });
    });
  });

  describe('MachineStop - finish (Finalizar Parada)', () => {
    it('deve lançar BadRequestException se a parada já estiver finalizada', async () => {
      prismaMock.machineStop.findUnique.mockResolvedValue({
        id: stopId,
        machineId,
        startedAt: new Date('2026-11-11T10:00:00.000Z'),
        finishedAt: new Date('2026-11-11T10:30:00.000Z'),
        durationSec: 1800,
      });

      await expect(service.finish(stopId, {}, userId)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('deve finalizar parada, calcular durationSec em segundos e restaurar máquina para RUNNING', async () => {
      const startedAt = new Date('2026-11-11T10:00:00.000Z');
      const finishedAtStr = '2026-11-11T10:15:30.000Z';

      prismaMock.machineStop.findUnique.mockResolvedValue({
        id: stopId,
        machineId,
        reasonId,
        startedAt,
        finishedAt: null,
        durationSec: null,
        machine: {
          id: machineId,
          code: 'MAQ-01',
          name: 'Prensa 01',
          status: MachineStatus.STOPPED,
        },
      });

      txMock.machineStop.update.mockResolvedValue({
        id: stopId,
        machineId,
        reasonId,
        startedAt,
        finishedAt: new Date(finishedAtStr),
        durationSec: 930,
        finishedById: userId,
        note: 'Parada concluída',
        machine: {
          id: machineId,
          code: 'MAQ-01',
          name: 'Prensa 01',
          status: MachineStatus.STOPPED,
        },
      });

      txMock.machine.findUnique.mockResolvedValue({
        id: machineId,
        status: MachineStatus.STOPPED,
      });

      const result = await service.finish(
        stopId,
        { finishedAt: finishedAtStr, note: 'Parada concluída' },
        userId,
      );

      expect(result.durationSec).toBe(930);
      expect(result.machine.status).toBe(MachineStatus.RUNNING);
      expect(txMock.machine.update).toHaveBeenCalledWith({
        where: { id: machineId },
        data: { status: MachineStatus.RUNNING },
      });
      expect(txMock.machineStatusHistory.create).toHaveBeenCalledWith({
        data: {
          id: expect.any(String),
          machineId,
          fromStatus: MachineStatus.STOPPED,
          toStatus: MachineStatus.RUNNING,
          changedById: userId,
        },
      });
    });
  });

  describe('MachineStop - update (Atualizar Parada)', () => {
    it('deve lançar BadRequestException se nenhum campo for informado', async () => {
      await expect(service.update(stopId, {})).rejects.toThrow(
        BadRequestException,
      );
      expect(prismaMock.machineStop.update).not.toHaveBeenCalled();
    });

    it('deve bloquear finalização de parada em aberto pelo endpoint de update', async () => {
      prismaMock.machineStop.findUnique.mockResolvedValue({
        id: stopId,
        machineId,
        startedAt: new Date('2026-11-11T10:00:00.000Z'),
        finishedAt: null,
        durationSec: null,
      });

      await expect(
        service.update(stopId, { finishedAt: '2026-11-11T10:30:00.000Z' }),
      ).rejects.toThrow(BadRequestException);
      expect(prismaMock.machineStop.update).not.toHaveBeenCalled();
    });
  });

  describe('MachineStop - getSummary (Indicadores e Pareto de Paradas)', () => {
    it('deve consolidar totais planejados, não planejados e ranking por motivo', async () => {
      prismaMock.machineStop.findMany.mockResolvedValue([
        {
          id: 's1',
          reasonId: 'r1',
          isPlanned: true,
          durationSec: 600,
          finishedAt: new Date(),
          reason: { id: 'r1', name: 'Setup', isPlanned: true },
        },
        {
          id: 's2',
          reasonId: 'r2',
          isPlanned: false,
          durationSec: 1200,
          finishedAt: new Date(),
          reason: { id: 'r2', name: 'Falha elétrica', isPlanned: false },
        },
        {
          id: 's3',
          reasonId: 'r2',
          isPlanned: false,
          durationSec: null,
          finishedAt: null,
          reason: { id: 'r2', name: 'Falha elétrica', isPlanned: false },
        },
      ]);

      const summary = await service.getSummary({});

      expect(summary).toEqual({
        totalStops: 3,
        activeStopsCount: 1,
        finishedStopsCount: 2,
        totalDurationSec: 1800,
        plannedDurationSec: 600,
        unplannedDurationSec: 1200,
        byReason: [
          {
            reasonId: 'r2',
            reasonName: 'Falha elétrica',
            isPlanned: false,
            count: 2,
            totalDurationSec: 1200,
          },
          {
            reasonId: 'r1',
            reasonName: 'Setup',
            isPlanned: true,
            count: 1,
            totalDurationSec: 600,
          },
        ],
      });
    });
  });
});
