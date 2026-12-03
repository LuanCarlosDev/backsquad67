import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';
import { MachinesService } from './machines.service';
import { MachineStatusInput } from './machines.dto';

describe('MachinesService', () => {
  const machine = {
    id: 'machine-id',
    code: 'MAQ-001',
    name: 'Prensa',
    status: 'STOPPED',
  };
  const tx = {
    $queryRaw: jest.fn(),
    machine: {
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    machineStatusHistory: { create: jest.fn() },
  };
  const prisma = {
    machine: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  let service: MachinesService;

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((fn) => fn(tx));
    tx.$queryRaw.mockResolvedValue([{ id: machine.id }]);
    tx.machine.findUniqueOrThrow.mockResolvedValue(machine);
    service = new MachinesService(prisma as unknown as PrismaService);
  });

  it('defaults new machines to STOPPED and preserves all registration fields', async () => {
    const dto = {
      code: 'MAQ-001',
      name: 'Prensa',
      sector: 'A',
      model: 'P1',
      manufacturer: 'ACME',
      capacity: 100,
      description: 'Prensa',
      notes: 'Revisada',
    };
    prisma.machine.create.mockResolvedValue({ ...machine, ...dto });
    await service.create(dto);
    expect(prisma.machine.create).toHaveBeenCalledWith({
      data: { ...dto, id: expect.any(String), status: 'STOPPED' },
    });
  });

  it('reports a duplicate code as a conflict, including concurrent inserts', async () => {
    prisma.machine.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: '5.22.0',
      }),
    );
    await expect(
      service.create({ code: machine.code, name: machine.name }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns 404 when a machine does not exist', async () => {
    prisma.machine.findUnique.mockResolvedValue(null);
    await expect(service.findOne('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('records the previous status and authenticated author inside the edit transaction', async () => {
    tx.machine.update.mockResolvedValue({ ...machine, status: 'RUNNING' });
    await service.update(
      machine.id,
      { status: MachineStatusInput.RUNNING },
      'user-id',
    );
    expect(tx.machineStatusHistory.create).toHaveBeenCalledWith({
      data: {
        id: expect.any(String),
        machineId: machine.id,
        fromStatus: 'STOPPED',
        toStatus: 'RUNNING',
        changedById: 'user-id',
      },
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('does not add status history for a registration-only edit', async () => {
    tx.machine.update.mockResolvedValue({ ...machine, notes: null });
    await service.update(machine.id, { notes: null }, 'user-id');
    expect(tx.machineStatusHistory.create).not.toHaveBeenCalled();
  });

  it('updates the shift inside the status transaction without redundant history', async () => {
    tx.machine.update.mockResolvedValue({
      ...machine,
      currentShiftId: 'shift-id',
    });
    await service.updateStatus(
      machine.id,
      { status: MachineStatusInput.STOPPED, shiftId: 'shift-id' },
      'user-id',
    );
    expect(tx.machine.update).toHaveBeenCalledWith({
      where: { id: machine.id },
      data: { status: 'STOPPED', currentShiftId: 'shift-id' },
    });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.machineStatusHistory.create).not.toHaveBeenCalled();
  });

  it('rejects deleting a machine with operational records', async () => {
    tx.machine.findUniqueOrThrow.mockResolvedValue({
      _count: {
        statusHistory: 1,
        productionRecords: 0,
        stops: 0,
        occurrences: 0,
      },
    });
    await expect(service.remove(machine.id)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(tx.machine.delete).not.toHaveBeenCalled();
  });

  it('reports a missing machine when deleting', async () => {
    tx.$queryRaw.mockResolvedValue([]);
    await expect(service.remove(machine.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('does not edit or write history if the machine is missing', async () => {
    tx.$queryRaw.mockResolvedValue([]);
    await expect(
      service.update('missing', { name: 'Other' }, 'user-id'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.machine.update).not.toHaveBeenCalled();
    expect(tx.machineStatusHistory.create).not.toHaveBeenCalled();
  });

  it('propagates transaction failures instead of reporting a successful status change', async () => {
    tx.machine.update.mockResolvedValue({ ...machine, status: 'RUNNING' });
    tx.machineStatusHistory.create.mockRejectedValue(
      new Error('database unavailable'),
    );
    await expect(
      service.update(
        machine.id,
        { status: MachineStatusInput.RUNNING },
        'user-id',
      ),
    ).rejects.toThrow('database unavailable');
  });
});
