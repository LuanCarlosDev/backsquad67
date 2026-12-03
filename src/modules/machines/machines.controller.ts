import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators';
import {
  CreateMachineDto,
  UpdateMachineDto,
  UpdateMachineStatusDto,
} from './machines.dto';
import { MachinesService } from './machines.service';

@ApiTags('Machines')
@ApiBearerAuth()
@Controller('v1/machines')
export class MachinesController {
  constructor(private readonly machinesService: MachinesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar máquinas e seus status' })
  findAll() {
    return this.machinesService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar uma máquina' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.machinesService.findOne(id);
  }

  @Post()
  @Roles('ADMIN', 'MANAGER', 'machines:create')
  @ApiOperation({ summary: 'Cadastrar máquina (permissão machines:create)' })
  create(@Body() dto: CreateMachineDto) {
    return this.machinesService.create(dto);
  }

  @Patch(':id')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'machines:update')
  @ApiOperation({
    summary: 'Editar cadastro ou status (permissão machines:update)',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMachineDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.machinesService.update(id, dto, user.id);
  }

  @Patch(':id/status')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR', 'machines:update')
  @ApiOperation({ summary: 'Atualizar status e turno da máquina' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMachineStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.machinesService.updateStatus(id, dto, user.id);
  }

  @Delete(':id')
  @Roles('ADMIN')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remover máquina sem registros vinculados' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.machinesService.remove(id);
  }
}
