import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { MachineStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  CreateMachineStopDto,
  CreateStopReasonDto,
  FinishMachineStopDto,
  QueryMachineStopsDto,
  QueryStopReasonsDto,
  UpdateMachineStopDto,
  UpdateStopReasonDto,
} from './stops.dto';

const MACHINE_STOP_INCLUDE = {
  machine: { select: { id: true, code: true, name: true, status: true } },
  reason: { select: { id: true, name: true, isPlanned: true } },
  startedBy: { select: { id: true, fullName: true, email: true } },
  finishedBy: { select: { id: true, fullName: true, email: true } },
} satisfies Prisma.MachineStopInclude;

@Injectable()
export class StopsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  async createReason(dto: CreateStopReasonDto) {
    const normalizedName = dto.name.trim();

    const existing = await this.prisma.stopReason.findFirst({
      where: {
        name: { equals: normalizedName, mode: 'insensitive' },
      },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException(
        'Já existe um motivo de parada cadastrado com este nome',
      );
    }

    const created = await this.prisma.stopReason.create({
      data: {
        id: randomUUID(),
        name: normalizedName,
        isPlanned: dto.isPlanned ?? false,
      },
    });
    await this.auditService?.log('StopReason', created.id, 'CREATE', undefined, created);
    return created;
  }

  async findAllReasons(query?: QueryStopReasonsDto) {
    const where: Prisma.StopReasonWhereInput = {};
    if (query?.isPlanned !== undefined) {
      where.isPlanned = query.isPlanned;
    }

    return this.prisma.stopReason.findMany({
      where,
      orderBy: { name: 'asc' },
    });
  }

  async findOneReason(id: string) {
    const reason = await this.prisma.stopReason.findUnique({
      where: { id },
    });
    if (!reason) {
      throw new NotFoundException('Motivo de parada não encontrado');
    }
    return reason;
  }

  async updateReason(id: string, dto: UpdateStopReasonDto) {
    await this.findOneReason(id);

    if (dto.name === undefined && dto.isPlanned === undefined) {
      throw new BadRequestException('Informe ao menos um campo para atualizar');
    }

    const normalizedName = dto.name?.trim();

    if (normalizedName !== undefined) {
      const duplicate = await this.prisma.stopReason.findFirst({
        where: {
          name: { equals: normalizedName, mode: 'insensitive' },
          id: { not: id },
        },
        select: { id: true },
      });

      if (duplicate) {
        throw new ConflictException(
          'Já existe um motivo de parada cadastrado com este nome',
        );
      }
    }

    const updated = await this.prisma.stopReason.update({
      where: { id },
      data: {
        ...(normalizedName !== undefined ? { name: normalizedName } : {}),
        ...(dto.isPlanned !== undefined ? { isPlanned: dto.isPlanned } : {}),
      },
    });
    await this.auditService?.log('StopReason', id, 'UPDATE', undefined, updated);
    return updated;
  }

  async removeReason(id: string) {
    await this.findOneReason(id);

    const linkedStopsCount = await this.prisma.machineStop.count({
      where: { reasonId: id },
    });

    if (linkedStopsCount > 0) {
      throw new ConflictException(
        'Não é possível excluir um motivo de parada que já possui paradas vinculadas',
      );
    }

    await this.prisma.stopReason.delete({ where: { id } });
    await this.auditService?.log('StopReason', id, 'DELETE');
    return { message: 'Motivo de parada removido com sucesso' };
  }

  private calculateDurationSec(startedAt: Date, finishedAt: Date): number {
    const diffMs = finishedAt.getTime() - startedAt.getTime();
    if (diffMs < 0) {
      throw new BadRequestException(
        'A data/hora de término não pode ser anterior à data/hora de início',
      );
    }
    return Math.floor(diffMs / 1000);
  }

