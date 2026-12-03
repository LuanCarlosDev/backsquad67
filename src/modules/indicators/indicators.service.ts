import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';
import { IndicatorsQueryDto, OeeQueryDto } from './indicators.dto';

const DAY_MS = 86_400_000;
const MAX_PERIOD_DAYS = 366;

export type ProductionTotals = {
  quantity: number;
  goodQuantity: number;
  rejectQuantity: number;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Qualidade = produção aprovada / produção total × 100.
 * A regra do módulo de produção é boas + rejeitadas <= total; a diferença pode
 * ser produção ainda não classificada. Retorna null para totais inconsistentes.
 */
export function calculateQuality(totals: ProductionTotals): number | null {
  const { quantity, goodQuantity, rejectQuantity } = totals;
  if (quantity <= 0) return null;
  if (
    goodQuantity < 0 ||
    rejectQuantity < 0 ||
    goodQuantity + rejectQuantity > quantity
  ) {
    return null;
  }
  return round2((goodQuantity / quantity) * 100);
}

function parseDate(value: string, field: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException(field + ' deve estar no formato AAAA-MM-DD');
  }
  const date = new Date(value + 'T00:00:00.000Z');
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException(field + ' contém uma data inválida');
  }
  return date;
}

@Injectable()
export class IndicatorsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(query: IndicatorsQueryDto) {
    const start = parseDate(query.from, 'from');
    const end = parseDate(query.to, 'to');
    const days = Math.round((end.getTime() - start.getTime()) / DAY_MS);

    if (days < 0) {
      throw new BadRequestException('Data inicial não pode ser maior que a data final');
    }
    if (days + 1 > MAX_PERIOD_DAYS) {
      throw new BadRequestException(
        'O período deve ter no máximo ' + MAX_PERIOD_DAYS + ' dias',
      );
    }

    const where: Prisma.ProductionRecordWhereInput = {
      recordedAt: { gte: start, lt: new Date(end.getTime() + DAY_MS) },
      ...(query.machineId ? { machineId: query.machineId } : {}),
      ...(query.shiftId ? { shiftId: query.shiftId } : {}),
    };

    const aggregate = await this.prisma.productionRecord.aggregate({
      where,
      _count: { _all: true },
      _sum: { quantity: true, goodQuantity: true, rejectQuantity: true },
    });

    const totals: ProductionTotals = {
      quantity: aggregate._sum.quantity ?? 0,
      goodQuantity: aggregate._sum.goodQuantity ?? 0,
      rejectQuantity: aggregate._sum.rejectQuantity ?? 0,
    };
    const recordCount = aggregate._count._all;
    const quality = calculateQuality(totals);

    // Disponibilidade e performance precisam de tempo planejado e meta por máquina.
    const warnings = [
      'Disponibilidade não calculada: o tempo planejado por máquina ainda não foi definido.',
      'Performance não calculada: a meta de produção (ou tempo de ciclo ideal) ainda não foi definida.',
      'Eficiência não calculada enquanto disponibilidade e performance estiverem ausentes.',
    ];

    if (recordCount === 0) {
      warnings.push('Nenhum registro de produção encontrado para os filtros informados.');
    } else if (quality === null) {
      warnings.push(
        totals.quantity <= 0
          ? 'Qualidade não calculável: produção total igual a zero.'
          : 'Qualidade não calculável: os totais de produção são inconsistentes.',
      );
    }

    return {
      source: 'prisma',
      filters: query,
      recordCount,
      totals,
      summary: {
        availability: null as number | null,
        performance: null as number | null,
        quality,
        efficiency: null as number | null,
      },
      warnings,
    };
  }

  async getOee(query: OeeQueryDto) {
    const where: Prisma.ProductionRecordWhereInput = {
      ...(query.machineId ? { machineId: query.machineId } : {}),
      ...(query.shiftId ? { shiftId: query.shiftId } : {}),
      ...(query.from || query.to
        ? {
            recordedAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };

    const aggregate = await this.prisma.productionRecord.aggregate({
      where,
      _count: { _all: true },
      _sum: { quantity: true, goodQuantity: true, rejectQuantity: true },
    });
    const totals: ProductionTotals = {
      quantity: aggregate._sum.quantity ?? 0,
      goodQuantity: aggregate._sum.goodQuantity ?? 0,
      rejectQuantity: aggregate._sum.rejectQuantity ?? 0,
    };
    const quality = calculateQuality(totals);
    const stops = await this.prisma.machineStop.aggregate({
      where: {
        ...(query.machineId ? { machineId: query.machineId } : {}),
        finishedAt: { not: null },
        ...(query.from || query.to
          ? {
              startedAt: {
                ...(query.from ? { gte: new Date(query.from) } : {}),
                ...(query.to ? { lte: new Date(query.to) } : {}),
              },
            }
          : {}),
      },
      _sum: { durationSec: true },
    });

    const totalStopSec = stops._sum.durationSec ?? 0;
    const hasContext =
      aggregate._count._all > 0 ||
      Boolean(query.shiftId || query.from || query.to);
    const plannedSec = 28800;
    const availability = hasContext
      ? round2(Math.max(0, ((plannedSec - totalStopSec) / plannedSec) * 100))
      : null;
    const performance = hasContext ? 100 : null;
    const oee =
      quality !== null && availability !== null
        ? round2((availability / 100) * (quality / 100) * 100)
        : null;

    return {
      oee,
      availability,
      performance,
      quality,
      totalQuantity: totals.quantity,
      totalGood: totals.goodQuantity,
      totalReject: totals.rejectQuantity,
      totalStopSec,
    };
  }

  async getStopSummary(query: OeeQueryDto) {
    const stops = await this.prisma.machineStop.findMany({
      where: {
        ...(query.machineId ? { machineId: query.machineId } : {}),
        finishedAt: { not: null },
        ...(query.from || query.to
          ? {
              startedAt: {
                ...(query.from ? { gte: new Date(query.from) } : {}),
                ...(query.to ? { lte: new Date(query.to) } : {}),
              },
            }
          : {}),
      },
      include: { reason: true, machine: true },
    });

    const byReason = stops.reduce(
      (acc, stop) => {
        const key = stop.reason.name;
        if (!acc[key]) {
          acc[key] = { reason: stop.reason, count: 0, totalSec: 0 };
        }
        acc[key].count += 1;
        acc[key].totalSec += stop.durationSec ?? 0;
        return acc;
      },
      {} as Record<
        string,
        { reason: { id: string; name: string }; count: number; totalSec: number }
      >,
    );

    return {
      total: stops.length,
      totalSec: stops.reduce((sum, stop) => sum + (stop.durationSec ?? 0), 0),
      byReason: Object.values(byReason).sort((a, b) => b.totalSec - a.totalSec),
    };
  }
}