import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard, RolesGuard } from '../../common/auth.guards';
import { Roles } from '../../common/decorators';
import { IndicatorsQueryDto, OeeQueryDto } from './indicators.dto';
import { IndicatorsService } from './indicators.service';

// Gestor, Supervisor e Administrador acompanham os indicadores operacionais.
const INDICATORS_ROLES = ['ADMIN', 'MANAGER', 'SUPERVISOR', 'indicators:read'];
const OEE_ROLES = ['ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR', 'VIEWER'];

@ApiTags('Indicators')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('indicators')
export class IndicatorsController {
  constructor(private readonly indicatorsService: IndicatorsService) {}

  @Get('summary')
  @Roles(...INDICATORS_ROLES)
  @ApiOperation({
    summary: 'Resumo dos indicadores operacionais (disponibilidade, performance, qualidade e eficiência)',
  })
  summary(@Query() query: IndicatorsQueryDto) {
    return this.indicatorsService.getSummary(query);
  }

  @Get('efficiency')
  @Roles(...INDICATORS_ROLES)
  @ApiOperation({ summary: 'Eficiência (OEE) e os fatores usados no cálculo' })
  async efficiency(@Query() query: IndicatorsQueryDto) {
    const { source, filters, summary, warnings } =
      await this.indicatorsService.getSummary(query);
    return {
      source,
      filters,
      efficiency: summary.efficiency,
      availability: summary.availability,
      performance: summary.performance,
      quality: summary.quality,
      warnings,
    };
  }

  @Get('oee')
  @Roles(...OEE_ROLES)
  @ApiOperation({ summary: 'Calcular OEE (Disponibilidade x Performance x Qualidade)' })
  getOee(@Query() query: OeeQueryDto) {
    return this.indicatorsService.getOee(query);
  }

  @Get('stops/summary')
  @Roles(...OEE_ROLES)
  @ApiOperation({ summary: 'Resumo de paradas por motivo' })
  getStopSummary(@Query() query: OeeQueryDto) {
    return this.indicatorsService.getStopSummary(query);
  }
}