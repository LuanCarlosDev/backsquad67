import {
  Body,
  Controller,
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
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators';
import { OccurrencesService } from './occurrences.service';
import {
  CreateOccurrenceDto,
  QueryOccurrencesDto,
  UpdateOccurrenceDto,
  UpdateOccurrenceStatusDto,
} from './occurrences.dto';

@ApiTags('Occurrences')
@ApiBearerAuth()
@Controller('occurrences')
export class OccurrencesController {
  constructor(private readonly occurrencesService: OccurrencesService) {}

  @Post()
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR', 'occurrences:create')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Registrar nova ocorrência' })
  create(@Body() dto: CreateOccurrenceDto, @CurrentUser() user: AuthenticatedUser) {
    return this.occurrencesService.create(dto, user.sub);
  }

  @Get()
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR')
  @ApiOperation({ summary: 'Listar ocorrências (filtros e paginação)' })
  findAll(@Query() query: QueryOccurrencesDto) {
    return this.occurrencesService.findAll(query);
  }

  @Get(':id')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR')
  @ApiOperation({ summary: 'Obter ocorrência por ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.occurrencesService.findOne(id);
  }

  @Patch(':id')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'occurrences:update')
  @ApiOperation({
    summary: 'Atualizar dados da ocorrência (inclui corrigir a máquina)',
    description: 'Ocorrências CLOSED não podem ser editadas. A alteração é registrada no AuditLog com o usuário autenticado.',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOccurrenceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.occurrencesService.update(id, dto, user.sub);
  }

  @Patch(':id/status')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR', 'occurrences:update')
  @ApiOperation({
    summary: 'Alterar status (OPEN → IN_PROGRESS → RESOLVED → CLOSED)',
    description:
      'Fluxo estritamente sequencial, sem pular etapas. Única volta permitida: reabrir uma ocorrência RESOLVED (RESOLVED → IN_PROGRESS). CLOSED é final.',
  })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOccurrenceStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.occurrencesService.updateStatus(id, dto.status, user.sub);
  }
}
