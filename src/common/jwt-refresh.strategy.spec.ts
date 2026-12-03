import { UnauthorizedException } from '@nestjs/common';
import { JwtRefreshStrategy } from './jwt-refresh.strategy';

describe('JwtRefreshStrategy', () => {
  let strategy: JwtRefreshStrategy;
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
    strategy = new JwtRefreshStrategy(configService as any, prisma as any);
  });

  it('aceita um token do tipo refresh', async () => {
    prisma.user.findUnique.mockResolvedValue(activeUser);

    const result = await strategy.validate({ sub: 'u1', type: 'refresh' });

    expect(result.id).toBe('u1');
  });

  it('rejeita um token do tipo access', async () => {
    await expect(strategy.validate({ sub: 'u1', type: 'access' })).rejects.toThrow(
      UnauthorizedException,
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejeita um token sem o claim type', async () => {
    await expect(strategy.validate({ sub: 'u1' })).rejects.toThrow(UnauthorizedException);
  });
});
