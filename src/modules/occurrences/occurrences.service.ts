import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { OccurrenceStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  CreateOccurrenceDto,
  QueryOccurrencesDto,
  UpdateOccurrenceDto,
} from './occurrences.dto';

const OCCURRENCE_INCLUDE = {
  machine: { select: { id: true, code: true, name: true } },
  reportedBy: { select: { id: true, fullName: true, email: true } },
  resolvedBy: { select: { id: true, fullName: true, email: true } },
} satisfies Prisma.OccurrenceInclude;

/**
 * Tolerância para diferença de relógio entre cliente e servidor ao validar
 * `occurredAt` (evita rejeitar um "agora" enviado por um cliente ligeiramente adiantado).
 */
export const FUTURE_DATE_TOLERANCE_MS = 60_000;

/**
 * Fluxo sequencial: OPEN → IN_PROGRESS → RESOLVED → CLOSED.
 * Única volta permitida: reabrir uma ocorrência RESOLVED (RESOLVED → IN_PROGRESS).
 * CLOSED é estado final.
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<OccurrenceStatus, OccurrenceStatus[]> = {
  OPEN: ['IN_PROGRESS'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: ['IN_PROGRESS', 'CLOSED'],
  CLOSED: [],
};

@Injectable()
export class OccurrencesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateOccurrenceDto, userId: string) {
    this.assertNotInFuture(dto.occurredAt);
    await this.assertMachineExists(dto.machineId);

    // Cliente auditado: grava em AuditLog quem criou/alterou o registro.
    return this.auditService.getAuditedClient(userId).occurrence.create({
      data: {
        id: randomUUID(),
        machineId: dto.machineId,
        type: dto.type,
        severity: dto.severity,
        title: dto.title,
        description: dto.description,
        occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : undefined,
        reportedById: userId,
      },
      include: OCCURRENCE_INCLUDE,
    });
  }

  async findAll(query: QueryOccurrencesDto) {
    const { machineId, type, severity, status, from, to } = query;
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    if (from && to && new Date(from) > new Date(to)) {
      throw new BadRequestException('Data inicial não pode ser maior que a data final');
    }

    const where: Prisma.OccurrenceWhereInput = {};
    if (machineId) where.machineId = machineId;
    if (type) where.type = type;
    if (severity) where.severity = severity;
    if (status) where.status = status;
    if (from || to) {
      where.occurredAt = {};
      if (from) where.occurredAt.gte = new Date(from);
      if (to) where.occurredAt.lte = new Date(to);
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.occurrence.findMany({
        where,
        include: OCCURRENCE_INCLUDE,
        orderBy: { occurredAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.occurrence.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string) {
    const occurrence = await this.prisma.occurrence.findUnique({
      where: { id },
      include: OCCURRENCE_INCLUDE,
    });
    if (!occurrence) {
      throw new NotFoundException('Ocorrência não encontrada');
    }
    return occurrence;
  }

  async update(id: string, dto: UpdateOccurrenceDto, userId: string) {
    if (!Object.values(dto).some((v) => v !== undefined)) {
      throw new BadRequestException('Informe ao menos um campo para atualizar');
    }
    const occurrence = await this.findOne(id);
    if (occurrence.status === OccurrenceStatus.CLOSED) {
      throw new BadRequestException('Ocorrência encerrada não pode ser editada');
    }

    this.assertNotInFuture(dto.occurredAt);
    if (dto.machineId && dto.machineId !== occurrence.machineId) {
      await this.assertMachineExists(dto.machineId);
    }

    return this.auditService.getAuditedClient(userId).occurrence.update({
      where: { id },
      data: {
        machineId: dto.machineId,
        type: dto.type,
        severity: dto.severity,
        title: dto.title,
        description: dto.description,
        occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : undefined,
      },
      include: OCCURRENCE_INCLUDE,
    });
  }

  async updateStatus(id: string, status: OccurrenceStatus, userId: string) {
    const occurrence = await this.findOne(id);

    if (occurrence.status === status) {
      throw new BadRequestException(`A ocorrência já está com o status ${status}`);
    }
    if (!ALLOWED_STATUS_TRANSITIONS[occurrence.status].includes(status)) {
      throw new BadRequestException(
        `Transição de status inválida: ${occurrence.status} → ${status}`,
      );
    }

    const data: Prisma.OccurrenceUncheckedUpdateInput = { status };

    if (status === OccurrenceStatus.RESOLVED) {
      data.resolvedAt = new Date();
      data.resolvedById = userId;
    } else if (status === OccurrenceStatus.IN_PROGRESS) {
      // Reabertura (RESOLVED → IN_PROGRESS): limpa os dados de resolução.
      data.resolvedAt = null;
      data.resolvedById = null;
    }

    // CLOSED mantém resolvedAt/resolvedById (sempre vem de RESOLVED).

    return this.auditService.getAuditedClient(userId).occurrence.update({
      where: { id },
      data,
      include: OCCURRENCE_INCLUDE,
    });
  }

  private async assertMachineExists(machineId: string) {
    const machine = await this.prisma.machine.findUnique({
      where: { id: machineId },
      select: { id: true },
    });
    if (!machine) {
      throw new NotFoundException('Máquina não encontrada');
    }
  }

  private assertNotInFuture(occurredAt?: string) {
    if (occurredAt && new Date(occurredAt).getTime() > Date.now() + FUTURE_DATE_TOLERANCE_MS) {
      throw new BadRequestException('A data da ocorrência não pode estar no futuro');
    }
  }
}
