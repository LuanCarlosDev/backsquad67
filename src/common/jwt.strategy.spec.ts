import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;
  let prisma: { user: { findUnique: jest.Mock } };
  const configService = { getOrThrow: jest.fn().mockReturnValue('jwt-test-secret') };

  const activeUser = {
    id: 'u1',
    email: 'user@ssa.com',
    fullName: 'Usuário Teste',
    roleId: 'role-operator-id',
    isActive: true,
    role: { id: 'role-operator-id', name: 'OPERATOR', permissions: [] },
  };

  beforeEach(() => {
    prisma = { user: { findUnique: jest.fn() } };
    strategy = new JwtStrategy(configService as any, prisma as any);
  });

  it('aceita um token do tipo access', async () => {
    prisma.user.findUnique.mockResolvedValue(activeUser);

    const result = await strategy.validate({ sub: 'u1', type: 'access' });

    expect(result.id).toBe('u1');
  });

  it('rejeita um token do tipo refresh', async () => {
    await expect(strategy.validate({ sub: 'u1', type: 'refresh' })).rejects.toThrow(
      UnauthorizedException,
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejeita um token sem o claim type', async () => {
    await expect(strategy.validate({ sub: 'u1' })).rejects.toThrow(UnauthorizedException);
  });
});