  async create(dto: CreateMachineStopDto, userId: string) {
    const [machine, reason] = await Promise.all([
      this.prisma.machine.findUnique({
        where: { id: dto.machineId },
        select: { id: true, status: true },
      }),
      this.prisma.stopReason.findUnique({
        where: { id: dto.reasonId },
        select: { id: true, isPlanned: true },
      }),
    ]);

    if (!machine) {
      throw new NotFoundException('Máquina não encontrada');
    }
    if (!reason) {
      throw new NotFoundException('Motivo de parada não encontrado');
    }

    const startedAt = dto.startedAt ? new Date(dto.startedAt) : new Date();
    const finishedAt = dto.finishedAt ? new Date(dto.finishedAt) : null;
    const durationSec = finishedAt
      ? this.calculateDurationSec(startedAt, finishedAt)
      : null;

    const isPlanned = dto.isPlanned ?? reason.isPlanned;

    return this.prisma.$transaction(async (tx) => {
      if (!finishedAt) {
        const activeStop = await tx.machineStop.findFirst({
          where: {
            machineId: dto.machineId,
            finishedAt: null,
          },
          select: { id: true, startedAt: true },
        });

        if (activeStop) {
          throw new ConflictException(
            'A máquina já possui uma parada em aberto. Finalize a parada atual antes de iniciar outra.',
          );
        }
      }

      const stop = await tx.machineStop.create({
        data: {
          id: randomUUID(),
          machineId: dto.machineId,
          reasonId: dto.reasonId,
          startedById: userId,
          finishedById: finishedAt ? userId : null,
          startedAt,
          finishedAt,
          durationSec,
          isPlanned,
          note: dto.note,
        },
        include: MACHINE_STOP_INCLUDE,
      });

      if (!finishedAt && machine.status !== MachineStatus.STOPPED) {
        await tx.machine.update({
          where: { id: dto.machineId },
          data: { status: MachineStatus.STOPPED },
        });

        await tx.machineStatusHistory.create({
          data: {
            id: randomUUID(),
            machineId: dto.machineId,
            fromStatus: machine.status,
            toStatus: MachineStatus.STOPPED,
            changedById: userId,
          },
        });

        stop.machine.status = MachineStatus.STOPPED;
      }

      await this.auditService?.log('MachineStop', stop.id, 'CREATE', userId, stop);
      return stop;
    });
  }

  async finish(id: string, dto: FinishMachineStopDto, userId: string) {
    const stop = await this.findOne(id);

    if (stop.finishedAt !== null) {
      throw new BadRequestException('Esta parada já foi finalizada');
    }

    const startedAt = stop.startedAt ?? new Date();
    const finishedAt = dto.finishedAt ? new Date(dto.finishedAt) : new Date();
    const durationSec = this.calculateDurationSec(startedAt, finishedAt);
    const targetMachineStatus =
      dto.machineStatusAfterFinish ?? MachineStatus.RUNNING;

    return this.prisma.$transaction(async (tx) => {
      const updatedStop = await tx.machineStop.update({
        where: { id },
        data: {
          finishedAt,
          durationSec,
          finishedById: userId,
          ...(dto.note !== undefined ? { note: dto.note } : {}),
        },
        include: MACHINE_STOP_INCLUDE,
      });

      const currentMachine = await tx.machine.findUnique({
        where: { id: stop.machineId },
        select: { id: true, status: true },
      });

      if (currentMachine && currentMachine.status !== targetMachineStatus) {
        await tx.machine.update({
          where: { id: stop.machineId },
          data: { status: targetMachineStatus },
        });

        await tx.machineStatusHistory.create({
          data: {
            id: randomUUID(),
            machineId: stop.machineId,
            fromStatus: currentMachine.status,
            toStatus: targetMachineStatus,
            changedById: userId,
          },
        });

        updatedStop.machine.status = targetMachineStatus;
      }

      await this.auditService?.log('MachineStop', id, 'UPDATE', userId, updatedStop);
      return updatedStop;
    });
  }

