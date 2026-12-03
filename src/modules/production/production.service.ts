import { Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateProductionRecordDto, UpdateProductionRecordDto } from './production.dto';

@Injectable()
export class ProductionService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  async create(dto: CreateProductionRecordDto, userId: string) {
    const machine = await this.prisma.machine.findUnique({ where: { id: dto.machineId } });
    if (!machine) throw new NotFoundException('Máquina não encontrada');

    const shift = await this.prisma.shift.findUnique({ where: { id: dto.shiftId } });
    if (!shift) throw new NotFoundException('Turno não encontrado');

    const product = await this.prisma.product.findUnique({ where: { id: dto.productId } });
    if (!product) throw new NotFoundException('Produto não encontrado');

    const rejectQuantity = dto.rejectQuantity ?? 0;
    const goodQuantity = dto.goodQuantity ?? (dto.quantity - rejectQuantity);

    if (goodQuantity < 0 || goodQuantity + rejectQuantity > dto.quantity) {
      throw new BadRequestException('Quantidade de boas + rejeitadas não pode exceder total');
    }

    const record = await this.prisma.productionRecord.create({
      data: {
        ...dto,
        goodQuantity,
        rejectQuantity,
        recordedById: userId,
      },
      include: {
        machine: true,
        shift: true,
        product: true,
      },
    });
    await this.auditService?.log('ProductionRecord', record.id, 'CREATE', userId, record);

    return record;
  }

  async findAll(filters?: { machineId?: string; shiftId?: string; productId?: string }) {
    return this.prisma.productionRecord.findMany({
      where: filters,
      include: {
        machine: true,
        shift: true,
        product: true,
      },
      orderBy: { recordedAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const record = await this.prisma.productionRecord.findUnique({
      where: { id },
      include: {
        machine: true,
        shift: true,
        product: true,
      },
    });

    if (!record) {
      throw new NotFoundException('Registro de produção não encontrado');
    }

    return record;
  }

  async update(id: string, dto: UpdateProductionRecordDto) {
    const current = await this.findOne(id);

    const quantity = dto.quantity ?? current.quantity;
    const goodQuantity = dto.goodQuantity ?? current.goodQuantity;
    const rejectQuantity = dto.rejectQuantity ?? current.rejectQuantity;
    if (goodQuantity + rejectQuantity > quantity) {
      throw new BadRequestException('Quantidade de boas + rejeitadas não pode exceder total');
    }

    const updated = await this.prisma.productionRecord.update({
      where: { id },
      data: dto,
      include: { machine: true, shift: true, product: true },
    });
    await this.auditService?.log('ProductionRecord', id, 'UPDATE', undefined, updated);
    return updated;
  }

  async remove(id: string) {
    await this.findOne(id);
    const deleted = await this.prisma.productionRecord.delete({ where: { id } });
    await this.auditService?.log('ProductionRecord', id, 'DELETE');
    return deleted;
  }

  async getShiftSummary(shiftId: string) {
    const shift = await this.prisma.shift.findUnique({ where: { id: shiftId } });
    if (!shift) throw new NotFoundException('Turno não encontrado');

    const records = await this.prisma.productionRecord.findMany({
      where: { shiftId },
      include: { machine: true, product: true },
    });

    const totalQuantity = records.reduce((sum, r) => sum + r.quantity, 0);
    const totalGood = records.reduce((sum, r) => sum + r.goodQuantity, 0);
    const totalReject = records.reduce((sum, r) => sum + r.rejectQuantity, 0);

    const byMachine = records.reduce((acc, r) => {
      if (!acc[r.machineId]) acc[r.machineId] = { machine: r.machine, quantity: 0, good: 0, reject: 0 };
      acc[r.machineId].quantity += r.quantity;
      acc[r.machineId].good += r.goodQuantity;
      acc[r.machineId].reject += r.rejectQuantity;
      return acc;
    }, {} as Record<string, { machine: any; quantity: number; good: number; reject: number }>);

    return {
      shiftId,
      totalQuantity,
      totalGood,
      totalReject,
      qualityRate: totalQuantity > 0 ? totalGood / totalQuantity : 0,
      byMachine: Object.values(byMachine),
    };
  }
}
