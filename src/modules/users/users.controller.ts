import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators';
import {
  FindUserByEmailDto,
  FindUserByIdDto,
  FindUserByNameDto,
  QueryUsersDto,
  UpdateUserAccessDto,
  UpdateUserDto,
} from './users.dto';
import { UsersService } from './users.service';

@ApiTags('User')
@ApiBearerAuth()
@Controller('user')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('find-all')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR')
  @ApiOperation({ summary: 'Consultar todos os usuários' })
  findAll(@Query() query: QueryUsersDto) {
    return this.usersService.findAll(query);
  }

  @Get('find-by-email')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR')
  @ApiOperation({ summary: 'Consultar usuário por email' })
  findByEmail(@Query() query: FindUserByEmailDto) {
    return this.usersService.findByEmail(query.email);
  }

  @Get('find-by-name')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR')
  @ApiOperation({ summary: 'Consultar usuário por nome' })
  findByName(@Query() query: FindUserByNameDto) {
    return this.usersService.findByName(query.name);
  }

  @Get('find-by-id')
  @Roles('ADMIN', 'MANAGER', 'SUPERVISOR')
  @ApiOperation({ summary: 'Consultar usuário por id' })
  findById(@Query() query: FindUserByIdDto) {
    return this.usersService.findById(query.id);
  }

  @Get('roles')
  @Roles('ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Listar perfis de acesso' })
  findAllRoles() {
    return this.usersService.findAllRoles();
  }

  @Patch(':id/access')
  @Roles('ADMIN', 'MANAGER')
  @ApiOperation({ summary: 'Atualizar perfil ou status ativo do usuário' })
  updateAccess(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserAccessDto,
  ) {
    return this.usersService.updateAccess(id, dto);
  }

  @Patch(':id')
  @Roles('ADMIN', 'MANAGER')
  @ApiOperation({
    summary: 'Atualizar dados do usuário (parcial: nome, e-mail e/ou senha)',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.update(id, dto);
  }
}
