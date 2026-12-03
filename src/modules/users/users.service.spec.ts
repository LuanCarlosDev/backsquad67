import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../common/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;

  const userId = '11111111-1111-4111-8111-111111111111';
  const roleId = '22222222-2222-4222-8222-222222222222';

  const mockUser = {
    id: userId,
    email: 'joao@squad67.com',
    fullName: 'João Silva',
    isActive: true,
    roleId,
    role: { id: roleId, name: 'OPERATOR' },
    createdAt: new Date('2026-11-12T10:00:00.000Z'),
    updatedAt: new Date('2026-11-12T10:00:00.000Z'),
  };

  const prismaMock = {
    user: {
      findMany: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.$transaction.mockImplementation((arg: unknown) => {
      if (Array.isArray(arg)) {
        return Promise.all(arg);
      }
      return Promise.resolve(arg);
    });
    service = new UsersService(prismaMock as unknown as PrismaService);
  });

  describe('findAll', () => {
    it('deve listar usuários com paginação padrão', async () => {
      prismaMock.user.findMany.mockResolvedValue([mockUser]);
      prismaMock.user.count.mockResolvedValue(1);

      const result = await service.findAll();

      expect(result).toEqual({
        data: [mockUser],
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      });
      expect(prismaMock.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
          orderBy: { fullName: 'asc' },
          skip: 0,
          take: 20,
        }),
      );
    });

    it('deve filtrar por isActive quando informado', async () => {
      prismaMock.user.findMany.mockResolvedValue([]);
      prismaMock.user.count.mockResolvedValue(0);

      await service.findAll({ isActive: false, page: 2, limit: 10 });

      expect(prismaMock.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { isActive: false },
          skip: 10,
          take: 10,
        }),
      );
    });
  });

  describe('findByEmail', () => {
    it('deve retornar o usuário quando encontrado por email', async () => {
      prismaMock.user.findFirst.mockResolvedValue(mockUser);

      const result = await service.findByEmail('  joao@squad67.com  ');

      expect(result).toEqual(mockUser);
      expect(prismaMock.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            email: { equals: 'joao@squad67.com', mode: 'insensitive' },
          },
        }),
      );
    });

    it('deve lançar NotFoundException quando email não existir', async () => {
      prismaMock.user.findFirst.mockResolvedValue(null);

      await expect(service.findByEmail('naoexiste@squad67.com')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findByName', () => {
    it('deve buscar usuários pelo nome de forma case-insensitive', async () => {
      prismaMock.user.findMany.mockResolvedValue([mockUser]);

      const result = await service.findByName('  João  ');

      expect(result).toEqual([mockUser]);
      expect(prismaMock.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            fullName: { contains: 'João', mode: 'insensitive' },
          },
          orderBy: { fullName: 'asc' },
        }),
      );
    });
  });

  describe('findById', () => {
    it('deve retornar o usuário quando encontrado por id', async () => {
      prismaMock.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.findById(userId);

      expect(result).toEqual(mockUser);
      expect(prismaMock.user.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: userId },
        }),
      );
    });

    it('deve lançar NotFoundException quando id não existir', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      await expect(service.findById(userId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('deve atualizar apenas os campos informados', async () => {
      prismaMock.user.findUnique.mockResolvedValue(mockUser);
      prismaMock.user.update.mockResolvedValue({ ...mockUser, fullName: 'João S.' });

      const result = await service.update(userId, { fullName: 'João S.' });

      expect(result.fullName).toBe('João S.');
      expect(prismaMock.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: userId },
          data: { fullName: 'João S.' },
        }),
      );
      expect(prismaMock.user.findFirst).not.toHaveBeenCalled();
    });

    it('deve gravar a senha como hash', async () => {
      prismaMock.user.findUnique.mockResolvedValue(mockUser);
      prismaMock.user.update.mockResolvedValue(mockUser);

      await service.update(userId, { password: 'novaSenha123' });

      const { data } = prismaMock.user.update.mock.calls[0][0];
      expect(Object.keys(data)).toEqual(['passwordHash']);
      expect(data.passwordHash).not.toBe('novaSenha123');
      await expect(bcrypt.compare('novaSenha123', data.passwordHash)).resolves.toBe(true);
    });

    it('deve lançar ConflictException quando e-mail já estiver em uso', async () => {
      prismaMock.user.findFirst.mockResolvedValue({ id: 'outro-id' });

      await expect(
        service.update(userId, { email: 'usado@squad67.com' }),
      ).rejects.toThrow(ConflictException);
      expect(prismaMock.user.update).not.toHaveBeenCalled();
    });

    it('deve lançar BadRequestException quando nenhum campo for informado', async () => {
      await expect(service.update(userId, {})).rejects.toThrow(BadRequestException);
    });

    it('deve lançar NotFoundException quando o usuário não existir', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      await expect(
        service.update(userId, { fullName: 'Fulano' }),
      ).rejects.toThrow(NotFoundException);
      expect(prismaMock.user.update).not.toHaveBeenCalled();
    });
  });

  describe('updatePassword', () => {
    it('deve alterar somente a senha', async () => {
      prismaMock.user.findUnique.mockResolvedValue(mockUser);
      prismaMock.user.update.mockResolvedValue(mockUser);

      await service.updatePassword(userId, 'resetada123');

      const { data } = prismaMock.user.update.mock.calls[0][0];
      expect(Object.keys(data)).toEqual(['passwordHash']);
    });
  });
});
