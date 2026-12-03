import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  Roles,
} from '../../common/decorators';
import {
  CreateMachineStopDto,
  CreateStopReasonDto,
  FinishMachineStopDto,
  QueryMachineStopsDto,
  QueryStopReasonsDto,
  UpdateMachineStopDto,
  UpdateStopReasonDto,
} from './stops.dto';
import { StopsService } from './stops.service';

@ApiTags('Stops')
@ApiBearerAuth()
@Controller('stops')
export class StopsController {
  constructor(private readonly stopsService: StopsService) {}

  @Post('reasons')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'stops:create')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cadastrar novo motivo de parada' })
  createReason(@Body() dto: CreateStopReasonDto) {
    return this.stopsService.createReason(dto);
  }

  @Get('reasons')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR')
  @ApiOperation({ summary: 'Listar motivos de parada' })
  findAllReasons(@Query() query: QueryStopReasonsDto) {
    return this.stopsService.findAllReasons(query);
  }

  @Get('reasons/:id')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR')
  @ApiOperation({ summary: 'Obter motivo de parada por ID' })
  findOneReason(@Param('id', ParseUUIDPipe) id: string) {
    return this.stopsService.findOneReason(id);
  }

  @Patch('reasons/:id')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'stops:update')
  @ApiOperation({ summary: 'Atualizar motivo de parada' })
  updateReason(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStopReasonDto,
  ) {
    return this.stopsService.updateReason(id, dto);
  }

  @Delete('reasons/:id')
  @Roles('ADMIN', 'MANAGER', 'stops:delete')
  @ApiOperation({ summary: 'Remover motivo de parada (sem paradas vinculadas)' })
  removeReason(@Param('id', ParseUUIDPipe) id: string) {
    return this.stopsService.removeReason(id);
  }

  @Post()
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR', 'stops:create')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Iniciar parada de máquina (ou registrar parada concluída)',
  })
  create(
    @Body() dto: CreateMachineStopDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.stopsService.create(dto, user.sub);
  }

  @Get()
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR')
  @ApiOperation({ summary: 'Listar paradas de máquina (filtros e paginação)' })
  findAll(@Query() query: QueryMachineStopsDto) {
    return this.stopsService.findAll(query);
  }

  @Get('summary')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR')
  @ApiOperation({
    summary:
      'Resumo de paradas (total, tempo parado planejado/não planejado e Pareto por motivo)',
  })
  getSummary(@Query() query: QueryMachineStopsDto) {
    return this.stopsService.getSummary(query);
  }

  @Get(':id')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR')
  @ApiOperation({ summary: 'Obter parada de máquina por ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.stopsService.findOne(id);
  }

  @Patch(':id/finish')
  @Roles(
    'ADMIN',
    'MANAGER',
    'SUPERVISOR',
    'OPERATOR',
    'stops:finish',
    'stops:update',
  )
  @ApiOperation({
    summary:
      'Finalizar parada em aberto, calcular durationSec e atualizar status da máquina',
  })
  finish(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FinishMachineStopDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.stopsService.finish(id, dto, user.sub);
  }

  @Patch(':id')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'stops:update')
  @ApiOperation({ summary: 'Atualizar dados de uma parada de máquina' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMachineStopDto,
  ) {
    return this.stopsService.update(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN', 'MANAGER', 'stops:delete')
  @ApiOperation({ summary: 'Remover parada de máquina' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.stopsService.remove(id);
  }
}
