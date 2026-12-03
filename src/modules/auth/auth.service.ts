import {
  Injectable,
  ConflictException,
  ServiceUnavailableException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../common/prisma.service';
import { AuthenticatedUser } from '../../common/decorators';
import { RegisterDto } from './auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async validateUser(
    email: string,
    password: string,
  ): Promise<AuthenticatedUser | null> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        role: {
          include: { permissions: true },
        },
      },
    });

    if (!user || !user.isActive) {
      return null;
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return null;
    }

    return {
      id: user.id,
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      roleId: user.roleId,
      role: { id: user.role.id, name: user.role.name },
      permissions: user.role.permissions.map(
        (p) => `${p.resource}:${p.action}`,
      ),
    };
  }

  async login(user: AuthenticatedUser) {
    const payload = {
      sub: user.sub,
      email: user.email,
      roleId: user.roleId,
      permissions: user.permissions,
    };

    return {
      accessToken: this.jwtService.sign({ ...payload, type: 'access' }),
      refreshToken: this.jwtService.sign(
        { ...payload, type: 'refresh' },
        { expiresIn: this.configService.get('JWT_REFRESH_EXPIRES_IN') || '7d' },
      ),
    };
  }

  async register(dto: RegisterDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existingUser) {
      throw new ConflictException('E-mail já cadastrado');
    }

    const defaultRole = await this.prisma.role.findFirst({
      where: { name: { in: ['OPERATOR', 'OPERADOR'] } },
      orderBy: { name: 'desc' },
    });

    if (!defaultRole) {
      throw new ServiceUnavailableException('Perfil OPERATOR não configurado');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        fullName: dto.fullName,
        roleId: defaultRole.id,
      },
      include: {
        role: { include: { permissions: true } },
      },
    });

    return this.login({
      id: user.id,
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      roleId: user.roleId,
      role: { id: user.role.id, name: user.role.name },
      permissions: user.role.permissions.map(
        (p) => `${p.resource}:${p.action}`,
      ),
    });
  }

  async refresh(user: AuthenticatedUser) {
    return this.login(user);
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        createdAt: true,
        role: {
          select: {
            id: true,
            name: true,
            permissions: { select: { resource: true, action: true } },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    const { role, ...profile } = user;
    return {
      ...profile,
      role: { id: role.id, name: role.name },
      permissions: role.permissions.map((p) => `${p.resource}:${p.action}`),
    };
  }
}
