import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../common/prisma.service';
import { AuditService } from '../audit/audit.service';
import { QueryUsersDto, UpdateUserAccessDto, UpdateUserDto } from './users.dto';

const PASSWORD_SALT_ROUNDS = 10;

const USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  isActive: true,
  roleId: true,
  role: { select: { id: true, name: true } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  async findAll(query?: QueryUsersDto) {
    const page = query?.page ?? 1;
    const limit = query?.limit ?? 20;

    const where: Prisma.UserWhereInput = {};
    if (query?.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: USER_SELECT,
        orderBy: { fullName: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findByEmail(email: string) {
    const user = await this.prisma.user.findFirst({
      where: {
        email: { equals: email.trim(), mode: 'insensitive' },
      },
      select: USER_SELECT,
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    return user;
  }

  async findByName(name: string) {
    return this.prisma.user.findMany({
      where: {
        fullName: { contains: name.trim(), mode: 'insensitive' },
      },
      select: USER_SELECT,
      orderBy: { fullName: 'asc' },
    });
  }

  async findById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: USER_SELECT,
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    return user;
  }

  async findAllRoles() {
    return this.prisma.role.findMany({ orderBy: { name: 'asc' } });
  }

  async updateAccess(id: string, dto: UpdateUserAccessDto) {
    await this.findById(id);
    if (dto.roleId) {
      const role = await this.prisma.role.findUnique({ where: { id: dto.roleId } });
      if (!role) throw new NotFoundException('Role não encontrada');
    }
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.roleId !== undefined ? { roleId: dto.roleId } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      select: USER_SELECT,
    });
    await this.auditService?.log('User', id, 'UPDATE', undefined, updated);
    return updated;
  }

  /**
   * Atualização parcial: só altera os campos informados no DTO.
   * A senha é sempre persistida como hash e nunca retornada.
   */
  async update(id: string, dto: UpdateUserDto) {
    const data: Prisma.UserUpdateInput = {};

    if (dto.fullName !== undefined) data.fullName = dto.fullName;

    if (dto.email !== undefined) {
      const emailInUse = await this.prisma.user.findFirst({
        where: {
          email: { equals: dto.email, mode: 'insensitive' },
          NOT: { id },
        },
        select: { id: true },
      });
      if (emailInUse) throw new ConflictException('E-mail já está em uso');
      data.email = dto.email;
    }

    if (dto.password !== undefined) {
      data.passwordHash = await bcrypt.hash(dto.password, PASSWORD_SALT_ROUNDS);
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Nenhum campo informado para atualização');
    }

    await this.findById(id);

    const updated = await this.prisma.user.update({
      where: { id },
      data,
      select: USER_SELECT,
    });
    await this.auditService?.log('User', id, 'UPDATE', undefined, updated);
    return updated;
  }

  /**
   * Atalho para o fluxo de "esqueci minha senha": altera apenas a senha,
   * sem passar pelo update geral. Deve ser chamado pelo módulo de auth
   * depois que o token de redefinição for validado.
   */
  async updatePassword(id: string, password: string) {
    return this.update(id, { password });
  }
}