  async findAll(query: QueryMachineStopsDto) {
    const { machineId, reasonId, isPlanned, active, from, to } = query;
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    if (from && to && new Date(from) > new Date(to)) {
      throw new BadRequestException(
        'Data inicial não pode ser maior que a data final',
      );
    }

    const where = this.buildWhereFilter({
      machineId,
      reasonId,
      isPlanned,
      active,
      from,
      to,
    });

    const [data, total] = await this.prisma.$transaction([
      this.prisma.machineStop.findMany({
        where,
        include: MACHINE_STOP_INCLUDE,
        orderBy: { startedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.machineStop.count({ where }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const stop = await this.prisma.machineStop.findUnique({
      where: { id },
      include: MACHINE_STOP_INCLUDE,
    });

    if (!stop) {
      throw new NotFoundException('Parada de máquina não encontrada');
    }

    return stop;
  }

  async update(id: string, dto: UpdateMachineStopDto) {
    const hasFieldsToUpdate =
      dto.reasonId !== undefined ||
      dto.isPlanned !== undefined ||
      dto.note !== undefined ||
      dto.startedAt !== undefined ||
      dto.finishedAt !== undefined;

    if (!hasFieldsToUpdate) {
      throw new BadRequestException('Informe ao menos um campo para atualizar');
    }

    const current = await this.findOne(id);

    if (current.finishedAt === null && dto.finishedAt !== undefined) {
      throw new BadRequestException(
        'Para finalizar uma parada em aberto, utilize o endpoint PATCH /stops/:id/finish',
      );
    }

    if (dto.reasonId) {
      await this.findOneReason(dto.reasonId);
    }

    const startedAt = dto.startedAt
      ? new Date(dto.startedAt)
      : (current.startedAt ?? new Date());
    const finishedAt =
      dto.finishedAt !== undefined
        ? new Date(dto.finishedAt)
        : current.finishedAt;

    const durationSec = finishedAt
      ? this.calculateDurationSec(startedAt, finishedAt)
      : null;

    const updated = await this.prisma.machineStop.update({
      where: { id },
      data: {
        ...(dto.reasonId !== undefined ? { reasonId: dto.reasonId } : {}),
        ...(dto.isPlanned !== undefined ? { isPlanned: dto.isPlanned } : {}),
        ...(dto.note !== undefined ? { note: dto.note } : {}),
        ...(dto.startedAt !== undefined ? { startedAt } : {}),
        ...(dto.finishedAt !== undefined ? { finishedAt, durationSec } : {}),
        ...(dto.startedAt !== undefined &&
        dto.finishedAt === undefined &&
        finishedAt
          ? { durationSec }
          : {}),
      },
      include: MACHINE_STOP_INCLUDE,
    });
    await this.auditService?.log('MachineStop', id, 'UPDATE', undefined, updated);
    return updated;
  }

  async remove(id: string) {
    await this.findOne(id);
    const deleted = await this.prisma.machineStop.delete({ where: { id } });
    await this.auditService?.log('MachineStop', id, 'DELETE');
    return deleted;
  }

  async getSummary(query: QueryMachineStopsDto) {
    const { machineId, reasonId, isPlanned, active, from, to } = query;

    if (from && to && new Date(from) > new Date(to)) {
      throw new BadRequestException(
        'Data inicial não pode ser maior que a data final',
      );
    }

    const where = this.buildWhereFilter({
      machineId,
      reasonId,
      isPlanned,
      active,
      from,
      to,
    });

    const stops = await this.prisma.machineStop.findMany({
      where,
      include: {
        reason: { select: { id: true, name: true, isPlanned: true } },
      },
    });

    let activeStopsCount = 0;
    let finishedStopsCount = 0;
    let totalDurationSec = 0;
    let plannedDurationSec = 0;
    let unplannedDurationSec = 0;

    const byReasonMap: Record<
      string,
      {
        reasonId: string;
        reasonName: string;
        isPlanned: boolean;
        count: number;
        totalDurationSec: number;
      }
    > = {};

    for (const stop of stops) {
      const duration = stop.durationSec ?? 0;

      if (stop.finishedAt === null) {
        activeStopsCount += 1;
      } else {
        finishedStopsCount += 1;
        totalDurationSec += duration;
        if (stop.isPlanned) {
          plannedDurationSec += duration;
        } else {
          unplannedDurationSec += duration;
        }
      }

      if (!byReasonMap[stop.reasonId]) {
        byReasonMap[stop.reasonId] = {
          reasonId: stop.reasonId,
          reasonName: stop.reason.name,
          isPlanned: stop.reason.isPlanned,
          count: 0,
          totalDurationSec: 0,
        };
      }
      byReasonMap[stop.reasonId].count += 1;
      byReasonMap[stop.reasonId].totalDurationSec += duration;
    }

    const byReason = Object.values(byReasonMap).sort(
      (a, b) => b.totalDurationSec - a.totalDurationSec,
    );

    return {
      totalStops: stops.length,
      activeStopsCount,
      finishedStopsCount,
      totalDurationSec,
      plannedDurationSec,
      unplannedDurationSec,
      byReason,
    };
  }

  private buildWhereFilter(filters: {
    machineId?: string;
    reasonId?: string;
    isPlanned?: boolean;
    active?: boolean;
    from?: string;
    to?: string;
  }): Prisma.MachineStopWhereInput {
    const where: Prisma.MachineStopWhereInput = {};

    if (filters.machineId) where.machineId = filters.machineId;
    if (filters.reasonId) where.reasonId = filters.reasonId;
    if (filters.isPlanned !== undefined) where.isPlanned = filters.isPlanned;
    if (filters.active === true) {
      where.finishedAt = null;
    } else if (filters.active === false) {
      where.finishedAt = { not: null };
    }

    if (filters.from || filters.to) {
      where.startedAt = {};
      if (filters.from) where.startedAt.gte = new Date(filters.from);
      if (filters.to) where.startedAt.lte = new Date(filters.to);
    }

    return where;
  }
}
