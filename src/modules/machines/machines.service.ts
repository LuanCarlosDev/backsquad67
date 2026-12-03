import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  CreateMachineDto,
  MachineStatusInput,
  UpdateMachineDto,
  UpdateMachineStatusDto,
} from './machines.dto';

@Injectable()
export class MachinesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  findAll() {
    return this.prisma.machine.findMany({
      include: { currentShift: true },
      orderBy: { code: 'asc' },
    });
  }

  async findOne(id: string) {
    const machine = await this.prisma.machine.findUnique({
      where: { id },
      include: {
        currentShift: true,
        statusHistory: { orderBy: { changedAt: 'desc' }, take: 10 },
      },
    });
    if (!machine) {
      throw new NotFoundException('Máquina não encontrada');
    }
    return machine;
  }

  async create(dto: CreateMachineDto) {
    try {
      const created = await this.prisma.machine.create({
        data: {
          ...dto,
          id: randomUUID(),
          status: dto.status ?? MachineStatusInput.STOPPED,
        },
      });
      await this.auditService?.log('Machine', created.id, 'CREATE', undefined, created);
      return created;
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async update(id: string, dto: UpdateMachineDto, userId: string) {
    return this.updateMachine(id, dto, userId);
  }

  async updateStatus(id: string, dto: UpdateMachineStatusDto, userId: string) {
    return this.updateMachine(
      id,
      { status: dto.status, currentShiftId: dto.shiftId },
      userId,
    );
  }

  async remove(id: string) {
    try {
      const deleted = await this.prisma.$transaction(async (transaction) => {
        const locked = await transaction.$queryRaw<{ id: string }[]>`
          SELECT id FROM machines WHERE id = ${id}::uuid FOR UPDATE
        `;
        if (!locked.length)
          throw new NotFoundException('Máquina não encontrada');
        const machine = await transaction.machine.findUniqueOrThrow({
          where: { id },
          select: {
            _count: {
              select: {
                statusHistory: true,
                productionRecords: true,
                stops: true,
                occurrences: true,
              },
            },
          },
        });
        if (Object.values(machine._count).some((count) => count > 0)) {
          throw new ConflictException(
            'Máquina possui histórico ou registros operacionais vinculados',
          );
        }
        return transaction.machine.delete({ where: { id } });
      });
      await this.auditService?.log('Machine', id, 'DELETE');
      return deleted;
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  private async updateMachine(
    id: string,
    data: Prisma.MachineUncheckedUpdateInput,
    userId: string,
  ) {
    try {
      const updated = await this.prisma.$transaction(async (transaction) => {
        const lockedMachines = await transaction.$queryRaw<{ id: string }[]>`
          SELECT id FROM machines WHERE id = ${id}::uuid FOR UPDATE
        `;
        if (!lockedMachines.length) {
          throw new NotFoundException('Máquina não encontrada');
        }

        const currentMachine = await transaction.machine.findUniqueOrThrow({
          where: { id },
        });
        const updatedMachine = await transaction.machine.update({
          where: { id },
          data,
        });

        if (updatedMachine.status !== currentMachine.status) {
          await transaction.machineStatusHistory.create({
            data: {
              id: randomUUID(),
              machineId: id,
              fromStatus: currentMachine.status,
              toStatus: updatedMachine.status,
              changedById: userId,
            },
          });
        }
        return updatedMachine;
      });
      await this.auditService?.log('Machine', id, 'UPDATE', userId, updated);
      return updated;
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  private handleDatabaseError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        throw new ConflictException('Código de máquina já cadastrado');
      }
      if (error.code === 'P2025') {
        throw new NotFoundException('Máquina não encontrada');
      }
      if (error.code === 'P2003') {
        throw new ConflictException(
          'Operação incompatível com os registros vinculados à máquina',
        );
      }
    }
    throw error;
  }
}
