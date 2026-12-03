import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
  Request,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { ProductionService } from './production.service';
import { CreateProductionRecordDto, UpdateProductionRecordDto } from './production.dto';
import { JwtAuthGuard, RolesGuard } from '../../common/auth.guards';
import { Roles } from '../../common/decorators';

interface AuthRequest extends Request {
  user: { sub: string };
}

@ApiTags('Production')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('production')
export class ProductionController {
  constructor(private readonly productionService: ProductionService) {}

  @Post()
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Registrar apontamento de produção' })
  create(@Body() dto: CreateProductionRecordDto, @Request() req: AuthRequest) {
    return this.productionService.create(dto, req.user.sub);
  }

  @Get()
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR', 'VIEWER')
  @ApiOperation({ summary: 'Listar registros de produção' })
  @ApiQuery({ name: 'machineId', required: false })
  @ApiQuery({ name: 'shiftId', required: false })
  @ApiQuery({ name: 'productId', required: false })
  findAll(
    @Query('machineId') machineId?: string,
    @Query('shiftId') shiftId?: string,
    @Query('productId') productId?: string,
  ) {
    return this.productionService.findAll({ machineId, shiftId, productId });
  }

  @Get('shift/:shiftId/summary')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR', 'VIEWER')
  @ApiOperation({ summary: 'Resumo de produção por turno' })
  @ApiParam({ name: 'shiftId', description: 'UUID do turno' })
  getShiftSummary(@Param('shiftId', ParseUUIDPipe) shiftId: string) {
    return this.productionService.getShiftSummary(shiftId);
  }

  @Get(':id')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR', 'VIEWER')
  @ApiOperation({ summary: 'Obter registro por ID' })
  @ApiParam({ name: 'id', description: 'UUID do registro' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.productionService.findOne(id);
  }

  @Patch(':id')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR')
  @ApiOperation({ summary: 'Atualizar registro de produção' })
  @ApiParam({ name: 'id', description: 'UUID do registro' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductionRecordDto) {
    return this.productionService.update(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remover registro de produção' })
  @ApiParam({ name: 'id', description: 'UUID do registro' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.productionService.remove(id);
  }
}
