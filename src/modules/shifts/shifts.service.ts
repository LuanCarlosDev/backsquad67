
import { randomUUID } from 'crypto';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateShiftDto } from './dto/create-shift.dto';
import { UpdateShiftDto } from './dto/update-shift.dto';

export interface ShiftRecord {
  id: string;
  name: string;
  start_time: Date;
  end_time: Date;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class ShiftsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  private validateTimes(startTime: Date, endTime: Date) {
    if (
      Number.isNaN(startTime.getTime()) ||
      Number.isNaN(endTime.getTime())
    ) {
      throw new BadRequestException('Data ou horário inválido.');
    }

    if (endTime <= startTime) {
      throw new BadRequestException(
        'O horário de término deve ser posterior ao início.',
      );
    }
  }

  async create(dto: CreateShiftDto) {
    if (!dto.name.trim()) {
      throw new BadRequestException('O nome do turno é obrigatório.');
    }

    const startTime = new Date(dto.startTime);
    const endTime = new Date(dto.endTime);

    this.validateTimes(startTime, endTime);

    const id = randomUUID();
    const result = await this.prisma.$queryRaw<ShiftRecord[]>`
      INSERT INTO public.shifts (id, name, start_time, end_time)
      VALUES (${id}::uuid, ${dto.name.trim()}, ${startTime}, ${endTime})
      RETURNING *
    `;

    await this.auditService?.log('Shift', result[0].id, 'CREATE', undefined, result[0]);
    return result[0];
  }

  async findAll() {
    return this.prisma.$queryRaw<ShiftRecord[]>`
      SELECT id, name, start_time, end_time, created_at, updated_at
      FROM public.shifts
      ORDER BY start_time ASC
    `;
  }

  async findOne(id: string) {
    const result = await this.prisma.$queryRaw<ShiftRecord[]>`
      SELECT id, name, start_time, end_time, created_at, updated_at
      FROM public.shifts
      WHERE id = ${id}::uuid
    `;

    if (!result.length) {
      throw new NotFoundException('Turno não encontrado.');
    }

    return result[0];
  }

  async update(id: string, dto: UpdateShiftDto) {
    const current = await this.findOne(id);

    if (
      dto.name === undefined &&
      dto.startTime === undefined &&
      dto.endTime === undefined
    ) {
      throw new BadRequestException(
        'Informe pelo menos um campo para atualizar.',
      );
    }

    const name = dto.name?.trim() ?? current.name;

    if (!name) {
      throw new BadRequestException('O nome do turno é obrigatório.');
    }

    const startTime = dto.startTime
      ? new Date(dto.startTime)
      : current.start_time;

    const endTime = dto.endTime
      ? new Date(dto.endTime)
      : current.end_time;

    this.validateTimes(startTime, endTime);

    const result = await this.prisma.$queryRaw<ShiftRecord[]>`
      UPDATE public.shifts
      SET
        name = ${name},
        start_time = ${startTime},
        end_time = ${endTime},
        updated_at = NOW()
      WHERE id = ${id}::uuid
      RETURNING *
    `;

    await this.auditService?.log('Shift', id, 'UPDATE', undefined, result[0]);
    return result[0];
  }

  async remove(id: string) {
    const current = await this.findOne(id);

    const [records, machines] = await Promise.all([
      this.prisma.productionRecord?.count({ where: { shiftId: id } }) ?? 0,
      this.prisma.machine?.count({ where: { currentShiftId: id } }) ?? 0,
    ]);
    if (records > 0 || machines > 0) {
      throw new ConflictException(
        'Turno não pode ser removido: existem máquinas ou apontamentos vinculados',
      );
    }

    await this.prisma.$executeRaw`
      DELETE FROM public.shifts
      WHERE id = ${id}::uuid
    `;
    await this.auditService?.log('Shift', id, 'DELETE');

    return {
      message: 'Turno excluído com sucesso.',
      deleted: current,
    };
  }
}
