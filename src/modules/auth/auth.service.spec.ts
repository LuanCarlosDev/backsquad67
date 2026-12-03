import { ConflictException, ServiceUnavailableException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { RegisterDto } from './auth.dto';

jest.mock('bcrypt');

describe('AuthService', () => {
  let authService: AuthService;
  let prisma: {
    user: { findUnique: jest.Mock; create: jest.Mock };
    role: { findFirst: jest.Mock };
  };
  let jwtService: { sign: jest.Mock };
  let configService: { get: jest.Mock };

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn(), create: jest.fn() },
      role: { findFirst: jest.fn() },
    };
    jwtService = { sign: jest.fn().mockReturnValue('token-assinado') };
    configService = { get: jest.fn() };

    authService = new AuthService(prisma as any, jwtService as any, configService as any);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('register', () => {
    const dto: RegisterDto = {
      email: 'novo@ssa.com',
      password: 'senha123',
      fullName: 'Novo Usuário',
    };

    it('lança ConflictException se o e-mail já existe', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });

      await expect(authService.register(dto)).rejects.toThrow(ConflictException);
      expect(prisma.role.findFirst).not.toHaveBeenCalled();
    });

    it('sempre atribui a role padrão OPERATOR, mesmo que o DTO não exponha roleId', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.role.findFirst.mockResolvedValue({ id: 'role-operator-id', name: 'OPERATOR' });
      prisma.user.create.mockResolvedValue({
        id: 'u2',
        email: dto.email,
        fullName: dto.fullName,
        roleId: 'role-operator-id',
        role: { id: 'role-operator-id', name: 'OPERATOR', permissions: [] },
      });
      (bcrypt.hash as jest.Mock).mockResolvedValue('hash-fake');

      await authService.register(dto);

      expect(prisma.role.findFirst).toHaveBeenCalledWith({
        where: { name: { in: ['OPERATOR', 'OPERADOR'] } },
        orderBy: { name: 'desc' },
      });
      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ roleId: 'role-operator-id' }),
        }),
      );

      // Prova de que o service nunca repassa um roleId arbitrário vindo do client:
      // o RegisterDto nem expõe essa propriedade, e o service sempre busca a role
      // padrão no banco, ignorando qualquer coisa forçada no objeto.
      const maliciousDto = { ...dto, roleId: 'role-admin-id' } as RegisterDto;
      await authService.register(maliciousDto);
      expect(prisma.user.create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ roleId: 'role-operator-id' }),
        }),
      );
    });

    it('lança ServiceUnavailableException se a role padrão não existir (seed ausente)', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.role.findFirst.mockResolvedValue(null);

      await expect(authService.register(dto)).rejects.toThrow(ServiceUnavailableException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    const authenticatedUser = {
      id: 'u1',
      sub: 'u1',
      email: 'user@ssa.com',
      fullName: 'Usuário Teste',
      roleId: 'role-operator-id',
      role: { id: 'role-operator-id', name: 'OPERATOR' },
      permissions: ['machines:read'],
    };

    it('assina o access token e o refresh token com tipos diferentes', async () => {
      configService.get.mockReturnValue('7d');

      await authService.login(authenticatedUser);

      expect(jwtService.sign).toHaveBeenCalledWith(
        expect.objectContaining({ sub: 'u1', type: 'access' }),
      );
      expect(jwtService.sign).toHaveBeenCalledWith(
        expect.objectContaining({ sub: 'u1', type: 'refresh' }),
        { expiresIn: '7d' },
      );
    });
  });

  describe('refresh', () => {
    it('delega para login e gera um novo par de tokens', async () => {
      const user = {
        id: 'u1',
        sub: 'u1',
        email: 'user@ssa.com',
        fullName: 'Usuário Teste',
        roleId: 'role-operator-id',
        role: { id: 'role-operator-id', name: 'OPERATOR' },
        permissions: ['machines:read'],
      };

      const result = await authService.refresh(user as any);

      expect(result).toEqual({ accessToken: 'token-assinado', refreshToken: 'token-assinado' });
      expect(jwtService.sign).toHaveBeenCalledWith(expect.objectContaining({ type: 'access' }));
      expect(jwtService.sign).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'refresh' }),
        expect.anything(),
      );
    });
  });

  describe('getProfile', () => {
    it('retorna o perfil com permissions a partir da role', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'user@ssa.com',
        fullName: 'Usuário Teste',
        isActive: true,
        createdAt: new Date('2026-01-01'),
        role: {
          id: 'role-operator-id',
          name: 'OPERATOR',
          permissions: [{ resource: 'machines', action: 'read' }],
        },
      });

      const result = await authService.getProfile('u1');

      expect(result).toEqual({
        id: 'u1',
        email: 'user@ssa.com',
        fullName: 'Usuário Teste',
        isActive: true,
        createdAt: new Date('2026-01-01'),
        role: { id: 'role-operator-id', name: 'OPERATOR' },
        permissions: ['machines:read'],
      });
    });

    it('lança NotFoundException se o usuário não existe', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(authService.getProfile('inexistente')).rejects.toThrow(NotFoundException);
    });
  });

  describe('validateUser', () => {
    it('retorna null se o usuário não existe', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const result = await authService.validateUser('ninguem@ssa.com', 'senha123');

      expect(result).toBeNull();
    });

    it('retorna null se o usuário está inativo', async () => {
      prisma.user.findUnique.mockResolvedValue({ isActive: false, passwordHash: 'hash' });

      const result = await authService.validateUser('inativo@ssa.com', 'senha123');

      expect(result).toBeNull();
    });

    it('retorna null se a senha está incorreta', async () => {
      prisma.user.findUnique.mockResolvedValue({ isActive: true, passwordHash: 'hash-correto' });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      const result = await authService.validateUser('user@ssa.com', 'senha-errada');

      expect(result).toBeNull();
    });

    it('retorna o usuário autenticado quando as credenciais são válidas', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u3',
        email: 'user@ssa.com',
        fullName: 'Usuário Teste',
        roleId: 'role-operator-id',
        isActive: true,
        passwordHash: 'hash-correto',
        role: {
          id: 'role-operator-id',
          name: 'OPERATOR',
          permissions: [{ resource: 'machines', action: 'read' }],
        },
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await authService.validateUser('user@ssa.com', 'senha123');

      expect(result).toEqual({
        id: 'u3',
        sub: 'u3',
        email: 'user@ssa.com',
        fullName: 'Usuário Teste',
        roleId: 'role-operator-id',
        role: { id: 'role-operator-id', name: 'OPERATOR' },
        permissions: ['machines:read'],
      });
    });
  });
});
